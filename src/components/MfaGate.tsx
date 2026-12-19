"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function MfaGate() {
  const router = useRouter();
  useEffect(() => {
    api<{ user: { kind: string; roles: string[]; mfaEnabled: boolean; mfaVerified: boolean } | null }>("/api/v1/auth/me")
      .then((data) => {
        const roles = data.user?.roles || [];
        const privileged = data.user?.kind === "STAFF" && roles.some((name) => ["Super Admin", "Admin", "Finance Manager"].includes(name));
        if (privileged && (!data.user?.mfaEnabled || !data.user?.mfaVerified)) router.replace("/mfa");
      })
      .catch(() => undefined);
  }, [router]);
  return null;
}
