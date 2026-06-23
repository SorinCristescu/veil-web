import { describe, it, expect } from "vitest";
import { parseAnswerSpec } from "@/server/authoring/answer-spec";

describe("parseAnswerSpec", () => {
  it("accepts a valid text spec", () => {
    expect(parseAnswerSpec({ type: "text", answer: "fountain" })).toEqual({ type: "text", answer: "fountain" });
  });
  it("accepts location_only and photo", () => {
    expect(parseAnswerSpec({ type: "location_only" }).type).toBe("location_only");
    expect(parseAnswerSpec({ type: "photo" }).type).toBe("photo");
  });
  it("rejects multiple_choice with correctIndex out of range", () => {
    expect(() => parseAnswerSpec({ type: "multiple_choice", options: ["a", "b"], correctIndex: 5 })).toThrow();
  });
  it("rejects multiple_choice with fewer than 2 options", () => {
    expect(() => parseAnswerSpec({ type: "multiple_choice", options: ["a"], correctIndex: 0 })).toThrow();
  });
  it("rejects an unknown type", () => {
    expect(() => parseAnswerSpec({ type: "riddle" })).toThrow();
  });
  it("rejects a text spec missing the answer", () => {
    expect(() => parseAnswerSpec({ type: "text" })).toThrow();
  });
});
