"use client";
import { Art } from "@/components/Storefront";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState("");
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ kind: string; needsMfa: boolean; needsMfaSetup?: boolean }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (result.needsMfa || result.needsMfaSetup) {
        router.push("/mfa");
        return;
      }
      const next = params.get("next");
      router.push(next || (result.kind === "STAFF" ? "/admin" : "/customer"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
  }
  return (
    <main className="account-page">
        <div className="account-panel">
      <h1 className="text-3xl font-semibold">Login</h1>
      <form className="mt-6 space-y-4 rounded-xl border border-border bg-card p-6" onSubmit={onSubmit}>
        <Input name="email" type="email" required placeholder="Email" />
        <Input name="password" type="password" required placeholder="Password" />
        <Button className="w-full">Login</Button>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
      <p className="mt-4 text-sm"><Link href="/register">Create an account</Link> · <Link href="/forgot-password">Forgot password</Link></p>
    </div>
        <Art scene="login" />
      </main>
  );
}

export default function LoginPage() {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<p className="p-8">Loading...</p>}>
        <LoginForm />
      </Suspense>
    </>
  );
}
