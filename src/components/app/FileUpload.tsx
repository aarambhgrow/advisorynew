"use client";

import { Input } from "@/components/ui/input";

export function FileUpload({
  id,
  accept,
  onFile,
  label = "Upload file",
}: {
  id: string;
  accept?: string;
  onFile: (file: File | null) => void;
  label?: string;
}) {
  return (
    <label className="block space-y-1.5 text-sm" htmlFor={id}>
      <span className="font-medium">{label}</span>
      <Input id={id} type="file" accept={accept} onChange={(event) => onFile(event.target.files?.[0] || null)} />
    </label>
  );
}
