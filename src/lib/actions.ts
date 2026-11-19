import "server-only";

import { refresh } from "next/cache";
import { ZodError } from "zod";

import { requireUserForAction, type CurrentUser } from "@/lib/auth/session";
import { AppError, isNextControlFlowError, toActionError, type ActionResult } from "@/lib/errors";
import { logger } from "@/lib/logger";

/**
 * Standard Server Action wrapper:
 * - re-verifies the session (never trust the client),
 * - converts AppError/ZodError into a safe ActionResult,
 * - logs unexpected errors without sensitive data,
 * - refreshes the current route so Server Components re-render with fresh data.
 */
export async function runAction<T>(
  fn: (user: CurrentUser) => Promise<T>,
  opts: { refresh?: boolean; message?: string } = {},
): Promise<ActionResult<T>> {
  try {
    const user = await requireUserForAction();
    const data = await fn(user);
    if (opts.refresh !== false) refresh();
    return { ok: true, data, message: opts.message };
  } catch (error) {
    if (isNextControlFlowError(error)) throw error;
    if (!(error instanceof AppError) && !(error instanceof ZodError) && (error as Error)?.name !== "InputTooLargeError") {
      logger.error("action.unexpected_error", { error });
    }
    return toActionError(error);
  }
}
