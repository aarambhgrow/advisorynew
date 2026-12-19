"use client";
import { Art } from "@/components/Storefront";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

export default function MfaPage() {
  const router = useRouter();
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ user: { mfaEnabled: boolean; roles: string[] } | null }>("/api/v1/auth/me").then((data) => {
      const privileged = data.user?.roles.some((name) => ["Super Admin", "Admin", "Finance Manager"].includes(name));
      if (privileged && !data.user?.mfaEnabled) void setup();
    }).catch(() => undefined);
  }, []);

  async function setup() {
    try {
      const data = await api<{ qr: string }>("/api/v1/auth/mfa", { method: "POST", body: JSON.stringify({ action: "setup" }) });
      setQr(data.qr);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start MFA");
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/v1/auth/mfa", { method: "POST", body: JSON.stringify({ action: "verify", token: form.get("token") }) });
      router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="account-page">
        <div className="account-panel">
        <h1 className="text-3xl font-semibold">Authenticator</h1>
        <Button className="mt-4" variant="outline" onClick={setup}>Set up MFA</Button>
        {qr ? <img src={qr} alt="Authenticator QR code" className="mt-4" /> : null}
        <form className="mt-6 space-y-3" onSubmit={onSubmit}>
          <Input name="token" required placeholder="6-digit code" />
          <Button>Verify</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      </div>
        <Art scene="reset-password" />
      </main>
    </>
  );
}
