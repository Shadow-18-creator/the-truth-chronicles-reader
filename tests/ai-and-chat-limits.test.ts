import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { KEEPER_DAILY_LIMIT } from "../src/lib/keeper";
import { CHAT_COOLDOWN_MS, getChatCooldownRemainingMs } from "../src/lib/chat.functions";

const root = resolve(__dirname, "..");

describe("AI & chat rate limits", () => {
  it("caps The Keeper at 20 requests per day", () => {
    expect(KEEPER_DAILY_LIMIT).toBe(20);
  });

  it("caps AI image generation at 5 images per day", () => {
    const src = readFileSync(resolve(root, "src/routes/api/profile/avatar.ts"), "utf8");
    expect(src).toContain("const DAILY_RATE_LIMIT = { limit: 5, windowMinutes: 24 * 60 };");
  });

  it("enforces a 3-second cooldown between back-to-back chat messages", () => {
    expect(CHAT_COOLDOWN_MS).toBe(3_000);

    const now = 1_700_000_000_000;
    expect(getChatCooldownRemainingMs("user-a", null, now)).toBe(0);
    expect(getChatCooldownRemainingMs("user-a", now - 500, now)).toBe(2_500);
    expect(getChatCooldownRemainingMs("user-a", now - 2_999, now)).toBe(1);
    expect(getChatCooldownRemainingMs("user-a", now - 3_000, now)).toBe(0);
    expect(getChatCooldownRemainingMs("user-a", now - 5_000, now)).toBe(0);
  });
});
