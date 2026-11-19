import { afterEach, describe, expect, it } from "vitest";

import { generatePostDraft } from "@/agents/content-agent";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { dispatchDueJobs } from "@/services/dispatcher";
import { enqueueJob, schedulePost } from "@/services/jobs";
import { setPolicyMode } from "@/services/policies";
import { createPost, getPost } from "@/services/posts";
import { createFromTemplate, createWorkflow, setAutoPublish, setWorkflowEnabled } from "@/services/workflows/crud";
import { cancelExecution, processExecution, retryExecution, startExecution } from "@/services/workflows/engine";

import { connectLinkedIn, createUser } from "../helpers/db";
import { mockClaude } from "../helpers/anthropic-mock";
import { mockLinkedIn } from "../helpers/linkedin-mock";
import { makeApprovedPost } from "../helpers/posts";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const validDraft = {
  title: "Proposal time",
  hooks: [
    { formulaId: 17, formulaName: "Time Anchor", text: "Writing a proposal used to take me 5 hours. It now takes 20 minutes.", why: "Real ratio" },
    { formulaId: 12, formulaName: "The Comparison", text: "A $12,000 tool vs a weekend.", why: "Contrast" },
    { formulaId: 3, formulaName: "Mistake Confession", text: "{{your number}} is what formatting cost me.", why: "Trust" },
  ],
  recommendedHookIndex: 0,
  recommendationReason: "The ratio is believable.",
  content: "Writing a proposal used to take me 5 hours. It now takes 20 minutes.\n\nWe stopped rewriting the pricing table — we leverage one robust template.\n\nWhat's the one document you'd delete?",
  cta: "What's the one document you'd delete?",
  hashtags: ["sales", "proposals"],
  category: "CASE_STUDY",
  targetAudience: "Agency owners",
  tone: "direct",
  needsInput: [],
  firstCommentLink: null,
  notes: [],
};

describe("AI generation (mocked Claude) and validation", () => {
  it("generates, humanizes and saves a draft with metadata and usage tracking", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: validDraft }));
    restores.push(claude.restore);
    const res = await generatePostDraft({ userId: user.id }, { idea: "cut proposal time", language: "EN", length: "MEDIUM", save: true });
    expect(res.post).not.toBeNull();
    const post = await getPost(user.id, res.post!.id);
    expect(post.currentVersion!.content).not.toContain("—");
    expect(post.currentVersion!.content).not.toMatch(/\bleverage\b|\brobust\b/i);
    expect(post.currentVersion!.content).toContain("we use one solid template");
    expect(post.currentVersion!.hashtags).toEqual(["sales", "proposals"]);
    expect((post.currentVersion!.hookAlternatives as unknown[]).length).toBe(3);
    const usage = await db.aIUsage.findFirstOrThrow({ where: { userId: user.id } });
    expect(usage.status).toBe("SUCCESS");
    expect(usage.promptKey).toBe("post-writer");
    expect(Number(usage.costUsd)).toBeGreaterThan(0);
    // Prompt-injection hygiene: untrusted rules are part of every system prompt.
    expect(claude.calls[0].system).toContain("untrusted_input");
    expect(claude.calls[0].fallbacks).toBe("default");
  });

  it("rejects invalid AI output after one repair attempt and records it", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: { title: "missing everything" } }));
    restores.push(claude.restore);
    await expect(generatePostDraft({ userId: user.id }, { idea: "x idea", language: "EN", length: "MEDIUM", save: true })).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT" });
    expect(claude.calls).toHaveLength(2);
    expect(await db.post.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.aIUsage.count({ where: { userId: user.id, status: "INVALID_OUTPUT" } })).toBe(2);
  });

  it("surfaces refusals without saving anything", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: null, stop_reason: "refusal" }));
    restores.push(claude.restore);
    await expect(generatePostDraft({ userId: user.id }, { idea: "x idea", language: "EN", length: "MEDIUM", save: true })).rejects.toMatchObject({ code: "AI_REFUSAL" });
  });

  it("respects the GENERATE_CONTENT policy", async () => {
    const user = await createUser();
    await setPolicyMode(user.id, "GENERATE_CONTENT", "MANUAL_ONLY");
    const claude = mockClaude(() => ({ parsed_output: validDraft }));
    restores.push(claude.restore);
    await expect(generatePostDraft({ userId: user.id, automated: true }, { idea: "x idea", language: "EN", length: "MEDIUM", save: true })).rejects.toMatchObject({ code: "POLICY_BLOCKED" });
    expect(claude.calls).toHaveLength(0);
  });
});

