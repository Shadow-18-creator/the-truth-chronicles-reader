import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const readSrc = (...parts: string[]) =>
  fs.readFileSync(path.join(process.cwd(), "src", ...parts), "utf8");

describe("Responsive Layout & Cross-Device Usability Checks", () => {
  it("uses horizontal touch-scrolling with non-wrapping nav items in sanctuary layout", () => {
    const layout = readSrc("routes", "sanctuary.$roomSlug.tsx");
    expect(layout).toContain("overflow-x-auto");
    expect(layout).toContain("whitespace-nowrap shrink-0");
    expect(layout).toContain("flex-col lg:flex-row");
    expect(layout).toContain('aria-label="Sanctuary navigation"');
  });

  it("keeps mobile/tablet hero spacing and hooks ordering safe in sanctuary index", () => {
    const index = readSrc("routes", "sanctuary.$roomSlug.index.tsx");
    const stateIdx = index.indexOf("useState<LastReadEntry | null>");
    const earlyReturnIdx = index.indexOf("if (!room) return null;");
    expect(stateIdx).toBeGreaterThan(-1);
    expect(earlyReturnIdx).toBeGreaterThan(stateIdx);
    expect(index).toContain("flex-col sm:flex-row");
    expect(index).toContain("py-14 sm:py-20 md:py-28");
  });

  it("exposes paragraph bookmark & quote controls on touch screens (not hover-only)", () => {
    const reader = readSrc("routes", "sanctuary.$roomSlug.chapters.$chapterSlug.tsx");
    expect(reader).toContain("md:absolute md:-left-11");
    expect(reader).toContain("opacity-70 md:opacity-0 md:group-hover:opacity-100");
    expect(reader).toContain("w-full sm:w-[190px]");
    expect(reader).toContain("flex-col sm:flex-row items-stretch sm:items-center");
  });

  it("keeps the Lore Graph horizontally scrollable on small phones and stacked on tablets", () => {
    const lore = readSrc("routes", "sanctuary.$roomSlug.lore.tsx");
    expect(lore).toContain("grid-cols-1 lg:grid-cols-3");
    expect(lore).toContain("overflow-x-auto");
    expect(lore).toContain("min-w-[320px]");
  });

  it("uses responsive 1/2/3-column grid and full-width mobile Save button in theme picker", () => {
    const picker = readSrc("components", "SanctuaryThemePicker.tsx");
    expect(picker).toContain("grid-cols-1 sm:grid-cols-2 lg:grid-cols-3");
    expect(picker).toContain("w-full sm:w-auto");
  });

  it("provides a mobile hamburger navigation menu exposing all desktop header features", () => {
    const header = readSrc("components", "SiteHeader.tsx");
    expect(header).toContain('aria-label="Open navigation menu"');
    expect(header).toContain("md:hidden");
    expect(header).toContain("navItems.map");
  });
});
