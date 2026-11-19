export type LinkedInErrorKind =
  | "UNAUTHORIZED" // token invalid/expired/revoked -> reauthorize
  | "PERMISSION_DENIED" // scope/product does not allow this call
  | "VERSION_INVALID" // Linkedin-Version missing/sunset
  | "DUPLICATE" // 422 duplicate content
  | "RATE_LIMITED" // 429
  | "VALIDATION" // other 4xx
  | "SERVER" // 5xx
  | "NETWORK" // request failed / timed out
  | "UNEXPECTED";

/**
 * Error from a LinkedIn API call. `message` is safe to show (never contains tokens).
 * `ambiguous` = the write may or may not have happened (timeout / 5xx after sending) — the
 * publishing engine then refuses blind retries until the owner verifies on LinkedIn.
 */
export class LinkedInApiError extends Error {
  constructor(
    public readonly kind: LinkedInErrorKind,
    message: string,
    public readonly status: number | null,
    public readonly serviceCode: string | null = null,
    public readonly retryable = false,
    public readonly ambiguous = false,
    public readonly body: unknown = null,
  ) {
    super(message);
    this.name = "LinkedInApiError";
  }
}

export function classifyLinkedInError(status: number, body: unknown, isWrite: boolean): LinkedInApiError {
  const b = (body ?? {}) as { message?: string; code?: string; serviceErrorCode?: number | string; error?: string; error_description?: string };
  const code = (b.code ?? (b.serviceErrorCode !== undefined ? String(b.serviceErrorCode) : null) ?? b.error ?? null) as string | null;
  const detail = (b.message ?? b.error_description ?? "").toString().slice(0, 300);

  if (status === 401) {
    return new LinkedInApiError("UNAUTHORIZED", "LinkedIn rejected the access token (expired or revoked). Reconnect your LinkedIn account.", status, code, false, false, body);
  }
  if (status === 403) {
    return new LinkedInApiError(
      "PERMISSION_DENIED",
      `LinkedIn denied this request for the current app permissions${detail ? `: ${detail}` : ""}.`,
      status,
      code,
      false,
      false,
      body,
    );
  }
  if (status === 426 || code === "NONEXISTENT_VERSION" || code === "VERSION_MISSING") {
    return new LinkedInApiError("VERSION_INVALID", "The configured Linkedin-Version is not active. Update LINKEDIN_API_VERSION.", status, code, false, false, body);
  }
  if (status === 422 && /duplicate/i.test(`${code ?? ""} ${detail}`)) {
    return new LinkedInApiError("DUPLICATE", "LinkedIn rejected this as duplicate content (identical post recently). Wait or change the text.", status, code, false, false, body);
  }
  if (status === 429) {
    return new LinkedInApiError("RATE_LIMITED", "LinkedIn rate limit reached. Try again later (limits reset at midnight UTC).", status, code, true, false, body);
  }
  if (status >= 500) {
    return new LinkedInApiError(
      "SERVER",
      "LinkedIn returned a server error.",
      status,
      code,
      !isWrite,
      isWrite,
      body,
    );
  }
  return new LinkedInApiError("VALIDATION", `LinkedIn rejected the request (${status})${detail ? `: ${detail}` : ""}.`, status, code, false, false, body);
}