describe("workflow engine (Module 9)", () => {
  it("runs a weekly report workflow end-to-end and records execution history", async () => {
    const user = await createUser();
    const wf = await createFromTemplate(user.id, "weekly-report", "UTC");
    const execution = await startExecution(user.id, wf.id, { triggerType: "MANUAL", triggeredBy: "USER" });
    const result = await processExecution(execution.id);
    expect(result.status).toBe("SUCCEEDED");
    const saved = await db.workflowExecution.findUniqueOrThrow({ where: { id: execution.id }, include: { logs: true } });
    expect(saved.status).toBe("SUCCEEDED");
    expect(saved.logs.length).toBeGreaterThan(3);
    expect(await db.report.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.notification.count({ where: { userId: user.id, type: "REPORT_READY" } })).toBe(1);
  });

  it("prevents duplicate executions for the same trigger key and concurrent manual runs", async () => {
    const user = await createUser();
    const wf = await createFromTemplate(user.id, "weekly-report", "UTC");
    await setWorkflowEnabled(user.id, wf.id, true);
    const a = await startExecution(user.id, wf.id, { triggerType: "SCHEDULE", triggeredBy: "SCHEDULE", idempotencyKey: "slot-1" });
    const b = await startExecution(user.id, wf.id, { triggerType: "SCHEDULE", triggeredBy: "SCHEDULE", idempotencyKey: "slot-1" });
    expect(a.id).toBe(b.id);
    await expect(startExecution(user.id, wf.id, { triggerType: "MANUAL", triggeredBy: "USER" })).rejects.toBeInstanceOf(AppError);
  });

  it("stops on a failing step, then retries from the failed step", async () => {
    const user = await createUser();
    const wf = await createWorkflow(user.id, {
      name: "Draft then notify",
      triggerType: "MANUAL",
      steps: [
        { actionType: "NOTIFY", config: { title: "Starting" } },
        { actionType: "CREATE_DRAFT", config: { idea: "Write about our onboarding change" } },
        { actionType: "NOTIFY", config: { title: "Done" } },
      ],
    });
    let fail = true;
    const claude = mockClaude(() => (fail ? { parsed_output: null, stop_reason: "refusal" } : { parsed_output: validDraft }));
    restores.push(claude.restore);
    const execution = await startExecution(user.id, wf.id, { triggerType: "MANUAL", triggeredBy: "USER" });
    expect((await processExecution(execution.id)).status).toBe("FAILED");
    const failed = await db.workflowExecution.findUniqueOrThrow({ where: { id: execution.id } });
    expect(failed.currentStep).toBe(1);
    expect(await db.notification.count({ where: { userId: user.id, type: "WORKFLOW_FAILED" } })).toBe(1);

    fail = false;
    const retry = await retryExecution(user.id, execution.id);
    expect(retry.currentStep).toBe(1);
    expect((await processExecution(retry.id)).status).toBe("SUCCEEDED");
    expect(await db.post.count({ where: { userId: user.id } })).toBe(1);
    // The first NOTIFY step was not executed again on retry.
    expect(await db.notification.count({ where: { userId: user.id, title: "Starting" } })).toBe(1);
  });

  it("supports cancellation of a queued execution", async () => {
    const user = await createUser();
    const wf = await createFromTemplate(user.id, "weekly-report", "UTC");
    const execution = await startExecution(user.id, wf.id, { triggerType: "MANUAL", triggeredBy: "USER" });
    await cancelExecution(user.id, execution.id);
    expect((await processExecution(execution.id)).status).toBe("SKIPPED");
    expect((await db.workflowExecution.findUniqueOrThrow({ where: { id: execution.id } })).status).toBe("CANCELLED");
  });

  it("never schedules or publishes automatically unless auto-publish is explicitly enabled", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const wf = await createFromTemplate(user.id, "schedule-approved", "UTC");
    await setWorkflowEnabled(user.id, wf.id, true);
    const execution = await startExecution(user.id, wf.id, { triggerType: "APPROVED_DRAFT", triggeredBy: "SYSTEM", context: { trigger: { type: "APPROVED_DRAFT", postId: post.id } } });
    await processExecution(execution.id);
    expect((await getPost(user.id, post.id)).status).toBe("APPROVED");
    const logs = await db.workflowExecutionLog.findMany({ where: { executionId: execution.id, level: "WARN" } });
    expect(logs.some((l) => l.message.includes("automatic publishing is not enabled"))).toBe(true);

    await expect(setAutoPublish(user.id, wf.id, true, "yes")).rejects.toBeInstanceOf(AppError);
    await setAutoPublish(user.id, wf.id, true, "ENABLE AUTO-PUBLISH");
    // Policy PUBLISH_POST is still APPROVAL_REQUIRED by default -> scheduling is blocked by policy.
    const second = await startExecution(user.id, wf.id, { triggerType: "APPROVED_DRAFT", triggeredBy: "SYSTEM", idempotencyKey: "second", context: { trigger: { type: "APPROVED_DRAFT", postId: post.id } } });
    expect((await processExecution(second.id)).status).toBe("FAILED");
    expect((await getPost(user.id, post.id)).status).toBe("APPROVED");
  });
});

describe("scheduler & jobs", () => {
  it("enqueues idempotently and only schedules approved posts", async () => {
    const user = await createUser();
    const a = await enqueueJob({ userId: user.id, type: "CHECK_CONNECTIONS", runAt: new Date(), idempotencyKey: "k1" });
    const b = await enqueueJob({ userId: user.id, type: "CHECK_CONNECTIONS", runAt: new Date(), idempotencyKey: "k1" });
    expect(a.id).toBe(b.id);
    await connectLinkedIn(user.id);
    const draft = await createPost(user.id, { title: "T", origin: "MANUAL", content: "not approved", source: "MANUAL_EDIT" });
    await expect(schedulePost(user.id, draft.id, new Date(Date.now() + 3_600_000), { scheduledBy: "USER" })).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
  });

  it("dispatches a due scheduled post exactly once", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const job = await schedulePost(user.id, post.id, new Date(Date.now() + 60_000), { scheduledBy: "USER" });
    await db.scheduledJob.update({ where: { id: job.id }, data: { runAt: new Date(Date.now() - 1000) } });
    const mock = mockLinkedIn((call) => (call.url.endsWith("/rest/posts") ? { status: 201, headers: { "x-restli-id": "urn:li:share:99" } } : { status: 404 }));
    restores.push(mock.restore);
    const [first, second] = await Promise.all([dispatchDueJobs({ workerId: "w1" }), dispatchDueJobs({ workerId: "w2" })]);
    expect(mock.calls.filter((c) => c.url.endsWith("/rest/posts"))).toHaveLength(1);
    expect(first.failures + second.failures).toBe(0);
    expect((await getPost(user.id, post.id)).status).toBe("PUBLISHED");
    expect((await db.scheduledJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("COMPLETED");
  });
});
