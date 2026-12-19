import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Art } from "@/components/Storefront";
import { imageUrl, serviceImageSelect } from "@/components/app/ServiceCard";
import { prisma } from "@/lib/db";
import { Selection } from "./Selection";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Selection | AarambhGrow Advisory" };

export default async function SelectionPage() {
  const services = await prisma.service.findMany({
    where: { status: "PUBLISHED", salePricePaise: { not: null }, imageAssetId: { not: null } },
    select: { name: true, slug: true, image: serviceImageSelect },
    orderBy: { name: "asc" },
  });
  const featured = services.flatMap(({name, slug, image}) => {
    const url = imageUrl(image);
    return url ? [{ name, slug, url }] : [];
  });
  return (
    <>
      <SiteHeader />
      <main className="store mx-auto max-w-6xl px-4 pb-12">
        <section className="banner">
          <div>
            <h1>My Selection</h1>
            <p className="mt-3">Review your services, packages and fees before checkout.</p>
          </div>
          <Art scene="street" />
        </section>
        <Selection featured={featured} />
      </main>
      <SiteFooter />
    </>
  );
}
