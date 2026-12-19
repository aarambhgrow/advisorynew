import { Badge } from "@/components/ui/badge";
import { cn } from "cn";

const tones: Record<string, string> = {
  PUBLISHED: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  ACTIVE: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  COMPLETED: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  CAPTURED: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  APPROVED: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  SENT: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  CONNECTED: "border-transparent bg-[#16813C]/10 text-[#16813C]",
  DRAFT: "border-transparent bg-[#F07C18]/10 text-[#9a4d08]",
  PENDING: "border-transparent bg-[#F07C18]/10 text-[#9a4d08]",
  PENDING_PAYMENT: "border-transparent bg-[#F07C18]/10 text-[#9a4d08]",
  IN_PROGRESS: "border-transparent bg-[#062F65]/10 text-[#062F65]",
  WAITING_CUSTOMER: "border-transparent bg-[#F07C18]/10 text-[#9a4d08]",
  ARCHIVED: "border-transparent bg-muted text-muted-foreground",
  SUSPENDED: "border-transparent bg-destructive/10 text-destructive",
  REJECTED: "border-transparent bg-destructive/10 text-destructive",
  FAILED: "border-transparent bg-destructive/10 text-destructive",
  ERROR: "border-transparent bg-destructive/10 text-destructive",
  SKIPPED: "border-transparent bg-muted text-muted-foreground",
};

export function StatusBadge({ value, className }: { value?: string | null; className?: string }) {
  const label = value || "Unknown";
  return (
    <Badge variant="outline" className={cn("font-medium", tones[label] || "bg-muted text-muted-foreground", className)}>
      {label.replaceAll("_", " ")}
    </Badge>
  );
}
