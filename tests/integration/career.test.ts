import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { analyzeCv, countJobsByStage, deleteJob, getJob, prepareInterview, setJobStage, writeCoverLetter, writeTailoredCv } from "@/services/career";
import { addJobFromText, findJobs } from "@/services/job-search";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";

/**
 * Jobs section end to end against the database, with Claude and JSearch faked:
 * CV → targets prefilled → add a job (extract + score) → JSearch search (save, score, update, never resurrect)
 * → stages → tailored CV, cover letter, interview prep. Nothing is ever sent to an employer or to LinkedIn.
 */

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
  delete process.env.JSEARCH_API_KEY;
});

const CV_TEXT = [
  "Sara Demo — Data analyst, Casablanca",
  "Experience",
  "2022-03 – Present · Data analyst, Atlas Retail: built 14 Power BI dashboards used by 60 store managers; cut the weekly reporting time from 6 hours to 40 minutes with SQL.",
  "2020-09 – 2022-02 · Junior analyst, Maghreb Logistics: cleaned delivery data in Python, found 9% of late deliveries came from two depots.",
  "Education: Master in statistics, Université Hassan II, 2020.",
  "Skills: SQL, Power BI, Python, Excel. Languages: Arabic, French, English.",
].join("\n");

const AD_TEXT = [
  "Senior Data Analyst — Acme Analytics (Casablanca, hybrid)",
  "You will build the dashboards our sales teams rely on and own the weekly KPI review.",
  "Requirements: 4+ years with SQL, Power BI, stakeholder management. dbt is a plus.",
  "Salary: 180,000 - 240,000 MAD per year.",
].join("\n");

const cvReading = (isCv = true) => ({
  isCv,
  cvText: "",
  summary: "Data analyst with four years in retail and logistics reporting.",
  currentTitle: "Data analyst",
  seniority: "mid",
  yearsOfExperience: 4.2,
  skills: ["SQL", "Power BI", "Python", "Excel"],
  roles: [
    { title: "Data analyst", company: "Atlas Retail", start: "2022-03", end: "Present", highlights: ["14 Power BI dashboards for 60 store managers"] },
    { title: "Junior analyst", company: "Maghreb Logistics", start: "2020-09", end: "2022-02", highlights: ["Found 9% of late deliveries came from two depots"] },
  ],
  education: [{ degree: "Master in statistics", school: "Université Hassan II", year: "2020" }],
  industries: ["Retail", "Logistics"],
  languages: [{ language: "Arabic", level: null }, { language: "French", level: null }, { language: "English", level: null }],
  locations: ["Casablanca"],
  strengths: ["Dashboards used every week by 60 managers"],
  gaps: ["No dbt or cloud warehouse experience shown"],
  suggestedRoles: ["Data analyst", "BI analyst", "Reporting analyst", "Analytics engineer"],
  notes: isCv ? [] : ["This is a job advertisement, not a CV."],
});

const extract = (isJobAd = true) => ({
  isJobAd,
  reason: isJobAd ? "" : "This is a login page.",
  title: isJobAd ? "Senior Data Analyst" : "",
  company: "Acme Analytics",
  location: "Casablanca",
  workMode: "HYBRID",
  employmentType: "Full-time",
  salaryMin: 240000,
  salaryMax: 180000,
  salaryCurrency: "mad",
  salaryPeriod: "YEAR",
  applyUrl: "javascript:alert(1)",
});

const match = (ref: string, score: number) => ({
  ref,
  score,
  summary: "Strong on SQL and Power BI; dbt is missing.",
  strengths: ["SQL: weekly reporting cut from 6 hours to 40 minutes"],
  gaps: ["dbt"],
  missingKeywords: ["dbt", "stakeholder management", "DBT"],
  verdict: score >= 70 ? "APPLY" : "CONSIDER",
  recommendation: "Lead with the 60 store managers who use your dashboards.",
});

