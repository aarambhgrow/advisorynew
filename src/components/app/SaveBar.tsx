"use client";

import { Button } from "@/components/ui/button";

export function SaveBar({
  dirty,
  saving,
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  saving?: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  if (!dirty) return null;
  return (
    <div className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card/95 px-4 py-3 backdrop-blur">
      <p className="text-sm text-muted-foreground">You have unsaved changes.</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onDiscard}>Discard</Button>
        <Button onClick={onSave} disabled={saving}>{saving ? "Saving..." : "Save changes"}</Button>
      </div>
    </div>
  );
}
