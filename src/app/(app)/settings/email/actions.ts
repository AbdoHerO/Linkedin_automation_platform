"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { EMAIL_LIMITS, sendEmail, type EmailAttachmentInput } from "@/services/email";
import { disconnectGoogle, getGoogleStatus } from "@/services/google-connection";

const optionalId = z.string().trim().max(64).optional().transform((v) => v || null);

/** Compose dialog: FormData so attachments arrive as files (no base64 overhead against the 4 MB request limit). */
export async function sendEmailAction(form: FormData) {
  return runAction(async (user) => {
    const fields = z
      .object({
        to: z.string().max(4000),
        cc: z.string().max(4000).optional(),
        bcc: z.string().max(4000).optional(),
        subject: z.string().max(EMAIL_LIMITS.subject + 50),
        body: z.string().max(EMAIL_LIMITS.body + 100),
        jobId: optionalId,
        leadId: optionalId,
        markApplied: z.enum(["on", "true", "false", ""]).optional(),
      })
      .parse({
        to: form.get("to") ?? "",
        cc: form.get("cc") ?? undefined,
        bcc: form.get("bcc") ?? undefined,
        subject: form.get("subject") ?? "",
        body: form.get("body") ?? "",
        jobId: form.get("jobId") ?? undefined,
        leadId: form.get("leadId") ?? undefined,
        markApplied: form.get("markApplied") ?? undefined,
      });
    const attachments: EmailAttachmentInput[] = [];
    for (const file of form.getAll("attachments")) {
      if (!(file instanceof File) || file.size === 0) continue;
      if (attachments.length >= EMAIL_LIMITS.attachments) throw new AppError("VALIDATION", `At most ${EMAIL_LIMITS.attachments} attachments.`);
      attachments.push({ filename: file.name || "attachment", mimeType: file.type || "application/octet-stream", data: Buffer.from(await file.arrayBuffer()) });
    }
    return sendEmail(
      { userId: user.id, actor: "USER" },
      { ...fields, attachments, markApplied: fields.markApplied === "on" || fields.markApplied === "true" },
    );
  });
}

export async function sendTestEmailAction() {
  return runAction(async (user) => {
    const status = await getGoogleStatus(user.id);
    if (!status.email) throw new AppError("PERMISSION_RESTRICTED", "Connect Gmail first.");
    return sendEmail(
      { userId: user.id, actor: "USER" },
      {
        to: status.email,
        subject: "Test from your LinkedIn AI Assistant",
        body: "This is a test email sent from your own Gmail by your LinkedIn AI Assistant.\n\nIf you can read it, sending works: emails you send from the app (applications, follow-ups) leave from this address and appear in your Gmail Sent folder.",
      },
    );
  }, { message: "Test email sent to yourself. Check your Gmail inbox." });
}

export async function disconnectGoogleAction() {
  return runAction(async (user) => disconnectGoogle(user.id), { message: "Gmail disconnected. The app can no longer send from it." });
}
