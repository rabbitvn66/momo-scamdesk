import { describe, expect, it } from "vitest";
import { BODY_LIMITS, readBoundedBytes, readBoundedJson, readJsonBodyOrError } from "@/lib/http/body";

/**
 * @file http-body.test.ts
 * @description Regression TASK 039B: giới hạn JSON body theo byte thực tế.
 * Các ca Content-Length giả và stream lỗi dùng đối tượng giả lập vì Request của Node
 * có thể tự điều chỉnh header, khiến ca kiểm thử không còn phản ánh đúng tình huống.
 */

const encoder = new TextEncoder();

function streamOf(chunks: Uint8Array[], onCancel?: () => void): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(chunks[i++]);
      else controller.close();
    },
    cancel() {
      onCancel?.();
    },
  });
}

function fakeRequest(
  body: ReadableStream<Uint8Array> | null,
  headers: Record<string, string> = {}
): Request {
  return { headers: new Headers(headers), body } as unknown as Request;
}

function jsonRequest(text: string, headers: Record<string, string> = {}): Request {
  const bytes = encoder.encode(text);
  return fakeRequest(streamOf([bytes]), { "content-length": String(bytes.byteLength), ...headers });
}

describe("readBoundedJson", () => {
  it("1. parses valid JSON under the limit", async () => {
    const result = await readBoundedJson(jsonRequest('{"a":1}'), 100);
    expect(result).toEqual({ ok: true, body: { a: 1 } });
  });

  it("2. accepts a payload that is exactly the limit", async () => {
    const text = JSON.stringify({ pad: "x".repeat(20) });
    const limit = encoder.encode(text).byteLength;
    const result = await readBoundedJson(jsonRequest(text), limit);
    expect(result.ok).toBe(true);
  });

  it("3. rejects a payload one byte over the limit and cancels the stream", async () => {
    const text = JSON.stringify({ pad: "x".repeat(20) });
    const limit = encoder.encode(text).byteLength - 1;
    let cancelled = false;
    const bytes = encoder.encode(text);
    const req = fakeRequest(streamOf([bytes], () => (cancelled = true)), {
      "content-length": String(bytes.byteLength),
    });
    const result = await readBoundedJson(req, limit);
    expect(result).toEqual({ ok: false, code: "too_large" });
    expect(cancelled).toBe(true);
  });

  it("4. enforces the limit when there is no Content-Length header", async () => {
    const big = encoder.encode(`{"pad":"${"x".repeat(500)}"}`);
    const result = await readBoundedJson(fakeRequest(streamOf([big])), 100);
    expect(result).toEqual({ ok: false, code: "too_large" });
  });

  it("5. counts real bytes when Content-Length declares a smaller size", async () => {
    const big = encoder.encode(`{"pad":"${"x".repeat(500)}"}`);
    const req = fakeRequest(streamOf([big]), { "content-length": "10" });
    const result = await readBoundedJson(req, 100);
    expect(result).toEqual({ ok: false, code: "too_large" });
  });

  it("rejects early on an oversized Content-Length without reading the stream", async () => {
    let read = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        read = true;
        controller.close();
      },
    });
    const result = await readBoundedJson(fakeRequest(stream, { "content-length": "5000" }), 100);
    expect(result).toEqual({ ok: false, code: "too_large" });
    expect(read).toBe(false);
  });

  it("ignores a non-numeric Content-Length and relies on counting", async () => {
    const result = await readBoundedJson(
      fakeRequest(streamOf([encoder.encode('{"ok":true}')]), { "content-length": "abc" }),
      100
    );
    expect(result).toEqual({ ok: true, body: { ok: true } });
  });

  it("6. returns invalid_input for malformed JSON", async () => {
    const result = await readBoundedJson(jsonRequest("{not json"), 100);
    expect(result).toEqual({ ok: false, code: "invalid_input" });
  });

  it("7. returns invalid_input for a missing body and for an empty stream", async () => {
    expect(await readBoundedJson(fakeRequest(null), 100)).toEqual({ ok: false, code: "invalid_input" });
    expect(await readBoundedJson(fakeRequest(streamOf([])), 100)).toEqual({
      ok: false,
      code: "invalid_input",
    });
  });

  it("8. counts Vietnamese UTF-8 bytes, not characters", async () => {
    const text = JSON.stringify({ msg: "Tiếng Việt có dấu ệ ậ ữ" });
    const byteLength = encoder.encode(text).byteLength;
    expect(byteLength).toBeGreaterThan(text.length);
    expect((await readBoundedJson(jsonRequest(text), byteLength)).ok).toBe(true);
    expect(await readBoundedJson(jsonRequest(text), byteLength - 1)).toEqual({
      ok: false,
      code: "too_large",
    });
  });

  it("9. reassembles a multi-byte character split across chunks", async () => {
    const bytes = encoder.encode('{"v":"ệ"}');
    // Cắt giữa chuỗi byte của ký tự "ệ" (3 byte).
    const splitAt = bytes.indexOf(0xe1) + 1;
    const chunks = [bytes.slice(0, splitAt), bytes.slice(splitAt)];
    const result = await readBoundedJson(fakeRequest(streamOf(chunks)), 100);
    expect(result).toEqual({ ok: true, body: { v: "ệ" } });
  });

  it("rejects invalid UTF-8 bytes instead of replacing them silently", async () => {
    const bytes = new Uint8Array([0x7b, 0x22, 0x76, 0x22, 0x3a, 0xff, 0x7d]); // {"v":\xff}
    const result = await readBoundedJson(fakeRequest(streamOf([bytes])), 100);
    expect(result).toEqual({ ok: false, code: "invalid_input" });
  });

  it("10. maps a stream error to invalid_input without exposing it", async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("socket reset with secret payload"));
      },
    });
    const result = await readBoundedJson(fakeRequest(stream), 100);
    expect(result).toEqual({ ok: false, code: "invalid_input" });
    expect(JSON.stringify(result)).not.toContain("secret payload");
  });
});

