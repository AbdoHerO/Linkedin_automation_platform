import "server-only";

import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { buildMimeMessage, isValidEmail, parseAddressList, toGmailRaw } from "@/lib/google/mime";
import { gmailRequest } from "@/lib/google/oauth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { setJobStage } from "@/services/career";
import { getGmailAccess } from "@/services/google-connection";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Sends email from the user's own Gmail (gmail.send): the message is a normal Gmail message, in their "Sent" folder,
 * exactly as if they had written it in Gmail. Every send is logged (EmailMessage) and audited.
 */
export const EMAIL_LIMITS = {
  recipients: 20,
  subject: 300,
  body: 50_000,
  attachments: 10,
  attachmentBytes: 3_500_000,
  perHour: 30,
  perDay: 200,
};

export interface EmailAttachmentInput {
  filename: string;
  mimeType: string;
  data: Buffer;
}

export interface SendEmailInput {
  to: string | string[];
  cc?: string | string[] | null;
  bcc?: string | string[] | null;
  subject: string;
  body: string;
  attachments?: EmailAttachmentInput[];
  /** Link the email to a job (its page lists it) and optionally move the job to APPLIED. */
  jobId?: string | null;
  markApplied?: boolean;
  /** Link the email to a person in People (logged as an interaction). */
  leadId?: string | null;
}

export interface SendContext {
  userId: string;
  /** USER = clicked Send in the app; AGENT = an AI agent through the MCP server (its policy check happens there). */
  actor: "USER" | "AGENT";
  tokenName?: string;
}

function validate(input: SendEmailInput) {
  const to = parseAddressList(input.to);
  const cc = parseAddressList(input.cc ?? []);
  const bcc = parseAddressList(input.bcc ?? []);
  const all = [...to, ...cc, ...bcc];
  if (!to.length) throw new AppError("VALIDATION", "Add at least one recipient.");
  if (all.length > EMAIL_LIMITS.recipients) throw new AppError("VALIDATION", `At most ${EMAIL_LIMITS.recipients} recipients per email.`);
  const bad = all.filter((a) => !isValidEmail(a));
  if (bad.length) throw new AppError("VALIDATION", `Not a valid email address: ${bad.slice(0, 3).join(", ")}.`);
  const subject = input.subject.replace(/[\r\n]+/g, " ").trim();
  if (!subject) throw new AppError("VALIDATION", "Add a subject.");
  if (subject.length > EMAIL_LIMITS.subject) throw new AppError("VALIDATION", `The subject is longer than ${EMAIL_LIMITS.subject} characters.`);
  const body = input.body.replace(/\r\n?/g, "\n");
  if (!body.trim()) throw new AppError("VALIDATION", "The message is empty.");
  if (body.length > EMAIL_LIMITS.body) throw new AppError("VALIDATION", "The message is too long.");
  const attachments = input.attachments ?? [];
  if (attachments.length > EMAIL_LIMITS.attachments) throw new AppError("VALIDATION", `At most ${EMAIL_LIMITS.attachments} attachments.`);
  const bytes = attachments.reduce((sum, a) => sum + a.data.byteLength, 0);
  if (bytes > EMAIL_LIMITS.attachmentBytes) throw new AppError("VALIDATION", "Attachments are limited to 3.5 MB in total.");
  if (/\{\{[^}]+\}\}/.test(`${subject}\n${body}`)) throw new AppError("VALIDATION", "Fill in the {{placeholders}} before sending.");
  return { to, cc, bcc, subject, body, attachments };
}

