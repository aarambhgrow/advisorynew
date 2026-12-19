export type ListQuery = {
  paged: boolean;
  page: number;
  pageSize: number;
  sort: string;
  direction: "asc" | "desc";
  q: string;
};

export function parseListQuery(
  searchParams: URLSearchParams,
  defaults: { pageSize?: number; sort?: string } = {},
): ListQuery {
  const rawPage = searchParams.get("page");
  const pageSizeRaw = Number(searchParams.get("pageSize") || defaults.pageSize || 20);
  const pageSize = Number.isFinite(pageSizeRaw) ? Math.min(100, Math.max(1, Math.trunc(pageSizeRaw))) : 20;
  const pageRaw = Number(rawPage || 1);
  const direction = searchParams.get("direction") === "asc" ? "asc" : "desc";
  return {
    paged: rawPage != null && rawPage !== "",
    page: Number.isFinite(pageRaw) ? Math.max(1, Math.trunc(pageRaw)) : 1,
    pageSize,
    sort: searchParams.get("sort") || defaults.sort || "",
    direction: searchParams.get("direction") ? direction : "desc",
    q: (searchParams.get("q") || "").trim(),
  };
}

export function matchesQuery(values: Array<string | number | null | undefined>, q: string) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return values.some((value) => String(value ?? "").toLowerCase().includes(needle));
}

export function sortRows<T>(rows: T[], query: ListQuery, readers: Record<string, (row: T) => string | number | null | undefined>) {
  const reader = readers[query.sort];
  if (!reader) return rows;
  const sorted = [...rows].sort((left, right) => {
    const a = reader(left);
    const b = reader(right);
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
  });
  return query.direction === "desc" ? sorted.reverse() : sorted;
}

export function paginateRows<T>(rows: T[], query: ListQuery) {
  if (!query.paged) return { rows, total: rows.length, page: 1, pageSize: rows.length || query.pageSize };
  const start = (query.page - 1) * query.pageSize;
  return {
    rows: rows.slice(start, start + query.pageSize),
    total: rows.length,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export function listMeta(query: ListQuery, total: number) {
  if (!query.paged) return {};
  return { total, page: query.page, pageSize: query.pageSize };
}
