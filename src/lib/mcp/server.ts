import "server-only";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { TokenContext } from "@/services/api-tokens";

import type { McpTool } from "./define";
import { CAREER_TOOLS } from "./tools-career";
import { CONTENT_TOOLS } from "./tools-content";
import { EMAIL_TOOLS } from "./tools-email";
import { ENGAGEMENT_TOOLS } from "./tools-engagement";

export const MCP_SERVER_NAME = "linkedin-career-assistant";
export const MCP_SERVER_VERSION = "1.0.0";

export const MCP_TOOLS: McpTool[] = [...CONTENT_TOOLS, ...CAREER_TOOLS, ...ENGAGEMENT_TOOLS, ...EMAIL_TOOLS];

export const MCP_INSTRUCTIONS = `You act for ONE person (the owner of this token) in their personal LinkedIn career assistant.
Start with get_account (who they are, LinkedIn status, your permissions).

What you can do, depending on the token's permissions:
- Content: generate_post / create_post → get_post → edit_post (fill every {{placeholder}} with true facts) → add_post_image → approve_post (needs "approve") → publish_post_now or schedule_post (needs "publish").
- Voice and career: get/update_voice_profile, build_voice_from_posts, list/save/delete_career_fact, get_linkedin_profile, update_linkedin_profile_text, analyze_profile.
- Jobs: get_cv, set_cv, set_job_targets, search_jobs, add_job, list_jobs, get_job, score_jobs, write_tailored_cv, write_cover_letter, prepare_interview, set_job_stage, update_job_notes.
- Engagement: suggest_comments, suggest_replies, draft_connection_note, list/get/save_person, set_person_status, log_interaction.
- Email (needs "email"): send_email from the owner's own Gmail (e.g. an application with the tailored CV attached), list_emails.

Rules:
- Never invent facts about the owner (results, numbers, employers, dates). Use their career facts and CV; ask the owner when something is missing.
- Approval is bound to the exact version: any edit or image change after approval requires approving again.
- LinkedIn does not allow apps to comment, reply, send messages or invitations, or edit a profile: those tools return drafts to post by hand.
- Job applications: apply on the employer's site (applyUrl), or by email with send_email when the ad gives an address (jobId + markApplied records it). Never send an email the owner did not ask for.
- AI tools use the owner's monthly AI budget; publishing is visible to their whole network. Prefer asking the owner before publishing.`;

/** One MCP server per request (stateless), exposing only the tools this token's scopes allow. */
export function buildMcpServer(ctx: TokenContext): McpServer {
  const server = new McpServer({ name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION }, { instructions: MCP_INSTRUCTIONS });
  for (const tool of MCP_TOOLS) {
    if (!ctx.scopes.includes(tool.scope)) continue;
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.input, annotations: { title: tool.title, ...tool.annotations } },
      (args: unknown) => tool.invoke(ctx, args) as never,
    );
  }
  return server;
}
