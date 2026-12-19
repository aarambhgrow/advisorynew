import { PageHeader } from "@/components/app/PageHeader";
import { CustomerOrders } from "../CustomerOrders";

export default function OrdersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="My orders" description="Review payments and track each service through to completion." />
      <CustomerOrders />
    </div>
  );
}
