export function QueryThread({
  messages,
}: {
  messages: { id: string; body: string; internal?: boolean; author?: string }[];
}) {
  return (
    <div className="space-y-2">
      {messages.map((message) => (
        <div key={message.id} className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-xs text-muted-foreground">{message.author || "Message"}{message.internal ? " · Internal" : ""}</p>
          <p className="text-sm">{message.body}</p>
        </div>
      ))}
    </div>
  );
}
