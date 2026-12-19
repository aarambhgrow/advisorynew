"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AccountLink } from "@/components/AccountLink";

const links = [
  { href: "/services", label: "Services" },
  { href: "/packages", label: "Packages" },
  { href: "/cart", label: "My Selection" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/images/logo.png" alt="AarambhGrow" width={168} height={84} className="h-12 w-auto origin-left scale-125 md:h-16 md:scale-150" priority />
        </Link>
        <nav className="hidden items-center gap-8 text-base font-medium md:flex">
          {links.map((link) => <Link key={link.href} aria-current={path === link.href || path.startsWith(link.href + "/") ? "page" : undefined} href={link.href} className="text-foreground hover:text-primary">{link.label}</Link>)}
          {path !== "/" && <Link href="/services#catalogue-search" aria-label="Search catalogue"><Search size={21} /></Link>}
          <AccountLink className="account" />
        </nav>
        <Button variant="outline" size="sm" className="md:hidden" aria-expanded={open} onClick={() => setOpen((current) => !current)}>Menu</Button>
      </div>
      {open ? (
        <nav className="grid gap-2 border-t border-border px-4 py-3 text-sm md:hidden">
          {links.map((link) => <Link key={link.href} aria-current={path === link.href || path.startsWith(link.href + "/") ? "page" : undefined} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>)}
          {path !== "/" && <Link href="/services#catalogue-search" aria-label="Search catalogue"><Search size={21} /></Link>}
          <AccountLink className="account" />
        </nav>
      ) : null}
    </header>
  );
}
