"use client";

import { FormEvent, useEffect, useState } from "react";
import { ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { api } from "@/lib/client";

type Profile = { name:string; email:string; mobile?:string|null };

export default function ProfilePage() {
  const [profile,setProfile] = useState<Profile|null>(null);
  const [message,setMessage] = useState("");
  const [saving,setSaving] = useState(false);
  useEffect(()=>{
    api<{profile:Profile}>("/api/v1/customer/profile").then(data=>setProfile(data.profile)).catch(err=>setMessage(err.message));
  },[]);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    try {
      const result = await api<{profile:Profile}>("/api/v1/customer/profile",{method:"POST",body:JSON.stringify({name:data.get("name"),mobile:data.get("mobile")})});
      setProfile(result.profile);
      setMessage("Profile saved.");
    } catch(err) {
      setMessage(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }
  if (!profile) return message ? <p role="alert">{message}</p> : <LoadingSkeleton rows={2}/>;
  return <>
    <PageHeader title="Profile" description="Manage your contact details and sign-in settings."/>
    <div className="portal-columns">
      <form className="customer-form" onSubmit={save}>
        <h2><UserRound size={22}/>Contact details</h2>
        <label className="col-span-full">Full name<Input name="name" autoComplete="name" required minLength={2} defaultValue={profile.name}/></label>
        <label className="col-span-full">Email address<Input readOnly type="email" className="bg-muted" value={profile.email}/></label>
        <label className="col-span-full">Mobile number<Input name="mobile" type="tel" autoComplete="tel" defaultValue={profile.mobile || ""}/></label>
        <Button disabled={saving}>{saving?"Saving…":"Save changes"}</Button>
        <p className="col-span-full text-sm" role="status">{message}</p>
      </form>
      <aside className="portal-files space-y-4">
        <div className="flex items-center gap-4 rounded-xl bg-secondary p-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-xl font-bold text-white">{profile.name.trim()[0]?.toUpperCase()}</span>
          <strong>{profile.name}</strong>
        </div>
        <h2><ShieldCheck/>Sign-in security</h2>
        <p className="text-sm text-muted-foreground">Use an authenticator app to add a verification step when you sign in.</p>
        <Button asChild variant="outline"><Link href="/mfa">Authenticator settings</Link></Button>
      </aside>
    </div>
  </>;
}
