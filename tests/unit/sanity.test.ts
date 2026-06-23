import { describe, it, expect } from "vitest";
import { requireEnv } from "@/env";

describe("test harness", () => {
  it("runs and resolves the @/* alias", () => {
    expect(typeof requireEnv).toBe("function");
  });
});