export async function sendEmail(ctx: SendContext, input: SendEmailInput) {
  const data = validate(input);
  // A disabled policy blocks everyone; "Manual only" is enforced for agents in the MCP layer.
  await assertPolicyAllows(ctx.userId, "SEND_EMAIL", { automated: false });
  if (input.jobId && !(await db.jobOpportunity.findFirst({ where: { id: input.jobId, userId: ctx.userId, deletedAt: null }, select: { id: true } }))) {
    throw new AppError("NOT_FOUND", "Job not found.");
  }
  if (input.leadId && !(await db.lead.findFirst({ where: { id: input.leadId, userId: ctx.userId }, select: { id: true } }))) {
    throw new AppError("NOT_FOUND", "Person not found.");
  }
  await enforceRateLimit(`email-hour:${ctx.userId}`, EMAIL_LIMITS.perHour, 3600, "emails this hour");
  await enforceRateLimit(`email-day:${ctx.userId}`, EMAIL_LIMITS.perDay, 86_400, "emails today");

  const gmail = await getGmailAccess(ctx.userId);
  const raw = toGmailRaw(buildMimeMessage({ from: { email: gmail.email, name: gmail.name }, to: data.to, cc: data.cc, bcc: data.bcc, subject: data.subject, text: data.body, attachments: data.attachments }));
  const res = await gmailRequest("users/me/messages/send", gmail.accessToken, { raw });
  const ok = res.status === 200 && typeof (res.body as { id?: unknown })?.id === "string";
  const sent = res.body as { id?: string; threadId?: string; error?: { message?: string; status?: string } };
  const errorText = ok ? null : `Gmail refused the message (HTTP ${res.status}${sent?.error?.status ? `, ${sent.error.status}` : ""})${sent?.error?.message ? `: ${String(sent.error.message).slice(0, 200)}` : "."}`;

  const row = await db.emailMessage.create({
    data: {
      userId: ctx.userId,
      fromEmail: gmail.email,
      to: data.to,
      cc: data.cc,
      bcc: data.bcc,
      subject: data.subject,
      body: data.body,
      attachmentNames: data.attachments.map((a) => a.filename.slice(0, 200)),
      status: ok ? "SENT" : "FAILED",
      gmailMessageId: ok ? sent.id! : null,
      gmailThreadId: ok ? (sent.threadId ?? null) : null,
      error: errorText,
      sentBy: ctx.actor === "AGENT" ? "AGENT" : "USER",
      jobId: input.jobId ?? null,
      leadId: input.leadId ?? null,
    },
    select: { id: true, gmailMessageId: true, gmailThreadId: true, status: true },
  });
  const domains = [...new Set([...data.to, ...data.cc, ...data.bcc].map((a) => a.split("@")[1]))];
  await audit({
    userId: ctx.userId,
    actorType: ctx.actor === "AGENT" ? "AGENT" : "USER",
    action: ok ? "email.sent" : "email.failed",
    entityType: "EmailMessage",
    entityId: row.id,
    metadata: { recipients: data.to.length + data.cc.length + data.bcc.length, domains, attachments: data.attachments.length, jobId: input.jobId ?? null, token: ctx.tokenName ?? null, status: res.status },
  });
  if (!ok) {
    if (res.status === 401 || res.status === 403) {
      await db.connectedAccount.update({ where: { id: gmail.accountId }, data: { lastError: errorText } });
    }
    throw new AppError("PROVIDER_ERROR", errorText ?? "Gmail refused the message.");
  }

  let markedApplied = false;
  if (input.jobId && input.markApplied) {
    const job = await db.jobOpportunity.findUnique({ where: { id: input.jobId }, select: { stage: true } });
    if (job && ["NEW", "SAVED"].includes(job.stage)) {
      await setJobStage(ctx.userId, input.jobId, "APPLIED");
      markedApplied = true;
    }
  }
  if (input.leadId) {
    await db.lead.update({ where: { id: input.leadId }, data: { lastInteractionAt: new Date() } }).catch(() => null);
  }
  return { id: row.id, from: gmail.email, gmailMessageId: row.gmailMessageId, threadId: row.gmailThreadId, markedApplied };
}

export async function listEmails(userId: string, opts: { jobId?: string; leadId?: string; take?: number } = {}) {
  return db.emailMessage.findMany({
    where: { userId, ...(opts.jobId ? { jobId: opts.jobId } : {}), ...(opts.leadId ? { leadId: opts.leadId } : {}) },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(opts.take ?? 20, 1), 100),
    select: { id: true, to: true, cc: true, subject: true, status: true, error: true, sentBy: true, attachmentNames: true, jobId: true, leadId: true, gmailThreadId: true, createdAt: true, body: true },
  });
}
