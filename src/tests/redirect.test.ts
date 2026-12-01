import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "@/lib/auth/redirect";

describe("sanitizeRedirectPath (S2)", () => {
  it.each([
    ["https://evil.example", "/analyst"],
    ["//evil.example", "/analyst"],
    ["/\\evil.example", "/analyst"],
    ["javascript:alert(1)", "/analyst"],
    ["/analyst/../admin", "/analyst"],
    ["%2F%2Fevil.example", "/analyst"],
    ["/analyst%0d%0aSet-Cookie:x", "/analyst"],
    ["", "/analyst"],
    [null, "/analyst"],
    [undefined, "/analyst"],
    ["/analyst/" + "a".repeat(300), "/analyst"],
    ["/analyst", "/analyst"],
    ["/analyst/cases/abc?tab=links", "/analyst/cases/abc?tab=links"],
  ])("sanitizeRedirectPath(%j) -> %j", (input, expected) => {
    expect(sanitizeRedirectPath(input)).toBe(expected);
  });
});
