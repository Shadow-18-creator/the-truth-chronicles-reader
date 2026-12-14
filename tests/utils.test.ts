import { describe, expect, it } from "vitest";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

describe("UI & error utilities", () => {
  it("merges conditional and conflicting Tailwind classes", () => {
    const includeHidden = false;
    expect(cn("px-2 py-1", includeHidden && "hidden", "px-4")).toBe("py-1 px-4");
  });

  it("extracts readable messages from unknown errors", () => {
    expect(getErrorMessage(new Error("boom"), "fallback")).toBe("boom");
    expect(getErrorMessage(new Error(""), "fallback")).toBe("fallback");
    expect(getErrorMessage("raw string", "fallback")).toBe("fallback");
  });
});
