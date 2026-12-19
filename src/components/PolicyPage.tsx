import Link from "next/link";
import { ArrowRight, ShieldCheck, ScrollText, MessagesSquare } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { prisma } from "@/lib/db";

export async function PolicyPage({slug}: {slug:"privacy"|"terms"}) {
  const page = await prisma.cmsPage.findUnique({where:{slug}});
  const privacy = slug === "privacy";
  const Icon = privacy ? ShieldCheck : ScrollText;
  return <>
    <SiteHeader/>
    <main className="flex-1 bg-muted pb-16">
      <div className="bg-[var(--sky)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-10">
          <div><p className="eyebrow text-sm font-medium">AarambhGrow Advisory</p>
            <h1 className="mt-3 text-3xl font-bold sm:text-5xl">{page?.title || (privacy ? "Privacy policy" : "Terms of service")}</h1>
          </div>
          <Icon size={82} strokeWidth={1.3} className="shrink-0 text-primary max-sm:size-12"/>
        </div>
      </div>
      <div className="mx-auto grid max-w-5xl items-start gap-6 px-5 pt-8 md:grid-cols-[1fr_260px]">
        <article className="min-w-0 rounded-2xl border bg-white p-6 leading-8 wrap-anywhere sm:p-9">
          <h2 className="mb-5 border-b pb-4 text-xl font-bold">{privacy ? "Your information" : "Using our services"}</h2>
          <div className="whitespace-pre-wrap">{page?.body || "Please contact us for the current document."}</div>
        </article>
        <aside className="overflow-hidden rounded-2xl border bg-white">
          <nav aria-label="Policies" className="grid divide-y">
            {["terms","privacy"].map(key=><Link key={key} aria-current={key===slug?"page":undefined} className="flex items-center justify-between p-4 font-medium text-primary hover:underline aria-[current=page]:bg-secondary" href={"/"+key}>
              {key==="terms"?"Terms of service":"Privacy policy"}{key!==slug && <ArrowRight size={16}/>}
            </Link>)}
          </nav>
          <div className="border-t p-5"><MessagesSquare className="mb-3 text-primary"/><h2 className="font-bold">Have a question?</h2>
            <Link className="mt-2 inline-block text-sm text-primary underline" href="/contact">Contact our team</Link>
          </div>
        </aside>
      </div>
    </main>
    <SiteFooter/>
  </>;
}
