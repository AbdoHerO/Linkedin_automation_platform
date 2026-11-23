import { randomBytes } from "node:crypto";

/**
 * Builds an RFC 5322 / MIME message the way a mail client does: UTF-8 everywhere (French accents, Arabic),
 * a text part plus an equivalent HTML part, and optional attachments. Headers are protected against injection.
 */
export interface MimeAttachment {
  filename: string;
  mimeType: string;
  data: Buffer;
}

export interface MimeInput {
  from: { email: string; name?: string | null };
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  attachments?: MimeAttachment[];
  date?: Date;
}

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export function isValidEmail(address: string): boolean {
  return address.length <= 254 && EMAIL.test(address);
}

/** Splits "a@x.com, b@y.com; c@z.com" (and newlines) into trimmed, de-duplicated addresses. */
export function parseAddressList(value: string | string[] | null | undefined): string[] {
  const parts = (Array.isArray(value) ? value : (value ?? "").split(/[,;\n]+/)).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return [...new Set(parts)];
}

function noBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** RFC 2047 encoded-word for non-ASCII header text (subjects, display names). */
export function encodeHeader(value: string): string {
  const clean = noBreaks(value);
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function encodeFilename(name: string): string {
  const clean = noBreaks(name).replace(/["\\]/g, "_").slice(0, 180) || "attachment";
  return /^[\x20-\x7e]*$/.test(clean) ? `"${clean}"` : `"${encodeHeader(clean)}"`;
}

function base64Lines(data: Buffer): string {
  return data.toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The HTML twin of the text body (what Gmail's composer would produce): one <div> per line, links kept as text. */
export function textToHtml(text: string): string {
  const rtl = /[\u0590-\u08ff]/.test(text);
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((line) => (line.trim() ? `<div>${escapeHtml(line)}</div>` : "<div><br></div>"));
  return `<div dir="${rtl ? "rtl" : "ltr"}">${lines.join("")}</div>`;
}

export function buildMimeMessage(input: MimeInput): string {
  const boundary = (label: string) => `----=_${label}_${randomBytes(12).toString("hex")}`;
  const alt = boundary("alt");
  const headers = [
    `From: ${input.from.name ? `${encodeHeader(input.from.name)} <${input.from.email}>` : input.from.email}`,
    `To: ${input.to.join(", ")}`,
    ...(input.cc?.length ? [`Cc: ${input.cc.join(", ")}`] : []),
    ...(input.bcc?.length ? [`Bcc: ${input.bcc.join(", ")}`] : []),
    `Subject: ${encodeHeader(input.subject)}`,
    `Date: ${(input.date ?? new Date()).toUTCString()}`,
    "MIME-Version: 1.0",
  ];
  const text = input.text.replace(/\r\n?/g, "\n").replace(/\n/g, "\r\n");
  const alternative = [
    `--${alt}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(text, "utf8")),
    `--${alt}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(textToHtml(input.text), "utf8")),
    `--${alt}--`,
  ].join("\r\n");

  if (!input.attachments?.length) {
    return [...headers, `Content-Type: multipart/alternative; boundary="${alt}"`, "", alternative, ""].join("\r\n");
  }
  const mixed = boundary("mixed");
  const parts = input.attachments.map((a) =>
    [
      `--${mixed}`,
      `Content-Type: ${noBreaks(a.mimeType) || "application/octet-stream"}; name=${encodeFilename(a.filename)}`,
      `Content-Disposition: attachment; filename=${encodeFilename(a.filename)}`,
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(a.data),
    ].join("\r\n"),
  );
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    "",
    alternative,
    ...parts,
    `--${mixed}--`,
    "",
  ].join("\r\n");
}

/** Gmail API `raw` field: the whole message, base64url-encoded. */
export function toGmailRaw(message: string): string {
  return Buffer.from(message, "utf8").toString("base64url");
}
