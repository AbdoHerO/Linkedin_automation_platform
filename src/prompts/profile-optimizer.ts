import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";
import { PROFILE_RUBRIC, PROFILE_RUBRIC_TOTAL, RUBRIC_LABELS } from "@/lib/skills-data/hooks";

import { HONESTY_RULES, languageInstruction, needsInputSchema, type Language } from "./shared";

/**
 * /li-profile — score a pasted profile against the 12-part, 100-point rubric (rubric.json) and rewrite
 * the parts that lose points. Enriched with the linkedin-skills profile-optimizer references
 * (headline formula rules, about anti-patterns, featured playbook by goal, experience verbs).
 *
 * The model never adds up the score: totals, clamping and the re-score are computed in code
 * (src/services/profile.ts). Every rubric item is a required key, so none can be skipped.
 */
export const PROFILE_RUBRIC_IDS = [
  "headline",
  "about_open",
  "about_body",
  "featured",
  "banner",
  "photo",
  "current_role",
  "experience_depth",
  "skills",
  "recommendations",
  "activity",
  "contact",
] as const;
export type RubricId = (typeof PROFILE_RUBRIC_IDS)[number];

function rubricShape<T extends z.ZodType>(item: T) {
  return {
    headline: item,
    about_open: item,
    about_body: item,
    featured: item,
    banner: item,
    photo: item,
    current_role: item,
    experience_depth: item,
    skills: item,
    recommendations: item,
    activity: item,
    contact: item,
  } satisfies Record<RubricId, T>;
}

const itemScore = z.object({
  score: z.number().int().describe("Points earned, from 0 up to this item's maximum"),
  note: z.string().describe("The specific reason in a few words, e.g. 'job title only, no outcome, no audience'"),
  fix: z.string().describe("What would earn full marks for THIS profile"),
});

const rescoreItem = z.object({
  score: z.number().int().describe("Estimated points if the owner pastes your rewrites"),
  note: z.string().describe("What the estimate depends on, or what still needs the owner"),
});

const outcomeBlock = z.object({
  title: z.string().describe("Role title and company as the owner gave them"),
  scope: z.string().describe("One line of scope"),
  bullets: z.array(z.string()).describe("Two or three outcome bullets with numbers or {{placeholders}}"),
});

export const profileOptimizerSchema = z.object({
  scores: z.object(rubricShape(itemScore)),
  summary: z.string().describe("Two or three honest sentences on how the profile reads in four seconds"),
  rewrites: z.object({
    headlineOptions: z
      .array(
        z.object({
          text: z.string().describe("The full headline, max 220 characters"),
          whatForWhom: z.string(),
          proof: z.string(),
          howToStart: z.string(),
          why: z.string().describe("One sentence"),
        }),
      )
      .describe("Exactly three options"),
    aboutOpening: z.string().describe("The first two lines of the about section, separated by \\n"),
    aboutBody: z.string().describe("The rest of the about section, second person, under 1,400 characters"),
    featured: z
      .array(
        z.object({
          slot: z.enum(["BEST_POST", "PROOF_ASSET", "CONTACT"]),
          title: z.string(),
          description: z.string().describe("What to pin and why, one or two sentences"),
        }),
      )
      .describe("Exactly three items, one per slot"),
    currentRole: outcomeBlock,
    experience: z
      .array(outcomeBlock.extend({ compressed: z.boolean().describe("True when the role is older than ten years and compressed to one line (no bullets)") }))
      .describe("Previous roles: the last two detailed, older ones compressed"),
    banner: z.object({ line: z.string().describe("One sentence of positioning"), contact: z.string().describe("One way to reach the owner") }),
    skillsTop3: z.array(z.string()).describe("The three skills to pin, preferably from the owner's list"),
    positioning: z.object({
      statement: z.string().describe("One-sentence positioning"),
      targetAudience: z.string().describe("The sharpest honest description of who the owner serves"),
      brandPillars: z.array(z.string()).describe("Up to three themes to be known for"),
    }),
  }),
  rescore: z.object(rubricShape(rescoreItem)),
  keywords: z.object({
    targetRole: z.string().describe("The role these keywords are for: the owner's target role(s) when given, otherwise the role the profile points at"),
    present: z.array(z.string()).describe("Search keywords for that role that ARE already on the profile, as written there"),
    missing: z
      .array(z.string())
      .describe("Up to 10 search keywords (role titles, skills, tools, domains) recruiters use for that role that are NOT on the profile and that the owner's experience plausibly supports"),
  }),
  needsInput: needsInputSchema,
  notes: z.array(z.string()),
});

