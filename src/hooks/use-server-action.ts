"use client";

import { useCallback, useTransition } from "react";
import { toast } from "sonner";

import type { ActionResult } from "@/lib/errors";

interface Options<T> {
  success?: string | ((data: T) => string | null) | null;
  onSuccess?: (data: T) => void;
  onError?: (message: string) => void;
}

/**
 * Calls a Server Action returning ActionResult, tracks pending state and shows toasts.
 * Usage: const { run, pending } = useServerAction(myAction, { success: "Saved" });
 */
export function useServerAction<A extends unknown[], T>(action: (...args: A) => Promise<ActionResult<T>>, opts: Options<T> = {}) {
  const [pending, startTransition] = useTransition();
  const { success, onSuccess, onError } = opts;

  const run = useCallback(
    (...args: A) =>
      new Promise<ActionResult<T>>((resolve) => {
        startTransition(async () => {
          let res: ActionResult<T>;
          try {
            res = await action(...args);
          } catch {
            res = { ok: false, error: { code: "INTERNAL", message: "Network or server error. Please try again." } };
          }
          if (res.ok) {
            const message = typeof success === "function" ? success(res.data) : (success ?? res.message ?? null);
            if (message) toast.success(message);
            onSuccess?.(res.data);
          } else {
            toast.error(res.error.message);
            onError?.(res.error.message);
          }
          resolve(res);
        });
      }),
    [action, success, onSuccess, onError],
  );

  return { run, pending };
}
