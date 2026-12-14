import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("UI utilities", () => {
  it("merges conditional and conflicting Tailwind classes", () => {
    const includeHidden = false;
    expect(cn("px-2 py-1", includeHidden && "hidden", "px-4")).toBe("py-1 px-4");
  });
});
