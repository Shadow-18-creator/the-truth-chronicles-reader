import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..");

function listTrackedFiles(subdir?: string): string[] {
  const cmd = subdir ? `git ls-files -- "${subdir}"` : "git ls-files";
  return execSync(cmd, { cwd: root, encoding: "utf8" })
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);
}

describe("secret exposure & frontend boundary security", () => {
  it("ignores secret files, private keys, and local credentials in .gitignore", () => {
    const gitignore = readFileSync(resolve(root, ".gitignore"), "utf8");
    for (const rule of [
      ".env",
      ".env.*",
      "!.env.example",
      ".dev.vars",
      "*.pem",
      "*.key",
      "service-account*.json",
      "*credentials*.json",
    ]) {
      expect(gitignore).toContain(rule);
    }
  });

  it("tracks no .env, private key, or credential files in git", () => {
    const tracked = listTrackedFiles();
    const forbidden = tracked.filter(
      (file) =>
        file !== ".env.example" &&
        /(^|\/)\.env($|\.)|\.pem$|\.key$|\.p12$|\.pfx$|service-account/i.test(file),
    );
    expect(forbidden).toEqual([]);
  });

  it("contains no hardcoded API keys or private keys in src/ or supabase/", () => {
    const patterns = [
      /sk-[A-Za-z0-9]{20,}/,
      /AIza[0-9A-Za-z_-]{30,}/,
      /sb_secret_[A-Za-z0-9_-]{8,}/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    ];

    const files = [...listTrackedFiles("src"), ...listTrackedFiles("supabase")];
    const hits: string[] = [];

    for (const file of files) {
      const content = readFileSync(resolve(root, file), "utf8");
      if (patterns.some((re) => re.test(content))) {
        hits.push(file);
      }
    }

    expect(hits).toEqual([]);
  });

  it("never exposes server-only secret names via VITE_ env prefix", () => {
    const files = [".env.example", ...listTrackedFiles("src")];
    const bad: string[] = [];

    for (const file of files) {
      const content = readFileSync(resolve(root, file), "utf8");
      if (/VITE_[A-Z0-9_]*(SERVICE_ROLE|MASTER_KEY|SECRET|PRIVATE_KEY)/.test(content)) {
        bad.push(file);
      }
    }

    expect(bad).toEqual([]);
  });

  it("has zero runtime imports of *.server modules in client components or non-API routes", () => {
    const files = [
      ...listTrackedFiles("src/components"),
      ...listTrackedFiles("src/routes").filter((f) => !f.startsWith("src/routes/api/")),
    ];
    const bad: string[] = [];

    for (const file of files) {
      const content = readFileSync(resolve(root, file), "utf8");
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        if (/^\s*import\s+type\b/.test(line)) continue;
        if (/from\s+["'][^"']*\.server["']/.test(line)) {
          bad.push(`${file}: ${line.trim()}`);
        }
      }
    }

    expect(bad).toEqual([]);
  });
});
