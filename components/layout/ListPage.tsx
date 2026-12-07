"use client";

import { useEffect, useState } from "react";
import { Search, RefreshCw, AlertTriangle } from "lucide-react";

export interface ListPageColumn {
  header: string;
  /** Render the cell content for a row. */
  render: (row: any) => React.ReactNode;
  className?: string;
}

interface ListPageProps {
  title: string;
  subtitle?: string;
  /** API endpoint to fetch, e.g. "/api/categories" */
  endpoint: string;
  /** Key of the array inside the JSON response, e.g. "categories" */
  responseKey: string;
  columns: ListPageColumn[];
  emptyText?: string;
  searchPlaceholder?: string;
}

/** Generic, consistent status pill for boolean flags and enum-like strings. */
export function StatusPill({ value }: { value: string | boolean | null | undefined }) {
  const label =
    value === true ? "Active" : value === false || value == null ? (value === false ? "Inactive" : "—") : String(value);
  const normalized = label.toLowerCase();
  const tone =
    ["active", "approved", "received", "complete", "completed", "paid", "success"].includes(normalized)
      ? "bg-green-100 text-green-800"
      : ["pending", "draft", "partial", "in transit", "partiallyreceived"].includes(
            normalized.replace(/\s/g, "")
          )
        ? "bg-yellow-100 text-yellow-800"
        : ["cancelled", "rejected", "inactive", "failed", "out of stock"].includes(normalized)
          ? "bg-red-100 text-red-800"
          : "bg-gray-100 text-gray-700";
  return (
    <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${tone}`}>
      {label}
    </span>
  );
}

function rowMatches(row: any, query: string): boolean {
  const haystack = Object.values(row ?? {})
    .filter((v) => v != null && typeof v !== "object")
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

/**
 * Shared list-page implementation used by every master-data page.
 * Fetches the existing API on mount, renders a searchable table and
 * handles loading / error / empty states in one place.
 */
export default function ListPage({
  title,
  subtitle,
  endpoint,
  responseKey,
  columns,
  emptyText = "No records found",
  searchPlaceholder = "Search...",
}: ListPageProps) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Request failed with status ${response.status}`);
      }
      setRows(Array.isArray(result?.[responseKey]) ? result[responseKey] : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load data");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);

  const visibleRows = query.trim() ? rows.filter((row) => rowMatches(row, query.trim())) : rows;

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <span>Dashboard</span>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">{title}</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          {subtitle && <p className="text-gray-500 mt-1">{subtitle}</p>}
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={`Search ${title}`}
            className="search-input"
          />
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"
        >
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load {title.toLowerCase()}</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="stat-card">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.header} className={column.className}>
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {columns.map((column) => (
                      <td key={column.header}>
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                visibleRows.map((row, index) => (
                  <tr key={row?.id ?? index}>
                    {columns.map((column) => (
                      <td key={column.header} className={column.className}>
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              {!loading && !error && visibleRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="text-center text-gray-500 py-10">
                    {query ? "No records match your search." : emptyText}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && !error && (
          <p className="text-sm text-gray-500 mt-4">
            {visibleRows.length} record{visibleRows.length === 1 ? "" : "s"}
            {query ? ` matching “${query}”` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