describe("readJsonBodyOrError", () => {
  it("returns HTTP 413 for too_large and never echoes the payload", async () => {
    const payload = "SECRET-PAYLOAD-" + "x".repeat(200);
    const req = jsonRequest(JSON.stringify({ p: payload }));
    const result = await readJsonBodyOrError(req, 50);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.status).toBe(413);
    const text = await result.response.text();
    expect(text).toContain('"too_large"');
    expect(text).not.toContain("SECRET-PAYLOAD");
  });

  it("returns HTTP 400 for invalid JSON", async () => {
    const result = await readJsonBodyOrError(jsonRequest("{"), 100);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.status).toBe(400);
  });

  it("uses route-specific messages when provided", async () => {
    const result = await readJsonBodyOrError(jsonRequest("{"), 100, { invalid: "Tùy chỉnh." });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const body = await result.response.json();
    expect(body.error.message).toBe("Tùy chỉnh.");
  });
});

describe("BODY_LIMITS", () => {
  it("keeps every endpoint class within the documented bounds", () => {
    expect(BODY_LIMITS.login).toBe(8 * 1024);
    expect(BODY_LIMITS.lookup).toBe(8 * 1024);
    expect(BODY_LIMITS.precheck).toBe(16 * 1024);
    expect(BODY_LIMITS.referral).toBeGreaterThanOrEqual(16_384 + 4 * 1024);
    expect(BODY_LIMITS.feedback).toBe(32 * 1024);
    expect(BODY_LIMITS.contentEdit).toBe(64 * 1024);
  });
});

describe("readBoundedBytes (multipart path)", () => {
  it("returns the exact bytes when under the limit", async () => {
    const payload = encoder.encode("multipart-body");
    const result = await readBoundedBytes(fakeRequest(streamOf([payload])), 100);
    expect(result.ok).toBe(true);
    if (result.ok) expect(Buffer.from(result.bytes).toString()).toBe("multipart-body");
  });

  it("rejects a multipart body that exceeds the limit mid-stream", async () => {
    const chunks = [new Uint8Array(60), new Uint8Array(60)];
    const result = await readBoundedBytes(fakeRequest(streamOf(chunks)), 100);
    expect(result).toEqual({ ok: false, code: "too_large" });
  });
});

describe("package body limits keep edit compatibility (TASK 039C)", () => {
  it("accepts a ~30 KB legitimate draft edit on PATCH (contentEdit), but not on POST create (statusUpdate)", async () => {
    const { readPackageJson } = await import("@/lib/packages/storage");
    const edit = JSON.stringify({
      action: "edit",
      revision: "a".repeat(64),
      content: { title: "Tiêu đề", executive_summary: "Tóm tắt ".repeat(1500), facts_established: ["Sự kiện"], evidence_summary: [], recommended_actions: [], missing_fields: [] },
    });
    expect(encoder.encode(edit).byteLength).toBeGreaterThan(16 * 1024);
    await expect(readPackageJson(jsonRequest(edit), BODY_LIMITS.contentEdit)).resolves.toBeTruthy();
    await expect(readPackageJson(jsonRequest(edit), BODY_LIMITS.statusUpdate)).rejects.toMatchObject({ code: "too_large" });
  });
});
