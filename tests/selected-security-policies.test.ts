import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "drizzle/migrations/0004_tighten_community_access_rules.sql"),
  "utf8",
);

describe("selected community database safeguards", () => {
  it("limits message reads to active halls and gives new posts server time", () => {
    expect(migration).toContain("'global'::public.room_kind, 'author'::public.room_kind");
    expect(migration).toContain("NEW.created_at := statement_timestamp()");
  });

  it("hides unpublished comments and prevents blocked users from editing", () => {
    expect(migration).toContain("chapter.published_at IS NOT NULL");
    expect(migration).toContain("NOT public.is_blocked(auth.uid())");
  });

  it("binds likes to the actual message author", () => {
    expect(migration).toContain("message.user_id = message_likes.recipient_id");
  });

  it("binds saved portraits to the signed-in user's storage folder", () => {
    expect(migration).toContain("split_part(auth.jwt() ->> 'iss', '/', 3)");
    expect(migration).toContain(") = id::text");
  });
});