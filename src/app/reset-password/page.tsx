"use client";
import { Art } from "@/components/Storefront";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState("");
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/v1/auth/reset", { method: "POST", body: JSON.stringify({ token: params.get("token"), password: form.get("password") }) });
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    }
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={onSubmit}>
      <Input name="password" type="password" minLength={8} required placeholder="New password" />
      <Button>Update password</Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <>
      <SiteHeader />
      <main className="account-page">
        <div className="account-panel">
        <h1 className="text-3xl font-semibold">Reset password</h1>
        <Suspense fallback={<p>Loading...</p>}><ResetForm /></Suspense>
      </div>
        <Art scene="reset-password" />
      </main>
    </>
  );
}
