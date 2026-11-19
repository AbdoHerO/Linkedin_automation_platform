/**
 * Post Audit criteria and labels. Client-safe (no server imports) so the editor can render audit results;
 * the prompt in `src/prompts/post-audit.ts` re-exports these.
 */
export const AUDIT_CRITERIA = [
  "hook_strength",
  "clarity",
  "readability",
  "relevance",
  "audience_fit",
  "originality",
  "structure",
  "cta",
  "tone",
  "unsubstantiated_claims",
  "spam_characteristics",
  "formatting_quality",
] as const;

export type AuditCriterion = (typeof AUDIT_CRITERIA)[number];

export const AUDIT_LABELS: Record<AuditCriterion, string> = {
  hook_strength: "Hook strength",
  clarity: "Clarity",
  readability: "Readability",
  relevance: "Relevance",
  audience_fit: "Audience fit",
  originality: "Originality",
  structure: "Structure",
  cta: "Call to action",
  tone: "Tone",
  unsubstantiated_claims: "Unsubstantiated claims",
  spam_characteristics: "Spam characteristics",
  formatting_quality: "Formatting quality",
};
