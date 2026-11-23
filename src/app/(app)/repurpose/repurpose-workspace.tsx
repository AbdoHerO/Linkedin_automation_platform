"use client";

import { Repeat2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { RepurposeSessionView } from "@/services/repurpose";

import { analyzeSourceAction, deleteSessionAction, draftIdeaAction } from "./actions";
import { SessionView } from "./session-view";
import { SourceInput } from "./source-input";
import { DateTime } from "@/components/app/date-time";

export function RepurposeWorkspace({
  sessions,
  initialSessionId,
  defaultLanguage,
  defaultAudience,
  aiConfigured,
  youtubeExplanation,
}: {
  sessions: RepurposeSessionView[];
  initialSessionId: string | null;
  defaultLanguage: string;
  defaultAudience: string;
  aiConfigured: boolean;
  youtubeExplanation: string;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(initialSessionId);
  const [unsaved, setUnsaved] = useState<RepurposeSessionView | null>(null);
  const [draftingId, setDraftingId] = useState<string | null>(null);

  const analyze = useServerAction(analyzeSourceAction, {
    success: (d) => (d.saved ? `Found ${d.session.found}.` : "Nothing in this source stands alone as a post."),
    onSuccess: (d) => {
      if (d.saved && d.sessionId) {
        setUnsaved(null);
        setSelectedId(d.sessionId);
      } else {
        setUnsaved(d.session);
      }
    },
  });
  const draft = useServerAction(draftIdeaAction, {
    success: null,
    onSuccess: (d) =>
      toast.success(d.needsInput ? `Draft saved. It needs ${d.needsInput} fact(s) from you.` : "Draft saved in AI Content Studio.", {
        action: { label: "Open", onClick: () => router.push(`/studio/posts/${d.postId}`) },
      }),
  });
  const remove = useServerAction(deleteSessionAction, {
    success: "Session deleted.",
    onSuccess: () => setSelectedId(null),
  });

  const selected = unsaved ?? sessions.find((s) => s.sessionId === selectedId) ?? sessions[0] ?? null;
  const isSaved = !unsaved && Boolean(selected);

  return (
    <div className="space-y-8">
      <SourceInput
        aiConfigured={aiConfigured}
        analyzing={analyze.pending}
        defaultLanguage={defaultLanguage}
        defaultAudience={defaultAudience}
        youtubeExplanation={youtubeExplanation}
        onAnalyze={(request) => analyze.run(request)}
      />

      {sessions.length > 1 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">Recent sessions</h2>
          <div className="flex flex-wrap gap-2">
            {sessions.map((s) => {
              const drafted = [...s.week, ...s.alternatives].filter((i) => i.postId).length;
              const active = !unsaved && s.sessionId === selected?.sessionId;
              return (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => {
                    setUnsaved(null);
                    setSelectedId(s.sessionId);
                  }}
                  className={cn("max-w-xs rounded-lg border px-3 py-2 text-start text-sm transition-colors hover:bg-muted/60", active && "border-primary ring-2 ring-ring/40")}
                >
                  <span className="block truncate font-medium" dir="auto">
                    {s.source.title}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <DateTime value={s.createdAt} format="date" />
                    <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                      {s.week.length} planned · {drafted} drafted
                    </Badge>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {selected ? (
        <SessionView
          session={selected}
          saved={isSaved}
          draftingId={draftingId}
          draftPending={draft.pending}
          onDraft={(ideaId) => {
            setDraftingId(ideaId);
            void draft.run(ideaId);
          }}
          onDelete={(sessionId) => void remove.run(sessionId)}
          deleting={remove.pending}
        />
      ) : (
        <EmptyState
          icon={Repeat2}
          title="No repurposing sessions yet"
          description={
            <>
              Paste a transcript, newsletter or article, or upload a file. Claude extracts first and plans second; you then draft one post at a time and approve it in the{" "}
              <Link href="/content?filter=review" className="underline">
                Approval Center
              </Link>
              .
            </>
          }
        />
      )}
    </div>
  );
}
