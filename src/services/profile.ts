import "server-only";

import type { Prisma, ProfileAnalysis } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { PROFILE_RUBRIC, RUBRIC_LABELS } from "@/lib/skills-data/hooks";
import { deleteAssetData } from "@/lib/storage";
import type { RubricId } from "@/prompts/profile-optimizer";

/**
 * Profile Optimizer (Module 12) — li-profile.
 * The owner pastes their profile sections; they are stored in UserProfile. Scores are computed here
 * from the per-item marks Claude gives (clamped, never summed by the model). Accepting a rewrite updates
 * ONLY the stored UserProfile section: nothing is ever written to LinkedIn (there is no supported API),
 * the owner pastes each section in by hand.
 */

export const PROFILE_FIELDS = [
  "linkedinProfileUrl",
  "headline",
  "about",
  "currentRole",
  "experience",
  "featured",
  "banner",
  "photoNotes",
  "skills",
  "recommendations",
  "activityNotes",
  "contactInfo",
  "positioning",
  "targetAudience",
  "brandGoals",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type ProfileSnapshot = Partial<Record<ProfileField, string>>;

/** Server-side caps (characters). LinkedIn's own limits are lower; these only stop abuse. */
export const PROFILE_FIELD_LIMITS: Record<ProfileField, number> = {
  linkedinProfileUrl: 300,
  headline: 400,
  about: 4000,
  currentRole: 5000,
  experience: 15000,
  featured: 4000,
  banner: 1000,
  photoNotes: 1000,
  skills: 4000,
  recommendations: 10000,
  activityNotes: 3000,
  contactInfo: 1000,
  positioning: 1000,
  targetAudience: 1000,
  brandGoals: 2000,
};

export const HEADLINE_MAX = 220;
export const ABOUT_MAX = 2600;
export const ABOUT_BODY_MAX = 1400;
export const ABOUT_FOLD_CHARS = 275;

/** Which pasted sections each rubric item is scored from. An item with none of them provided scores 0. */
export const RUBRIC_SOURCE_FIELDS: Record<RubricId, ProfileField[]> = {
  headline: ["headline"],
  about_open: ["about"],
  about_body: ["about"],
  featured: ["featured"],
  banner: ["banner"],
  photo: ["photoNotes"],
  current_role: ["currentRole"],
  experience_depth: ["experience"],
  skills: ["skills"],
  recommendations: ["recommendations"],
  activity: ["activityNotes"],
  contact: ["contactInfo", "linkedinProfileUrl"],
};

/** Items a text rewrite cannot improve (li-profile: recommendations, a real banner and posting history). */
export const NON_REWRITABLE: ReadonlySet<RubricId> = new Set<RubricId>(["banner", "photo", "recommendations", "activity", "contact"]);

export const REMAINING_REASONS: Record<string, string> = {
  banner: "The line is ready, but the points need a real 1584x396 banner image carrying it (not the default gradient or a stock skyline).",
  photo: "Needs a recent photo (last two years) where your face fills about 60% of the frame, eyes visible.",
  recommendations: "Needs at least three recommendations from the last two years naming specific outcomes. Ask for them; a rewrite cannot create them.",
  activity: "Needs a post or comment in the last seven days. A rewrite cannot create posting history.",
  contact: "Needs a custom URL, a working email or booking link in contact info and the same handle as your other platforms, set on LinkedIn.",
};

/** Recommendation request template (linkedin-skills/linkedin-profile-optimizer, experience-skills-rules.md, MIT). */
export const RECOMMENDATION_REQUEST_TEMPLATE = `Hey [Name],

I'm cleaning up my LinkedIn and hoping you'd be up for a short recommendation.

If you're open to it, specifically about:
- [specific thing you worked on together]
- [concrete outcome]
- [skill you demonstrated]

Happy to draft 2-3 bullets you can edit. Takes you 60 seconds, helps me a ton.

Also happy to write yours first if that helps.`;

export interface BreakdownItem {
  id: RubricId;
  label: string;
  points: number;
  score: number;
  lost: number;
  note: string;
  fix: string;
  provided: boolean;
  fullMarks: string;
}

export interface RescoreItem {
  id: RubricId;
  label: string;
  points: number;
  before: number;
  after: number;
  rewritable: boolean;
  note: string;
}

export interface RescoreResult {
  before: number;
  total: number;
  delta: number;
  items: RescoreItem[];
  remaining: Array<{ id: RubricId; label: string; missing: number; reason: string }>;
}

/** Structural copy of the five-check summary (see agents/content-agent detectorSummary). */
export interface DetectorSummaryData {
  humanScore: number;
  verdict: string;
  weakest: string | null;
  checks: Array<{ name: string; score: number; detail: string; applicable: boolean }>;
  disclaimer?: string;
}

export interface HeadlineOption {
  text: string;
  whatForWhom: string;
  proof: string;
  howToStart: string;
  why: string;
  chars: number;
  issues: string[];
}

/** Humanized, validated rewrites as stored in ProfileAnalysis.rewrites (v1). */
export interface ProfileRewrites {
  v: 1;
  language: string;
  headlineOptions: HeadlineOption[];
  about: { opening: string; body: string; full: string; openingIssues: string[]; bodyIssues: string[]; detector: DetectorSummaryData | null };
  featured: { items: Array<{ slot: string; label: string; title: string; description: string }>; text: string };
  currentRole: { title: string; scope: string; bullets: string[]; text: string };
  experience: { roles: Array<{ title: string; scope: string; bullets: string[]; compressed: boolean }>; text: string };
  banner: { line: string; contact: string; text: string };
  skills: { top3: string[]; merged: string[]; text: string };
  positioning: { statement: string; targetAudience: string; brandPillars: string[] };
}

export interface ProfileBreakdownRecord {
  v: 1;
  items: BreakdownItem[];
  fixOrder: RubricId[];
  rescore: RescoreResult;
}

/** Search keywords for the target role, checked in code against the pasted profile (see checkKeywords). */
export interface ProfileKeywords {
  targetRole: string;
  /** "career": the target roles of the CV analysis (Jobs section); "inferred": the role the profile points at. */
  source: "career" | "inferred";
  present: string[];
  missing: string[];
}

export interface ProfileAnalysisView {
  id: string;
  createdAt: string;
  score: number;
  rescore: number | null;
  summary: string | null;
  language: string;
  breakdown: BreakdownItem[];
  fixOrder: RubricId[];
  rescoreDetail: RescoreResult | null;
  rewrites: ProfileRewrites | null;
  needsInput: Array<{ placeholder: string; question: string }>;
  notes: string[];
  keywords: ProfileKeywords | null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Defensive JSON -> view conversion (older or partial rows degrade to empty sections). */
export function toAnalysisView(row: Pick<ProfileAnalysis, "id" | "createdAt" | "score" | "rescore" | "notes" | "breakdown" | "rewrites" | "aiMetadata">): ProfileAnalysisView {
  const breakdown = asObject(row.breakdown);
  const rewrites = asObject(row.rewrites);
  const meta = asObject(row.aiMetadata);
  const items = Array.isArray(breakdown?.items) ? (breakdown.items as BreakdownItem[]) : [];
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    score: row.score,
    rescore: row.rescore,
    summary: row.notes,
    language: typeof rewrites?.language === "string" ? rewrites.language : "EN",
    breakdown: items,
    fixOrder: Array.isArray(breakdown?.fixOrder) ? (breakdown.fixOrder as RubricId[]) : fixOrder(items).map((i) => i.id),
    rescoreDetail: asObject(breakdown?.rescore) ? (breakdown!.rescore as RescoreResult) : null,
    rewrites: rewrites?.v === 1 ? (rewrites as unknown as ProfileRewrites) : null,
    needsInput: Array.isArray(meta?.needsInput) ? (meta.needsInput as ProfileAnalysisView["needsInput"]) : [],
    notes: Array.isArray(meta?.notes) ? (meta.notes as string[]) : [],
    keywords: readKeywords(meta?.keywords),
  };
}

function readKeywords(value: unknown): ProfileKeywords | null {
  const k = asObject(value);
  if (!k || typeof k.targetRole !== "string") return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { targetRole: k.targetRole, source: k.source === "career" ? "career" : "inferred", present: list(k.present), missing: list(k.missing) };
}

// ---------------------------------------------------------------------------------------------
// Pure scoring helpers (unit-tested)
// ---------------------------------------------------------------------------------------------

export function clampScore(score: unknown, points: number): number {
  const n = typeof score === "number" && Number.isFinite(score) ? Math.round(score) : 0;
  return Math.min(points, Math.max(0, n));
}

/** The total /100 is always computed here — the model's arithmetic is never trusted. */
export function computeRubricTotal(items: ReadonlyArray<{ score: number; points: number }>): number {
  return items.reduce((sum, item) => sum + clampScore(item.score, item.points), 0);
}

export function isProvided(profile: ProfileSnapshot, id: RubricId): boolean {
  return RUBRIC_SOURCE_FIELDS[id].some((field) => Boolean(profile[field]?.trim()));
}

export function buildBreakdown(
  scores: Record<RubricId, { score: number; note: string; fix: string }>,
  profile: ProfileSnapshot,
): BreakdownItem[] {
  return PROFILE_RUBRIC.map((rubric) => {
    const id = rubric.id as RubricId;
    const raw = scores[id];
    const provided = isProvided(profile, id);
    const score = provided ? clampScore(raw?.score, rubric.points) : 0;
    return {
      id,
      label: RUBRIC_LABELS[id] ?? id,
      points: rubric.points,
      score,
      lost: rubric.points - score,
      note: provided ? (raw?.note?.trim() || "—") : "Not provided, so it scores 0 until you paste or describe it.",
      fix: raw?.fix?.trim() || rubric.full_marks,
      provided,
      fullMarks: rubric.full_marks,
    };
  });
}

/** li-profile: fix in descending order of points lost. */
export function fixOrder(items: ReadonlyArray<BreakdownItem>): BreakdownItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.lost > 0)
    .sort((a, b) => b.item.lost - a.item.lost || b.item.points - a.item.points || a.index - b.index)
    .map(({ item }) => item);
}

