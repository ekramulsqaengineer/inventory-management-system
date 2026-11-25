"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, AlertTriangle, Boxes, PackageX, History, ShieldAlert, ArrowRight } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import { KPICard } from "@/components/dashboard/KPIComponents";
import { formatCurrency } from "@/lib/format";

export default function InventoryOverviewPage() {
  const [overview, setOverview] = useState<any>(null);
  const [lowStock, setLowStock] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setForbidden(false);
    try {
      const [ovRes, lowRes, ledRes] = await Promise.all([
        fetch("/api/inventory/overview", { cache: "no-store" }),
        fetch("/api/inventory/low-stock?page=1&limit=5", { cache: "no-store" }),
        fetch("/api/inventory/stock-ledger?page=1&limit=8", { cache: "no-store" }),
      ]);
      const [ovJson, lowJson, ledJson] = await Promise.all([ovRes.json().catch(() => ({})), lowRes.json().catch(() => ({})), ledRes.json().catch(() => ({}))]);
      if (ovRes.status === 403 || lowRes.status === 403 || ledRes.status === 403) { setForbidden(true); setOverview(null); setLowStock([]); setLedger([]); return; }
      if (!ovRes.ok) throw new Error(ovJson?.error || `Overview request failed (${ovRes.status})`);
      if (!lowRes.ok) throw new Error(lowJson?.error || `Low stock request failed (${lowRes.status})`);
      if (!ledRes.ok) throw new Error(ledJson?.error || `Ledger request failed (${ledRes.status})`);
      setOverview(ovJson?.data || null);
      setLowStock(Array.isArray(lowJson?.items) ? lowJson.items : []);
      setLedger(Array.isArray(ledJson?.items) ? ledJson.items : []);
    } catch (e: any) {
      setError(e?.message || "Failed to load inventory overview");
      setOverview(null); setLowStock([]); setLedger([]);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><span>Inventory &amp; Stock</span><span className="text-gray-300">/</span><span className="text-gray-700">Overview</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Overview</h1>
          <p className="text-gray-500 mt-1">Real inventory data from INVENTORY_VIEW APIs. No fabricated values.</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />Refresh</button>
      </div>

      {forbidden && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 mb-6"><p className="font-medium">Permission denied</p><p className="text-sm mt-1">You do not have permission to view inventory data.</p></div>}
      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" /><div><p className="font-medium">Could not load inventory overview</p><p className="text-sm mt-1">{error}</p></div></div>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KPICard title="Total Physical Stock" value={overview?.totalStock ?? 0} icon={Boxes} />
        <KPICard title="Available Stock" value={overview?.computedAvailableStock ?? 0} icon={Boxes} />
        <KPICard title="Low Stock / Out of Stock" value={`${overview?.lowStockCount ?? 0} / ${overview?.outOfStockCount ?? 0}`} icon={PackageX} variant="danger" />
        <KPICard title="Damaged / Expired" value={`${overview?.damagedStock ?? 0} / ${overview?.expiredStock ?? 0}`} icon={ShieldAlert} variant="danger" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="stat-card"><div className="text-sm text-gray-500">Inventory Value</div><div className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(overview?.inventoryValue ?? 0)}</div><div className="text-xs text-gray-500 mt-2">Formula: {overview?.stockFormula || "available_stock = total_stock - reserved_stock - damaged_stock - expired_stock"}</div></div>
        <div className="stat-card"><div className="text-sm text-gray-500">Reserved Stock</div><div className="text-2xl font-bold text-gray-900 mt-1">{overview?.reservedStock ?? 0}</div><div className="text-xs text-gray-500 mt-2">Reserved is part of total physical stock and excluded from available stock.</div></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="stat-card">
          <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-semibold text-gray-900">Low Stock Alerts</h2><Link href="/inventory/low-stock" className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1">View all <ArrowRight className="h-3.5 w-3.5" /></Link></div>
          <div className="table-container"><table className="table"><thead><tr><th>Product</th><th className="text-right">Available</th><th className="text-right">Min</th></tr></thead><tbody>
            {loading && <tr><td colSpan={3} className="text-center text-gray-400 py-6">Loading...</td></tr>}
            {!loading && !forbidden && lowStock.map((r: any) => <tr key={`${r.id}-${r.warehouseId || "none"}`}><td><div className="font-medium text-gray-900">{r.name}</div><div className="text-xs text-gray-500">{r.sku}</div></td><td className="text-right text-red-600 font-medium">{r.computedAvailableStock}</td><td className="text-right">{r.minimumStock}</td></tr>)}
            {!loading && !forbidden && lowStock.length === 0 && <tr><td colSpan={3} className="text-center text-gray-500 py-6">No low stock products reported.</td></tr>}
          </tbody></table></div>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-semibold text-gray-900">Recent Stock Ledger</h2><Link href="/inventory/stock-ledger" className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1">View all <ArrowRight className="h-3.5 w-3.5" /></Link></div>
          <div className="table-container"><table className="table"><thead><tr><th>Date</th><th>Type</th><th className="text-right">Qty</th></tr></thead><tbody>
            {loading && <tr><td colSpan={3} className="text-center text-gray-400 py-6">Loading...</td></tr>}
            {!loading && !forbidden && ledger.map((r: any) => <tr key={r.transactionId}><td className="text-xs text-gray-500">{r.date ? new Date(r.date).toLocaleString() : "—"}</td><td>{r.transactionType || "—"}</td><td className="text-right">{r.quantity}</td></tr>)}
            {!loading && !forbidden && ledger.length === 0 && <tr><td colSpan={3} className="text-center text-gray-500 py-6">No stock movement records found.</td></tr>}
          </tbody></table></div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/inventory/stock-ledger" className="stat-card hover:border-blue-300 transition-colors"><div className="flex items-center gap-3"><History className="h-5 w-5 text-blue-600" /><div><div className="font-medium text-gray-900">Stock Ledger</div><div className="text-sm text-gray-500">Paginated movement history</div></div></div></Link>
        <Link href="/inventory/damaged-expired" className="stat-card hover:border-blue-300 transition-colors"><div className="flex items-center gap-3"><ShieldAlert className="h-5 w-5 text-amber-600" /><div><div className="font-medium text-gray-900">Damaged &amp; Expired</div><div className="text-sm text-gray-500">StockBalance buckets + batch expiry metadata</div></div></div></Link>
        <Link href="/reports" className="stat-card hover:border-blue-300 transition-colors"><div className="flex items-center gap-3"><Boxes className="h-5 w-5 text-green-600" /><div><div className="font-medium text-gray-900">Inventory Reports</div><div className="text-sm text-gray-500">Existing reports and summaries</div></div></div></Link>
      </div>
    </AppShell>
  );
}
