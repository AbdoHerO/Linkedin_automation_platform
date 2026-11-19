"use client";

import { ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/app/status-badge";
import { CarouselStatusBadge } from "@/components/carousel/carousel-status";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useServerAction } from "@/hooks/use-server-action";

import { deleteCarouselAction } from "./actions";
import { DateTime } from "@/components/app/date-time";

export interface CarouselRow {
  id: string;
  title: string;
  topic: string;
  language: string;
  status: string;
  slides: number;
  updatedAt: string;
  post: { id: string; status: string } | null;
}

export function CarouselList({ rows }: { rows: CarouselRow[] }) {
  const remove = useServerAction(deleteCarouselAction, { success: "Carousel deleted." });
  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Carousel</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden md:table-cell">Slides</TableHead>
            <TableHead className="hidden md:table-cell">Post</TableHead>
            <TableHead className="hidden lg:table-cell">Updated</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="max-w-md">
                <Link href={`/carousels/${row.id}`} className="block space-y-0.5">
                  <span className="block truncate font-medium hover:underline">{row.title}</span>
                  <span className="block truncate text-xs text-muted-foreground" dir="auto">
                    {row.topic}
                  </span>
                </Link>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <CarouselStatusBadge status={row.status} />
                  <Badge variant="outline">{row.language}</Badge>
                </div>
              </TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">{row.slides}</TableCell>
              <TableCell className="hidden md:table-cell">
                {row.post ? (
                  <Link href={`/studio/posts/${row.post.id}`} className="inline-flex items-center gap-1 hover:underline">
                    <StatusBadge status={row.post.status} />
                    <ExternalLink className="size-3 text-muted-foreground" />
                  </Link>
                ) : (
                  <span className="text-xs text-muted-foreground">Not prepared</span>
                )}
              </TableCell>
              <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                <DateTime value={row.updatedAt} format="date" />
              </TableCell>
              <TableCell>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${row.title}`}>
                      <Trash2 />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this carousel?</AlertDialogTitle>
                      <AlertDialogDescription>
                        The carousel and its slides are removed from the studio. A post already prepared from it stays in AI Content Studio.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction disabled={remove.pending} onClick={() => remove.run(row.id)}>
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
