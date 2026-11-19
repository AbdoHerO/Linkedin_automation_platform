"use client";

import { RotateCcw } from "lucide-react";

import { ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      title="This page could not be loaded"
      description={
        <>
          Your data is safe — drafts, approvals and schedules are stored in the database. {error.digest ? <span className="font-mono text-xs">(ref {error.digest})</span> : null}
        </>
      }
      action={
        <Button variant="outline" onClick={reset}>
          <RotateCcw /> Try again
        </Button>
      }
    />
  );
}
