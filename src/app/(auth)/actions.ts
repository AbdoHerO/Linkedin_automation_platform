"use server";

import { AuthError } from "next-auth";
import { z } from "zod";

import { signIn, signOut } from "@/auth";
import { createOwnerAccount } from "@/services/users";
import { AppError, toActionError, type ActionResult } from "@/lib/errors";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
});

function safeNext(next: string | undefined): string {
  // Only allow same-site relative paths (prevents open redirects).
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) return next;
  return "/overview";
}

export async function loginAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toActionError(parsed.error);
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeNext(parsed.data.next),
    });
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof AuthError) {
      const rateLimited = "code" in error && (error as { code?: string }).code === "rate_limited";
      return {
        ok: false,
        error: {
          code: rateLimited ? "RATE_LIMITED" : "UNAUTHORIZED",
          message: rateLimited
            ? "Too many sign-in attempts. Wait 15 minutes and try again."
            : "Invalid email or password.",
        },
      };
    }
    throw error; // NEXT_REDIRECT on success must propagate
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

const setupSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name.").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email."),
    password: z.string(),
    confirm: z.string(),
    setupToken: z.string().optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });

export async function setupOwnerAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = setupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toActionError(parsed.error);
  try {
    await createOwnerAccount(parsed.data);
  } catch (error) {
    if (error instanceof AppError) return toActionError(error);
    throw error;
  }
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/overview?welcome=1",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: { code: "UNAUTHORIZED", message: "Account created. Please sign in." } };
    }
    throw error;
  }
  return { ok: true, data: undefined };
}
