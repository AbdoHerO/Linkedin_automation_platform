import { getApiVersion } from "./config";
import { LinkedInApiError, classifyLinkedInError } from "./errors";

export interface LinkedInResponse<T = unknown> {
  status: number;
  headers: Headers;
  data: T | null;
}

export interface LinkedInRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  url: string;
  token: string;
  body?: unknown;
  /** Adds Linkedin-Version (REST /rest/* endpoints). */
  versioned?: boolean;
  /** Adds X-Restli-Protocol-Version: 2.0.0. */
  restli?: boolean;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Write calls: a timeout/5xx means the outcome is unknown. */
  isWrite?: boolean;
}

type FetchLike = typeof fetch;
let fetchImpl: FetchLike = (...args) => fetch(...args);

/** Test hook — unit tests replace fetch; no automated test ever reaches LinkedIn. */
export function __setLinkedInFetchForTests(fn: FetchLike | null) {
  fetchImpl = fn ?? ((...args) => fetch(...args));
}

export function getFetch(): FetchLike {
  return fetchImpl;
}

export async function linkedinRequest<T = unknown>(req: LinkedInRequest): Promise<LinkedInResponse<T>> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${req.token}`,
    Accept: "application/json",
    ...(req.versioned ? { "Linkedin-Version": getApiVersion() } : {}),
    ...(req.restli ? { "X-Restli-Protocol-Version": "2.0.0" } : {}),
    ...(req.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...req.headers,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 30_000);
  let response: Response;
  try {
    response = await fetchImpl(req.url, {
      method: req.method,
      headers,
      body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    throw new LinkedInApiError(
      "NETWORK",
      req.isWrite ? "The request to LinkedIn timed out or failed; it may or may not have been applied." : "Could not reach LinkedIn.",
      null,
      null,
      !req.isWrite,
      Boolean(req.isWrite),
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data: T | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    throw classifyLinkedInError(response.status, data, Boolean(req.isWrite));
  }
  return { status: response.status, headers: response.headers, data };
}
