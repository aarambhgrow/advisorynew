import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, ArrowLeft, SlidersHorizontal } from "lucide-react";
import { Art } from "@/components/Storefront";
import { packageArtwork } from "@/components/app/PackageCard";
import { imageUrl, serviceImageSelect } from "@/components/app/ServiceCard";
import { flagEnabled, SETTING_KEYS } from "@/lib/settings";
import { storefrontPackageWhere } from "@/lib/storefront";
import { priceCheckoutLine, summariseCheckout } from "@/modules/pricing/engine";
import { Summary } from "../../Summary";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { prisma } from "@/lib/db";
import { formatInr } from "@/lib/money";
import { BuyButton } from "@/components/BuyButton";

export const dynamic = "force-dynamic";

export default async function PackageDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pkg = await prisma.package.findFirst({
    where: { slug, ...storefrontPackageWhere },
    include: { items: { include: { service: true }, orderBy: {service:{name:"asc"}} }, industry: true, image: serviceImageSelect },
  });
  if (!pkg) notFound();
  const custom = await flagEnabled(SETTING_KEYS.customPackageEnabled, true);
  const art = imageUrl(pkg.image) || packageArtwork(pkg.industry);
  const line = priceCheckoutLine({ title: pkg.name, quantity: 1, packageServices: pkg.items,
    packageFinalPricePaise: pkg.finalPricePaise, packageGstRateBps: pkg.gstRateBps, packageGstTreatment: pkg.gstTreatment });
  const tier = pkg.tier.replaceAll("_"," ");
  const title = pkg.industry && pkg.name === pkg.industry.name+" "+tier ? pkg.industry.name : pkg.name;
  return <>
    <SiteHeader />
    <main className="store mx-auto max-w-6xl px-5 pb-16">
      <section className="banner">
        <div>
          <Link href="/packages" className="mb-6 inline-flex items-center gap-2 text-sm hover:underline"><ArrowLeft size={16}/>All packages</Link>
          <p className="eyebrow text-xs font-bold tracking-widest">{tier} PACKAGE</p>
          <h1 className="mt-3 before:hidden!">{title}</h1>
          <p className="mt-4 max-w-xl">{pkg.description}</p>
        </div>
        {art ? <Image src={art} alt="" width={480} height={300} priority className="mx-auto max-h-64 w-full rounded-2xl object-cover"/> : <Art scene="packages" />}
      </section>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_365px]">
        <section>
          <h2 className="text-2xl font-bold">What’s included <span className="ml-1 rounded-full bg-secondary px-3 py-1 text-base">{pkg.items.length}</span></h2>
          <p className="mt-2 text-muted-foreground">{pkg.inclusionsNote}</p>
          <ul className="my-5 divide-y rounded-2xl border px-5">
            {pkg.items.map(({id,service,quantity}) => <li key={id} className="flex gap-4 py-5">
              <CheckCircle2 className="shrink-0 text-green-700" size={21}/>
              <div><h3 className="font-bold">{service.name}{quantity>1 && " × "+quantity}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{service.shortDescription}</p></div>
            </li>)}
          </ul>
          {[[ "Who this package is for", pkg.eligibility ], ["Package terms",pkg.terms]].map(([label,body]) => body && <details className="border-b py-4" key={label}>
            <summary className="cursor-pointer font-semibold text-primary">{label}</summary><p className="mt-3 whitespace-pre-line">{body}</p>
          </details>)}
        </section>
        <aside className="package-summary">
          <div><h2 className="font-semibold">Package price</h2><p className="mt-1 text-3xl font-bold text-primary">{formatInr(pkg.finalPricePaise)}</p></div>
          <Summary totals={summariseCheckout([line])} pending={line.governmentLater}/>
          <BuyButton packageId={pkg.id}/>
          {custom && <Link href="/packages/custom" className="flex items-center justify-center gap-2 text-sm font-semibold text-primary hover:underline"><SlidersHorizontal size={16}/>Build a custom package</Link>}
        </aside>
      </div>
    </main>
    <SiteFooter />
  </>;
}
