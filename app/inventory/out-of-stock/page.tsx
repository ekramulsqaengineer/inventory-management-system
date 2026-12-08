"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, PackageX, RefreshCw, Search } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import PaginationBar from "@/components/crud/PaginationBar";

type Pagination = { page: number; limit: number; total: number; totalPages: number };

export default function OutOfStockPage() {
  const [items, setItems] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (query.trim()) qs.set("search", query.trim());
      const res = await fetch(`/api/inventory/out-of-stock?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) { setForbidden(true); setItems([]); return; }
      if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
      setItems(Array.isArray(json?.items) ? json.items : []);
      if (json?.pagination) setPagination(json.pagination);
    } catch (e: any) {
      setError(e?.message || "Failed to load out-of-stock products");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, query]);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state

  const onSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); setQuery(search); };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><span>Inventory &amp; Stock</span><span className="text-gray-300">/</span><span className="text-gray-700">Out of Stock</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Out of Stock Products</h1>
          <p className="text-gray-500 mt-1">Out of Stock means computed available stock is zero. Formula: available = total - reserved - damaged - expired. No negative values are silently clamped.</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
      </div>

      {forbidden && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6"><p className="font-medium">Permission denied</p><p className="text-sm mt-1">You do not have permission to view inventory stock data.</p></div>}
      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 mt-0.5" /><div><p className="font-medium">Could not load out-of-stock products</p><p className="text-sm mt-1">{error}</p></div></div>}

      <div className="stat-card mb-6">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-red-50 text-red-600"><PackageX className="h-6 w-6" /></div>
          <div>
            <div className="text-sm text-gray-500">Out of Stock Records (Computed Available = 0)</div>
            <div className="text-3xl font-bold text-gray-900">{loading ? "…" : pagination.total}</div>
            <div className="text-xs text-gray-500 mt-1">Product-warehouse records where computed available stock equals zero. Count reflects current filter/search scope.</div>
          </div>
        </div>
      </div>

      <div className="stat-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Detailed Out of Stock List</h2>
          <form onSubmit={onSearch} className="flex items-center gap-2">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" /><input className="search-input" placeholder="Search product or SKU" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <button type="submit" className="btn btn-outline">Search</button>
          </form>
        </div>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>SKU</th><th>Product</th><th>Warehouse</th><th className="text-right">Total</th><th className="text-right">Reserved</th><th className="text-right">Damaged</th><th className="text-right">Expired</th><th className="text-right">Available</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="text-center text-gray-400 py-8">Loading...</td></tr>}
              {!loading && !forbidden && items.map((r) => (
                <tr key={`${r.id}-${r.warehouseId || "none"}`}>
                  <td className="font-mono text-xs">{r.sku || "—"}</td>
                  <td className="font-medium text-gray-900">{r.name}</td>
                  <td>{r.warehouseName || "—"}</td>
                  <td className="text-right">{r.totalStock}</td>
                  <td className="text-right">{r.reservedStock}</td>
                  <td className="text-right">{r.damagedStock}</td>
                  <td className="text-right">{r.expiredStock}</td>
                  <td className="text-right font-medium text-red-600">{r.computedAvailableStock}</td>
                </tr>
              ))}
              {!loading && !forbidden && items.length === 0 && <tr><td colSpan={8} className="text-center text-gray-500 py-8">No out-of-stock products found for the current filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 pt-4 border-t border-gray-100">
          <PaginationBar
            page={pagination.page || page}
            pageSize={pageSize}
            total={pagination.total || 0}
            onPageChange={setPage}
            onPageSizeChange={(sz) => {
              setPage(1);
              setPageSize(sz);
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            disabled={loading}
          />
        </div>
      </div>
    </AppShell>
  );
}
