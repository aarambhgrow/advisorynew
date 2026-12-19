export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const csrf = typeof document !== "undefined" ? document.cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] : "";
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(csrf ? { "x-csrf-token": decodeURIComponent(csrf) } : {}),
      ...(init?.headers || {}),
    },
    credentials: "include",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

export function inr(paise?: number | null) {
  if (paise === null || paise === undefined) return "Not set";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}
