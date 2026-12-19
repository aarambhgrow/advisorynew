"use client";

import { useParams } from "next/navigation";
import { OrderWorkspace } from "@/components/ops/OrderWorkspace";

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  return <OrderWorkspace orderId={params.id} backHref="/admin/orders" />;
}
