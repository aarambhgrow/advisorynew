import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Layers } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { formatInr } from "@/lib/money";
import { storefrontPackageWhere } from "@/lib/storefront";
import { imageUrl, serviceImageSelect } from "./ServiceCard";

const illustrations = new Set([
  "food-manufacturing", "restaurant-cloud-kitchen", "ecommerce-d2c", "textile-apparel",
]);

export function packageArtwork(industry: {slug: string} | null) {
  return industry && illustrations.has(industry.slug) ? `/images/packages/${industry.slug}.png` : null;
}

export const packageCardSelect = {
  id: true, name: true, slug: true, tier: true, finalPricePaise: true,
  image: serviceImageSelect,
  industry: { select: { name: true, slug: true } },
  items: {
    select: { quantity: true, service: { select: { name: true } } },
    orderBy: { service: { name: "asc" } },
  },
} satisfies Prisma.PackageSelect;

export const industryCardSelect = {
  slug: true, name: true, description: true,
  packages: {
    where: storefrontPackageWhere,
    orderBy: { finalPricePaise: "asc" },
    select: packageCardSelect,
  },
} satisfies Prisma.IndustrySelect;

type Card = Prisma.PackageGetPayload<{ select: typeof packageCardSelect }>;
export type CardIndustry = Prisma.IndustryGetPayload<{ select: typeof industryCardSelect }>;

export function PackageCard({ pkg, options = 1, expanded = false, children }: {
  pkg: Card;
  options?: number;
  expanded?: boolean;
  children?: React.ReactNode;
}) {
  const { industry, items } = pkg;
  const artwork = imageUrl(pkg.image) || packageArtwork(industry);
  const compare = options > 1 && industry;
  const title = industry && pkg.name === industry.name + " " + pkg.tier.replaceAll("_", " ") ? industry.name : pkg.name;
  const shown = expanded ? items : items.slice(0, 4);
  return (
    <Link className="package-card" href={compare ? `/packages/${industry.slug}` : `/packages/item/${pkg.slug}`}>
      <div className="package-cover">
        {artwork ? <Image src={artwork} alt="" width={800} height={450} sizes="(min-width: 1024px) 460px, (min-width: 640px) 50vw, 100vw" />
          : <Layers size={54} strokeWidth={1.4} aria-hidden />}
        <span>{pkg.tier === "CS" ? "Compliance" : pkg.tier.replaceAll("_", " ")}</span>
      </div>
      <div className="package-body">
        <h3>{title}</h3>
        <p className="mt-2 text-sm font-medium text-muted-foreground">{items.length} {items.length === 1 ? "service" : "services"} included</p>
        <ul className="my-4 space-y-2 text-sm">
          {shown.map(({service, quantity}, index) => (
            <li key={index} className="flex gap-2">
              <Check aria-hidden size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-green-700" />
              <span>{quantity > 1 ? quantity + " × " : ""}{service.name}</span>
            </li>
          ))}
          {shown.length < items.length && <li className="pl-6 font-medium text-primary">+ {items.length - shown.length} more</li>}
        </ul>
        {children}
        <div className="package-action">
          <strong>{compare && <small>From </small>}{formatInr(pkg.finalPricePaise).replace(/\.00$/, "")}</strong>
          <span>{compare ? "Compare plans" : "View package"} <ArrowRight size={18} aria-hidden /></span>
        </div>
      </div>
    </Link>
  );
}

export function IndustryCards({industries}: {industries: CardIndustry[]}) {
  const active = industries.filter(row => row.packages.length);
  return active.length ? (
    <div className="package-grid">
      {active.map(row => <PackageCard key={row.slug} pkg={row.packages[0]} options={row.packages.length} />)}
    </div>
  ) : <p className="notice">No industry packages are available yet.</p>;
}

