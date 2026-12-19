"use client";
import { Art } from "@/components/Storefront";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/client";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          mobile: form.get("mobile"),
          password: form.get("password"),
        }),
      });
      router.push("/customer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    }
  }
  return (
    <>
      <SiteHeader />
      <main className="account-page">
        <div className="account-panel">
        <h1 className="text-3xl font-semibold">Create account</h1>
        <form className="mt-6 space-y-4 rounded-xl border border-border bg-card p-6" onSubmit={onSubmit}>
          <Input name="name" required placeholder="Full name" />
          <Input name="email" type="email" required placeholder="Email" />
          <Input name="mobile" placeholder="Mobile" />
          <Input name="password" type="password" required minLength={8} placeholder="Password" />
          <Button className="w-full">Register</Button>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </form>
      </div>
        <Art scene="register" />
      </main>
    </>
  );
}
