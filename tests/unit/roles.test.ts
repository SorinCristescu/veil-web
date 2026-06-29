import { describe, it, expect } from "vitest";
import { assertRole, hasRole, UnauthorizedError, ForbiddenError, type CurrentUser } from "@/server/auth/roles";

const user = (roles: CurrentUser["roles"]): CurrentUser => ({ clerkId: "u1", roles, onboarded: true });

describe("hasRole", () => {
  it("is false for a null user", () => {
    expect(hasRole(null, "creator")).toBe(false);
  });

  it("is true when the role is present", () => {
    expect(hasRole(user(["player", "creator"]), "creator")).toBe(true);
  });

  it("is false when the role is absent", () => {
    expect(hasRole(user(["player"]), "creator")).toBe(false);
  });

  it("lets admins satisfy any role", () => {
    expect(hasRole(user(["admin"]), "merchant")).toBe(true);
  });
});

describe("assertRole", () => {
  it("throws Unauthorized when there is no user", () => {
    expect(() => assertRole(null, "creator")).toThrow(UnauthorizedError);
  });

  it("throws Forbidden when the role is missing", () => {
    expect(() => assertRole(user(["player"]), "creator")).toThrow(ForbiddenError);
  });

  it("passes when the role is held", () => {
    const u = user(["player", "creator"]);
    expect(assertRole(u, "creator")).toBe(u);
  });

  it("lets admins pass any role requirement", () => {
    const u = user(["admin"]);
    expect(assertRole(u, "creator")).toBe(u);
  });
});
