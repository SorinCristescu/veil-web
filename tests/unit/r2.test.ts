import { describe, it, expect } from "vitest";
import { createPresignedPutUrl } from "@/server/media/r2";

describe("createPresignedPutUrl", () => {
  it("produces a signed URL for the key and bucket without network access", async () => {
    const url = await createPresignedPutUrl("media/user_1/abc.jpg", "image/jpeg");
    expect(url).toContain("media/user_1/abc.jpg");
    expect(url).toContain("veil-test"); // bucket in host or path
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("X-Amz-Expires=");
  });
});
