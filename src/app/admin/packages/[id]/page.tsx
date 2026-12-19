"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { PackageBuilder, type BuilderPackage, type BuilderService } from "@/components/admin/PackageBuilder";
import { api } from "@/lib/client";
import { can, useSessionUser } from "@/lib/session-client";

type AdminPackage = BuilderPackage & { industry?: { id: string; name: string } | null };

export default function PackageBuilderPage() {
  const params = useParams<{ id: string }>();
  const user = useSessionUser();
  const [packages, setPackages] = useState<AdminPackage[]>([]);
  const [services, setServices] = useState<BuilderService[]>([]);
  const [canSeeCost, setCanSeeCost] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const data = await api<{ packages: AdminPackage[]; services: BuilderService[]; canSeeCost: boolean }>("/api/v1/admin/packages");
    setPackages(data.packages);
    setServices(data.services);
    setCanSeeCost(data.canSeeCost);
    setLoading(false);
  }

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, []);

  const current = packages.find((pkg) => pkg.id === params.id);
  const family = useMemo(() => {
    if (!current) return [];
    if (current.industryId) return packages.filter((pkg) => pkg.industryId === current.industryId && ["BASIC", "GROWTH", "ULTIMATE", "ULTIMATE_TECHNO"].includes(pkg.tier));
    return [current];
  }, [packages, current]);

  if (loading || !current) return <LoadingSkeleton />;
  return (
    <div className="space-y-4">
      <PageHeader title={current.name} description="Review included services and save changes to each tier separately." />
      <PackageBuilder family={family} services={services} canSeeCost={canSeeCost} readOnly={!can(user, "packages.edit")} onSaved={() => { void load(); }} />
    </div>
  );
}
