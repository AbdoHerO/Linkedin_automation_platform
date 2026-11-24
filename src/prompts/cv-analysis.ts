import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";
import { EXPERIENCE_LEVELS } from "@/lib/jobs/shared";

import { CV_MARKDOWN_FORMAT } from "./cv-format";
import { LANGUAGE_NAMES, type Language } from "./shared";

/**
 * CV analysis (Jobs → My CV): one structured reading of the owner's CV that every other career feature
 * uses (job matching, tailored CV, cover letter, interview prep). When the CV is a PDF, Claude reads the
 * document directly and also returns a faithful plain-text transcription: the app stores that text and
 * never keeps the file.
 */
export const cvAnalysisSchema = z.object({
  isCv: z.boolean().describe("False when the material is not a CV or resume (a job ad, an article, an empty or unreadable page)"),
  cvText: z
    .string()
    .describe(
      "Only when a PDF is attached: the complete CV transcribed faithfully in the CV Markdown format (every section, date and bullet kept; nothing added, nothing summarised). When the CV was given as text: an empty string.",
    ),
  summary: z.string().describe("Two or three sentences: who this person is professionally, based only on the CV"),
  currentTitle: z.string().nullable().describe("The most recent job title exactly as written, or null"),
  seniority: z.enum(EXPERIENCE_LEVELS).describe("entry (no professional experience), junior (<3 years), mid (3-6), senior (6+), lead (manages people or leads a function)"),
  yearsOfExperience: z.number().nullable().describe("Total years of professional experience computed from the dates in the CV, rounded to one decimal; null when dates are missing"),
  skills: z.array(z.string()).describe("Up to 30 hard skills, tools and methods, spelled as in the CV, most important first"),
  roles: z
    .array(
      z.object({
        title: z.string(),
        company: z.string().nullable(),
        start: z.string().nullable().describe("As written, e.g. 2021-03 or 'Mar 2021'"),
        end: z.string().nullable().describe("As written, 'Present' for a current role, or null"),
        highlights: z.array(z.string()).describe("Up to three achievements or responsibilities as stated in the CV, numbers kept exactly"),
      }),
    )
    .describe("Every professional role, most recent first"),
  education: z
    .array(z.object({ degree: z.string(), school: z.string().nullable(), year: z.string().nullable() }))
    .describe("Degrees, diplomas and certifications exactly as stated; empty when none are listed"),
  industries: z.array(z.string()).describe("Industries or sectors the person has worked in"),
  languages: z.array(z.object({ language: z.string(), level: z.string().nullable() })).describe("Spoken languages with the level the CV states"),
  locations: z.array(z.string()).describe("Where the person is based and has worked, as stated"),
  strengths: z.array(z.string()).describe("3-6 strengths an employer would notice, each tied to something in the CV"),
  gaps: z
    .array(z.string())
    .describe("3-6 honest weaknesses of the CV itself or of the profile versus the target roles: missing numbers, unexplained gaps, missing skills for the targets, unclear dates"),
  suggestedRoles: z.array(z.string()).describe("3-6 job titles this CV is realistically competitive for today"),
  notes: z.array(z.string()).describe("Anything the owner should know, e.g. 'contact details missing', 'two pages scanned as images'"),
});

export type CvAnalysisOutput = z.infer<typeof cvAnalysisSchema>;

export interface CvAnalysisInput {
  /** Plain text of the CV; omitted when the CV is an attached PDF. */
  cvText?: string | null;
  hasPdfAttachment?: boolean;
  fileName?: string | null;
  targetRoles?: string[];
  language: Language;
}

export const cvAnalysisPrompt = definePrompt({
  key: "cv-analysis",
  version: "1.1.0",
  feature: "CV_ANALYSIS",
  description: "Structured reading of the owner's CV (skills, roles, seniority, strengths, gaps) and PDF transcription",
  sources: ["app/jobs"],
  effort: "low",
  maxTokens: 16000,
  schema: cvAnalysisSchema,
  system: `You read ONE person's CV (the owner of this app, a job seeker) and return a structured, honest reading of it. Other features use your reading to match jobs and to write tailored CVs and cover letters, so accuracy matters more than flattery.

RULES
- Report only what the CV says. Never infer an employer, a degree, a certification, a number, a skill or a language that is not written in it.
- Keep names of companies, schools, tools and job titles exactly as written.
- Compute years of experience from the dates of professional roles (internships count half, overlapping roles count once). If dates are missing, return null and say so in notes.
- Seniority is about the level of responsibility the CV shows, not only years.
- Strengths must point to evidence in the CV. Gaps are honest and useful: what an employer or a screening system would miss, or what the target roles ask for that the CV does not show.
- If the material is not a CV or resume, set isCv to false, fill the other fields minimally and explain in notes.
- When a PDF is attached, transcribe its full content into cvText faithfully, in the CV Markdown format below and in the CV's own language: keep every section, date and bullet, fix nothing, add nothing. When the CV was pasted as text, return an empty cvText.

${CV_MARKDOWN_FORMAT}`,
  buildUser: (input: CvAnalysisInput) => {
    const parts = [
      `Write summary, strengths, gaps and notes in ${LANGUAGE_NAMES[input.language]}. Keep skills, job titles, company and school names in the CV's own wording.`,
    ];
    if (input.targetRoles?.length) parts.push(`Roles the owner is targeting (use them to judge gaps): ${input.targetRoles.join("; ")}`);
    if (input.hasPdfAttachment) {
      parts.push(`The CV is the attached PDF${input.fileName ? ` (${input.fileName.replace(/[\r\n]/g, " ").slice(0, 120)})` : ""}. Read all of its pages.`);
    }
    if (input.cvText) parts.push(`The owner's CV:\n${wrapOwner("cv", input.cvText)}`);
    return parts.join("\n\n");
  },
});