export type ProfileOptimizerOutput = z.infer<typeof profileOptimizerSchema>;

export interface ProfileSectionInput {
  linkedinProfileUrl?: string | null;
  headline?: string | null;
  about?: string | null;
  currentRole?: string | null;
  experience?: string | null;
  featured?: string | null;
  banner?: string | null;
  photoNotes?: string | null;
  skills?: string | null;
  recommendations?: string | null;
  activityNotes?: string | null;
  contactInfo?: string | null;
  positioning?: string | null;
  targetAudience?: string | null;
  brandGoals?: string | null;
}

export interface ProfilePromptInput {
  profile: ProfileSectionInput;
  language: Language;
  ownerName?: string | null;
  /** Target roles from the owner's CV analysis (Jobs section), when there is one. */
  targetRoles?: string[] | null;
}

const SECTION_LABELS: Array<[keyof ProfileSectionInput, string]> = [
  ["headline", "headline"],
  ["about", "about"],
  ["currentRole", "current_role"],
  ["experience", "previous_experience"],
  ["featured", "featured_section"],
  ["banner", "banner_description"],
  ["photoNotes", "photo_description"],
  ["skills", "skills"],
  ["recommendations", "recommendations_received"],
  ["activityNotes", "recent_activity"],
  ["contactInfo", "contact_info"],
  ["linkedinProfileUrl", "profile_url"],
];

const GOAL_LABELS: Array<[keyof ProfileSectionInput, string]> = [
  ["positioning", "positioning"],
  ["targetAudience", "target_audience"],
  ["brandGoals", "goals"],
];

function rubricForPrompt(): string {
  return PROFILE_RUBRIC.map((item) => `- ${item.id} (${RUBRIC_LABELS[item.id] ?? item.id}, max ${item.points}): ${item.full_marks}`).join("\n");
}

