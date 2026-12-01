import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrationPath = join(process.cwd(), "drizzle/migrations/0000_add_reader_progress_table.sql");

describe("reader progress access policy", () => {
  it("grants access to signed-in users and the trusted server, not anonymous visitors", async () => {
    const sql = await readFile(migrationPath, "utf8");

    expect(sql).toContain("GRANT SELECT, INSERT, UPDATE ON public.reader_progress TO authenticated;");
    expect(sql).toContain("GRANT ALL ON public.reader_progress TO service_role;");
    expect(sql).not.toMatch(/\bTO\s+anon\b/i);
  });

  it("scopes all reader operations to the signed-in user's own row", async () => {
    const sql = await readFile(migrationPath, "utf8");

    expect(sql).toMatch(/reader_progress_select_own[\s\S]*FOR SELECT[\s\S]*TO authenticated[\s\S]*USING \(\(SELECT auth\.uid\(\)\) = user_id\)/);
    expect(sql).toMatch(/reader_progress_insert_own[\s\S]*FOR INSERT[\s\S]*TO authenticated[\s\S]*WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\)/);
    expect(sql).toMatch(/reader_progress_update_own[\s\S]*FOR UPDATE[\s\S]*TO authenticated[\s\S]*USING \(\(SELECT auth\.uid\(\)\) = user_id\)[\s\S]*WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\)/);
  });
});