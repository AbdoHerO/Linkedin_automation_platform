import { __setLinkedInFetchForTests } from "@/lib/linkedin/http";

export interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

type Responder = (call: RecordedCall) => { status: number; body?: unknown; headers?: Record<string, string> } | Promise<{ status: number; body?: unknown; headers?: Record<string, string> }>;

/**
 * Fake LinkedIn: records every request and answers from the responder.
 * Automated tests NEVER reach the real LinkedIn API.
 */
export function mockLinkedIn(responder: Responder) {
  const calls: RecordedCall[] = [];
  __setLinkedInFetchForTests(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (headers[k.toLowerCase()] = v));
    let body: unknown = init?.body ?? null;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        // form-encoded or raw
      }
    }
    const call = { url, method: (init?.method ?? "GET").toUpperCase(), headers, body };
    calls.push(call);
    const res = await responder(call);
    return new Response(res.body === undefined ? null : typeof res.body === "string" ? res.body : JSON.stringify(res.body), {
      status: res.status,
      headers: { "content-type": "application/json", ...(res.headers ?? {}) },
    });
  });
  return {
    calls,
    restore: () => __setLinkedInFetchForTests(null),
  };
}
