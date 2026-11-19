import { sha256Hex } from "@/lib/crypto/hash";

/**
 * Canonical content hashing for approval integrity.
 * An approval stores the hash of the exact version the owner reviewed; publishing recomputes it.
 * Any change to text, hashtags, format or attached media produces a different hash.
 */

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export interface HashableContent {
  content: string;
  hashtags: string[];
  format: string;
  assetIds: string[];
}

export function computeContentHash(input: HashableContent): string {
  const canonical = JSON.stringify({
    v: 1,
    content: normalizeNewlines(input.content),
    hashtags: input.hashtags.map((h) => h.trim().replace(/^#/, "")).filter(Boolean),
    format: input.format,
    assetIds: [...input.assetIds].sort(),
  });
  return sha256Hex(canonical);
}

/** Hashtags normalised for storage: no '#', no spaces, deduplicated, max 3 (li-post rule) unless allowMore. */
export function normalizeHashtags(tags: string[], max = 3): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/^#+/, "").replace(/\s+/g, "");
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= max) break;
  }
  return out;
}

/** The exact text that will be published: content + hashtags not already present at the end. */
export function composePublishText(content: string, hashtags: string[]): string {
  const body = normalizeNewlines(content).trimEnd();
  const missing = hashtags.filter((t) => !new RegExp(`#${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(body));
  if (!missing.length) return body;
  return `${body}\n\n${missing.map((t) => `#${t}`).join(" ")}`;
}
