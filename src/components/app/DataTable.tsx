"use client";

import { useMemo, useState } from "react";
import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/EmptyState";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
});

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number | null | undefined;
  className?: string;
};

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  loading,
  emptyTitle = "No records",
  emptyDescription = "Nothing matches the current filters.",
  onRowClick,
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
}) {
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const tableColumns = useMemo<ColumnDef<typeof features, T>[]>(
    () => columns.map((column) => ({
      id: column.id,
      accessorFn: (row: T) => column.sortValue?.(row) ?? "",
      header: column.header,
      enableSorting: Boolean(column.sortValue),
      cell: ({ row }) => column.cell(row.original),
    })),
    [columns],
  );
  const table = useTable({
    features,
    data: rows,
    columns: tableColumns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (row) => row.id,
  });

  if (loading) return <LoadingSkeleton />;
  if (rows.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;

  return (
    <div className="admin-table overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const column = columns.find((item) => item.id === header.column.id);
                return (
                  <TableHead aria-sort={header.column.getIsSorted() === "asc" ? "ascending" : header.column.getIsSorted() === "desc" ? "descending" : undefined} key={header.id} className={column?.className}>
                    {column?.sortValue ? (
                      <Button variant="ghost" size="sm" onClick={() => header.column.toggleSorting(header.column.getIsSorted() === "asc")}>
                        {column.header}
                        <ArrowUpDown />
                      </Button>
                    ) : column?.header}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className={onRowClick ? "cursor-pointer" : undefined} onClick={() => onRowClick?.(row.original)}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} data-label={columns.find(column => column.id === cell.column.id)?.header}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
