import hooksData from "@/lib/skills-data/linkedin-agent-skill/hooks.json";
import rubricData from "@/lib/skills-data/linkedin-agent-skill/rubric.json";

/** The 21 hook formulas from linkedin-agent-skill (li-post/hooks.json, MIT). */
export interface HookFormula {
  id: number;
  name: string;
  template: string;
  example: string;
  best_for: string;
  trap: string;
}

export const HOOK_RULES: string[] = (hooksData as { rules: string[] }).rules;
export const HOOK_FORMULAS: HookFormula[] = (hooksData as { hooks: HookFormula[] }).hooks;

export function hookById(id: number | null | undefined): HookFormula | undefined {
  return HOOK_FORMULAS.find((h) => h.id === id);
}

export function hookLabel(id: number | null | undefined): string {
  const h = hookById(id);
  return h ? `#${h.id} ${h.name}` : "—";
}

/** The 12-part, 100-point profile rubric from linkedin-agent-skill (li-profile/rubric.json, MIT). */
export interface RubricItem {
  id: string;
  points: number;
  full_marks: string;
}
export const PROFILE_RUBRIC: RubricItem[] = (rubricData as { items: RubricItem[] }).items;
export const PROFILE_RUBRIC_TOTAL = (rubricData as { total: number }).total;

export const RUBRIC_LABELS: Record<string, string> = {
  headline: "Headline",
  about_open: "About — first two lines",
  about_body: "About — body",
  featured: "Featured",
  banner: "Banner",
  photo: "Photo",
  current_role: "Current role",
  experience_depth: "Experience depth",
  skills: "Skills",
  recommendations: "Recommendations",
  activity: "Activity",
  contact: "Contact",
};

export function hookFormulasForPrompt(): string {
  const lines = HOOK_FORMULAS.map(
    (h) =>
      `#${h.id} ${h.name}\n  template: ${h.template}\n  example: ${h.example}\n  best for: ${h.best_for}\n  trap: ${h.trap}`,
  );
  return `HOOK FORMULAS (21, from linkedin-agent-skill/li-post/hooks.json)\nRules:\n${HOOK_RULES.map((r) => `- ${r}`).join("\n")}\n\n${lines.join("\n")}`;
}
