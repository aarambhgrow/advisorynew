"use client";
import { ReceiptText, Award } from "lucide-react";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";

type ProfileResponse = {
  invoices: { id: string; invoiceNumber: string; kind: string; order: { orderNumber: string } }[];
  certificates: { id: string; orderNumber: string; certificateAssetId: string | null; acknowledgementNumber: string | null }[];
};

export default function DownloadsPage() {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<ProfileResponse>("/api/v1/customer/profile").then(setData).catch((err: Error) => setError(err.message));
  }, []);
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return <LoadingSkeleton rows={3} />;
  return (
    <div>
      <PageHeader title="Download centre" description="Download invoices, receipts and certificates for your orders." />
      <div className="portal-columns">
      <section className="portal-files">
      <h2><ReceiptText size={22}/>Invoices and receipts <span className="portal-count">{data.invoices.length}</span></h2>
      <div className="customer-downloads">
        {data.invoices.length === 0 ? <EmptyState title="No invoices yet" /> : data.invoices.map((invoice) => (
          <a key={invoice.id} className="block text-sm text-primary underline-offset-4 hover:underline" href={`/api/v1/invoices/${invoice.id}`}><span>{invoice.kind.replaceAll("_"," ")} {invoice.invoiceNumber}<small className="mt-1 block text-muted-foreground">Order {invoice.order.orderNumber}</small></span></a>
        ))}
      </div>
      </section>
      <section className="portal-files">
      <h2><Award size={22}/>Certificates <span className="portal-count">{data.certificates.filter(item=>item.certificateAssetId).length}</span></h2>
      <div className="customer-downloads">
        {!data.certificates.some(item => item.certificateAssetId) ? <EmptyState title="No certificates yet" /> : data.certificates.map((certificate) => certificate.certificateAssetId ? (
          <Button key={certificate.id} variant="link" onClick={async () => {
            const signed = await api<{ url: string }>(`/api/v1/media/${certificate.certificateAssetId}/token`);
            window.location.href = signed.url;
          }}>{certificate.orderNumber} certificate</Button>
        ) : null)}
      </div>
      </section>
      </div>
    </div>
  );
}
