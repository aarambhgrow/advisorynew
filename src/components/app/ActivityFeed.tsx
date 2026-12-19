export function ActivityFeed({
  items,
}: {
  items: { id: string; title: string; meta?: string }[];
}) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">No activity recorded.</p>;
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-sm font-medium">{item.title}</p>
          {item.meta ? <p className="text-xs text-muted-foreground">{item.meta}</p> : null}
        </li>
      ))}
    </ul>
  );
}
