import type { z } from "zod";

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; issues: string[] };

/**
 * Second line of defence after structured outputs: re-validate with Zod (refinements such as
 * min/max lengths are not always expressible in JSON Schema) and reject empty/missing output.
 */
export function validateOutput<S extends z.ZodType>(schema: S, value: unknown): ValidationResult<z.infer<S>> {
  if (value === null || value === undefined) return { ok: false, issues: ["empty output"] };
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  return { ok: true, data: parsed.data };
}