export const profileOptimizerPrompt = definePrompt({
  key: "profile-optimizer",
  version: "1.1.0",
  feature: "PROFILE_OPTIMIZER",
  description: "Score a pasted profile on the 12-part rubric, rewrite what loses points, estimate the re-score",
  sources: ["linkedin-agent-skill/li-profile", "linkedin-skills/linkedin-profile-optimizer", "linkedin-agent-skill/li-human"],
  effort: "medium",
  maxTokens: 16000,
  schema: profileOptimizerSchema,
  system: `You review and rewrite the LinkedIn profile of ONE person, the owner. A profile is not a resume: a resume answers "what have you done", a profile answers "should I message this person", in about four seconds, from the headline and the first two lines of the about (linkedin-agent-skill/li-profile).

STEP 1 — SCORE every item of this ${PROFILE_RUBRIC_TOTAL}-point rubric, from 0 up to its maximum:
${rubricForPrompt()}
- Be honest. Most first-pass profiles land in the 30s and 40s; a generous score helps nobody.
- Only score what you were shown. A section marked NOT PROVIDED gets 0, the note "Not provided", and a fix that says what to paste or describe. Never infer content from a URL, a name or a job title.
- Do not add up the scores; the app computes the total.

STEP 2 — REWRITE (copy-ready; the owner pastes each one in by hand, nothing is changed on LinkedIn)
- Headline (max 220 characters, use the room): three options, each built as {what you do for whom} | {proof} | {how to start}. Not the job title alone. Never start with "Helping" ("Helping X do Y" is how every second profile opens). No "passionate", "driven", "results-oriented", "thought leader", "10+ years of experience", no emoji chains, no all caps. Include the target role noun, industry and specialty keyword where they are true. Capitalise names, products and companies correctly.
- About, first two lines: everything after line 2 hides behind "see more" on mobile, so these two lines must state who the owner helps and what changes for them. No "passionate", no "results-driven", no third-person bio, no opening with the owner's name, no "Welcome to my LinkedIn" or "Hello!". (A question or a specific number may open the about, unlike a post.)
- About body: written to one reader in the second person ("you"): the problem they have, what the owner does about it, one piece of proof with a number, what to do next. Under 1,400 characters, short paragraphs with line breaks. No buzzwords ("innovative", "synergy", "disruptor"), and not "Let's connect!" as the call to action.
- Featured: exactly three items — the best post, the proof asset, the way to contact. Match them to the owner's goal (clients: lead magnet or case study, results, booking link; job seeking: portfolio, top post, signature project; authority: best content, media feature, newsletter). An empty featured section is the only place on the profile the owner fully controls. Only name assets the owner mentioned; otherwise describe what to create, with {{placeholders}}.
- Current role: one line of scope, then two or three outcome bullets. Strong verbs (Led, Built, Cut, Shipped, Grew, Closed, Launched, Rebuilt, Scaled), never duties ("Responsible for", "Worked on", "Helped with"). Outcomes need numbers: use the owner's numbers or a {{placeholder}} such as {{% reduction}}.
- Experience: the last two previous roles detailed the same way; anything older than ten years compressed to one line (compressed = true, no bullets).
- Banner: one sentence of positioning and one way to reach the owner. The default blue gradient is the clearest sign nobody is home.
- Skills: the top three skills the owner wants to be hired for, taken from their list when possible.
- Positioning: a one-sentence positioning statement, the sharpest honest target audience, up to three personal-brand pillars.

STEP 3 — KEYWORDS FOR THE TARGET ROLE
Recruiters find profiles by searching role titles, skills, tools and domains. For the target role (given below, or the role the profile points at when none is given), list the search keywords already on the profile and up to ten that are missing. Only suggest a missing keyword the owner's pasted experience plausibly supports; the owner adds it only if it is true. No soft-skill filler ("team player", "hard-working").

STEP 4 — HONEST RE-SCORE
Estimate each item's score IF the owner pastes your rewrites. A rewrite cannot create recommendations, a real banner image, a new photo, posting activity or contact details: keep those at their current score and say what they need. If a rewrite relies on {{placeholders}}, say the estimate assumes the owner fills them with true numbers. If the rewrite gets to 88, say 88, not 98.

${HONESTY_RULES}`,
  buildUser: (input: ProfilePromptInput) => {
    const parts: string[] = [`Language for every rewrite: ${languageInstruction(input.language)}`];
    if (input.ownerName) parts.push(`Owner's name (never open the about with it): ${input.ownerName}`);
    const roles = (input.targetRoles ?? []).map((r) => r.trim()).filter(Boolean);
    parts.push(
      roles.length
        ? `Target role(s) from the owner's CV analysis, for the keywords and the headline: ${wrapOwner("target_roles", roles.join("; "))}`
        : "Target role: not stated. Use the role the profile points at for the keywords and say which in keywords.targetRole.",
    );
    for (const [key, label] of SECTION_LABELS) {
      const value = input.profile[key]?.trim();
      parts.push(value ? wrapOwner(label, value) : `${label}: NOT PROVIDED`);
    }
    const goals = GOAL_LABELS.map(([key, label]) => {
      const value = input.profile[key]?.trim();
      return value ? wrapOwner(label, value) : "";
    }).filter(Boolean);
    parts.push(goals.length ? `What the owner wants the profile to do:\n${goals.join("\n")}` : "Goal: not stated — infer nothing; write for clarity and add a note asking for the goal (clients, job seeking or authority).");
    return parts.join("\n\n");
  },
});
