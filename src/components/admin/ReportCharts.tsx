"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function ReportCharts({
  salesOverTime,
  revenueByItem,
  profitability,
}: {
  salesOverTime: { date: string; amountPaise: number }[];
  revenueByItem: { name: string; amountPaise: number }[];
  profitability?: { orderNumber: string; marginPaise: number }[];
}) {
  const sales = salesOverTime.map((row) => ({ ...row, amount: row.amountPaise / 100 }));
  const revenue = revenueByItem.slice(0, 8).map((row) => ({ ...row, amount: row.amountPaise / 100 }));
  const profit = (profitability || []).slice(0, 8).map((row) => ({ name: row.orderNumber, amount: row.marginPaise / 100 }));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="mb-2 text-sm font-medium">Sales over time</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sales} title="Sales over time">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis width={60} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Line type="monotone" dataKey="amount" stroke="#062F65" strokeWidth={3} dot={{ fill: "#ff8a00", r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="mb-2 text-sm font-medium">Service and package revenue</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={revenue} title="Revenue by item">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{fontSize: 11}} tickFormatter={(name: string) => name.length > 13 ? name.slice(0,12) + "…" : name} />
              <YAxis width={60} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="amount" fill="#062F65" radius={[5,5,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {profitability ? (
        <div className="rounded-xl border border-border bg-card p-3 xl:col-span-2">
          <p className="mb-2 text-sm font-medium">Profitability</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={profit} title="Order margin">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{fontSize: 11}} tickFormatter={(name: string) => name.length > 13 ? name.slice(0,12) + "…" : name} />
                <YAxis width={60} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#FF8A00" radius={[5,5,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
