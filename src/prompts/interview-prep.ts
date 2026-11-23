import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapUntrusted } from "@/lib/ai/untrusted";

import { CAREER_FACT_RULES, type CareerDocInput } from "./career-docs";
import { HONESTY_RULES, languageInstruction, needsInputSchema } from "./shared";

/**
 * Jobs → per job: "Prepare interview". Likely questions for this job with suggested answers built from
 * the owner's real stories (story bank) and CV. Missing facts become {{placeholders}}.
 */
export const QUESTION_CATEGORIES = ["MOTIVATION", "BEHAVIORAL", "TECHNICAL", "ROLE", "COMPANY", "SALARY"] as const;

export const interviewPrepSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string(),
        category: z.enum(QUESTION_CATEGORIES),
        why: z.string().describe("One sentence: what the interviewer is checking, tied to the ad"),
        answer: z
          .string()
          .describe("A suggested first-person answer (60-150 words). Behavioral answers follow Situation, Task, Action, Result using a real story; missing facts as {{placeholders}}"),
        basedOn: z.string().nullable().describe("Which CV item or career fact the answer uses, or null when none fits (then the answer is a frame with placeholders)"),
      }),
    )
    .describe("8 to 12 questions, the most likely first"),
  questionsToAsk: z.array(z.string()).describe("3 to 5 specific questions the owner can ask the interviewer about this job"),
  tips: z.array(z.string()).describe("Up to 5 practical tips for this interview, e.g. how to address a gap"),
  needsInput: needsInputSchema,
});

export type InterviewPrepOutput = z.infer<typeof interviewPrepSchema>;

export const interviewPrepPrompt = definePrompt({
  key: "interview-prep",
  version: "1.0.0",
  feature: "INTERVIEW_PREP",
  description: "Likely interview questions for one job, with suggested answers from the owner's real stories",
  sources: ["app/jobs", "linkedin-skills/linkedin-interviewer"],
  effort: "medium",
  maxTokens: 12000,
  schema: interviewPrepSchema,
  system: `You prepare ONE person (the owner, a job seeker) for an interview for one specific job.

QUESTIONS
- 8 to 12 questions this employer is likely to ask for THIS job: motivation, behavioral ("tell me about a time..."), technical / role questions drawn from the ad's requirements, the gaps a recruiter will spot, and salary or availability when relevant.
- Most likely first. No generic filler such as "where do you see yourself in five years" unless it really fits.

ANSWERS
- First person, the way the owner would say it out loud: short sentences, concrete, 60-150 words.
- Use the owner's real stories from the career facts (story bank) and the CV. Name which one in basedOn.
- Behavioral answers follow Situation, Task, Action, Result with the real numbers; when a number is missing, use a {{placeholder}}.
- When no real story fits, write an honest frame with placeholders and set basedOn to null. Never invent an event.
- For a gap (a skill the CV does not show), suggest an honest answer: what is adjacent, what the owner is doing about it.

${CAREER_FACT_RULES}

${HONESTY_RULES}`,
  buildUser: (input: CareerDocInput) => {
    const parts = [
      `Target job: ${input.job.title}${input.job.company ? ` at ${input.job.company}` : ""}${input.job.location ? ` (${input.job.location})` : ""}`,
      `Language for questions, answers and tips: ${languageInstruction(input.language)}`,
    ];
    if (input.match?.gaps.length) parts.push(`Gaps found when matching (prepare honest answers): ${input.match.gaps.join("; ")}`);
    parts.push(`The job ad:\n${wrapUntrusted("job_ad", input.job.description || "(no description provided)")}`);
    return parts.join("\n\n");
  },
});
