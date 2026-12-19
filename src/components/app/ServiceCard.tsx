import Link from "next/link";
import Image from "next/image";
import { ArrowRight, FileCheck2 } from "lucide-react";
import { inr } from "@/lib/client";

type ServiceImage = { id: string; visibility: string; approvedAt: Date | null; mimeType: string } | null;

export const serviceImageSelect = { select: { id: true, visibility: true, approvedAt: true, mimeType: true } } as const;

export function imageUrl(image: ServiceImage) {
  return image?.visibility === "CMS" && image.approvedAt && ["image/jpeg","image/png","image/webp"].includes(image.mimeType)
    ? "/api/v1/media/" + image.id : null;
}

export function ServiceCard({ href, name, description, pricePaise, governmentLabel, image }: {
  href: string; name: string; description?: string;
  pricePaise?: number | null; governmentLabel?: string; image: ServiceImage;
}) {
  const url = imageUrl(image);
  return (
    <Link href={href} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:border-[var(--brand-orange)] hover:shadow-md">
      {url ? <Image src={url} alt="" width={640} height={360} sizes="(min-width: 1024px) 370px, (min-width: 640px) 50vw, 100vw" className="aspect-video w-full object-cover" />
        : <div className="flex items-center gap-3 bg-secondary px-5 py-4 text-primary"><FileCheck2 size={32} strokeWidth={1.5} aria-hidden /></div>}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl leading-tight font-bold">{name}</h3>
        <p className="mt-2 mb-5 text-sm leading-6 text-muted-foreground">{description}</p>
        <div className="mt-auto border-t pt-4 text-primary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-2xl">{pricePaise != null ? inr(pricePaise).replace(/\.00$/, "") : "Price on request"}</strong>
            <span className="inline-flex items-center gap-1 text-sm font-semibold group-hover:underline">View details <ArrowRight size={19} className="text-[var(--brand-orange)]" /></span>
          </div>
          {governmentLabel && <p className="mt-2 text-xs text-muted-foreground">Government fee: {governmentLabel}</p>}
        </div>
      </div>
    </Link>
  );
}
