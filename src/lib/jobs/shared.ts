/**
 * Jobs section: constants and pure helpers shared by the server (services, prompts) and the browser
 * (job cards, filters, document panels). Nothing here touches the database or secrets.
 */

export const JOB_STAGES = ["NEW", "SAVED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED", "DISMISSED"] as const;
export type JobStageValue = (typeof JOB_STAGES)[number];

export const STAGE_LABELS: Record<JobStageValue, string> = {
  NEW: "New",
  SAVED: "Saved",
  APPLIED: "Applied",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
  DISMISSED: "Dismissed",
};

/** Filter chips on the Jobs page. "ALL" shows everything except dismissed jobs. */
export const STAGE_FILTERS = ["ALL", "NEW", "SAVED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED", "DISMISSED"] as const;
export type StageFilter = (typeof STAGE_FILTERS)[number];

export const JOB_SORTS = ["score", "newest"] as const;
export type JobSort = (typeof JOB_SORTS)[number];

export const WORK_MODE_PREFERENCES = ["ANY", "REMOTE", "HYBRID", "ONSITE"] as const;
export type WorkModePreference = (typeof WORK_MODE_PREFERENCES)[number];

export const WORK_MODE_LABELS: Record<string, string> = {
  ANY: "Any",
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  UNKNOWN: "Not stated",
};

export const EXPERIENCE_LEVELS = ["entry", "junior", "mid", "senior", "lead"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  entry: "Entry level (no experience yet)",
  junior: "Junior (under 3 years)",
  mid: "Mid-level (3-6 years)",
  senior: "Senior (6+ years)",
  lead: "Lead / manager",
};

export const DATE_POSTED = ["all", "month", "week", "3days", "today"] as const;
export type DatePosted = (typeof DATE_POSTED)[number];

export const DATE_POSTED_LABELS: Record<DatePosted, string> = {
  all: "Any time",
  month: "Past month",
  week: "Past week",
  "3days": "Past 3 days",
  today: "Today",
};

export const EMPLOYMENT_TYPES = ["FULLTIME", "PARTTIME", "CONTRACTOR", "INTERN"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  FULLTIME: "Full-time",
  PARTTIME: "Part-time",
  CONTRACTOR: "Contract",
  INTERN: "Internship",
};

export const SALARY_PERIODS = ["YEAR", "MONTH", "WEEK", "DAY", "HOUR"] as const;
export type SalaryPeriod = (typeof SALARY_PERIODS)[number];

const PERIOD_SUFFIX: Record<string, string> = { YEAR: "/ year", MONTH: "/ month", WEEK: "/ week", DAY: "/ day", HOUR: "/ hour" };

/** Multipliers used to compare a salary with the owner's yearly minimum (40 h weeks, 260 working days). */
export const ANNUAL_FACTOR: Record<SalaryPeriod, number> = { YEAR: 1, MONTH: 12, WEEK: 52, DAY: 260, HOUR: 2080 };

/** Countries offered for automatic search (JSearch needs an ISO 3166-1 alpha-2 country code). */
export const COUNTRY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "ma", label: "Morocco" },
  { code: "fr", label: "France" },
  { code: "be", label: "Belgium" },
  { code: "ch", label: "Switzerland" },
  { code: "ca", label: "Canada" },
  { code: "us", label: "United States" },
  { code: "gb", label: "United Kingdom" },
  { code: "ie", label: "Ireland" },
  { code: "de", label: "Germany" },
  { code: "nl", label: "Netherlands" },
  { code: "es", label: "Spain" },
  { code: "pt", label: "Portugal" },
  { code: "it", label: "Italy" },
  { code: "lu", label: "Luxembourg" },
  { code: "ae", label: "United Arab Emirates" },
  { code: "sa", label: "Saudi Arabia" },
  { code: "qa", label: "Qatar" },
  { code: "eg", label: "Egypt" },
  { code: "tn", label: "Tunisia" },
  { code: "sn", label: "Senegal" },
  { code: "au", label: "Australia" },
  { code: "in", label: "India" },
  { code: "sg", label: "Singapore" },
];

