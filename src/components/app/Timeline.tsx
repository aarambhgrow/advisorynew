import { StatusBadge } from "@/components/app/StatusBadge";

export function Timeline({
  items,
}: {
  items: { id: string; title: string; status?: string; detail?: string; current?: boolean }[];
}) {
  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <li key={item.id} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span className={`mt-1 size-2.5 rounded-full ${item.current ? "bg-[#F07C18]" : "bg-[#062F65]"}`} />
            {index < items.length - 1 ? <span className="mt-1 w-px flex-1 bg-border" /> : null}
          </div>
          <div className="min-w-0 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{item.title}</p>
              {item.status ? <StatusBadge value={item.status} /> : null}
            </div>
            {item.detail ? <p className="text-xs text-muted-foreground">{item.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