/** One fake Claude for the whole Jobs section; each prompt is recognised by its system text. */
function fakeClaude(opts: { isCv?: boolean; isJobAd?: boolean; score?: number } = {}) {
  const claude = mockClaude(({ system, messages }) => {
    const sys = system.map((s) => s.text).join("\n");
    const content = messages[0]?.content;
    const user = Array.isArray(content) ? content.map((b) => (b as { text?: string }).text ?? "").join("\n") : String(content ?? "");
    if (sys.includes("You read ONE person's CV")) return { parsed_output: cvReading(opts.isCv ?? true) };
    if (sys.includes("You extract the facts of ONE job advertisement")) return { parsed_output: extract(opts.isJobAd ?? true) };
    if (sys.includes("careful career adviser")) {
      const refs = [...new Set(user.match(/\bJ\d+\b/g) ?? [])];
      return { parsed_output: { matches: refs.map((ref) => match(ref, opts.score ?? 82)) } };
    }
    if (sys.includes("You tailor ONE person's CV"))
      return { parsed_output: { markdown: "# Sara Demo\n\nData analyst · SQL · Power BI\n\n- Cut weekly reporting from 6 hours to 40 minutes", changes: ["Moved Power BI first"], needsInput: [], notes: ["The ad asks for dbt."] } };
    if (sys.includes("You write ONE cover letter"))
      return { parsed_output: { markdown: "Dear Acme Analytics team,\n\nI cut weekly reporting from 6 hours to 40 minutes at {{company you admire}}.", changes: [], needsInput: [{ placeholder: "{{company you admire}}", question: "Which company?" }], notes: [] } };
    if (sys.includes("You prepare ONE person"))
      return {
        parsed_output: {
          questions: [
            { question: "Tell me about a dashboard people actually used.", category: "BEHAVIORAL", why: "The role owns the KPI review.", answer: "At Atlas Retail, 60 store managers used my dashboards every week.", basedOn: "Atlas Retail" },
            { question: "  ", category: "TECHNICAL", why: "", answer: "", basedOn: null },
          ],
          questionsToAsk: ["Who owns the KPI definitions today?"],
          tips: ["Bring numbers."],
          needsInput: [],
        },
      };
    throw new Error(`Unexpected prompt: ${sys.slice(0, 80)}`);
  });
  restores.push(claude.restore);
  return claude;
}

/** A fake JSearch endpoint: records each request and answers with the given jobs. */
function fakeJSearch(jobs: unknown[], status = 200) {
  const requests: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
    return new Response(JSON.stringify(status === 200 ? { status: "OK", request_id: "req-1", data: jobs } : { message: "Invalid API key" }), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: fetchFn, requests };
}

const rawJob = (id: string, title: string) => ({
  job_id: id,
  job_title: title,
  employer_name: "Acme Analytics",
  job_publisher: "LinkedIn",
  job_employment_type: "Full-time",
  job_apply_link: `https://acme.example.com/jobs/${id}/apply`,
  job_description: "We need SQL and Power BI.\nHybrid: 2 days in the office.",
  job_is_remote: false,
  job_posted_at_datetime_utc: "2026-11-20T08:00:00.000Z",
  job_location: "Casablanca, Morocco",
  job_city: "Casablanca",
  job_country: "MA",
  job_min_salary: 180_000,
  job_max_salary: 240_000,
  job_salary_period: "YEAR",
});

const searchFilters = { query: "Data analyst", location: "Casablanca", country: "ma", workMode: "ANY" as const, datePosted: "week" as const };

async function withCv(userId: string) {
  fakeClaude();
  await analyzeCv({ userId }, { text: CV_TEXT });
}

describe("My CV", () => {
  it("reads the CV, keeps only its text and prefills the targets the owner has not set", async () => {
    const user = await createUser();
    const claude = fakeClaude();
    const res = await analyzeCv({ userId: user.id }, { text: CV_TEXT });
    expect(res).toMatchObject({ seniority: "mid", skills: 4, prefilledTargets: true });

    const profile = await db.careerProfile.findUniqueOrThrow({ where: { userId: user.id } });
    expect(profile.cvText).toContain("Atlas Retail");
    expect(profile.cvFileName).toBeNull();
    expect(profile.targetRoles).toEqual(["Data analyst", "BI analyst", "Reporting analyst"]);
    expect(profile.experienceLevel).toBe("mid");
    expect(claude.calls).toHaveLength(1);

    // A second reading never overwrites targets the owner already has.
    await db.careerProfile.update({ where: { userId: user.id }, data: { targetRoles: ["Analytics engineer"] } });
    await analyzeCv({ userId: user.id }, { text: CV_TEXT });
    expect((await db.careerProfile.findUniqueOrThrow({ where: { userId: user.id } })).targetRoles).toEqual(["Analytics engineer"]);
  });

  it("saves nothing when the text is too short or is not a CV", async () => {
    const user = await createUser();
    const claude = fakeClaude({ isCv: false });
    await expect(analyzeCv({ userId: user.id }, { text: "Data analyst." })).rejects.toThrow(/too short for a CV/);
    expect(claude.calls).toHaveLength(0);
    await expect(analyzeCv({ userId: user.id }, { text: AD_TEXT.repeat(3) })).rejects.toThrow(/does not look like a CV.*job advertisement/);
    expect(await db.careerProfile.findUnique({ where: { userId: user.id } })).toBeNull();
  });
});

