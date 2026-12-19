import { Art, IndustryGrid } from "@/components/Storefront";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { storefrontPackageWhere } from "@/lib/storefront";
import { PackageCard, packageCardSelect, IndustryCards, industryCardSelect } from "@/components/app/PackageCard";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { flagEnabled, SETTING_KEYS } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PackagesPage() {
  const industries = await prisma.industry.findMany({ where: { isActive: true }, select: industryCardSelect, orderBy: { sortOrder: "asc" } });
  const cs = await prisma.package.findMany({ where: { kind: "CS_COMPLIANCE", ...storefrontPackageWhere }, select: packageCardSelect });
  const other = industries.filter(row => !row.packages.length);
  const customPackageEnabled = await flagEnabled(SETTING_KEYS.customPackageEnabled, true);
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 py-10">
        <section className="banner">
          <div><h1 className="text-3xl font-semibold">Business packages</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Each package lists the exact services included. Government fees are shown separately.</p>
            
          </div>
          <Art scene="packages" />
        </section>
        <h2 className="text-2xl font-bold">Industry packages</h2>
        <IndustryCards industries={industries} />
        {cs.length > 0 && <section className="mt-10">
          <h2 className="text-2xl font-bold">Compliance packages</h2>
          <div className="package-grid">{cs.map(pkg => <PackageCard key={pkg.id} pkg={pkg} />)}</div>
        </section>}
        {customPackageEnabled && <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-secondary p-6">
          <div><h2 className="text-xl font-bold">Need a different combination?</h2><p className="mt-1 text-sm">Choose the services your business needs.</p></div>
          <Button asChild><Link href="/packages/custom">Build a custom package</Link></Button>
        </div>}
        {other.length > 0 && <section className="mt-10">
          <h2 className="text-2xl font-bold">Other industries</h2>
          <p className="mt-2 text-sm text-muted-foreground">No packages are available for these industries yet.</p>
          <IndustryGrid industries={other} />
        </section>}
      </main>
      <SiteFooter />
    </>
  );
}
