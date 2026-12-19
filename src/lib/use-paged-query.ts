"use client";

import { useMemo, useState } from "react";

export function usePagedQuery(defaultSize = 20) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultSize);
  const params = useMemo(() => {
    const search = new URLSearchParams();
    search.set("page", String(page));
    search.set("pageSize", String(pageSize));
    if (q) search.set("q", q);
    return search;
  }, [page, pageSize, q]);
  return { q, setQ, page, setPage, pageSize, setPageSize, params };
}
