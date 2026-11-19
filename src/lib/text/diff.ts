/**
 * Word-level diff used for before/after comparisons with per-change accept/reject
 * (Humanizer, Profile Optimizer). Pure functions, no dependencies.
 */

export interface DiffHunk {
  id: string;
  /** Index in the "before" token stream where this change starts. */
  beforeStart: number;
  beforeEnd: number;
  before: string;
  after: string;
}

export interface DiffSegment {
  type: "equal" | "change";
  text?: string;
  hunk?: DiffHunk;
}

const TOKEN_RE = /\s+|[\p{L}\p{N}\p{M}_'’-]+|[^\s\p{L}\p{N}\p{M}]/gu;

export function tokenize(text: string): string[] {
  return text.match(TOKEN_RE) ?? [];
}

/** LCS-based token diff. Inputs are short (posts ≤ 3,000 chars), so O(n·m) is fine. */
export function diffTokens(a: string[], b: string[]): Array<{ op: "eq" | "del" | "ins"; token: string }> {
  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Array<{ op: "eq" | "del" | "ins"; token: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ op: "eq", token: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ op: "del", token: a[i++] });
    } else {
      ops.push({ op: "ins", token: b[j++] });
    }
  }
  while (i < n) ops.push({ op: "del", token: a[i++] });
  while (j < m) ops.push({ op: "ins", token: b[j++] });
  return ops;
}

/** Group a diff into equal text runs and change hunks (a hunk = consecutive del/ins tokens). */
export function diffSegments(before: string, after: string): DiffSegment[] {
  const ops = diffTokens(tokenize(before), tokenize(after));
  const segments: DiffSegment[] = [];
  let beforeIndex = 0;
  let k = 0;
  let hunkCount = 0;
  while (k < ops.length) {
    if (ops[k].op === "eq") {
      let text = "";
      while (k < ops.length && ops[k].op === "eq") {
        text += ops[k].token;
        beforeIndex++;
        k++;
      }
      segments.push({ type: "equal", text });
    } else {
      const start = beforeIndex;
      let del = "";
      let ins = "";
      while (k < ops.length && ops[k].op !== "eq") {
        if (ops[k].op === "del") {
          del += ops[k].token;
          beforeIndex++;
        } else {
          ins += ops[k].token;
        }
        k++;
      }
      segments.push({
        type: "change",
        hunk: { id: `h${hunkCount++}`, beforeStart: start, beforeEnd: beforeIndex, before: del, after: ins },
      });
    }
  }
  return segments;
}

/** Rebuild text taking `after` for accepted hunks and `before` for rejected ones. */
export function applySegments(segments: DiffSegment[], accepted: ReadonlySet<string>): string {
  return segments
    .map((s) => (s.type === "equal" ? (s.text ?? "") : accepted.has(s.hunk!.id) ? s.hunk!.after : s.hunk!.before))
    .join("");
}

export function countChanges(segments: DiffSegment[]): number {
  return segments.filter((s) => s.type === "change").length;
}