const COUNTRY_HINTS: Array<[RegExp, string]> = [
  [/\b(morocco|maroc|casablanca|rabat|marrakech|tangier|tanger|agadir|fes|fès|kenitra|meknes|oujda)\b/i, "ma"],
  [/\b(france|paris|lyon|marseille|toulouse|lille|nantes|bordeaux)\b/i, "fr"],
  [/\b(belgium|belgique|brussels|bruxelles|antwerp)\b/i, "be"],
  [/\b(switzerland|suisse|geneva|genève|zurich|lausanne)\b/i, "ch"],
  [/\b(canada|montreal|montréal|toronto|vancouver|quebec|québec)\b/i, "ca"],
  [/\b(united kingdom|uk|england|london|manchester|scotland)\b/i, "gb"],
  [/\b(ireland|dublin)\b/i, "ie"],
  [/\b(germany|deutschland|berlin|munich|münchen|hamburg|frankfurt)\b/i, "de"],
  [/\b(netherlands|amsterdam|rotterdam)\b/i, "nl"],
  [/\b(spain|españa|madrid|barcelona)\b/i, "es"],
  [/\b(portugal|lisbon|lisboa|porto)\b/i, "pt"],
  [/\b(italy|milan|rome)\b/i, "it"],
  [/\b(luxembourg)\b/i, "lu"],
  [/\b(uae|united arab emirates|dubai|abu dhabi)\b/i, "ae"],
  [/\b(saudi|riyadh|jeddah)\b/i, "sa"],
  [/\b(qatar|doha)\b/i, "qa"],
  [/\b(egypt|cairo)\b/i, "eg"],
  [/\b(tunisia|tunisie|tunis)\b/i, "tn"],
  [/\b(senegal|sénégal|dakar)\b/i, "sn"],
  [/\b(australia|sydney|melbourne)\b/i, "au"],
  [/\b(india|bangalore|bengaluru|mumbai|delhi)\b/i, "in"],
  [/\b(singapore)\b/i, "sg"],
  [/\b(usa|united states|new york|san francisco|chicago|boston|seattle|austin)\b/i, "us"],
];

/** Best-effort country code from a free-text location ("Casablanca, Morocco" -> "ma"); null when unsure. */
export function guessCountry(location: string | null | undefined): string | null {
  if (!location?.trim()) return null;
  for (const [pattern, code] of COUNTRY_HINTS) if (pattern.test(location)) return code;
  return null;
}

export interface SalaryFields {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
}

const AMOUNT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** "45,000-60,000 EUR / year"; null when the job states no salary. */
export function formatSalary(job: SalaryFields): string | null {
  const { salaryMin: min, salaryMax: max } = job;
  let amount: string;
  if (min !== null && max !== null) amount = min === max ? AMOUNT.format(min) : `${AMOUNT.format(min)}-${AMOUNT.format(max)}`;
  else if (min !== null) amount = `From ${AMOUNT.format(min)}`;
  else if (max !== null) amount = `Up to ${AMOUNT.format(max)}`;
  else return null;
  const currency = job.salaryCurrency?.trim().toUpperCase() || null;
  const period = job.salaryPeriod ? (PERIOD_SUFFIX[job.salaryPeriod.toUpperCase()] ?? `/ ${job.salaryPeriod.toLowerCase()}`) : null;
  return [amount, currency, period].filter(Boolean).join(" ");
}

/** Yearly equivalent of the job's best known salary figure (max, else min); null when unknown. */
export function annualSalary(job: SalaryFields): number | null {
  const amount = job.salaryMax ?? job.salaryMin;
  if (amount === null || amount === undefined) return null;
  const period = (job.salaryPeriod?.toUpperCase() ?? "YEAR") as SalaryPeriod;
  const factor = ANNUAL_FACTOR[period];
  if (!factor) return null;
  return amount * factor;
}

export type ScoreBand = "STRONG" | "GOOD" | "WEAK";

/** Deterministic band for the score badge (the model's verdict is shown separately). */
export function scoreBand(score: number): { band: ScoreBand; label: string; className: string } {
  if (score >= 75) return { band: "STRONG", label: "Strong match", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" };
  if (score >= 55) return { band: "GOOD", label: "Partial match", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
  return { band: "WEAK", label: "Weak match", className: "bg-muted text-muted-foreground" };
}

/** Every distinct {{placeholder}} in a text, in order of appearance. */
export function findPlaceholders(text: string | null | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/\{\{\s*([^{}]{1,80}?)\s*\}\}/g)) seen.add(`{{${match[1]}}}`);
  return [...seen];
}

