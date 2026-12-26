"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, Palette, BadgeIndianRupee, CreditCard, Mail, MessageSquare, Smartphone, HardDrive, Upload, ToggleLeft, Shield, Plug } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { FormField } from "@/components/app/FormField";
import { PasswordField } from "@/components/app/PasswordField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { SaveBar } from "@/components/app/SaveBar";
import { StatusBadge } from "@/components/app/StatusBadge";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, inr } from "@/lib/client";

const tabs = [
  ["general", "General", Building2],
  ["branding", "Branding & Invoice", Palette],
  ["pricing", "Pricing & Tax", BadgeIndianRupee],
  ["payments", "Payment Gateway", CreditCard],
  ["email", "Email", Mail],
  ["sms", "SMS", MessageSquare],
  ["whatsapp", "WhatsApp", Smartphone],
  ["storage", "File Storage", HardDrive],
  ["uploads", "Upload & Media", Upload],
  ["features", "Checkout & Features", ToggleLeft],
  ["security", "Authentication & Security", Shield],
  ["integrations", "Integrations", Plug],
] as const;

const secretKeys = ["razorpay.keySecret", "razorpay.webhookSecret", "resend.apiKey", "sms.apiKey", "whatsapp.token", "r2.accessKey", "r2.secretKey"];
const flagKeys = ["features.customPackage", "features.coupons", "features.passwordLogin", "features.mobileOtp", "features.sms", "features.whatsapp", "features.localTestPayments", "features.email", "pricing.includeGovernmentInMarkup"];

function flagOn(value: string | undefined, fallback = false) {
  if (value == null || value === "") return fallback;
  return value === "true";
}

