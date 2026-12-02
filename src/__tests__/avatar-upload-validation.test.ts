import { describe, expect, it } from "vitest";
import { getAvatarImageExtension } from "@/lib/avatar-upload-validation";

describe("avatar upload file signatures", () => {
  it("accepts the supported raster types when their byte signatures match", () => {
    expect(getAvatarImageExtension("image/jpeg", Uint8Array.from([0xff, 0xd8, 0xff, 0x00]))).toBe("jpg");
    expect(getAvatarImageExtension("image/png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(getAvatarImageExtension("image/webp", Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]))).toBe("webp");
    expect(getAvatarImageExtension("image/gif", new TextEncoder().encode("GIF89a"))).toBe("gif");
  });

  it("rejects mismatched and non-raster content regardless of the supplied MIME type", () => {
    expect(getAvatarImageExtension("image/png", new TextEncoder().encode("<html>not an image</html>"))).toBeNull();
    expect(getAvatarImageExtension("image/svg+xml", new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(getAvatarImageExtension("image/jpeg", Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
});