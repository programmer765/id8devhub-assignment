import { useState } from "react";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { Search, ArrowDown, ArrowUp, ArrowUpDown, X, Info } from "lucide-react";
import type { ServiceSummary } from "@id8devhub/shared";
import { money } from "./formatters";

const priority = {
  critical: 0,
  warning: 1,
  unknown: 2,
  normal: 3,
  improvement: 4,
};
const columns: ColumnDef<ServiceSummary>[] = [
  { accessorKey: "service", header: "Service" },
  {
    accessorKey: "status",
    header: "Status",
    sortingFn: (a, b) =>
      priority[a.original.status] - priority[b.original.status],
  },
  { accessorKey: "totalRequests", header: "Requests" },
  { accessorKey: "errorRate", header: "Error rate" },
  { accessorKey: "peakP95Ms", header: "Peak P95" },
  { accessorKey: "totalCost", header: "Cost" },
];
const format = (n: number | null, suffix = "") =>
  n == null ? "—" : n.toLocaleString("en-US") + suffix;
export function Services({
  data,
  select,
}: {
  data: ServiceSummary[];
  select: (s: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "status", desc: false },
    { id: "errorRate", desc: true },
  ]);
  const table = useReactTable({
    data,
    columns,
    autoResetPageIndex: false,
    state: {
      sorting,
      columnFilters: [{ id: "service", value: search.trim() }],
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const rows = table.getRowModel().rows;
  return (
    <section className="services">
      <div className="row-head">
        <h2>
          Services <span className="count">{rows.length}</span>
        </h2>
        <div className="search">
          <Search size={16} />
          <input
            aria-label="Search services"
            placeholder="Search services"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button aria-label="Clear search" onClick={() => setSearch("")}>
              <X />
            </button>
          )}
        </div>
      </div>
      <table aria-label="Service breakdown">
        <thead>
          <tr>
            {table.getAllColumns().map((col) => {
              const dir = col.getIsSorted();
              const Icon =
                dir === "desc"
                  ? ArrowDown
                  : dir === "asc"
                    ? ArrowUp
                    : ArrowUpDown;
              return (
                <th
                  key={col.id}
                  aria-sort={
                    dir === "desc"
                      ? "descending"
                      : dir === "asc"
                        ? "ascending"
                        : "none"
                  }
                >
                  <button onClick={col.getToggleSortingHandler()}>
                    {String(col.columnDef.header)}
                    <Icon />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ original: s }) => {
            const choose = () => {
              select(s.service);
              window.scrollTo({
                top: 0,
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              });
            };
            const missing = Object.entries(s.missing)
              .filter(([, n]) => n)
              .map(([field, n]) => field + " (" + n + ")")
              .join(", ");
            return (
              <tr key={s.service} onClick={choose}>
                <td>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      choose();
                    }}
                  >
                    {s.service}
                    {missing && (
                      <span
                        title={"Missing values: " + missing}
                        aria-label={"Missing values: " + missing}
                      >
                        <Info />
                      </span>
                    )}
                  </button>
                  <small>{s.region}</small>
                </td>
                <td>
                  <span className={"status " + s.status}>
                    <i />
                    {s.status}
                  </span>
                </td>
                <td data-label="Requests">{format(s.totalRequests)}</td>
                <td data-label="Error rate">
                  {s.errorRate == null
                    ? "—"
                    : (s.totalRequests &&
                      s.totalErrors != null &&
                      !s.missing.errors &&
                      !s.missing.requests
                        ? (100 * s.totalErrors) / s.totalRequests
                        : s.errorRate
                      ).toFixed(2) + "%"}
                </td>
                <td data-label="Peak P95">{format(s.peakP95Ms, " ms")}</td>
                <td data-label="Cost">
                  {s.totalCost == null ? "—" : money(s.totalCost)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && (
        <div className="empty">
          No matching services.
          <button onClick={() => setSearch("")}>Clear search</button>
        </div>
      )}
    </section>
  );
}
