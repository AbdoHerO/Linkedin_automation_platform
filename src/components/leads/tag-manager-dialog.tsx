"use client";

import { Tags, Trash2 } from "lucide-react";
import { useState } from "react";

import { createTagAction, deleteTagAction, updateTagAction } from "@/app/(app)/engagement/people/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { TAG_COLOR_CLASSES, TAG_COLOR_NAMES } from "./constants";
import { TagBadge } from "./tag-badge";

export interface TagRow {
  id: string;
  name: string;
  color: string;
  leads: number;
}

function ColorSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-32" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TAG_COLOR_NAMES.map((c) => (
          <SelectItem key={c} value={c}>
            <span className={cn("size-2.5 rounded-full", TAG_COLOR_CLASSES[c].dot)} aria-hidden />
            {c[0].toUpperCase() + c.slice(1)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function TagEditor({ tag }: { tag: TagRow }) {
  const [name, setName] = useState(tag.name);
  const update = useServerAction(updateTagAction, { success: "Tag updated" });
  const remove = useServerAction(deleteTagAction);
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <TagBadge name={tag.name} color={tag.color} className="me-1" />
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name.trim() !== tag.name && void update.run(tag.id, { name })}
        className="h-7 w-40"
        aria-label={`Rename ${tag.name}`}
        maxLength={40}
      />
      <ColorSelect value={tag.color} onChange={(color) => void update.run(tag.id, { color })} label={`Colour of ${tag.name}`} />
      <span className="text-xs text-muted-foreground tabular-nums">
        {tag.leads} {tag.leads === 1 ? "person" : "people"}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        className="ms-auto"
        disabled={remove.pending}
        onClick={() => {
          if (window.confirm(`Delete the tag "${tag.name}"? It is removed from ${tag.leads} ${tag.leads === 1 ? "person" : "people"}; they stay in your list.`)) void remove.run(tag.id);
        }}
        aria-label={`Delete ${tag.name}`}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

export function TagManagerDialog({ tags }: { tags: TagRow[] }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("slate");
  const create = useServerAction(createTagAction, { onSuccess: () => setName("") });

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Tags /> Tags
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Tags</DialogTitle>
          <DialogDescription>Create, rename and colour tags (recruiter, mentor, referral…). Deleting a tag removes it from people but keeps them in your list.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void create.run({ name, color });
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New tag name" className="h-8 w-48" maxLength={40} aria-label="New tag name" />
          <ColorSelect value={color} onChange={setColor} label="New tag colour" />
          <PendingButton type="submit" size="sm" pending={create.pending} disabled={!name.trim()}>
            Add tag
          </PendingButton>
        </form>
        {tags.length ? (
          <ul className="divide-y">
            {tags.map((t) => (
              <TagEditor key={`${t.id}-${t.name}-${t.color}`} tag={t} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No tags yet.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