describe("Add a job", () => {
  it("without a CV: saved with the extracted facts, unsafe links dropped, no score", async () => {
    const user = await createUser();
    fakeClaude();
    const res = await addJobFromText({ userId: user.id }, { text: AD_TEXT, url: "https://careers.acme.example.com/jobs/42" });
    expect(res).toMatchObject({ title: "Senior Data Analyst", duplicate: false, scored: false, scoringNote: "Add your CV to get a match score." });

    const job = await getJob(user.id, res.jobId);
    expect(job).toMatchObject({ source: "MANUAL", stage: "SAVED", company: "Acme Analytics", workMode: "HYBRID", salaryMin: 180000, salaryMax: 240000, salaryCurrency: "MAD", matchScore: null });
    expect(job.applyUrl).toBe("https://careers.acme.example.com/jobs/42"); // javascript: link replaced by the source page

    // The same link again is recognised, not added twice.
    const again = await addJobFromText({ userId: user.id }, { text: AD_TEXT, url: "https://careers.acme.example.com/jobs/42" });
    expect(again).toMatchObject({ jobId: res.jobId, duplicate: true });
    expect(await db.jobOpportunity.count({ where: { userId: user.id } })).toBe(1);
  });

  it("with a CV: scored with reasons and de-duplicated missing keywords", async () => {
    const user = await createUser();
    await withCv(user.id);
    const res = await addJobFromText({ userId: user.id }, { text: AD_TEXT });
    expect(res).toMatchObject({ scored: true, scoringNote: null });

    const job = await getJob(user.id, res.jobId);
    expect(job.matchScore).toBe(82);
    expect(job.matchAnalysis).toMatchObject({ verdict: "APPLY", keywords: ["dbt", "stakeholder management"], gaps: ["dbt"] });
  });

  it("refuses text that is not one job ad", async () => {
    const user = await createUser();
    fakeClaude({ isJobAd: false });
    await expect(addJobFromText({ userId: user.id }, { text: AD_TEXT })).rejects.toThrow(/does not look like a single job ad, so nothing was added\. This is a login page\./);
    expect(await db.jobOpportunity.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("Find jobs (JSearch)", () => {
  it("is off without JSEARCH_API_KEY and reports a refused key plainly", async () => {
    const user = await createUser();
    await expect(findJobs({ userId: user.id }, searchFilters, fakeJSearch([]))).rejects.toMatchObject({ code: "CONFIG_MISSING" });

    process.env.JSEARCH_API_KEY = "test-jsearch-key-not-real";
    const refused = fakeJSearch([], 403);
    const error = await findJobs({ userId: user.id }, searchFilters, refused).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).message).toMatch(/JSearch refused the request \(HTTP 403\).*Invalid API key/);
    expect(await db.jobOpportunity.count({ where: { userId: user.id } })).toBe(0);
  });

  it("saves new jobs and scores them; a later search updates them and never brings back a deleted one", async () => {
    const user = await createUser();
    await withCv(user.id);
    process.env.JSEARCH_API_KEY = "test-jsearch-key-not-real";

    const first = fakeJSearch([rawJob("A1", "Data Analyst"), rawJob("B2", "BI Analyst"), rawJob("A1", "Data Analyst (duplicate)")]);
    const res = await findJobs({ userId: user.id }, searchFilters, first);
    expect(res).toMatchObject({ received: 3, kept: 2, added: 2, updated: 0, scored: 2, scoringNote: null });
    expect(first.requests).toHaveLength(1);
    expect(new URL(first.requests[0].url).host).toBe("jsearch.p.rapidapi.com");
    expect(first.requests[0].headers["X-RapidAPI-Key"]).toBe("test-jsearch-key-not-real");

    const saved = await db.jobOpportunity.findMany({ where: { userId: user.id }, orderBy: { externalId: "asc" } });
    expect(saved.map((j) => [j.source, j.externalId, j.stage, j.matchScore])).toEqual([
      ["JSEARCH", "A1", "NEW", 82],
      ["JSEARCH", "B2", "NEW", 82],
    ]);
    expect((await db.careerProfile.findUniqueOrThrow({ where: { userId: user.id } })).lastSearchAt).not.toBeNull();

    await deleteJob(user.id, saved[1].id);
    const second = await findJobs({ userId: user.id }, searchFilters, fakeJSearch([rawJob("A1", "Data Analyst II"), rawJob("B2", "BI Analyst")]));
    expect(second).toMatchObject({ added: 0, updated: 1, scored: 0 });
    expect((await getJob(user.id, saved[0].id)).title).toBe("Data Analyst II");
    await expect(getJob(user.id, saved[1].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps results without a CV and says why they are not scored", async () => {
    const user = await createUser();
    process.env.JSEARCH_API_KEY = "test-jsearch-key-not-real";
    const res = await findJobs({ userId: user.id }, searchFilters, fakeJSearch([rawJob("C3", "Data Analyst")]));
    expect(res).toMatchObject({ added: 1, scored: 0, scoringNote: "Add your CV to get a match score for each job." });
  });
});

describe("Tracking and documents", () => {
  it("moves a job through the stages and records when you applied", async () => {
    const user = await createUser();
    fakeClaude();
    const { jobId } = await addJobFromText({ userId: user.id }, { text: AD_TEXT });

    const applied = await setJobStage(user.id, jobId, "APPLIED");
    expect(applied.appliedAt).not.toBeNull();
    const interview = await setJobStage(user.id, jobId, "INTERVIEW");
    expect(interview.appliedAt).toBe(applied.appliedAt); // the first application date is kept
    expect(await countJobsByStage(user.id)).toMatchObject({ INTERVIEW: 1, SAVED: 0 });

    // Another account never sees or changes it.
    const other = await createUser();
    await expect(setJobStage(other.id, jobId, "DISMISSED")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("writes a tailored CV, a cover letter and interview prep from the real CV only", async () => {
    const user = await createUser();
    const noCv = await createUser();
    fakeClaude();
    const { jobId: orphan } = await addJobFromText({ userId: noCv.id }, { text: AD_TEXT });
    await expect(writeTailoredCv({ userId: noCv.id }, orphan)).rejects.toBeInstanceOf(AppError);

    await withCv(user.id);
    const { jobId } = await addJobFromText({ userId: user.id }, { text: AD_TEXT });
    const claude = fakeClaude();

    const cv = await writeTailoredCv({ userId: user.id }, jobId);
    expect(cv).toEqual({ placeholders: [], notes: ["Moved Power BI first", "The ad asks for dbt."] });
    const letter = await writeCoverLetter({ userId: user.id }, jobId);
    expect(letter.placeholders).toEqual(["{{company you admire}}"]);
    const prep = await prepareInterview({ userId: user.id }, jobId);
    expect(prep.placeholders).toEqual([]);

    const job = await getJob(user.id, jobId);
    expect(job.tailoredCv).toContain("6 hours to 40 minutes");
    expect(job.coverLetter).toContain("Dear Acme Analytics team");
    expect(job.interviewPrep).toMatchObject({ v: 1, questions: [{ category: "BEHAVIORAL", basedOn: "Atlas Retail" }], questionsToAsk: ["Who owns the KPI definitions today?"] });
    expect((job.interviewPrep as { questions: unknown[] }).questions).toHaveLength(1); // the empty question is dropped

    // The CV and its reading travel to Claude as context for every document.
    for (const call of claude.calls) expect(`${call.system}\n${call.user}`).toContain("Atlas Retail");
  });
});
