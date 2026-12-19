"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SummaryStatCard } from "@/components/app/SummaryStatCard";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { ReportCharts } from "@/components/admin/ReportCharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, inr } from "@/lib/client";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

type Summary = {
  orders: number;
  revenuePaise: number;
  governmentPaise: number;
  costPaise?: number;
  pendingDocuments: number;
  openQueries: number;
  pendingPayments: number;
  refunds: number;
  grossMarginPaise?: number;
  webhookFailures: number;
  revenueByService: { name: string; amountPaise: number }[];
};

export default function ReportsPage() {
  const [from, setFrom] = useState(isoDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(isoDate(new Date()));
  const [summary, setSummary] = useState<Summary | null>(null);
  const [charts, setCharts] = useState<{ salesOverTime: { date: string; amountPaise: number }[]; revenueByItem: { name: string; amountPaise: number }[]; profitability?: { orderNumber: string; marginPaise: number }[] } | null>(null);
  const [canExport, setCanExport] = useState(false);

  async function load() {
    const params = new URLSearchParams({ from, to });
    const data = await api<{ summary: Summary; charts: typeof charts; canExport: boolean }>(`/api/v1/admin/reports?${params}`);
    setSummary(data.summary);
    setCharts(data.charts);
    setCanExport(data.canExport);
  }
  useEffect(() => { load().catch((error: Error) => toast.error(error.message)); }, [from, to]);
  if (!summary || !charts) return <LoadingSkeleton />;

  return (
    <div className="space-y-4">
      <PageHeader title="Reports" description="The default range is the last 30 days." actions={canExport ? <Button asChild><a href={`/api/v1/admin/reports?export=xlsx&from=${from}&to=${to}`}>Export Excel</a></Button> : null} />
      <div className="flex flex-wrap gap-2">
        <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Report from" />
        <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Report to" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStatCard label="Orders" value={summary.orders} />
        <SummaryStatCard label="Collections" value={inr(summary.revenuePaise)} />
        <SummaryStatCard label="Government fees" value={inr(summary.governmentPaise)} />
        {summary.costPaise != null ? <SummaryStatCard label="Internal cost" value={inr(summary.costPaise)} /> : null}
        {summary.grossMarginPaise != null ? <SummaryStatCard label="Gross margin" value={inr(summary.grossMarginPaise)} /> : null}
        <SummaryStatCard label="Pending payments" value={summary.pendingPayments} />
        <SummaryStatCard label="Refunds" value={summary.refunds} />
        <SummaryStatCard label="Open queries" value={summary.openQueries} />
      </div>
      <ReportCharts salesOverTime={charts.salesOverTime} revenueByItem={charts.revenueByItem || summary.revenueByService} profitability={charts.profitability} />
    </div>
  );
}
