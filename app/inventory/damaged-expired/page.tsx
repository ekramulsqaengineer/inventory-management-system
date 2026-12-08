"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Search } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import PaginationBar from "@/components/crud/PaginationBar";

type Pagination = { page: number; limit: number; total: number; totalPages: number };
function fmtDate(v: any) { if (!v) return "—"; const d = new Date(v); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(); }

export default function DamagedExpiredPage() {
  const [summary, setSummary] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [pageSize, setPageSize] = useState(50);
  const [batchItems, setBatchItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "damaged" | "expired">("all");
  const [page, setPage] = useState(1);
  const [batchStatus, setBatchStatus] = useState("");
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true); setError(null); setForbidden(false);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(pageSize), type });
      if (query.trim()) qs.set("search", query.trim());
      const batchQs = batchStatus ? `?status=${encodeURIComponent(batchStatus)}` : "";
      const [stockRes, batchRes] = await Promise.all([
        fetch(`/api/inventory/damaged-expired?${qs.toString()}`, { cache: "no-store" }),
        fetch(`/api/batch-expiry${batchQs}`, { cache: "no-store" }),
      ]);
      const [stockJson, batchJson] = await Promise.all([stockRes.json().catch(() => ({})), batchRes.json().catch(() => ({}))]);

      if (stockRes.status === 403 || batchRes.status === 403) { setForbidden(true); setItems([]); setBatchItems([]); setSummary(null); return; }
      if (!stockRes.ok) throw new Error(stockJson?.error || `Stock balance request failed (${stockRes.status})`);
      if (!batchRes.ok) throw new Error(batchJson?.error || `Batch expiry request failed (${batchRes.status})`);

      setSummary(stockJson?.summary || null);
      setItems(Array.isArray(stockJson?.items) ? stockJson.items : []);
      if (stockJson?.pagination) setPagination(stockJson.pagination);
      setBatchItems(Array.isArray(batchJson?.items) ? batchJson.items : []);
    } catch (e: any) {
      setError(e?.message || "Failed to load damaged/expired data");
      setSummary(null); setItems([]); setBatchItems([]);
    } finally { setLoading(false); }
  }, [page, pageSize, query, type, batchStatus]);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state
  const onSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); setQuery(search); };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><span>Inventory &amp; Stock</span><span className="text-gray-300">/</span><span className="text-gray-700">Damaged &amp; Expired</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Damaged &amp; Expired Stock</h1>
          <p className="text-gray-500 mt-1">StockBalance bucket quantities are authoritative for damaged/expired stock. Batch expiry metadata is shown separately.</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
      </div>

      {forbidden && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6"><p className="font-medium">Permission denied</p><p className="text-sm mt-1">You do not have permission to view inventory stock data.</p></div>}
      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 mt-0.5" /><div><p className="font-medium">Could not load damaged/expired data</p><p className="text-sm mt-1">{error}</p></div></div>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="stat-card"><div className="text-sm text-gray-500">Damaged Stock (Bucket)</div><div className="text-2xl font-bold text-gray-900 mt-1">{summary?.damagedStock ?? (loading ? "…" : 0)}</div></div>
        <div className="stat-card"><div className="text-sm text-gray-500">Expired Stock (Bucket)</div><div className="text-2xl font-bold text-gray-900 mt-1">{summary?.expiredStock ?? (loading ? "…" : 0)}</div></div>
        <div className="stat-card"><div className="text-sm text-gray-500">Damaged Balance Rows</div><div className="text-2xl font-bold text-gray-900 mt-1">{summary?.damagedRows ?? (loading ? "…" : 0)}</div></div>
        <div className="stat-card"><div className="text-sm text-gray-500">Expired Balance Rows</div><div className="text-2xl font-bold text-gray-900 mt-1">{summary?.expiredRows ?? (loading ? "…" : 0)}</div></div>
      </div>

      <div className="stat-card mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">StockBalance Damaged / Expired Breakdown</h2>
            <p className="text-xs text-gray-500 mt-1">{summary?.note || "Damaged/expired quantities are from StockBalance buckets. Batch expiry dates are separate batch metadata."}</p>
          </div>
          <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-2">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" /><input className="search-input" placeholder="Search product, SKU, warehouse" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <select className="input" value={type} onChange={(e) => { setType(e.target.value as any); setPage(1); }} aria-label="Bucket type"><option value="all">All buckets</option><option value="damaged">Damaged only</option><option value="expired">Expired only</option></select>
            <button type="submit" className="btn btn-outline">Search</button>
          </form>
        </div>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Product</th><th>Warehouse</th><th className="text-right">Total</th><th className="text-right">Reserved</th><th className="text-right">Damaged</th><th className="text-right">Expired</th><th className="text-right">Available</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="text-center text-gray-400 py-8">Loading...</td></tr>}
              {!loading && !forbidden && items.map((r) => (
                <tr key={`${r.productId}-${r.warehouseId}`}>
                  <td><div className="font-medium text-gray-900">{r.productName || "—"}</div><div className="text-xs text-gray-500">{r.productSku || ""}</div></td>
                  <td>{r.warehouseName || "—"}</td>
                  <td className="text-right">{r.totalStock}</td>
                  <td className="text-right">{r.reservedStock}</td>
                  <td className="text-right text-amber-700 font-medium">{r.damagedStock}</td>
                  <td className="text-right text-red-700 font-medium">{r.expiredStock}</td>
                  <td className="text-right">{r.computedAvailableStock}</td>
                </tr>
              ))}
              {!loading && !forbidden && items.length === 0 && <tr><td colSpan={7} className="text-center text-gray-500 py-8">No damaged/expired StockBalance rows found for the current filter.</td></tr>}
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

      <div className="stat-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Batch Expiry Metadata</h2>
            <p className="text-xs text-gray-500 mt-1">Separate from StockBalance expired bucket. Batch expiry dates do not by themselves represent the expired stock bucket quantity.</p>
          </div>
          <select className="input w-auto" value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)} aria-label="Filter by batch expiry status">
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="alert">Expiring Soon</option>
            <option value="expired">Expired</option>
          </select>
        </div>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th className="text-right">Qty</th><th className="text-right">Current Stock</th><th>Status</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="text-center text-gray-400 py-8">Loading...</td></tr>}
              {!loading && !forbidden && batchItems.map((r) => {
                const exp = r.expiryDate ? new Date(r.expiryDate) : null;
                const isExpired = exp ? exp.getTime() <= now : false;
                const soon = exp ? exp.getTime() > now && exp.getTime() <= now + 30 * 24 * 60 * 60 * 1000 : false;
                const label = isExpired ? "Expired" : soon ? "Expiring Soon" : "Active";
                return (
                  <tr key={r.id}><td><div className="font-medium text-gray-900">{r.productName || r.product?.name || "—"}</div><div className="text-xs text-gray-500">{r.productSku || r.product?.sku || ""}</div></td><td>{r.batchNumber || "—"}</td><td>{fmtDate(r.expiryDate)}</td><td className="text-right">{r.quantity}</td><td className="text-right">{r.currentStock}</td><td><span className={`badge ${isExpired ? "badge-danger" : soon ? "badge-warning" : "badge-success"}`}>{label}</span></td></tr>
                );
              })}
              {!loading && !forbidden && batchItems.length === 0 && <tr><td colSpan={6} className="text-center text-gray-500 py-8">No batch/expiry records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
