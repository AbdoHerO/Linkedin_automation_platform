import "server-only";

import { z } from "zod";

import { AppError } from "@/lib/errors";
import { listEmails, sendEmail } from "@/services/email";

import { defineTool } from "./define";

const id = z.string().trim().min(1).max(64);
const addresses = z.array(z.string().trim().max(254)).max(20);

export const EMAIL_TOOLS = [
  defineTool({
    name: "send_email",
    title: "Send an email from my Gmail",
    description:
      "Send an email from the owner's connected Gmail (it appears in their Sent folder, as if they wrote it). Use it for applications and follow-ups the owner asked for; never invent facts and fill every {{placeholder}} first. Link it to a job (jobId, optionally markApplied) or a person (personId). Attachments: base64 content, 3.5 MB in total. Needs Gmail connected (Settings → Email), the token's Email permission, and the owner's \"Send email\" policy on Automatic.",
    scope: "email",
    policy: "SEND_EMAIL",
    input: {
      to: addresses.min(1),
      cc: addresses.optional(),
      bcc: addresses.optional(),
      subject: z.string().min(1).max(300),
      body: z.string().min(1).max(50_000),
      jobId: id.optional(),
      markApplied: z.boolean().default(false),
      personId: id.optional(),
      attachments: z
        .array(z.object({ filename: z.string().trim().min(1).max(200), mimeType: z.string().trim().max(120).default("application/octet-stream"), contentBase64: z.string().max(5_000_000) }))
        .max(10)
        .optional(),
    },
    annotations: { openWorldHint: true, destructiveHint: false },
    async run(ctx, a) {
      const attachments = (a.attachments ?? []).map((f) => {
        const data = Buffer.from(f.contentBase64, "base64");
        if (!data.byteLength) throw new AppError("VALIDATION", `Attachment "${f.filename}" is empty or not base64.`);
        return { filename: f.filename, mimeType: f.mimeType, data };
      });
      return sendEmail(
        { userId: ctx.userId, actor: "AGENT", tokenName: ctx.tokenName },
        { to: a.to, cc: a.cc, bcc: a.bcc, subject: a.subject, body: a.body, attachments, jobId: a.jobId ?? null, markApplied: a.markApplied, leadId: a.personId ?? null },
      );
    },
  }),
  defineTool({
    name: "list_emails",
    title: "Emails sent from the app",
    description: "Emails sent through the app (by the owner or an agent), newest first, optionally for one job or one person.",
    scope: "read",
    input: { jobId: id.optional(), personId: id.optional(), limit: z.number().int().min(1).max(100).default(20) },
    run: (ctx, a) => listEmails(ctx.userId, { jobId: a.jobId, leadId: a.personId, take: a.limit }),
  }),
];
