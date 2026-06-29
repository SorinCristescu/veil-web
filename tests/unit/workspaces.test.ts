import { describe, it, expect } from "vitest";
import { WORKSPACES, accessibleWorkspaceKeys } from "@/components/dashboard/workspaces";

describe("WORKSPACES order", () => {
  it("lists Player first, then Studio, Merchant, Admin", () => {
    expect(WORKSPACES.map((w) => w.key)).toEqual(["play", "studio", "merchant", "admin"]);
  });
});

describe("accessibleWorkspaceKeys", () => {
  it("gives a plain player only the play workspace", () => {
    expect(accessibleWorkspaceKeys(["player"])).toEqual(["play"]);
  });

  it("gives a creator play + studio", () => {
    expect(accessibleWorkspaceKeys(["creator"]).sort()).toEqual(["play", "studio"]);
  });

  it("gives an admin every workspace", () => {
    expect(accessibleWorkspaceKeys(["admin"]).sort()).toEqual(["admin", "merchant", "play", "studio"]);
  });
});