/** "rtl" when Arabic-script letters outnumber Latin letters (Arabic and Darija documents). */
export function textDirection(text: string | null | undefined): "rtl" | "ltr" {
  if (!text) return "ltr";
  const arabic = (text.match(/[؀-ۿݐ-ݿࢠ-ࣿ]/g) ?? []).length;
  const latin = (text.match(/[A-Za-zÀ-ɏ]/g) ?? []).length;
  return arabic > latin ? "rtl" : "ltr";
}

/** Only http(s) links are ever rendered as links (job data comes from third parties). */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** File-name friendly slug: "Senior Data Analyst at Acme" -> "senior-data-analyst-at-acme". */
export function slugify(value: string, max = 60): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "job";
}

export interface InterviewQuestion {
  question: string;
  category: string;
  why: string;
  answer: string;
  basedOn: string | null;
}

export interface InterviewPrepRecord {
  v: 1;
  language: string;
  questions: InterviewQuestion[];
  questionsToAsk: string[];
  tips: string[];
  generatedAt: string;
}

/** Reads a stored interviewPrep JSON value defensively (older or partial shapes become null). */
export function parseInterviewPrep(value: unknown): InterviewPrepRecord | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<InterviewPrepRecord>;
  if (!Array.isArray(v.questions)) return null;
  const questions = v.questions
    .filter((q): q is InterviewQuestion => Boolean(q && typeof q === "object" && typeof (q as InterviewQuestion).question === "string"))
    .map((q) => ({
      question: q.question,
      category: typeof q.category === "string" ? q.category : "ROLE",
      why: typeof q.why === "string" ? q.why : "",
      answer: typeof q.answer === "string" ? q.answer : "",
      basedOn: typeof q.basedOn === "string" ? q.basedOn : null,
    }));
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter((s): s is string => typeof s === "string") : []);
  return {
    v: 1,
    language: typeof v.language === "string" ? v.language : "EN",
    questions,
    questionsToAsk: strings(v.questionsToAsk),
    tips: strings(v.tips),
    generatedAt: typeof v.generatedAt === "string" ? v.generatedAt : "",
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  MOTIVATION: "Motivation",
  BEHAVIORAL: "Behavioral",
  TECHNICAL: "Technical",
  ROLE: "Role fit",
  COMPANY: "Company",
  SALARY: "Salary and logistics",
};

export function questionCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

/** Markdown version of an interview prep (Copy / download .md). */
export function interviewPrepToMarkdown(prep: InterviewPrepRecord, job: { title: string; company: string | null }): string {
  const lines: string[] = [`# Interview preparation: ${job.title}${job.company ? ` at ${job.company}` : ""}`, ""];
  prep.questions.forEach((q, i) => {
    lines.push(`## ${i + 1}. ${q.question}`, "", `*${questionCategoryLabel(q.category)}. Why they ask: ${q.why}*`, "", q.answer.trim(), "");
    if (q.basedOn) lines.push(`> Based on: ${q.basedOn}`, "");
  });
  if (prep.questionsToAsk.length) {
    lines.push("## Questions to ask them", "", ...prep.questionsToAsk.map((q) => `- ${q}`), "");
  }
  if (prep.tips.length) lines.push("## Tips", "", ...prep.tips.map((t) => `- ${t}`), "");
  return lines.join("\n").trim() + "\n";
}

export interface MatchAnalysisRecord {
  v: 1;
  summary: string;
  strengths: string[];
  gaps: string[];
  keywords: string[];
  verdict: "APPLY" | "CONSIDER" | "SKIP";
  recommendation: string;
  scoredAt: string;
}

/** Reads a stored matchAnalysis JSON value defensively. */
export function parseMatchAnalysis(value: unknown): MatchAnalysisRecord | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<MatchAnalysisRecord>;
  if (typeof v.summary !== "string") return null;
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter((s): s is string => typeof s === "string") : []);
  const verdict = v.verdict === "APPLY" || v.verdict === "SKIP" ? v.verdict : "CONSIDER";
  return {
    v: 1,
    summary: v.summary,
    strengths: strings(v.strengths),
    gaps: strings(v.gaps),
    keywords: strings(v.keywords),
    verdict,
    recommendation: typeof v.recommendation === "string" ? v.recommendation : "",
    scoredAt: typeof v.scoredAt === "string" ? v.scoredAt : "",
  };
}

export const VERDICT_LABELS: Record<MatchAnalysisRecord["verdict"], string> = {
  APPLY: "Worth applying",
  CONSIDER: "Consider it",
  SKIP: "Probably skip",
};
