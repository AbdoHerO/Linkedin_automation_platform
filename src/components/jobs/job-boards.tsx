"use client";

import { ExternalLink, Globe } from "lucide-react";

import { boardUrl, JOB_BOARDS, type BoardRegion } from "@/lib/jobs/boards";

const FRANCE = /\b(france|paris|lyon|marseille|toulouse|lille|nantes|bordeaux|grenoble|nice|rennes|strasbourg|montpellier)\b/i;

/**
 * "Also search on": opens the main job boards in a new tab with the same keywords and place. The app does not
 * read those sites; add the ads you like with "Add a job".
 */
export function JobBoardsRow({ query, place }: { query: string; place: string }) {
  const first: BoardRegion = FRANCE.test(place) ? "FR" : "MA";
  const order: BoardRegion[] = first === "FR" ? ["FR", "INTL", "MA"] : ["MA", "INTL", "FR"];
  const boards = [...JOB_BOARDS].sort((a, b) => order.indexOf(a.region) - order.indexOf(b.region));
  return (
    <nav aria-label="Search on job boards" className="flex flex-wrap items-center gap-1.5 px-1">
      <span className="me-1 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
        <Globe className="size-3.5" aria-hidden /> Also search on
      </span>
      {boards.map((b) => (
        <a
          key={b.id}
          href={boardUrl(b, query, place)}
          target="_blank"
          rel="noopener noreferrer"
          title={b.note ?? (b.search ? `Search "${query.trim() || "jobs"}" on ${b.name}` : `Open ${b.name}`)}
          className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-xs ring-1 ring-black/[0.06] transition hover:text-primary hover:ring-primary/30 dark:ring-white/10"
        >
          {b.name}
          <ExternalLink className="size-3 opacity-60" aria-hidden />
        </a>
      ))}
    </nav>
  );
}
