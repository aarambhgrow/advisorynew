import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-[#062F65] text-white">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:divide-x md:divide-white/40 md:[&>div]:pl-5 md:grid-cols-3">
        <div>
          <p className="text-lg font-semibold">AarambhGrow Advisory Pvt. Ltd.</p>
          <p className="mt-2 text-sm text-white/90">Silver Radiance 4, 813, Sarkhej - Gandhinagar Hwy, Gota, Ahmedabad, Gujarat 380060</p>
        </div>
        <div className="text-sm">
          <p>+91 99987 15799</p>
          <p>info@aarambhgrow.in</p>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/contact">Contact</Link>
        </div>
      </div>
    </footer>
  );
}
