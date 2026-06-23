import { describe, it, expect } from "vitest";
import { assertRole, UnauthorizedError, ForbiddenError } from "@/server/auth/roles";

describe("assertRole", () => {
  it("throws Unauthorized when there is no user", () => {
    expect(() => assertRole(null, "creator")).toThrow(UnauthorizedError);
  });

  it("throws Forbidden when the role does not match", () => {
    expect(() => assertRole({ clerkId: "u1", role: "player" }, "creator")).toThrow(ForbiddenError);
  });

  it("passes when the role matches", () => {
    expect(assertRole({ clerkId: "u1", role: "creator" }, "creator")).toEqual({
      clerkId: "u1",
      role: "creator",
    });
  });

  it("lets admins pass any role requirement", () => {
    expect(assertRole({ clerkId: "u1", role: "admin" }, "creator")).toEqual({
      clerkId: "u1",
      role: "admin",
    });
  });
});