/**
 * Honest re-score: rewritable items take the model's estimate (never below the current score, never above
 * the maximum); items a rewrite cannot change keep their current score. The total is summed here.
 */
export function estimateRescore(
  items: ReadonlyArray<BreakdownItem>,
  estimates: Partial<Record<RubricId, { score: number; note: string }>>,
): RescoreResult {
  const rescored: RescoreItem[] = items.map((item) => {
    const rewritable = !NON_REWRITABLE.has(item.id);
    const estimate = estimates[item.id];
    const after = rewritable ? Math.max(item.score, clampScore(estimate?.score, item.points)) : item.score;
    const note = rewritable ? (estimate?.note?.trim() ?? "") : (REMAINING_REASONS[item.id] ?? "A rewrite cannot change this item.");
    return { id: item.id, label: item.label, points: item.points, before: item.score, after, rewritable, note };
  });
  const before = computeRubricTotal(items);
  const total = rescored.reduce((sum, item) => sum + item.after, 0);
  const remaining = rescored
    .filter((item) => item.after < item.points)
    .map((item) => ({
      id: item.id,
      label: item.label,
      missing: item.points - item.after,
      reason: item.note || (item.rewritable ? "Fill the {{placeholders}} with true numbers." : (REMAINING_REASONS[item.id] ?? "")),
    }))
    .sort((a, b) => b.missing - a.missing);
  return { before, total, delta: total - before, items: rescored, remaining };
}

