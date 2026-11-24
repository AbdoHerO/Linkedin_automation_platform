"use client";

import {
  Archive,
  CopyPlus,
  Download,
  ExternalLink,
  FileText,
  History,
  ImageIcon,
  Info,
  RotateCcw,
  Save,
  SearchCheck,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Wand,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DateTime } from "@/components/app/date-time";
import { CopyButton } from "@/components/app/copy-button";
import { DetectorPanel, type DetectorSummaryView } from "@/components/app/detector-panel";
import { DiffReview } from "@/components/app/diff-review";
import { CharCount, isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { approveNowAction } from "../../../content/actions";
import type { DiffSegment } from "@/lib/text/diff";
import { AUDIT_LABELS } from "@/lib/content/audit-criteria";

import { CATEGORY_OPTIONS } from "../../generate-form";

import {
  applyHumanizeAction,
  archiveAction,
  auditAction,
  deleteAssetAction,
  duplicateAction,
  proposeHumanizeAction,
  restoreVersionAction,
  saveVersionAction,
  setFormatAction,
  updateMetaAction,
} from "./actions";

export interface HookAlt {
  formulaId: number;
  formulaName: string;
  text: string;
  why: string;
}

export interface EditorPost {
  id: string;
  title: string;
  status: string;
  category: string;
  language: string;
  tone: string;
  targetAudience: string;
  format: string;
  origin: string;
  qualityScore: number | null;
  humanScore: number | null;
  linkedinPostUrl: string | null;
  scheduledAt: string | null;
  current: {
    id: string;
    versionNumber: number;
    content: string;
    hashtags: string[];
    cta: string;
    hookAlternatives: HookAlt[];
    selectedHookIndex: number | null;
    detectorReport: Record<string, unknown> | null;
    auditReport: Record<string, unknown> | null;
    aiMetadata: Record<string, unknown> | null;
    changeNote: string | null;
    contentHash: string;
  } | null;
  versions: Array<{ id: string; versionNumber: number; source: string; changeNote: string | null; createdAt: string; contentHash: string; humanScore: number | null; qualityScore: number | null; content: string }>;
  approvals: Array<{ id: string; status: string; postVersionId: string | null; createdAt: string; decidedAt: string | null; decisionNote: string | null; invalidationReason: string | null }>;
  attempts: Array<{ id: string; status: string; startedAt: string; errorMessage: string | null; linkedinPostUrl: string | null }>;
  assets: Array<{ id: string; kind: string; fileName: string; mimeType: string; sizeBytes: number; altText: string | null }>;
}

interface Proposal {
  original: string;
  proposed: string;
  segments: DiffSegment[];
  aiChanges: Array<{ original: string; revised: string; reason: string }>;
  before: DetectorSummaryView;
  after: DetectorSummaryView;
  versionId: string;
  deterministic: { artefactsRemoved: number; report: { structures: Array<{ name: string; count: number; fix: string }> } };
}

interface AuditReportView {
  overallScore: number;
  summary: string;
  criteria: Array<{ criterion: keyof typeof AUDIT_LABELS; score: number; finding: string }>;
  suggestions: Array<{ severity: string; issue: string; suggestion: string }>;
  unsubstantiatedClaims: Array<{ claim: string; whyRisky: string }>;
  disclaimer?: string;
}

const LOCKED = ["PUBLISHING", "PUBLISHED"];

function replaceFirstLine(content: string, hook: string): string {
  const lines = content.split("\n");
  lines[0] = hook;
  return lines.join("\n");
}

export function PostEditor({ post, aiConfigured, canPublish }: { post: EditorPost; aiConfigured: boolean; canPublish: boolean }) {
  const router = useRouter();
  const locked = LOCKED.includes(post.status);
  const v = post.current;
  const [content, setContent] = useState(v?.content ?? "");
  const [hashtags, setHashtags] = useState((v?.hashtags ?? []).join(", "));
  const [cta, setCta] = useState(v?.cta ?? "");
  const [selectedHook, setSelectedHook] = useState<number | null>(v?.selectedHookIndex ?? null);
  const [meta, setMeta] = useState({ title: post.title, category: post.category, language: post.language, tone: post.tone, targetAudience: post.targetAudience });
  const [aiRewrite, setAiRewrite] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dir = isRtlLanguage(meta.language) ? "rtl" : "ltr";
  const tags = useMemo(() => hashtags.split(/[,\s]+/).map((t) => t.replace(/^#/, "").trim()).filter(Boolean), [hashtags]);
  const dirty = v ? content !== v.content || tags.join(",") !== v.hashtags.join(",") || cta !== v.cta : content.length > 0;
  const placeholders = useMemo(() => [...new Set(content.match(/\{\{[^}]{1,60}\}\}/g) ?? [])], [content]);
  const pendingApproval = post.approvals.find((a) => a.status === "PENDING" && a.postVersionId === v?.id);
  const validApproval = post.approvals.find((a) => a.status === "APPROVED" && a.postVersionId === v?.id);
  const detector = (v?.detectorReport?.after ?? null) as DetectorSummaryView | null;
  const audit = (v?.auditReport ?? null) as AuditReportView | null;
  const needsInput = (v?.aiMetadata?.needsInput ?? []) as Array<{ placeholder: string; question: string }>;
  const firstCommentLink = (v?.aiMetadata?.firstCommentLink ?? null) as string | null;

  const save = useServerAction(saveVersionAction, {
    success: (d) => (d.changed ? `Saved version ${d.versionNumber}${d.invalidated ? " — previous approval invalidated" : ""}.` : "No changes to save."),
  });
  const saveMeta = useServerAction(updateMetaAction, { success: "Details updated." });
  const propose = useServerAction(proposeHumanizeAction, { success: null, onSuccess: (p) => setProposal(p as unknown as Proposal) });
  const applyH = useServerAction(applyHumanizeAction, {
    success: (d) => `Humanized version ${d.versionNumber} saved.`,
    onSuccess: () => setProposal(null),
  });
  const runAudit = useServerAction(auditAction, { success: (d) => `Audit complete: ${d.overallScore}/100.` });
  const askApproval = useServerAction(approveNowAction, { success: "Approved. Publish it now or schedule it." });
  const duplicate = useServerAction(duplicateAction, { success: "Duplicated.", onSuccess: (d) => router.push(`/studio/posts/${d.postId}`) });
  const restore = useServerAction(restoreVersionAction, { success: (d) => `Restored as version ${d.versionNumber}.` });
  const archive = useServerAction(archiveAction, { success: "Post archived.", onSuccess: () => router.push("/studio") });
  const setFormat = useServerAction(setFormatAction, { success: "Format updated." });
  const removeAsset = useServerAction(deleteAssetAction, { success: "File removed." });

  // Keep local editor state in sync when the server sends a new version, but never overwrite text typed after
  // the last save (the refreshed version can arrive while the person is already typing again).
  const [syncedVersion, setSyncedVersion] = useState(v?.id);
  const [syncedContent, setSyncedContent] = useState(v?.content ?? "");
  const [submittedContent, setSubmittedContent] = useState<string | null>(null);
  if (v && v.id !== syncedVersion) {
    const typedSince = content !== syncedContent && content !== submittedContent && content !== v.content;
    setSyncedVersion(v.id);
    setSyncedContent(v.content);
    setSubmittedContent(null);
    if (!typedSince) {
      setContent(v.content);
      setHashtags(v.hashtags.join(", "));
      setCta(v.cta);
    }
  }

  const upload = async (file: File) => {
    const kind = post.format === "VIDEO" ? "VIDEO" : post.format === "DOCUMENT" ? "DOCUMENT" : "IMAGE";
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    form.set("postId", post.id);
    if (kind === "DOCUMENT") form.set("title", file.name.replace(/\.pdf$/i, ""));
    setUploading(true);
    try {
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? "Upload failed.");
      toast.success("File attached (approval reset for the new version).");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const truncated = content.length > 210;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <Link href="/content" className="text-xs text-muted-foreground hover:underline">
            ← Content
          </Link>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{post.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusBadge status={post.status} />
            <span>v{v?.versionNumber ?? 0}</span>
            <span>·</span>
            <span>{humanizeEnum(post.origin)}</span>
            <span>·</span>
            <span className="font-mono" title="SHA-256 of the publishable content (bound to approvals)">
              #{v?.contentHash.slice(0, 10)}
            </span>
            {pendingApproval ? <Badge variant="outline">Awaiting approval</Badge> : null}
            {validApproval ? <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400">Approved version</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {post.linkedinPostUrl ? (
            <Button variant="outline" asChild>
              <a href={post.linkedinPostUrl} target="_blank" rel="noreferrer">
                <ExternalLink /> View on LinkedIn
              </a>
            </Button>
          ) : null}
          {!locked && !validApproval && !pendingApproval ? (
            <PendingButton
              pending={askApproval.pending}
              disabled={dirty || placeholders.length > 0 || !post.current}
              onClick={() => post.current && askApproval.run({ postId: post.id, versionId: post.current.id })}
              title={dirty ? "Save your changes first" : placeholders.length ? "Fill in the missing facts first" : undefined}
            >
              <ShieldCheck /> Approve
            </PendingButton>
          ) : null}
          {pendingApproval || validApproval ? (
            <Button variant="outline" asChild>
              <Link href={validApproval ? `/content?filter=ready#post-${post.id}` : `/content?filter=review#post-${post.id}`}>
                <Send /> {validApproval ? (canPublish ? "Publish or schedule" : "Back to Content") : "Approve in Content"}
              </Link>
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">More</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => duplicate.run({ postId: post.id })}>
                <CopyPlus /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/api/posts/${post.id}/export?format=md`}>
                  <Download /> Export Markdown
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/api/posts/${post.id}/export?format=txt`}>
                  <FileText /> Export text
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/api/posts/${post.id}/export?format=json`}>
                  <Download /> Export JSON (with versions)
                </a>
              </DropdownMenuItem>
              {!locked ? (
                <DropdownMenuItem variant="destructive" onSelect={() => archive.run({ postId: post.id })}>
                  <Archive /> Archive
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {locked ? (
        <Alert>
          <Info />
          <AlertTitle>This post is {post.status.toLowerCase()}</AlertTitle>
          <AlertDescription>Published content is frozen. Duplicate it to write a new version.</AlertDescription>
        </Alert>
      ) : null}
      {placeholders.length ? (
        <Alert variant="destructive">
          <Info />
          <AlertTitle>Missing facts</AlertTitle>
          <AlertDescription>
            Replace {placeholders.join(", ")} with real information before requesting approval. Nothing is invented on your behalf.
            {needsInput.length ? (
              <ul className="mt-1 list-disc ps-5">
                {needsInput.map((n) => (
                  <li key={n.placeholder}>
                    <code>{n.placeholder}</code>: {n.question}
                  </li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Editor column */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Content</CardTitle>
              <CardDescription>Line 1 is the hook (survives truncation at ~140 chars on mobile). Save creates a new immutable version; any approval of an older version is invalidated.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {v?.hookAlternatives?.length ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Hook options</p>
                  <div className="grid gap-2">
                    {v.hookAlternatives.map((h, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          setContent(replaceFirstLine(content, h.text));
                          setSelectedHook(i);
                        }}
                        className={`rounded-lg border p-3 text-start text-sm transition hover:bg-muted/50 ${selectedHook === i ? "border-[#0A66C2] ring-1 ring-[#0A66C2]" : ""}`}
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <Badge variant="outline">
                            #{h.formulaId} {h.formulaName}
                          </Badge>
                          {selectedHook === i ? <span className="text-xs text-[#0A66C2]">in use</span> : null}
                        </div>
                        <p dir="auto" className="content-text">{h.text}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{h.why}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel htmlFor="content">Post text</FieldLabel>
                  <CharCount value={content} max={3000} warnAt={1300} />
                </div>
                <Textarea id="content" dir={dir} className="content-text min-h-72 font-[inherit] leading-relaxed" value={content} onChange={(e) => setContent(e.target.value)} disabled={locked} maxLength={3000} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="hashtags">Hashtags (max 3)</FieldLabel>
                  <Input id="hashtags" value={hashtags} onChange={(e) => setHashtags(e.target.value)} disabled={locked} placeholder="sales, proposals" />
                  <FieldDescription>Added at the bottom only if not already in the text. Clickable on LinkedIn.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="cta">Call to action</FieldLabel>
                  <Input id="cta" value={cta} onChange={(e) => setCta(e.target.value)} disabled={locked} />
                </Field>
              </div>
              {firstCommentLink ? (
                <p className="text-xs text-muted-foreground">
                  Suggested first comment (links in the body reduce reach): <span className="font-medium">{firstCommentLink}</span>
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <PendingButton pending={save.pending} disabled={locked || !dirty} onClick={() => {
                    setSubmittedContent(content);
                    void save.run({ postId: post.id, content, hashtags: tags, cta: cta || null, selectedHookIndex: selectedHook });
                  }}>
                  <Save /> Save new version
                </PendingButton>
                {dirty && v ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setContent(v.content);
                      setHashtags(v.hashtags.join(", "));
                      setCta(v.cta);
                    }}
                  >
                    <RotateCcw /> Discard changes
                  </Button>
                ) : null}
                <CopyButton text={content + (tags.length ? `\n\n${tags.map((t) => `#${t}`).join(" ")}` : "")} label="Copy post" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="title">Working title</FieldLabel>
                <Input id="title" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>Post type</FieldLabel>
                <Select value={meta.category} onValueChange={(c) => setMeta({ ...meta, category: c })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>Language</FieldLabel>
                <LanguageSelect value={meta.language} onValueChange={(l) => setMeta({ ...meta, language: l })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="tone">Tone</FieldLabel>
                <Input id="tone" value={meta.tone} onChange={(e) => setMeta({ ...meta, tone: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="aud">Target audience</FieldLabel>
                <Input id="aud" value={meta.targetAudience} onChange={(e) => setMeta({ ...meta, targetAudience: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <PendingButton variant="outline" pending={saveMeta.pending} onClick={() => saveMeta.run({ postId: post.id, ...meta })}>
                  Save details
                </PendingButton>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Preview</CardTitle>
              <CardDescription>How the feed truncates before &quot;see more&quot; (~210 characters on desktop).</CardDescription>
            </CardHeader>
            <CardContent>
              <div dir={dir} className="post-preview content-text rounded-xl border bg-card p-4 text-[15px] leading-relaxed shadow-sm">
                {truncated ? (
                  <>
                    {content.slice(0, 210)}
                    <span className="text-muted-foreground">… see more</span>
                    <div className="mt-3 border-t pt-3 text-muted-foreground">{content.slice(210)}</div>
                  </>
                ) : (
                  content
                )}
                {tags.length ? <p className="mt-3 text-[#0A66C2]">{tags.map((t) => `#${t}`).join(" ")}</p> : null}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Side column */}
        <Tabs defaultValue="humanize" className="space-y-3">
          <TabsList className="w-full">
            <TabsTrigger value="humanize">
              <Wand /> Humanize
            </TabsTrigger>
            <TabsTrigger value="audit">
              <SearchCheck /> Audit
            </TabsTrigger>
            <TabsTrigger value="media">
              <ImageIcon /> Media
            </TabsTrigger>
            <TabsTrigger value="history">
              <History /> History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="humanize" className="space-y-3">
            {detector ? <DetectorPanel summary={detector} title="Current version" /> : null}
            <Card>
              <CardContent className="space-y-3 pt-6">
                <p className="text-sm text-muted-foreground">
                  Strips invisible characters, typography and stock AI phrases (port of li-human), then scores five checks. Optional: Claude rewrites the flagged structures. You accept or reject each change.
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={aiRewrite} onCheckedChange={setAiRewrite} disabled={!aiConfigured} /> Also rewrite flagged lines with Claude
                </label>
                <PendingButton pending={propose.pending} disabled={locked || dirty || !v} onClick={() => propose.run({ postId: post.id, aiRewrite })}>
                  <Wand /> Run humanizer
                </PendingButton>
                {dirty ? <p className="text-xs text-muted-foreground">Save your edits first.</p> : null}
              </CardContent>
            </Card>
            {proposal ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Review changes</CardTitle>
                  <CardDescription>
                    {proposal.deterministic.artefactsRemoved} artefacts removed{proposal.aiChanges.length ? `, ${proposal.aiChanges.length} structural rewrites` : ""}. Click a change to toggle it.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <DiffReview
                    segments={proposal.segments}
                    dir={dir}
                    applying={applyH.pending}
                    onApply={(text, accepted, total) => applyH.run({ postId: post.id, text, basedOnVersionId: proposal.versionId, accepted, total })}
                  />
                  {proposal.deterministic.report.structures.length ? (
                    <div className="space-y-1 text-xs">
                      <p className="font-medium">Structural tells flagged</p>
                      <ul className="list-disc ps-4 text-muted-foreground">
                        {proposal.deterministic.report.structures.map((s) => (
                          <li key={s.name}>
                            {s.name} ({s.count}) — {s.fix}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="grid gap-3">
                    <DetectorPanel summary={proposal.before} title="Before" compact />
                    <DetectorPanel summary={proposal.after} title="After (all changes)" compact />
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </TabsContent>

          <TabsContent value="audit" className="space-y-3">
            <Card>
              <CardContent className="space-y-3 pt-6">
                <p className="text-sm text-muted-foreground">12-criteria writing-quality review of the current version. It does not predict reach or virality.</p>
                <PendingButton pending={runAudit.pending} disabled={!aiConfigured || dirty || !v} onClick={() => runAudit.run({ postId: post.id })}>
                  <SearchCheck /> {audit ? "Re-run audit" : "Run audit"}
                </PendingButton>
              </CardContent>
            </Card>
            {audit ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base">
                    Quality <span className="tabular-nums">{audit.overallScore}/100</span>
                  </CardTitle>
                  <CardDescription>{audit.summary}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="space-y-1">
                    {audit.criteria.map((c) => (
                      <div key={c.criterion} className="flex items-start justify-between gap-3 border-b py-1 last:border-0">
                        <div>
                          <p className="font-medium">{AUDIT_LABELS[c.criterion] ?? c.criterion}</p>
                          <p className="text-xs text-muted-foreground">{c.finding}</p>
                        </div>
                        <span className="tabular-nums">{c.score}/10</span>
                      </div>
                    ))}
                  </div>
                  {audit.unsubstantiatedClaims.length ? (
                    <div>
                      <p className="font-medium text-destructive">Unsubstantiated claims</p>
                      <ul className="list-disc ps-4 text-xs">
                        {audit.unsubstantiatedClaims.map((c, i) => (
                          <li key={i}>
                            “{c.claim}” — {c.whyRisky}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <p className="font-medium">Suggestions</p>
                    {audit.suggestions.map((s, i) => (
                      <div key={i} className="rounded-lg border p-2">
                        <StatusBadge status={s.severity === "high" ? "FAILED" : s.severity === "medium" ? "PENDING" : "DRAFT"} label={s.severity} />
                        <p className="mt-1 text-xs">{s.issue}</p>
                        <p className="text-xs text-muted-foreground">→ {s.suggestion}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">{audit.disclaimer}</p>
                </CardContent>
              </Card>
            ) : null}
          </TabsContent>

          <TabsContent value="media" className="space-y-3">
            <Card>
              <CardContent className="space-y-3 pt-6">
                <Field>
                  <FieldLabel>Post format</FieldLabel>
                  <Select value={post.format} onValueChange={(f) => setFormat.run({ postId: post.id, format: f })} disabled={locked}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TEXT">Text only</SelectItem>
                      <SelectItem value="IMAGE">Image (JPG, PNG, GIF)</SelectItem>
                      <SelectItem value="VIDEO">Video (MP4, 75 KB–500 MB)</SelectItem>
                      <SelectItem value="DOCUMENT">Document / carousel (PDF, ≤100 MB)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>Media posts use the LinkedIn Images/Videos/Documents APIs (person-owned uploads are documented; verify with a test post).</FieldDescription>
                </Field>
                {post.format !== "TEXT" ? (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      className="hidden"
                      accept={post.format === "IMAGE" ? "image/jpeg,image/png,image/gif" : post.format === "VIDEO" ? "video/mp4" : "application/pdf"}
                      onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
                    />
                    <PendingButton variant="outline" pending={uploading} disabled={locked} onClick={() => fileRef.current?.click()}>
                      <Upload /> Upload file
                    </PendingButton>
                  </>
                ) : null}
                {post.assets.length ? (
                  <ul className="space-y-2">
                    {post.assets.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
                        <a href={`/api/assets/${a.id}`} target="_blank" rel="noreferrer" className="min-w-0 truncate hover:underline">
                          {a.fileName}
                        </a>
                        <span className="shrink-0 text-xs text-muted-foreground">{(a.sizeBytes / 1024 / 1024).toFixed(1)} MB</span>
                        {!locked ? (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="icon" variant="ghost" aria-label="Remove file">
                                <Trash2 />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove this file?</AlertDialogTitle>
                                <AlertDialogDescription>A new version is created and any approval of the previous version is invalidated.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => removeAsset.run({ assetId: a.id })}>Remove</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : post.format !== "TEXT" ? (
                  <p className="text-xs text-muted-foreground">No file attached yet.</p>
                ) : null}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="space-y-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Versions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {post.versions.map((ver) => (
                  <div key={ver.id} className="rounded-lg border p-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        v{ver.versionNumber} · {humanizeEnum(ver.source)}
                      </span>
                      <span className="text-xs text-muted-foreground"><DateTime value={ver.createdAt} /></span>
                    </div>
                    {ver.changeNote ? <p className="text-xs text-muted-foreground">{ver.changeNote}</p> : null}
                    <p dir="auto" className="mt-1 line-clamp-2 text-xs">{ver.content}</p>
                    {ver.id !== v?.id && !locked ? (
                      <Button size="sm" variant="ghost" className="mt-1" onClick={() => restore.run({ postId: post.id, versionId: ver.id })} disabled={restore.pending}>
                        <RotateCcw /> Restore as new version
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Approvals & publishing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {post.approvals.length === 0 && post.attempts.length === 0 ? <p className="text-xs text-muted-foreground">No approval requested yet.</p> : null}
                {post.approvals.map((a) => (
                  <div key={a.id} className="flex items-start justify-between gap-2 border-b py-1 last:border-0">
                    <div>
                      <StatusBadge status={a.status} />
                      <p className="text-xs text-muted-foreground">
                        v{post.versions.find((x) => x.id === a.postVersionId)?.versionNumber ?? "?"} · <DateTime value={a.createdAt} />
                      </p>
                      {a.invalidationReason ? <p className="text-xs">{a.invalidationReason}</p> : null}
                      {a.decisionNote ? <p className="text-xs">Note: {a.decisionNote}</p> : null}
                    </div>
                  </div>
                ))}
                {post.attempts.map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-2 border-b py-1 last:border-0">
                    <div>
                      <StatusBadge status={t.status} label={`Publish: ${humanizeEnum(t.status)}`} />
                      <p className="text-xs text-muted-foreground"><DateTime value={t.startedAt} /></p>
                      {t.errorMessage ? <p className="text-xs text-destructive">{t.errorMessage}</p> : null}
                    </div>
                    {t.linkedinPostUrl ? (
                      <a className="text-xs underline" href={t.linkedinPostUrl} target="_blank" rel="noreferrer">
                        Open
                      </a>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