function connectionLabel(settings: Record<string, string>, ready: boolean, statusKey: string) {
  const status = settings[statusKey] || "";
  if (status.startsWith("error")) return "Error";
  if (status.startsWith("ok") || status.startsWith("CONNECTED")) return "Connected";
  if (!ready) return "Configuration Required";
  return "Not Connected";
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [webhookUrl, setWebhookUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("general");
  const [confirmReset, setConfirmReset] = useState(false);

  async function load() {
    const data = await api<{ settings: Record<string, string>; webhookUrl: string }>("/api/v1/admin/settings");
    setSettings(data.settings);
    setDraft(data.settings);
    setWebhookUrl(data.webhookUrl);
  }

  useEffect(() => {
    load().catch((error: Error) => toast.error(error.message)).finally(() => setLoading(false));
  }, []);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings), [draft, settings]);

  function setValue(key: string, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(draft)) {
      if (secretKeys.includes(key) && !value) continue;
      if (settings[key] !== value) values[key] = value;
    }
    setSaving(true);
    try {
      const data = await api<{ settings: Record<string, string>; webhookUrl: string }>("/api/v1/admin/settings", {
        method: "POST",
        body: JSON.stringify({ values }),
      });
      setSettings(data.settings);
      setDraft(data.settings);
      setWebhookUrl(data.webhookUrl);
      toast.success("Settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function runTest(test: "razorpay" | "resend" | "sms" | "whatsapp" | "storage" | "r2") {
    try {
      const data = await api<{ settings: Record<string, string>; test?: { status: string; error?: string } }>("/api/v1/admin/settings", {
        method: "POST",
        body: JSON.stringify({ values: {}, test }),
      });
      setSettings(data.settings);
      setDraft((current) => ({ ...data.settings, ...Object.fromEntries(secretKeys.map((key) => [key, current[key] || ""])) }));
      if (data.test?.status === "SKIPPED") toast.message(data.test.error || "Channel skipped until credentials are added");
      else toast.success(`${test} test finished`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Test failed");
      await load().catch(() => undefined);
    }
  }

  if (loading) return <LoadingSkeleton />;

  const markup = Number(draft["pricing.markupBps"] || 3000);
  const gst = Number(draft["pricing.defaultGstBps"] || 1800);
  const previewCost = 1000000;
  const previewSale = Math.round(previewCost * (10000 + markup) / 10000);
  const razorpayReady = Boolean(draft["razorpay.keyId"] && (draft["razorpay.keySecret.configured"] === "true" || draft["razorpay.keySecret"]));
  const methods = (draft["razorpay.enabledMethods"] || "card,upi,netbanking,wallet").split(",").filter(Boolean);
  const mimeTypes = (draft["storage.allowedMime"] || "").split(",").map((item) => item.trim()).filter(Boolean);

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Switch between sections without losing unsaved changes." actions={<Button variant="outline" onClick={() => setConfirmReset(true)}>Discard changes</Button>} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto">
          {tabs.map(([id, label, Icon]) => (
            <TabsTrigger key={id} value={id} className="shrink-0 gap-1.5">
              <Icon className="size-3.5" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general" className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Company name" htmlFor="company.name"><Input id="company.name" value={draft["company.name"] || ""} onChange={(event) => setValue("company.name", event.target.value)} /></FormField>
          <FormField label="Company email" htmlFor="company.email"><Input id="company.email" value={draft["company.email"] || ""} onChange={(event) => setValue("company.email", event.target.value)} /></FormField>
          <FormField label="Company phone" htmlFor="company.phone"><Input id="company.phone" value={draft["company.phone"] || ""} onChange={(event) => setValue("company.phone", event.target.value)} /></FormField>
          <FormField label="Public WhatsApp number" htmlFor="company.publicWhatsapp" hint="Include the country code. Leave blank to hide the chat link."><Input id="company.publicWhatsapp" type="tel" value={draft["company.publicWhatsapp"] || ""} onChange={event => setValue("company.publicWhatsapp", event.target.value)} /></FormField>
          <FormField label="Business hours" htmlFor="company.officeHours" hint="Leave blank to ask visitors to call before visiting."><Input id="company.officeHours" value={draft["company.officeHours"] || ""} onChange={event => setValue("company.officeHours", event.target.value)} /></FormField>
          <FormField label="GSTIN" htmlFor="company.gstin"><Input id="company.gstin" value={draft["company.gstin"] || ""} onChange={(event) => setValue("company.gstin", event.target.value)} /></FormField>
          <FormField label="Company address" htmlFor="company.address"><Input id="company.address" value={draft["company.address"] || ""} onChange={(event) => setValue("company.address", event.target.value)} /></FormField>
        </TabsContent>

        <TabsContent value="branding" className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Logo media asset id" htmlFor="company.logoAssetId" hint="Upload the logo in Media, then paste the asset id."><Input id="company.logoAssetId" value={draft["company.logoAssetId"] || ""} onChange={(event) => setValue("company.logoAssetId", event.target.value)} /></FormField>
          <FormField label="Invoice series prefix" htmlFor="invoice.prefix"><Input id="invoice.prefix" value={draft["invoice.prefix"] || ""} onChange={(event) => setValue("invoice.prefix", event.target.value)} /></FormField>
          <FormField label="Invoice display name" htmlFor="invoice.displayName"><Input id="invoice.displayName" value={draft["invoice.displayName"] || ""} onChange={(event) => setValue("invoice.displayName", event.target.value)} /></FormField>
          <FormField label="Invoice footer" htmlFor="invoice.footer"><Input id="invoice.footer" value={draft["invoice.footer"] || ""} onChange={(event) => setValue("invoice.footer", event.target.value)} /></FormField>
        </TabsContent>

        <TabsContent value="pricing" className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Default markup %" htmlFor="markup"><Input id="markup" type="number" value={String(markup / 100)} onChange={(event) => setValue("pricing.markupBps", String(Math.round(Number(event.target.value || 0) * 100)))} /></FormField>
          <FormField label="Default GST %" htmlFor="gst"><Input id="gst" type="number" value={String(gst / 100)} onChange={(event) => setValue("pricing.defaultGstBps", String(Math.round(Number(event.target.value || 0) * 100)))} /></FormField>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm md:col-span-2">
            <span>Include government fee in markup calculation</span>
            <Switch checked={flagOn(draft["pricing.includeGovernmentInMarkup"])} onCheckedChange={(checked) => setValue("pricing.includeGovernmentInMarkup", checked ? "true" : "false")} />
          </label>
          <div className="rounded-xl border border-border bg-card p-4 md:col-span-2">
            <p className="text-sm font-medium">Live pricing preview</p>
            <p className="mt-2 text-sm text-muted-foreground">B2B cost {inr(previewCost)} + {(markup / 100).toFixed(0)}% markup = {inr(previewSale)}. GST {(gst / 100).toFixed(0)}% stays separate. Government fee stays outside markup unless the switch above is on.</p>
          </div>
        </TabsContent>

        <TabsContent value="payments" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={connectionLabel(draft, razorpayReady, "razorpay.lastTestStatus")} />
            <span className="text-xs text-muted-foreground">{draft["razorpay.lastTestAt"] ? `Last test ${new Date(draft["razorpay.lastTestAt"]).toLocaleString()}` : "No connection test yet"}</span>
          </div>
          <p className="text-sm text-muted-foreground">
            Use keys matching the selected mode. Secrets are encrypted in the database. Leave them blank to keep saved values.
          </p>
          <SegmentedControl label="Razorpay mode" value={(draft["razorpay.mode"] === "live" ? "live" : "test") as "test" | "live"} onChange={(value) => setValue("razorpay.mode", value)} options={[{ value: "test", label: "Test" }, { value: "live", label: "Live" }]} />
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Key ID" htmlFor="razorpay.keyId"><Input id="razorpay.keyId" value={draft["razorpay.keyId"] || ""} onChange={(event) => setValue("razorpay.keyId", event.target.value)} /></FormField>
            <FormField label="Key secret" htmlFor="razorpay.keySecret"><PasswordField id="razorpay.keySecret" value={draft["razorpay.keySecret"] || ""} configured={draft["razorpay.keySecret.configured"] === "true"} onChange={(value) => setValue("razorpay.keySecret", value)} /></FormField>
            <FormField label="Webhook secret" htmlFor="razorpay.webhookSecret"><PasswordField id="razorpay.webhookSecret" value={draft["razorpay.webhookSecret"] || ""} configured={draft["razorpay.webhookSecret.configured"] === "true"} onChange={(value) => setValue("razorpay.webhookSecret", value)} /></FormField>
          </div>
          <div className="flex flex-wrap gap-3">
            {["card", "upi", "netbanking", "wallet"].map((method) => (
              <label key={method} className="flex items-center gap-2 text-sm">
                <Switch checked={methods.includes(method)} onCheckedChange={(checked) => setValue("razorpay.enabledMethods", (checked ? [...methods, method] : methods.filter((item) => item !== method)).join(","))} />
                {method}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">Webhook URL: {webhookUrl || "Save settings to load the webhook URL"}</p>
          <Button variant="outline" disabled={dirty || saving} onClick={() => void runTest("razorpay")}>Test connection</Button>
          {dirty && <p className="text-sm text-muted-foreground">Save changes before testing the connection.</p>}
        </TabsContent>

        <TabsContent value="email" className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm md:col-span-2"><span>Enable email</span><Switch checked={flagOn(draft["features.email"], true)} onCheckedChange={(checked) => setValue("features.email", checked ? "true" : "false")} /></label>
          <FormField label="Provider"><Input value="Resend" readOnly /></FormField>
          <FormField label="API key" htmlFor="resend.apiKey"><PasswordField id="resend.apiKey" value={draft["resend.apiKey"] || ""} configured={draft["resend.apiKey.configured"] === "true"} onChange={(value) => setValue("resend.apiKey", value)} /></FormField>
          <FormField label="From name" htmlFor="resend.fromName"><Input id="resend.fromName" value={draft["resend.fromName"] || ""} onChange={(event) => setValue("resend.fromName", event.target.value)} /></FormField>
          <FormField label="From email" htmlFor="resend.fromEmail"><Input id="resend.fromEmail" value={draft["resend.fromEmail"] || ""} onChange={(event) => setValue("resend.fromEmail", event.target.value)} /></FormField>
          <FormField label="Reply-to" htmlFor="resend.replyTo"><Input id="resend.replyTo" value={draft["resend.replyTo"] || ""} onChange={(event) => setValue("resend.replyTo", event.target.value)} /></FormField>
          <div><Button variant="outline" onClick={() => void runTest("resend")}>Send test email</Button></div>
        </TabsContent>

        <TabsContent value="sms" className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm md:col-span-2"><span>Enable SMS</span><Switch checked={flagOn(draft["features.sms"])} onCheckedChange={(checked) => setValue("features.sms", checked ? "true" : "false")} /></label>
          <FormField label="Provider"><Select value={draft["sms.provider"] || "none"} onValueChange={(value) => setValue("sms.provider", value)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not configured</SelectItem><SelectItem value="custom">Custom provider</SelectItem></SelectContent></Select></FormField>
          <FormField label="API key" htmlFor="sms.apiKey"><PasswordField id="sms.apiKey" value={draft["sms.apiKey"] || ""} configured={draft["sms.apiKey.configured"] === "true"} onChange={(value) => setValue("sms.apiKey", value)} /></FormField>
          <FormField label="Sender ID" htmlFor="sms.sender"><Input id="sms.sender" value={draft["sms.sender"] || ""} onChange={(event) => setValue("sms.sender", event.target.value)} /></FormField>
          <p className="text-sm text-muted-foreground md:col-span-2">SMS delivery stays skipped until a provider integration is added. A test reports that real status.</p>
          <Button variant="outline" onClick={() => void runTest("sms")}>Test SMS</Button>
        </TabsContent>

        <TabsContent value="whatsapp" className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm md:col-span-2"><span>Enable dashboard WhatsApp chat</span><Switch checked={flagOn(draft["features.whatsapp"])} onCheckedChange={(checked) => setValue("features.whatsapp", checked ? "true" : "false")} /></label>
          <FormField label="Team WhatsApp number" htmlFor="whatsapp-team" hint="Staff recipient with country code, digits only. Use a separate number from the API sender.">
            <Input id="whatsapp-team" type="tel" value={draft["whatsapp.teamNumber"] || ""} onChange={event => setValue("whatsapp.teamNumber", event.target.value)} />
          </FormField>
          <FormField label="API token" htmlFor="whatsapp.token"><PasswordField id="whatsapp.token" value={draft["whatsapp.token"] || ""} configured={draft["whatsapp.token.configured"] === "true"} onChange={(value) => setValue("whatsapp.token", value)} /></FormField>
          <p className="text-sm text-muted-foreground md:col-span-2">Send a WhatsApp message from the staff phone to your business account. Save the settings, then test to link the conversation. The test sends no messages. Staff must start each WhatsApp reply with the #code shown in the client’s message, then a space and their reply.</p>
          <Button variant="outline" disabled={dirty || saving} onClick={() => void runTest("whatsapp")}>Test connection</Button>
          <p className="self-center text-sm" role="status">{draft["whatsapp.lastTestStatus"] || "Not tested"}</p>
        </TabsContent>

        <TabsContent value="storage" className="mt-4 space-y-4">
          <SegmentedControl label="Storage backend" value={(draft["storage.backend"] === "r2" ? "r2" : "local") as "local" | "r2"} onChange={(value) => setValue("storage.backend", value)} options={[{ value: "local", label: "Local" }, { value: "r2", label: "Cloudflare R2" }]} />
          {draft["storage.backend"] === "r2" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label="Account ID" htmlFor="r2.accountId"><Input id="r2.accountId" value={draft["r2.accountId"] || ""} onChange={(event) => setValue("r2.accountId", event.target.value)} /></FormField>
              <FormField label="Access key" htmlFor="r2.accessKey"><PasswordField id="r2.accessKey" value={draft["r2.accessKey"] || ""} configured={draft["r2.accessKey.configured"] === "true"} onChange={(value) => setValue("r2.accessKey", value)} /></FormField>
              <FormField label="Secret key" htmlFor="r2.secretKey"><PasswordField id="r2.secretKey" value={draft["r2.secretKey"] || ""} configured={draft["r2.secretKey.configured"] === "true"} onChange={(value) => setValue("r2.secretKey", value)} /></FormField>
              <FormField label="Bucket" htmlFor="r2.bucket"><Input id="r2.bucket" value={draft["r2.bucket"] || ""} onChange={(event) => setValue("r2.bucket", event.target.value)} /></FormField>
              <FormField label="Access mode"><Select value={draft["r2.bucketMode"] || "private"} onValueChange={(value) => setValue("r2.bucketMode", value)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="private">Private</SelectItem><SelectItem value="public">Public</SelectItem></SelectContent></Select></FormField>
              <FormField label="Public base URL" htmlFor="r2.publicBase"><Input id="r2.publicBase" value={draft["r2.publicBase"] || ""} onChange={(event) => setValue("r2.publicBase", event.target.value)} /></FormField>
            </div>
          ) : (
            <FormField label="Local storage path" htmlFor="storage.localRoot"><Input id="storage.localRoot" value={draft["storage.localRoot"] || ""} onChange={(event) => setValue("storage.localRoot", event.target.value)} /></FormField>
          )}
          <Button variant="outline" onClick={() => void runTest("storage")}>Test storage connection</Button>
        </TabsContent>

        <TabsContent value="uploads" className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Max upload MB" htmlFor="storage.maxUploadMb"><Input id="storage.maxUploadMb" value={draft["storage.maxUploadMb"] || ""} onChange={(event) => setValue("storage.maxUploadMb", event.target.value)} /></FormField>
          <FormField label="Allowed file types" hint="Comma-separated MIME types"><Input value={draft["storage.allowedMime"] || ""} onChange={(event) => setValue("storage.allowedMime", event.target.value)} /></FormField>
          <div className="flex flex-wrap gap-2 md:col-span-2">{mimeTypes.map((type) => <span key={type} className="rounded-full border border-border px-2 py-1 text-xs">{type}</span>)}</div>
          <FormField label={`Image max width: ${draft["storage.imageMaxWidth"] || "1600"}`}><Slider value={[Number(draft["storage.imageMaxWidth"] || 1600)]} min={400} max={4000} step={50} onValueChange={(value) => setValue("storage.imageMaxWidth", String(value[0]))} /></FormField>
          <FormField label={`Image quality: ${draft["storage.imageQuality"] || "80"}`}><Slider value={[Number(draft["storage.imageQuality"] || 80)]} min={40} max={100} step={1} onValueChange={(value) => setValue("storage.imageQuality", String(value[0]))} /></FormField>
        </TabsContent>

        <TabsContent value="features" className="mt-4 grid gap-3">
          {flagKeys.filter((key) => key.startsWith("features.")).map((key) => (
            <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
              <span>{key.replace("features.", "").replace(/([A-Z])/g, " $1")}</span>
              <Switch checked={flagOn(draft[key], key === "features.email" || key === "features.passwordLogin" || key === "features.customPackage" || key === "features.localTestPayments")} onCheckedChange={(checked) => setValue(key, checked ? "true" : "false")} />
            </label>
          ))}
          <p className="text-xs text-muted-foreground">Local test payments remain available only outside production. Mobile OTP, SMS, and WhatsApp stay unavailable until credentials exist.</p>
        </TabsContent>

        <TabsContent value="security" className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Minimum password length" htmlFor="auth.passwordMinLength"><Input id="auth.passwordMinLength" value={draft["auth.passwordMinLength"] || "8"} onChange={(event) => setValue("auth.passwordMinLength", event.target.value)} /></FormField>
          <FormField label="Session hours" htmlFor="auth.sessionHours"><Input id="auth.sessionHours" value={draft["auth.sessionHours"] || "24"} onChange={(event) => setValue("auth.sessionHours", event.target.value)} /></FormField>
          <FormField label="Failed login limit" htmlFor="auth.maxFailedLogins"><Input id="auth.maxFailedLogins" value={draft["auth.maxFailedLogins"] || "5"} onChange={(event) => setValue("auth.maxFailedLogins", event.target.value)} /></FormField>
          <p className="text-sm text-muted-foreground md:col-span-2">Super Admin, Admin, and Finance Manager still require MFA. Password login and mobile OTP follow the checkout feature switches. These security values are stored now and used as the configured policy.</p>
        </TabsContent>

        <TabsContent value="integrations" className="mt-4 grid gap-3 md:grid-cols-2">
          {[
            ["Razorpay", razorpayReady, "razorpay.lastTestStatus", "razorpay.lastTestAt", "payments"],
            ["Resend", draft["resend.apiKey.configured"] === "true", "resend.lastTestStatus", "resend.lastTestAt", "email"],
            ["SMS", draft["sms.apiKey.configured"] === "true", "sms.lastTestStatus", "sms.lastTestAt", "sms"],
            ["WhatsApp", draft["whatsapp.token.configured"] === "true", "whatsapp.lastTestStatus", "whatsapp.lastTestAt", "whatsapp"],
            ["Cloudflare R2", draft["r2.accessKey.configured"] === "true", "r2.lastTestStatus", "r2.lastTestAt", "storage"],
          ].map(([name, ready, statusKey, timeKey, target]) => (
            <div key={String(name)} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{name}</p>
                <StatusBadge value={connectionLabel(draft, Boolean(ready), String(statusKey))} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{draft[String(timeKey)] ? `Last test ${new Date(draft[String(timeKey)]).toLocaleString()}` : "Not tested"}</p>
              <Button className="mt-3" variant="outline" size="sm" onClick={() => setTab(String(target))}>Configure</Button>
            </div>
          ))}
        </TabsContent>
      </Tabs>
      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onDiscard={() => setDraft(settings)} />
      <ConfirmationDialog open={confirmReset} onOpenChange={setConfirmReset} title="Discard unsaved settings?" description="Unsaved values on every tab will be restored to the last loaded settings." confirmLabel="Discard" destructive onConfirm={() => { setDraft(settings); setConfirmReset(false); }} />
    </div>
  );
}
