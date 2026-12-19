"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export function AccountLink({ className }: { className?: string }) {
  const [href, setHref] = useState("/login");
  const [label, setLabel] = useState("Login");
  useEffect(() => {
    api<{ user: { kind: string } | null }>("/api/v1/auth/me").then((data) => {
      if (!data.user) return;
      setHref(data.user.kind === "STAFF" ? "/admin" : "/customer");
      setLabel(data.user.kind === "STAFF" ? "Admin" : "My account");
    }).catch(() => undefined);
  }, []);
  return <Link href={href} className={className}>{label}</Link>;
}
