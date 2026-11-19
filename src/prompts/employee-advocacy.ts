import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { HONESTY_RULES } from "./shared";

/** Employee advocacy PLANNING (linkedin-skills/linkedin-employee-advocacy). Advisory output only. */
export const advocacySchema = z.object({
  summary: z.string(),
  launchPlan: z
    .array(z.object({ days: z.string().describe("e.g. 'Days 1-3'"), focus: z.string(), actions: z.array(z.string()) }))
    .describe("14-day launch plan; empty if the team is already active"),
  operatingModel: z.object({
    voiceCapture: z.string(),
    ideation: z.string(),
    approval: z.string(),
    posting: z.string(),
    measurement: z.string(),
  }),
  cadenceTargets: z.array(z.object({ role: z.string(), postsPerWeek: z.string(), note: z.string() })),
  kpis: z.object({ perPerson: z.array(z.string()), team: z.array(z.string()), business: z.array(z.string()) }),
  governance: z.object({
    tiers: z.array(z.object({ tier: z.string(), covers: z.array(z.string()), reviewer: z.string(), sla: z.string() })),
    reviewersNeverEdit: z.array(z.string()),
    reviewersMustFlag: z.array(z.string()),
  }),
  antiPatterns: z.array(z.string()),
  caveats: z.array(z.string()).describe("Unverified heuristics and assumptions, stated as such"),
});

export interface AdvocacyInput {
  organizationName: string;
  teamSize: number;
  goal: string;
  currentState: string;
  brandConstraints: string;
}

export const advocacyPrompt = definePrompt({
  key: "employee-advocacy",
  version: "1.0.0",
  feature: "EMPLOYEE_ADVOCACY",
  description: "Plan a team LinkedIn advocacy program (14-day launch, operating model, cadence, KPIs, governance)",
  sources: ["linkedin-skills/linkedin-employee-advocacy"],
  effort: "medium",
  maxTokens: 10000,
  schema: advocacySchema,
  system: `You design a team LinkedIn advocacy program (linkedin-employee-advocacy).

PRINCIPLES
1. Scale authentically: people write in their own voice, never copy-pasted corporate posts.
2. Maintain control without blocking: brand-safety review only where risk exists; never review personal voice or style.
3. Remove friction: about 5 minutes per post.
4. Prove ROI: per-person, team and business metrics with attribution.

STRUCTURE
- 14-day launch (if cold-starting): Days 1-3 voice capture; 4-7 first posts (brand-safety review only); 8-10 ideation pipeline (people pick topics, not assigned); 11-14 rhythm lock + KPI dashboard + first weekly review.
- Governance in tiers by risk: personal stories/opinions need no review; posts naming customers, internal numbers, competitors or unannounced news need brand review; regulated topics, forward-looking statements, legal matters need legal/exec review.
- Cadence calibrated per person, never uniform or punishing.
- Anti-patterns: copy-paste corporate posts, ghostwriting that erases voice, mandatory uniform cadence, approval loops over 24h, vanity-only metrics, identical pillars across the team.

HONESTY
- Statistics from the source skill (e.g. engagement multipliers, platform "penalties") are unverified vendor or practitioner claims: if you mention any, put them in caveats as heuristics.
- This app plans the program; it does not publish for other people (multi-account publishing is disabled).

${HONESTY_RULES}`,
  buildUser: (input: AdvocacyInput) =>
    [
      `Organization: ${input.organizationName}`,
      `Team size: ${input.teamSize}`,
      wrapOwner("goal", input.goal),
      wrapOwner("current_state", input.currentState),
      wrapOwner("brand_constraints", input.brandConstraints || "(none given)"),
    ].join("\n\n"),
});
