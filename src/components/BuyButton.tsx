"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";

export function BuyButton({ serviceId, packageId }: { serviceId?: string; packageId?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <div>
      <Button
        disabled={loading}
        onClick={async () => {
          setLoading(true);
          setError("");
          try {
            await api("/api/v1/cart", { method: "POST", body: JSON.stringify({ serviceId, packageId }) });
            router.push("/cart");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not add to your selection");
          } finally {
            setLoading(false);
          }
        }}
      >
        {loading ? "Adding..." : "Buy Now"}
      </Button>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