const FILLER = /\b(passionate|results[- ]driven|results[- ]oriented|driven professional|thought leader|seasoned professional|synergy|guru|ninja)\b/i;

export function checkHeadline(text: string): string[] {
  const issues: string[] = [];
  const value = text.trim();
  if (value.length > HEADLINE_MAX) issues.push(`${value.length} characters: LinkedIn cuts headlines at ${HEADLINE_MAX}. Trim before pasting.`);
  if (value.length > 0 && value.length < 60) issues.push(`Only ${value.length} characters: use the room (up to ${HEADLINE_MAX}).`);
  if (/^\W*helping\b/i.test(value)) issues.push(`Starts with "Helping…", the opener every second profile uses.`);
  const filler = FILLER.exec(value);
  if (filler) issues.push(`Contains "${filler[1]}", an empty signal.`);
  const letters = value.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 12 && letters === letters.toUpperCase()) issues.push("All caps reads as shouting.");
  if (/\{\{[^}]*\}\}/.test(value)) issues.push("Fill the {{placeholder}} with a true fact before pasting.");
  return issues;
}

export function checkAboutOpening(text: string, ownerName?: string | null): string[] {
  const issues: string[] = [];
  const value = text.trim();
  const lines = value.split("\n").filter((line) => line.trim());
  if (lines.length > 2) issues.push("Keep it to two lines: everything after line 2 hides behind \"see more\".");
  if (value.length > ABOUT_FOLD_CHARS) issues.push(`${value.length} characters: only about 265-275 show before "see more" on mobile.`);
  const filler = FILLER.exec(value);
  if (filler) issues.push(`Contains "${filler[1]}".`);
  const first = ownerName?.trim().split(/\s+/)[0];
  if (first && first.length > 1 && value.toLowerCase().startsWith(first.toLowerCase())) issues.push("Opens with your own name; open with the reader's problem.");
  if (/^(hello|hi|welcome)\b/i.test(value)) issues.push("Do not open with a greeting.");
  return issues;
}

