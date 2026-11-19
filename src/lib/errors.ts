import { ZodError } from "zod";

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "CONFIG_MISSING"
  | "PERMISSION_RESTRICTED"
  | "PROVIDER_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_OUTPUT"
  | "AI_REFUSAL"
  | "APPROVAL_REQUIRED"
  | "POLICY_BLOCKED"
  | "UNSUPPORTED"
  | "INTERNAL";

/** An error whose `message` is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Resource") => new AppError("NOT_FOUND", `${what} not found.`);

export type FieldErrors = Record<string, string[]>;

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: { code: ErrorCode; message: string; fieldErrors?: FieldErrors } };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function toActionError(error: unknown): ActionResult<never> {
  if (error instanceof AppError) {
    return { ok: false, error: { code: error.code, message: error.message } };
  }
  if (error instanceof Error && error.name === "InputTooLargeError") {
    return { ok: false, error: { code: "VALIDATION", message: error.message } };
  }
  if (error instanceof Error && error.name === "EncryptionError") {
    return { ok: false, error: { code: "CONFIG_MISSING", message: "Encryption is not configured correctly (APP_ENCRYPTION_KEY)." } };
  }
  if (error instanceof ZodError) {
    const fieldErrors: FieldErrors = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return {
      ok: false,
      error: { code: "VALIDATION", message: "Please fix the highlighted fields.", fieldErrors },
    };
  }
  // Never leak internal error details to the client.
  return { ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
}

/** Re-throw Next.js control-flow errors (redirect/notFound) so they are not swallowed. */
export function isNextControlFlowError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest === "NEXT_NOT_FOUND");
}
