"use client";

import { useEffect, useState } from "react";
import { Box, Folder, Package, CreditCard, AlertTriangle as WarnIcon, RefreshCw } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import { KPICard } from "@/components/dashboard/KPIComponents";
import { formatCurrency } from "@/lib/format";

interface ReportsResponse {
  success?: boolean;
  kpis?: {
    totalProducts?: number;
    totalCategories?: number;
    totalStock?: number;
    totalInventoryValue?: number;
    lowStockProducts?: number;
    outOfStockProducts?: number;
    totalSuppliers?: number;
    totalCustomers?: number;
    totalPurchase?: number;
    totalSales?: number;
  };
  monthlyPurchase?: { month: string; purchaseAmount: number }[];
  monthlySales?: { month: string; salesAmount: number }[];
  categoryStock?: { category: string; stock: number }[];
  warehouseStock?: { warehouse: string; stock: number }[];
  stockLedger?: {
    transactionId?: string;
    transactionType?: string;
    quantity?: number;
    previousStock?: number;
    newStock?: number;
    referenceNumber?: string;
    date?: string;
    remarks?: string;
  }[];
  lowStockProducts?: {
    id: string;
    sku: string;
    name: string;
    minimumStock: number;
    reorderPoint: number;
    totalStock: number;
  }[];
  error?: string;
}

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recentPos, setRecentPos] = useState<any[]>([]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [response, poResponse] = await Promise.all([
        fetch("/api/reports", { cache: "no-store" }),
        fetch("/api/purchase", { cache: "no-store" }).catch(() => null),
      ]);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Request failed with status ${response.status}`);
      }
      setData(result);
      if (poResponse) {
        const poResult = await poResponse.json().catch(() => ({}));
        setRecentPos(Array.isArray(poResult?.pos) ? poResult.pos.slice(0, 10) : []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load reports");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = data?.kpis;

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <span>Dashboard</span>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">Reports</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-500 mt-1">Inventory value, movement and balance reports</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"
        >
          <WarnIcon className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load reports</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
          <p className="text-gray-500">Loading reports...</p>
        </div>
      )}

      {!loading && !error && (
        <>
          {/* KPI summary */}
          {kpis && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
              <KPICard title="Total Products" value={kpis.totalProducts ?? 0} icon={Box} variant="primary" />
              <KPICard title="Categories" value={kpis.totalCategories ?? 0} icon={Folder} variant="info" />
              <KPICard title="Total Stock" value={kpis.totalStock ?? 0} icon={Package} variant="info" />
              <KPICard
                title="Inventory Value"
                value={formatCurrency(kpis.totalInventoryValue)}
                icon={CreditCard}
                variant="warning"
              />
              <KPICard title="Low Stock" value={kpis.lowStockProducts ?? 0} icon={WarnIcon} variant="danger" />
            </div>
          )}

          {/* Monthly purchase / sales */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Monthly Purchases</div>
                  <div className="section-subtitle">Received purchase orders, last 12 months</div>
                </div>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th className="text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.monthlyPurchase ?? []).map((row) => (
                      <tr key={row.month}>
                        <td>{row.month}</td>
                        <td className="text-right">{formatCurrency(row.purchaseAmount)}</td>
                      </tr>
                    ))}
                    {(!data?.monthlyPurchase || data.monthlyPurchase.length === 0) && (
                      <tr>
                        <td colSpan={2} className="text-center text-gray-500 py-6">
                          No purchase data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Monthly Sales</div>
                  <div className="section-subtitle">Received orders, last 12 months</div>
                </div>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th className="text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.monthlySales ?? []).map((row) => (
                      <tr key={row.month}>
                        <td>{row.month}</td>
                        <td className="text-right">{formatCurrency(row.salesAmount)}</td>
                      </tr>
                    ))}
                    {(!data?.monthlySales || data.monthlySales.length === 0) && (
                      <tr>
                        <td colSpan={2} className="text-center text-gray-500 py-6">
                          No sales data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Category / warehouse stock */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Stock by Category</div>
                  <div className="section-subtitle">Units on hand per category</div>
                </div>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.categoryStock ?? []).map((row, index) => (
                      <tr key={index}>
                        <td>{row.category}</td>
                        <td className="text-right">{Number(row.stock ?? 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    {(!data?.categoryStock || data.categoryStock.length === 0) && (
                      <tr>
                        <td colSpan={2} className="text-center text-gray-500 py-6">
                          No category stock data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Stock by Warehouse</div>
                  <div className="section-subtitle">Units on hand per warehouse</div>
                </div>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Warehouse</th>
                      <th className="text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.warehouseStock ?? []).map((row, index) => (
                      <tr key={index}>
                        <td>{row.warehouse}</td>
                        <td className="text-right">{Number(row.stock ?? 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    {(!data?.warehouseStock || data.warehouseStock.length === 0) && (
                      <tr>
                        <td colSpan={2} className="text-center text-gray-500 py-6">
                          No warehouse stock data yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Low stock products */}
          <div className="stat-card">
            <div className="section-header">
              <div>
                <div className="section-title">Low Stock Products</div>
                <div className="section-subtitle">Products at or below their minimum stock level</div>
              </div>
              <span className="badge badge-warning">{(data?.lowStockProducts ?? []).length} need attention</span>
            </div>
            <div className="table-container mt-4">
              <table className="table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th className="text-right">Current Stock</th>
                    <th className="text-right">Minimum</th>
                    <th className="text-right">Reorder Point</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.lowStockProducts ?? []).map((row) => (
                    <tr key={row.id}>
                      <td className="font-mono text-xs">{row.sku}</td>
                      <td className="font-medium text-gray-900">{row.name}</td>
                      <td className="text-right">{Number(row.totalStock).toLocaleString()}</td>
                      <td className="text-right">{Number(row.minimumStock).toLocaleString()}</td>
                      <td className="text-right">{Number(row.reorderPoint).toLocaleString()}</td>
                    </tr>
                  ))}
                  {(!data?.lowStockProducts || data.lowStockProducts.length === 0) && (
                    <tr>
                      <td colSpan={5} className="text-center text-gray-500 py-6">
                        No products below minimum stock
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent purchase orders */}
          <div className="stat-card">
            <div className="section-header">
              <div>
                <div className="section-title">Recent Purchase Orders</div>
                <div className="section-subtitle">Latest 10 purchase orders</div>
              </div>
            </div>
            <div className="table-container mt-4">
              <table className="table">
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Supplier</th>
                    <th>Status</th>
                    <th className="text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPos.map((row) => (
                    <tr key={row.id}>
                      <td className="font-medium text-gray-900">{row.poNumber}</td>
                      <td>{row?.supplier?.name || "—"}</td>
                      <td>{row.status}</td>
                      <td className="text-right">{formatCurrency(row.grandTotal)}</td>
                    </tr>
                  ))}
                  {recentPos.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center text-gray-500 py-6">
                        No purchase orders yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Stock ledger */}
          <div className="stat-card">
            <div className="section-header">
              <div>
                <div className="section-title">Stock Ledger</div>
                <div className="section-subtitle">Latest 100 stock movements</div>
              </div>
            </div>
            <div className="table-container mt-4">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th className="text-right">Quantity</th>
                    <th>Reference</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.stockLedger ?? []).map((row, index) => (
                    <tr key={row.transactionId ?? index}>
                      <td>{formatDate(row.date)}</td>
                      <td className="font-medium">{row.transactionType ?? "—"}</td>
                      <td className="text-right">{row.quantity ?? "—"}</td>
                      <td>{row.referenceNumber || "—"}</td>
                      <td>{row.remarks || "—"}</td>
                    </tr>
                  ))}
                  {(!data?.stockLedger || data.stockLedger.length === 0) && (
                    <tr>
                      <td colSpan={5} className="text-center text-gray-500 py-6">
                        No stock movements recorded yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
