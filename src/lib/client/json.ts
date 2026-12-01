import { z } from "zod";

const FailureSchema = z.object({ error: z.object({ message: z.string().min(1).max(500) }) });

export function retryAfterMessage(value: string | null, now = Date.now()): string {
  if (!value) return "";
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) && seconds > 0
    ? ` Vui lòng chờ ${Math.ceil(seconds)} giây rồi thử lại.`
    : "";
}

/** Validate JSON before rendering; never display raw HTML, JSON or network exceptions. */
export async function readClientJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const raw: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = FailureSchema.safeParse(raw);
    const message = failure.success
      ? failure.data.error.message
      : "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
    throw new Error(message + (response.status === 429 ? retryAfterMessage(response.headers.get("Retry-After")) : ""));
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error("Phản hồi không hợp lệ. Vui lòng thử lại.");
  return parsed.data;
}

export async function fetchClient(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new Error("Không thể kết nối máy chủ. Vui lòng thử lại.");
  }
}
