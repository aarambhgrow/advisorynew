"use client";
import { FileUp } from "lucide-react";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

type DocumentRow = {
  id: string;
  name: string;
  category: string;
  status: string;
  currentVersion: number;
  expiresAt?: string | null;
  versions?: { assetId: string; versionNumber: number }[];
};

const selectClass = "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ documents: DocumentRow[] }>("/api/v1/documents");
    setDocuments(data.documents);
  }
  useEffect(() => { load().catch((error: Error) => setMessage(error.message)); }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const csrf = document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
    const response = await fetch("/api/v1/documents", { method: "POST", body: form, credentials: "include", headers: { "x-csrf-token": decodeURIComponent(csrf) } });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Upload failed");
      return;
    }
    setMessage("Document saved to the vault");
    target.reset();
    await load();
  }

  return (
    <div>
      <PageHeader title="Document vault" description="Upload files or reuse an approved document." />
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
      <div className="portal-columns">
      <form className="customer-form" onSubmit={event => { void onSubmit(event).catch(err => setMessage(err.message)); }}>
        <h2><FileUp size={21}/>Save a document</h2>
        <label>Document name<Input name="name" placeholder="Document name" /></label>
        <label>Document type<Input name="category" placeholder="Document type" defaultValue="GENERAL" /></label>
        <label className="col-span-full">Upload a file<Input type="file" name="file" /></label>
        <label className="col-span-full">Reuse a document<select name="reuseDocumentId" className={selectClass} defaultValue="">
          <option value="">Reuse an approved document of the same type</option>
          {documents.filter((document) => document.status === "APPROVED" && (!document.expiresAt || new Date(document.expiresAt) > new Date())).map((document) => (
            <option key={document.id} value={document.id}>{document.name} · {document.category}</option>
          ))}
        </select></label>
        <Button>Save to vault</Button>
      </form>
      <div className="portal-list space-y-3">
        <h2>Saved documents <span className="portal-count">{documents.length}</span></h2>
        {documents.length === 0 ? <EmptyState title="No documents yet" /> : documents.map((document) => (
          <div key={document.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{document.name}</p>
              <StatusBadge value={document.status} />
            </div>
            <p className="text-sm text-muted-foreground">{document.category} · Version {document.currentVersion}{document.expiresAt ? ` · expires ${new Date(document.expiresAt).toLocaleDateString()}` : ""}</p>
            {(document.versions || []).map((version) => (
              <Button key={version.versionNumber} variant="link" onClick={async () => {
                const signed = await api<{ url: string }>(`/api/v1/media/${version.assetId}/token`);
                window.location.href = signed.url;
              }}>Download version {version.versionNumber}</Button>
            ))}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
