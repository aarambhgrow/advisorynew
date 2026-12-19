"use client";
import { Art } from "@/components/Storefront";

import { FormEvent, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/api/v1/auth/forgot", { method: "POST", body: JSON.stringify({ email: form.get("email") }) });
    setMessage("If the email exists, a reset link has been sent.");
  }
  return (
    <>
      <SiteHeader />
      <main className="account-page">
        <div className="account-panel">
        <h1 className="text-3xl font-semibold">Forgot password</h1>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Input name="email" type="email" required placeholder="Email" />
          <Button>Send reset link</Button>
        </form>
        {message ? <p className="mt-4">{message}</p> : null}
      </div>
        <Art scene="forgot-password" />
      </main>
    </>
  );
}
