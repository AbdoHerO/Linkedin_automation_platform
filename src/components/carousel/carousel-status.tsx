import { StatusBadge } from "@/components/app/status-badge";

const STATUS_VIEW: Record<string, { tone: string; label: string }> = {
  DRAFT: { tone: "DRAFT", label: "Draft" },
  COPY_APPROVED: { tone: "APPROVED", label: "Copy approved" },
  PDF_READY: { tone: "SCHEDULED", label: "PDF ready" },
  POSTED: { tone: "PUBLISHED", label: "Posted" },
};

export function CarouselStatusBadge({ status }: { status: string }) {
  const view = STATUS_VIEW[status] ?? { tone: status, label: status };
  return <StatusBadge status={view.tone} label={view.label} />;
}
