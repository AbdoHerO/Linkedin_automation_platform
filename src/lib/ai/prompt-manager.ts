import type { z } from "zod";

import type { AIFeature } from "@/generated/prisma/enums";

import { generateStructured, type StructuredResponse } from "./anthropic-client";
import type { Effort } from "./model-config";

/**
 * Reusable, versioned prompt templates.
 * Bump `version` whenever the instructions or schema change; the version is stored with every
 * AI usage record and generated artefact so outputs stay traceable.
 */
export interface PromptTemplate<Input, S extends z.ZodType> {
  key: string;
  version: string;
  feature: AIFeature;
  description: string;
  /** Skill(s) this prompt is derived from (documented in docs/SKILL_INTEGRATION_MATRIX.md). */
  sources: string[];
  effort: Effort;
  maxTokens?: number;
  schema: S;
  system: string;
  buildUser: (input: Input) => string;
}

export function definePrompt<Input, S extends z.ZodType>(template: PromptTemplate<Input, S>) {
  return template;
}

export interface RunOptions {
  userId: string | null;
  /** Owner voice profile / story bank block (cached separately from the system prompt). */
  context?: string;
  model?: string | null;
  effort?: Effort;
  attachments?: Array<{ kind: "pdf"; base64: string; title?: string }>;
}

export async function runPrompt<Input, S extends z.ZodType>(
  template: PromptTemplate<Input, S>,
  input: Input,
  options: RunOptions,
): Promise<StructuredResponse<z.infer<S>>> {
  return generateStructured({
    userId: options.userId,
    feature: template.feature,
    promptKey: template.key,
    promptVersion: template.version,
    system: template.system,
    context: options.context,
    user: template.buildUser(input),
    schema: template.schema,
    effort: options.effort ?? template.effort,
    maxTokens: template.maxTokens,
    model: options.model,
    attachments: options.attachments,
  });
}
