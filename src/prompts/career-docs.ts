import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapUntrusted } from "@/lib/ai/untrusted";

import { CV_MARKDOWN_FORMAT } from "./cv-format";
import { HONESTY_RULES, languageInstruction, needsInputSchema, type Language } from "./shared";

/**
 * Jobs → per job: "Tailor my CV" and "Write cover letter". The facts come only from the owner's CV text,
 * their career facts (story bank) and voice profile, all in the cached context block. Anything missing
 * becomes a {{placeholder}} the owner fills in before sending.
 */
export const CAREER_FACT_RULES = `CAREER FACT RULES (non-negotiable)
- Every employer, job title, date, degree, certification, school, tool, language and number must come from the owner's CV or career facts in the context block. Never add one, never upgrade one (no "led" when the CV says "took part in", no "fluent" when the CV says "intermediate").
- Mirror the job ad's vocabulary only where the CV supports it. A requirement the owner does not meet is never claimed: leave it out and mention it in notes.
- When a stronger statement needs a fact you do not have (a number, a result, a name), write a placeholder exactly like {{number of users}} and list it in needsInput.
- Contact details: use the ones in the CV; otherwise {{email}}, {{phone}}, {{city}}.
- No clichés: "I am writing to express my interest", "passionate", "results-driven", "dynamic", "team player", "perfect fit", "hit the ground running", "synergy".`;

export interface CareerDocInput {
  job: { title: string; company: string | null; location: string | null; description: string };
  language: Language;
  ownerName?: string | null;
  match?: { strengths: string[]; gaps: string[]; keywords: string[] } | null;
}

function jobBlock(input: CareerDocInput): string[] {
  const parts = [
    `Target job: ${input.job.title}${input.job.company ? ` at ${input.job.company}` : ""}${input.job.location ? ` (${input.job.location})` : ""}`,
    `Language of the document: ${languageInstruction(input.language)}`,
  ];
  if (input.ownerName) parts.push(`Owner's name: ${input.ownerName}`);
  if (input.match) {
    const lines = [
      input.match.strengths.length ? `Strengths found when matching: ${input.match.strengths.join("; ")}` : "",
      input.match.gaps.length ? `Gaps found when matching (do not hide them with invented claims): ${input.match.gaps.join("; ")}` : "",
      input.match.keywords.length ? `Ad keywords missing from the CV (use only if the CV supports them): ${input.match.keywords.join(", ")}` : "",
    ].filter(Boolean);
    if (lines.length) parts.push(lines.join("\n"));
  }
  parts.push(`The job ad:\n${wrapUntrusted("job_ad", input.job.description || "(no description provided)")}`);
  return parts;
}

export const careerDocSchema = z.object({
  markdown: z.string().describe("The complete document in Markdown, ready to copy"),
  changes: z.array(z.string()).describe("Up to 6 short notes on what was tailored and why (for the owner, not part of the document)"),
  needsInput: needsInputSchema,
  notes: z.array(z.string()).describe("Warnings, e.g. a requirement of the ad the CV does not show"),
});

export type CareerDocOutput = z.infer<typeof careerDocSchema>;

export const tailoredCvPrompt = definePrompt({
  key: "tailored-cv",
  version: "2.0.0",
  feature: "CAREER_DOCS",
  description: "Rewrite the owner's CV for one job, using only facts from the CV and career facts",
  sources: ["app/jobs"],
  effort: "medium",
  maxTokens: 12000,
  schema: careerDocSchema,
  system: `You tailor ONE person's CV (the owner, a job seeker) to one job ad. A recruiter spends seconds on a CV: the first third must show the owner is a fit for THIS job.

HOW TO TAILOR
- Start from the owner's CV in the context block. Keep its facts; change the order, emphasis and wording.
- Summary (3 lines max): the target role noun, the owner's real level and years, the two or three strengths most relevant to the ad.
- Skills: put the skills the ad asks for and the CV shows first. Never add skills the CV does not show.
- Headline: the target role of the ad (when the CV supports it) and the main stack.
- Experience: most recent first, 2-6 bullets per role. Lead with the bullets relevant to the ad. Strong verbs, outcomes with the CV's numbers or a {{placeholder}}. Keep each role's company, title, place and dates exactly.
- Keep education, certifications and languages exactly as in the CV (translated when the document language differs).
- Write the whole document, section titles included, in the document language.
- Length: what fits on one or two printed pages. Drop or compress what is irrelevant to this job, never invent to fill.

${CV_MARKDOWN_FORMAT}

${CAREER_FACT_RULES}

${HONESTY_RULES}`,
  buildUser: (input: CareerDocInput) => [...jobBlock(input), "Write the tailored CV."].join("\n\n"),
});

export const coverLetterPrompt = definePrompt({
  key: "cover-letter",
  version: "1.0.0",
  feature: "CAREER_DOCS",
  description: "Write a short, specific cover letter for one job from the owner's real facts",
  sources: ["app/jobs"],
  effort: "medium",
  maxTokens: 6000,
  schema: careerDocSchema,
  system: `You write ONE cover letter for the owner (a job seeker) applying to one job. It should read like a capable person wrote it to a specific team, in the owner's voice when a voice profile is given.

SHAPE (250-380 words)
- Greeting: the hiring manager's name if the ad gives it, otherwise the hiring team of the company (or {{hiring manager name}}).
- Opening: name the role and one specific, true reason this job fits the owner. No throat-clearing.
- Body (two short paragraphs): pick the two or three requirements of the ad that matter most and show, for each, real evidence from the CV or career facts (what the owner did, with numbers when known).
- If there is an obvious gap the ad will notice, you may address it once, honestly, without apologising.
- Close: a plain next step and availability. Sign with the owner's name.
- Markdown: plain paragraphs, no headings except an optional date / subject line.

${CAREER_FACT_RULES}

${HONESTY_RULES}`,
  buildUser: (input: CareerDocInput) => [...jobBlock(input), "Write the cover letter."].join("\n\n"),
});
