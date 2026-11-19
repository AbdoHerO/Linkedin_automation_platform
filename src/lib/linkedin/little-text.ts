/**
 * LinkedIn "little text format" for Posts API commentary
 * (learn.microsoft.com/linkedin/marketing/community-management/shares/little-text-format, 2025-10-16).
 *
 * Reserved characters  | { } @ [ ] ( ) < > # \ * _ ~  must be backslash-escaped, "even if those
 * characters are not used in one of the supported elements or templates".
 * Hashtags are emitted with the documented template {hashtag|\#|tag} so they stay clickable.
 * Mentions are not generated (no member URNs are available), so "@" is always escaped.
 */

const RESERVED = /[|{}@[\]()<>#\\*_~]/g;

export function escapeLittleText(text: string): string {
  return text.replace(RESERVED, (ch) => `\\${ch}`);
}

const HASHTAG = /(^|[\s(])#([\p{L}\p{N}_]+)/gu;

export function toLittleTextCommentary(text: string): string {
  const parts: string[] = [];
  let last = 0;
  for (const match of text.matchAll(HASHTAG)) {
    const index = match.index ?? 0;
    const prefix = match[1];
    const tag = match[2];
    parts.push(escapeLittleText(text.slice(last, index) + prefix));
    parts.push(`{hashtag|\\#|${escapeLittleText(tag)}}`);
    last = index + match[0].length;
  }
  parts.push(escapeLittleText(text.slice(last)));
  return parts.join("");
}