export function checkAboutBody(text: string, language: string): string[] {
  const issues: string[] = [];
  const value = text.trim();
  if (value.length >= ABOUT_BODY_MAX) issues.push(`${value.length} characters: keep the body under ${ABOUT_BODY_MAX.toLocaleString("en-US")}.`);
  if (language === "EN" && !/\byou(r|rs|'re|'ll|'ve)?\b/i.test(value)) issues.push("Write to one reader in the second person (\"you\").");
  if (language === "FR" && !/\b(vous|votre|vos|tu|ton|ta|tes)\b/i.test(value)) issues.push("Adressez-vous à un lecteur (vous/tu).");
  if (/let'?s connect!?\s*$/i.test(value)) issues.push("\"Let's connect!\" is a dead call to action: say what to do next.");
  const filler = FILLER.exec(value);
  if (filler) issues.push(`Contains "${filler[1]}".`);
  return issues;
}

/** Splits a pasted skills list (commas, lines, bullets, pipes) into unique skills. */
export function parseSkills(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of (text ?? "").split(/[\n,;|•·]+/)) {
    const skill = raw.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!skill) continue;
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(skill);
  }
  return out;
}

/** The three skills to pin first, then the owner's other skills (nothing they listed is dropped). */
export function mergeSkills(top: ReadonlyArray<string>, existing: ReadonlyArray<string>): string[] {
  const pinned = parseSkills(top.join("\n")).slice(0, 3);
  const keys = new Set(pinned.map((s) => s.toLowerCase()));
  return [...pinned, ...existing.filter((s) => !keys.has(s.toLowerCase()))];
}

/** Sections the keyword check searches (the owner's goals are not part of the visible profile). */
const KEYWORD_FIELDS: ProfileField[] = ["headline", "about", "currentRole", "experience", "featured", "skills", "recommendations"];
export const MAX_MISSING_KEYWORDS = 12;

function matchText(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
}

/** Whole-word, case-insensitive match ("Java" is not found in "JavaScript"). */
export function mentionsKeyword(text: string, keyword: string): boolean {
  const needle = matchText(keyword).trim();
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u").test(matchText(text));
}

/**
 * The model's keyword lists are checked against the pasted text, never trusted: a "missing" keyword
 * that is on the profile moves to present, a "present" one that is not on it is dropped.
 */
