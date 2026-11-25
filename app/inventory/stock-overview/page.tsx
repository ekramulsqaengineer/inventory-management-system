"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import { KPICard } from "@/components/dashboard/KPIComponents";
import { formatCurrency } from "@/lib/format";

export default function StockOverviewPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setForbidden(false);
    try {
      const res = await fetch("/api/inventory/stock-overview", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) { setForbidden(true); setData(null); return; }
      if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
      setData(json?.data || null);
    } catch (e: any) { setError(e?.message || "Failed to load stock overview"); setData(null); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state

  const o = data?.overview;
  const cat = Array.isArray(data?.categoryStock) ? data.categoryStock : [];
  const wh = Array.isArray(data?.warehouseStock) ? data.warehouseStock : [];

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><span>Inventory &amp; Stock</span><span className="text-gray-300">/</span><span className="text-gray-700">Stock Overview</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Stock Overview</h1>
          <p className="text-gray-500 mt-1">Real StockBalance-backed summary. Available = total - reserved - damaged - expired.</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
      </div>

      {forbidden && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6"><p className="font-medium">Permission denied</p><p className="text-sm mt-1">You do not have permission to view inventory stock data.</p></div>}
      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 mt-0.5" /><div><p className="font-medium">Could not load stock overview</p><p className="text-sm mt-1">{error}</p></div></div>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard title="Total Physical Stock" value={o?.totalStock ?? 0} icon={RefreshCw} />
        <KPICard title="Available Stock" value={o?.computedAvailableStock ?? 0} icon={RefreshCw} />
        <KPICard title="Reserved / Damaged / Expired" value={`${o?.reservedStock ?? 0} / ${o?.damagedStock ?? 0} / ${o?.expiredStock ?? 0}`} icon={AlertTriangle} />
        <KPICard title="Inventory Value" value={formatCurrency(o?.inventoryValue ?? 0)} icon={RefreshCw} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="stat-card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Stock by Category</h2>
          <div className="table-container"><table className="table"><thead><tr><th>Category</th><th className="text-right">Total</th><th className="text-right">Reserved</th><th className="text-right">Damaged</th><th className="text-right">Expired</th><th className="text-right">Available</th></tr></thead><tbody>
            {loading && <tr><td colSpan={6} className="text-center text-gray-400 py-6">Loading...</td></tr>}
            {!loading && !forbidden && cat.map((r: any, i: number) => <tr key={`${r.category}-${i}`}><td>{r.category || "—"}</td><td className="text-right">{r.totalStock}</td><td className="text-right">{r.reservedStock}</td><td className="text-right">{r.damagedStock}</td><td className="text-right">{r.expiredStock}</td><td className="text-right font-medium">{r.computedAvailableStock}</td></tr>)}
            {!loading && !forbidden && cat.length === 0 && <tr><td colSpan={6} className="text-center text-gray-500 py-6">No category stock data found.</td></tr>}
          </tbody></table></div>
        </div>
        <div className="stat-card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Stock by Warehouse</h2>
          <div className="table-container"><table className="table"><thead><tr><th>Warehouse</th><th className="text-right">Total</th><th className="text-right">Reserved</th><th className="text-right">Damaged</th><th className="text-right">Expired</th><th className="text-right">Available</th></tr></thead><tbody>
            {loading && <tr><td colSpan={6} className="text-center text-gray-400 py-6">Loading...</td></tr>}
            {!loading && !forbidden && wh.map((r: any, i: number) => <tr key={`${r.warehouseId || r.warehouse}-${i}`}><td>{r.warehouse || "—"}</td><td className="text-right">{r.totalStock}</td><td className="text-right">{r.reservedStock}</td><td className="text-right">{r.damagedStock}</td><td className="text-right">{r.expiredStock}</td><td className="text-right font-medium">{r.computedAvailableStock}</td></tr>)}
            {!loading && !forbidden && wh.length === 0 && <tr><td colSpan={6} className="text-center text-gray-500 py-6">No warehouse stock data found.</td></tr>}
          </tbody></table></div>
        </div>
      </div>
    </AppShell>
  );
}
