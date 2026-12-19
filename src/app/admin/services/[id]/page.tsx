"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { ServiceEditor, type ServiceDraft } from "@/components/admin/ServiceEditor";
import { api } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";

export default function ServiceDetailPage() {
  const params = useParams<{ id: string }>();
  const user = useSessionUser();
  const [service, setService] = useState<ServiceDraft | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [canSeeCost, setCanSeeCost] = useState(false);
  useEffect(() => {
    api<{ services: ServiceDraft[]; categories: { id: string; name: string }[]; canSeeCost: boolean }>(`/api/v1/admin/services?id=${params.id}`).then((data) => {
      setService(data.services.find((row) => row.id === params.id) || data.services[0] || null);
      setCategories(data.categories);
      setCanSeeCost(data.canSeeCost);
    });
  }, [params.id]);
  if (!service) return <LoadingSkeleton />;
  return (
    <div className="space-y-4">
      <PageHeader title={service.name} description={can(user, "services.edit") ? "Edit catalogue details, pricing, and visibility." : "Catalogue details, pricing, and visibility."} />
      <ServiceEditor service={service} categories={categories} canSeeCost={canSeeCost} markupBps={3000} readOnly={!can(user, "services.edit")} onSaved={() => undefined} />
    </div>
  );
}