export function checkKeywords(
  profile: ProfileSnapshot,
  raw: { targetRole: string; present: string[]; missing: string[] },
  targetRoles: ReadonlyArray<string> = [],
): ProfileKeywords {
  const text = KEYWORD_FIELDS.map((field) => profile[field] ?? "").join("\n");
  const seen = new Set<string>();
  const present: string[] = [];
  const missing: string[] = [];
  const entries = [...raw.present.map((k) => ({ k, claimed: true })), ...raw.missing.map((k) => ({ k, claimed: false }))];
  for (const { k, claimed } of entries) {
    const keyword = (typeof k === "string" ? k : "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!keyword || seen.has(keyword.toLowerCase())) continue;
    seen.add(keyword.toLowerCase());
    if (mentionsKeyword(text, keyword)) present.push(keyword);
    else if (!claimed) missing.push(keyword);
  }
  const roles = targetRoles.map((r) => r.trim()).filter(Boolean);
  return {
    targetRole: roles.length ? roles.join(", ") : raw.targetRole.trim() || "Not stated",
    source: roles.length ? "career" : "inferred",
    present,
    missing: missing.slice(0, MAX_MISSING_KEYWORDS),
  };
}

export function profileSnapshot(profile: Partial<Record<ProfileField, string | null>> | null): ProfileSnapshot {
  const out: ProfileSnapshot = {};
  if (!profile) return out;
  for (const field of PROFILE_FIELDS) {
    const value = profile[field];
    if (typeof value === "string" && value.trim()) out[field] = value.trim();
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------------------------

export async function getProfile(userId: string) {
  return db.userProfile.findUnique({ where: { userId } });
}

/** Target roles of the CV analysis. Read-only here: the Jobs section owns CareerProfile (often absent). */
export async function getCareerTargetRoles(userId: string): Promise<string[]> {
  const career = await db.careerProfile.findUnique({ where: { userId }, select: { targetRoles: true } });
  return (career?.targetRoles ?? []).map((r) => r.trim()).filter(Boolean).slice(0, 5);
}

/** Title the Analyze page gives the profile PDF upload (POST /api/assets), so only that upload is ever discarded. */
export const PROFILE_PDF_TITLE = "LinkedIn profile export";

/** The uploaded profile PDF is only kept while Claude reads it: the file and its row are then deleted. */
export async function discardProfilePdf(userId: string, assetId: string) {
  const asset = await db.postAsset.findFirst({
    where: { id: assetId, userId, kind: "DOCUMENT", title: PROFILE_PDF_TITLE, postId: null, carouselId: null },
  });
  if (!asset) return;
  await deleteAssetData(asset);
  await db.postAsset.delete({ where: { id: asset.id } });
}

export type ProfileInput = Partial<Record<ProfileField, string | null>>;

function cleanField(field: ProfileField, value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  if (!text) return null;
  if (text.length > PROFILE_FIELD_LIMITS[field]) {
    throw new AppError("VALIDATION", `${field} is too long (${text.length.toLocaleString("en-US")} characters, limit ${PROFILE_FIELD_LIMITS[field].toLocaleString("en-US")}).`);
  }
  if (field === "linkedinProfileUrl" && !/^https?:\/\/[^\s]+$/i.test(text)) {
    throw new AppError("VALIDATION", "The profile URL must start with https://");
  }
  return text;
}

/** Saves the pasted sections (personal data the owner supplied; audit records field names only). */
export async function saveProfile(userId: string, input: ProfileInput) {
  const data: Partial<Record<ProfileField, string | null>> = {};
  for (const field of PROFILE_FIELDS) {
    if (field in input) data[field] = cleanField(field, input[field]);
  }
  const before = await getProfile(userId);
  const changed = Object.keys(data).filter((field) => (before?.[field as ProfileField] ?? null) !== data[field as ProfileField]);
  const profile = await db.userProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  if (changed.length) {
    await audit({ userId, action: "profile.saved", entityType: "UserProfile", entityId: profile.id, metadata: { fields: changed } });
  }
  return profile;
}

/** Sections a rewrite can be accepted into (stored copy only). */
export const ACCEPTABLE_SECTIONS = [
  "headline",
  "about",
  "currentRole",
  "experience",
  "featured",
  "banner",
  "skills",
  "positioning",
  "targetAudience",
] as const satisfies ReadonlyArray<ProfileField>;
export type AcceptableSection = (typeof ACCEPTABLE_SECTIONS)[number];

export async function acceptProfileSection(userId: string, input: { section: AcceptableSection; text: string; analysisId: string }) {
  if (!(ACCEPTABLE_SECTIONS as readonly string[]).includes(input.section)) throw new AppError("VALIDATION", "Unknown profile section.");
  const analysis = await db.profileAnalysis.findFirst({ where: { id: input.analysisId, userId }, select: { id: true } });
  if (!analysis) throw notFound("Analysis");
  const profile = await getProfile(userId);
  if (!profile) throw notFound("Profile");
  const text = cleanField(input.section, input.text);
  if (!text) throw new AppError("VALIDATION", "Nothing to save for this section.");
  if (input.section === "headline" && text.length > HEADLINE_MAX) {
    throw new AppError("VALIDATION", `That headline is ${text.length} characters; LinkedIn allows ${HEADLINE_MAX}. Trim it first.`);
  }
  if (input.section === "about" && text.length > ABOUT_MAX) {
    throw new AppError("VALIDATION", `That about section is ${text.length} characters; LinkedIn allows ${ABOUT_MAX.toLocaleString("en-US")}.`);
  }
  await db.userProfile.update({ where: { userId }, data: { [input.section]: text } });
  await audit({
    userId,
    action: "profile.section_accepted",
    entityType: "UserProfile",
    entityId: profile.id,
    metadata: { section: input.section, analysisId: analysis.id, characters: text.length },
  });
  return { section: input.section };
}

export interface ProfileAnalysisRecord {
  input: Prisma.InputJsonValue;
  score: number;
  breakdown: Prisma.InputJsonValue;
  rewrites: Prisma.InputJsonValue;
  rescore: number;
  notes: string | null;
  aiMetadata: Prisma.InputJsonValue;
}

export async function createProfileAnalysis(userId: string, record: ProfileAnalysisRecord) {
  const row = await db.profileAnalysis.create({ data: { userId, ...record } });
  await audit({ userId, action: "profile.analyzed", entityType: "ProfileAnalysis", entityId: row.id, metadata: { score: record.score, rescore: record.rescore } });
  return row;
}

export async function listProfileAnalyses(userId: string, take = 20) {
  return db.profileAnalysis.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, score: true, rescore: true },
  });
}

export async function getProfileAnalysis(userId: string, analysisId: string): Promise<ProfileAnalysis> {
  const row = await db.profileAnalysis.findFirst({ where: { id: analysisId, userId } });
  if (!row) throw notFound("Analysis");
  return row;
}

export async function getLatestProfileAnalysis(userId: string): Promise<ProfileAnalysis | null> {
  return db.profileAnalysis.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
}
