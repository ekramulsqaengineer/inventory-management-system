"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Search } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import PaginationBar from "@/components/crud/PaginationBar";

type Pagination = { page: number; limit: number; total: number; totalPages: number };
function fmtDate(v: any) { if (!v) return "—"; const d = new Date(v); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(); }

export default function StockLedgerPage() {
  const [items, setItems] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [applied, setApplied] = useState({ search: "", transactionType: "", dateFrom: "", dateTo: "" });

  const load = useCallback(async () => {
    setLoading(true); setError(null); setForbidden(false);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (applied.search.trim()) qs.set("search", applied.search.trim());
      if (applied.transactionType.trim()) qs.set("transactionType", applied.transactionType.trim());
      if (applied.dateFrom) qs.set("dateFrom", applied.dateFrom);
      if (applied.dateTo) qs.set("dateTo", applied.dateTo);
      const res = await fetch(`/api/inventory/stock-ledger?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) { setForbidden(true); setItems([]); return; }
      if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
      setItems(Array.isArray(json?.items) ? json.items : []);
      if (json?.pagination) setPagination(json.pagination);
    } catch (e: any) { setError(e?.message || "Failed to load stock ledger"); setItems([]); }
    finally { setLoading(false); }
  }, [page, pageSize, applied]);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state

  const onApply = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setApplied({ search, transactionType, dateFrom, dateTo });
  };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><span>Inventory &amp; Stock</span><span className="text-gray-300">/</span><span className="text-gray-700">Stock Ledger</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Stock Ledger / Movement History</h1>
          <p className="text-gray-500 mt-1">Read-only movement history from StockMovement. No fabricated opening/closing balances.</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
      </div>

      {forbidden && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6"><p className="font-medium">Permission denied</p><p className="text-sm mt-1">You do not have permission to view inventory stock data.</p></div>}
      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 mt-0.5" /><div><p className="font-medium">Could not load stock ledger</p><p className="text-sm mt-1">{error}</p></div></div>}

      <div className="stat-card">
        <form onSubmit={onApply} className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4">
          <div className="relative md:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" /><input className="search-input" placeholder="Search product, SKU, warehouse, ref" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <select className="input" value={transactionType} onChange={(e) => setTransactionType(e.target.value)} aria-label="Movement type">
            <option value="">All movement types</option>
            <option value="STOCK_IN">STOCK_IN</option>
            <option value="STOCK_OUT">STOCK_OUT</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
            <option value="TRANSFER_IN">TRANSFER_IN</option>
            <option value="TRANSFER_OUT">TRANSFER_OUT</option>
          </select>
          <input className="input" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="Date from" />
          <div className="flex gap-2"><input className="input" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="Date to" /><button type="submit" className="btn btn-outline">Apply</button></div>
        </form>

        <div className="table-container">
          <table className="table">
            <thead><tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th className="text-right">Qty</th><th className="text-right">Prev</th><th className="text-right">New</th><th>Reference</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="text-center text-gray-400 py-8">Loading...</td></tr>}
              {!loading && !forbidden && items.map((r) => (
                <tr key={r.transactionId}>
                  <td className="text-xs text-gray-500">{fmtDate(r.date)}</td>
                  <td><div className="font-medium text-gray-900">{r.productName || "—"}</div><div className="text-xs text-gray-500">{r.productSku || ""}</div></td>
                  <td>{r.warehouseName || "—"}</td>
                  <td>{r.transactionType || "—"}</td>
                  <td className="text-right">{r.quantity}</td>
                  <td className="text-right">{r.previousStock}</td>
                  <td className="text-right">{r.newStock}</td>
                  <td className="text-xs text-gray-500">{r.referenceNumber || r.referenceType || "—"}</td>
                </tr>
              ))}
              {!loading && !forbidden && items.length === 0 && <tr><td colSpan={8} className="text-center text-gray-500 py-8">No stock movements found for the current filter.</td></tr>}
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
