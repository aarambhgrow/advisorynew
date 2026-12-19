import { describe, expect, it } from "vitest";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "../src/lib/list-query";

describe("list query", () => {
  it("keeps the unpaged contract when page is absent", () => {
    const query = parseListQuery(new URLSearchParams("q=gst"));
    expect(query.paged).toBe(false);
    expect(query.q).toBe("gst");
    const page = paginateRows([1, 2, 3], query);
    expect(page.rows).toEqual([1, 2, 3]);
    expect(listMeta(query, 3)).toEqual({});
  });

  it("pages, sorts, and searches after the caller has already filtered rows", () => {
    const query = parseListQuery(new URLSearchParams("page=2&pageSize=2&sort=name&direction=asc&q=a"));
    const rows = [
      { name: "Zeta", status: "DRAFT" },
      { name: "Alpha", status: "PUBLISHED" },
      { name: "Alpine", status: "DRAFT" },
      { name: "Beta", status: "PUBLISHED" },
    ].filter((row) => matchesQuery([row.name], query.q));
    const sorted = sortRows(rows, query, { name: (row) => row.name });
    const page = paginateRows(sorted, query);
    expect(sorted.map((row) => row.name)).toEqual(["Alpha", "Alpine", "Beta", "Zeta"]);
    expect(page.rows.map((row) => row.name)).toEqual(["Beta", "Zeta"]);
    expect(listMeta(query, page.total)).toEqual({ total: 4, page: 2, pageSize: 2 });
  });
});
