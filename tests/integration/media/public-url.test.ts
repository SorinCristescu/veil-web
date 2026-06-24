import { describe, it, expect } from "vitest";
import { publicMediaUrl } from "@/server/media/public-url";

describe("publicMediaUrl", () => {
  it("joins the base URL and key with a single slash", () => {
    // .env.test sets R2_PUBLIC_BASE_URL="https://cdn.test"
    expect(publicMediaUrl("media/user_1/abc")).toBe("https://cdn.test/media/user_1/abc");
  });

  it("does not produce a double slash if the key has a leading slash", () => {
    expect(publicMediaUrl("/media/user_1/abc")).toBe("https://cdn.test/media/user_1/abc");
  });
});
