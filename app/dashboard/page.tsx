"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Box,
  Package,
  Folder,
  Search,
  Bell,
  User,
  TrendingUp,
  AlertTriangle,
  ChevronRight,
  CreditCard,
  Users,
  ShoppingCart,
  ShoppingBag,
  Warehouse,
  FolderPlus,
  UserPlus,
  Truck,
  RefreshCw,
  PlusCircle,
} from "lucide-react";

import AppShell from "@/components/layout/AppShell";
import { KPICard, ChartCard, type ChartDatum } from "@/components/dashboard/KPIComponents";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatCurrencyWhole } from "@/lib/format";
import type { KPIData, CategoryStockChartData, WarehouseStockChartData, MonthlyPurchaseChartData, StockLedgerEntry } from "@/lib/types";

interface ReportsResponse {
  success: boolean;
  kpis: KPIData;
  monthlyPurchase: MonthlyPurchaseChartData[];
  monthlySales?: { month: string; salesAmount: number }[];
  categoryStock: CategoryStockChartData[];
  warehouseStock: WarehouseStockChartData[];
  stockLedger: StockLedgerEntry[];
  lowStockProducts: Array<{
    id: string;
    sku: string;
    name: string;
    minimumStock: number;
    reorderPoint: number;
    totalStock: number;
  }>;
}

interface PurchaseOrderRow {
  id: string;
  poNumber: string;
  status: string;
  grandTotal: number;
  supplier?: { name: string } | null;
  createdAt: string;
}

interface SaleRow {
  id: string;
  saleNumber: string;
  customerName?: string | null;
  status: string;
  grandTotal: number;
  paymentStatus?: string | null;
  createdAt: string;
}

const RANGE_OPTIONS = [
  { value: "3", label: "3M" },
  { value: "6", label: "6M" },
  { value: "12", label: "12M" },
] as const;

const movementLink = (type?: string): string => {
  switch (type) {
    case "TRANSFER_IN":
    case "TRANSFER_OUT":
      return "/stock-transfer";
    case "ADJUSTMENT":
      return "/stock-adjustment";
    default:
      return "/reports";
  }
};

export default function DashboardPage() {
  const router = useRouter();
  const [report, setReport] = useState<ReportsResponse | null>(null);
  const [recentPurchases, setRecentPurchases] = useState<PurchaseOrderRow[]>([]);
  const [recentSales, setRecentSales] = useState<SaleRow[]>([]);
  const [allSales, setAllSales] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [purchaseRange, setPurchaseRange] = useState<(typeof RANGE_OPTIONS)[number]["value"]>("6");
  const [searchTerm, setSearchTerm] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reportsRes, purchaseRes, salesRes] = await Promise.all([
        fetch("/api/reports", { cache: "no-store" }),
        fetch("/api/purchase", { cache: "no-store" }),
        fetch("/api/sales", { cache: "no-store" }),
      ]);
      const reportsResult = await reportsRes.json().catch(() => ({}));
      if (!reportsRes.ok) {
        throw new Error(reportsResult?.error || `Failed to load dashboard data (${reportsRes.status})`);
      }
      setReport(reportsResult as ReportsResponse);
      const purchaseResult = await purchaseRes.json().catch(() => ({}));
      setRecentPurchases(Array.isArray(purchaseResult?.pos) ? purchaseResult.pos.slice(0, 5) : []);
      const salesResult = await salesRes.json().catch(() => ({}));
      const sales = Array.isArray(salesResult?.pos) ? (salesResult.pos as SaleRow[]) : [];
      setAllSales(sales);
      setRecentSales(sales.slice(0, 5));
    } catch (err: any) {
      console.error("Dashboard load error:", err);
      setError(err?.message || "Failed to load dashboard data");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = report?.kpis ?? null;

  const purchaseChartData = useMemo(() => {
    const monthly = report?.monthlyPurchase ?? [];
    const take = Number(purchaseRange);
    return [...monthly]
      .slice(0, take)
      .reverse()
      .map((row) => ({ month: row.month, amount: Math.round(row.purchaseAmount) }));
  }, [report?.monthlyPurchase, purchaseRange]);

  const categoryChartData = useMemo(
    () =>
      (report?.categoryStock ?? [])
        .filter((c) => (c.productCount ?? 0) > 0)
        .map((c) => ({ category: c.category, productCount: c.productCount ?? 0, stock: c.stock })),
    [report?.categoryStock]
  );

  const warehouseChartData = useMemo(
    () => (report?.warehouseStock ?? []).map((w) => ({ warehouse: w.warehouse, stock: w.stock })),
    [report?.warehouseStock]
  );

  const recentStock = useMemo(() => (report?.stockLedger ?? []).slice(0, 8), [report?.stockLedger]);

  const salesOverview = useMemo(() => {
    const now = new Date();
    const cutoff30 = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const thirtyDay = allSales.filter((s) => {
      const t = new Date(s.createdAt).getTime();
      return !Number.isNaN(t) && t >= cutoff30;
    });
    const revenue30d = thirtyDay.reduce((sum, s) => sum + Number(s.grandTotal || 0), 0);
    const revenueTotal = allSales.reduce((sum, s) => sum + Number(s.grandTotal || 0), 0);
    // Last 6 calendar months, real data from actual sales
    const byMonth = new Map<string, number>();
    for (const s of allSales) {
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + Number(s.grandTotal || 0));
    }
    const months: { month: string; amount: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months.push({ month: key, amount: Math.round(byMonth.get(key) ?? 0) });
    }
    return {
      salesCount30d: thirtyDay.length,
      revenue30d,
      revenueTotal,
      totalSales: allSales.length,
      monthly: months,
    };
  }, [allSales]);

  const lowStockNames = useMemo(
    () => (report?.lowStockProducts ?? []).slice(0, 3).map((p) => p.name),
    [report?.lowStockProducts]
  );

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = searchTerm.trim();
    router.push(term ? `/products?query=${encodeURIComponent(term)}` : "/products");
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex-1">
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">
              Dashboard
            </Link>
            <ChevronRight className="text-gray-300" aria-hidden="true" />
            <span>Overview</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Overview</h1>
          <p className="text-gray-500 mt-1">
            Manage your inventory, track stock levels, and view sales performance.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <form onSubmit={submitSearch} className="relative" role="search">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search products, orders..."
              aria-label="Search products, orders"
              className="search-input"
            />
          </form>
          <Link href="/reports" className="btn btn-ghost relative" aria-label="View inventory alerts">
            <Bell className="h-5 w-5" aria-hidden="true" />
            {kpis && kpis.lowStockProducts > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 bg-red-500 rounded-full" aria-hidden="true" />
            )}
          </Link>
          <Link href="/users" className="btn btn-ghost" aria-label="Account">
            <User className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
          <p className="text-gray-500">Loading dashboard data...</p>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load dashboard data</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      )}

      {!loading && report && kpis && (
        <>
          {/* Quick Actions */}
          <div className="stat-card mb-8">
            <div className="section-header">
              <div>
                <div className="section-title">Quick Actions</div>
                <div className="section-subtitle">Jump straight into common tasks</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
              {[
                { label: "Add Product", href: "/products?add=1", icon: PlusCircle },
                { label: "Add Category", href: "/categories?add=1", icon: FolderPlus },
                { label: "Add Supplier", href: "/suppliers?add=1", icon: Truck },
                { label: "Add Customer", href: "/customers?add=1", icon: UserPlus },
                { label: "Create Purchase", href: "/purchase", icon: ShoppingCart },
              ].map(({ label, href, icon: ActionIcon }) => (
                <Link
                  key={label}
                  href={href}
                  className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 px-3 py-4 text-center text-sm font-medium text-gray-700 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <ActionIcon className="h-6 w-6 text-blue-600" aria-hidden="true" />
                  {label}
                </Link>
              ))}
              <Link
                href="/sales?add=1"
                className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 px-3 py-4 text-center text-sm font-medium text-gray-700 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <ShoppingBag className="h-6 w-6 text-blue-600" aria-hidden="true" />
                Create Sale
              </Link>
            </div>
          </div>

          {/* KPI Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
            <KPICard title="Total Products" value={kpis.totalProducts} icon={Box} variant="primary" href="/products" />
            <KPICard title="Total Categories" value={kpis.totalCategories} icon={Folder} variant="success" href="/categories" />
            <KPICard title="Total Stock" value={kpis.totalStock} icon={Package} variant="info" href="/products" />
            <KPICard
              title="Total Inventory Value"
              value={formatCurrencyWhole(kpis.totalInventoryValue)}
              icon={CreditCard}
              variant="warning"
              href="/products"
            />
            <KPICard
              title="Low Stock Products"
              value={kpis.lowStockProducts}
              icon={AlertTriangle}
              variant="danger"
              href="/reports"
            />
          </div>

          {/* Secondary KPI Row (clickable stat cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <Link href="/suppliers" className="stat-card block hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="View suppliers">
              <div className="flex items-center justify-between">
                <div>
                  <div className="stat-title">Total Suppliers</div>
                  <div className="stat-value">{kpis.totalSuppliers}</div>
                  <div className="stat-subtitle text-green-600">
                    <TrendingUp className="h-3 w-3 inline mr-1" aria-hidden="true" />
                    Active suppliers
                  </div>
                </div>
                <div className="p-3 bg-green-50 rounded-lg">
                  <Users className="h-6 w-6 text-green-600" aria-hidden="true" />
                </div>
              </div>
            </Link>
            <Link href="/customers" className="stat-card block hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="View customers">
              <div className="flex items-center justify-between">
                <div>
                  <div className="stat-title">Total Customers</div>
                  <div className="stat-value">{kpis.totalCustomers}</div>
                  <div className="stat-subtitle text-blue-600">
                    <User className="h-3 w-3 inline mr-1" aria-hidden="true" />
                    Active customers
                  </div>
                </div>
                <div className="p-3 bg-blue-50 rounded-lg">
                  <User className="h-6 w-6 text-blue-600" aria-hidden="true" />
                </div>
              </div>
            </Link>
            <Link href="/reports" className="stat-card block hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="View out of stock products">
              <div className="flex items-center justify-between">
                <div>
                  <div className="stat-title">Out of Stock</div>
                  <div className="stat-value text-red-600">{kpis.outOfStockProducts}</div>
                  <div className="stat-subtitle text-gray-500">
                    Products with zero stock{lowStockNames.length > 0 ? ` (low: ${lowStockNames.join(", ")})` : ""}
                  </div>
                </div>
                <div className="p-3 bg-red-50 rounded-lg">
                  <AlertTriangle className="h-6 w-6 text-red-600" aria-hidden="true" />
                </div>
              </div>
            </Link>
            <Link href="/purchase" className="stat-card block hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="View purchases">
              <div className="flex items-center justify-between">
                <div>
                  <div className="stat-title">Purchases (30 days)</div>
                  <div className="stat-value">{formatCurrencyWhole(kpis.totalPurchase)}</div>
                  <div className="stat-subtitle text-indigo-600">
                    <ShoppingCart className="h-3 w-3 inline mr-1" aria-hidden="true" />
                    Received purchase orders
                  </div>
                </div>
                <div className="p-3 bg-indigo-50 rounded-lg">
                  <ShoppingCart className="h-6 w-6 text-indigo-600" aria-hidden="true" />
                </div>
              </div>
            </Link>
          </div>

          {/* Charts Row: Purchases (bar) and Category Distribution (pie) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <div>
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">Purchase overview</span>
                <div className="flex items-center gap-1" role="group" aria-label="Chart range">
                  {RANGE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setPurchaseRange(option.value)}
                      aria-pressed={purchaseRange === option.value}
                      className={`px-2 py-1 text-xs rounded ${
                        purchaseRange === option.value ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      } transition-colors`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <ChartCard
                title="Monthly Purchases"
                chartType="bar"
                data={purchaseChartData as ChartDatum[]}
                xKey="month"
                yKey="amount"
                unit="BDT"
                tooltipFormatter={(value) => [formatCurrencyWhole(value), "Purchases"]}
                onNavigate={() => router.push("/purchase")}
                emptyState={<p className="text-xs text-gray-400">No received purchase orders recorded yet.</p>}
              />
            </div>
            <ChartCard
              title="Category Distribution"
              chartType="pie"
              data={categoryChartData as ChartDatum[]}
              xKey="category"
              yKey="productCount"
              tooltipFormatter={(value, name) => [`${value} product${Number(value) === 1 ? "" : "s"}`, name ?? "Products"]}
              onNavigate={() => router.push("/products")}
              emptyState={<p className="text-xs text-gray-400">No active products in any category.</p>}
            />
          </div>

          {/* Charts Row: Warehouse Stock and Sales (unavailable state) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <ChartCard
              title="Warehouse Stock"
              chartType="bar"
              data={warehouseChartData as ChartDatum[]}
              xKey="warehouse"
              yKey="stock"
              unit="Units"
              tooltipFormatter={(value) => [`${value.toLocaleString()} units`, "Stock"]}
              onNavigate={() => router.push("/warehouses")}
              emptyState={<p className="text-xs text-gray-400">No stock recorded in any warehouse.</p>}
            />
            <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-lg font-medium text-gray-900">Sales &amp; Revenue Overview</h3>
                <Link href="/sales" className="btn btn-ghost">View Sales <ChevronRight className="h-3 w-3 ml-1" aria-hidden="true" /></Link>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-4 text-center">
                <div className="rounded-lg bg-blue-50 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-blue-700">Sales (30d)</p>
                  <p className="text-xl font-semibold text-blue-800">{salesOverview.salesCount30d}</p>
                </div>
                <div className="rounded-lg bg-green-50 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-green-700">Revenue (30d)</p>
                  <p className="text-xl font-semibold text-green-800">{formatCurrencyWhole(salesOverview.revenue30d)}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-indigo-700">All-time revenue</p>
                  <p className="text-xl font-semibold text-indigo-800">{formatCurrencyWhole(salesOverview.revenueTotal)}</p>
                </div>
              </div>
              {salesOverview.totalSales === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center h-56 px-6">
                  <ShoppingBag className="h-10 w-10 text-gray-300 mb-3" aria-hidden="true" />
                  <p className="text-sm font-medium text-gray-700">No sales recorded yet</p>
                  <p className="text-xs text-gray-500 mt-2 leading-5">Create your first sale — it will appear here immediately.</p>
                  <Link href="/sales?add=1" className="btn btn-primary mt-4"><PlusCircle className="h-4 w-4" aria-hidden="true" /> Create Sale</Link>
                </div>
              ) : (
                <div className="flex-1 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesOverview.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                      <Tooltip formatter={(value: any) => [formatCurrencyWhole(Number(value) || 0), "Revenue"]} />
                      <Bar dataKey="amount" fill="#10b981" radius={[6, 6, 0, 0]} onClick={() => router.push("/sales")} cursor="pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Recent Purchases */}
            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Recent Purchases</div>
                  <div className="section-subtitle">Latest purchase orders</div>
                </div>
                <Link href="/purchase" className="btn btn-ghost">
                  View All <ChevronRight className="h-3 w-3 ml-1" aria-hidden="true" />
                </Link>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>PO #</th>
                      <th>Supplier</th>
                      <th>Status</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPurchases.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-gray-500 py-8">No purchase orders yet</td>
                      </tr>
                    )}
                    {recentPurchases.map((po) => (
                      <tr
                        key={po.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`Open purchase order ${po.poNumber}`}
                        onClick={() => router.push("/purchase")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            router.push("/purchase");
                          }
                        }}
                        className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                      >
                        <td className="font-medium">{po.poNumber}</td>
                        <td>{po.supplier?.name || "—"}</td>
                        <td>{po.status}</td>
                        <td className="text-right">{formatCurrencyWhole(Number(po.grandTotal || 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Sales */}
            <div className="stat-card">
              <div className="section-header">
                <div>
                  <div className="section-title">Recent Sales</div>
                  <div className="section-subtitle">Latest sales transactions</div>
                </div>
                <Link href="/sales" className="btn btn-ghost">
                  View All <ChevronRight className="h-3 w-3 ml-1" aria-hidden="true" />
                </Link>
              </div>
              <div className="table-container mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Sale #</th>
                      <th>Customer</th>
                      <th>Status</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentSales.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-gray-500 py-8">No sales recorded yet</td>
                      </tr>
                    )}
                    {recentSales.map((sale) => (
                      <tr
                        key={sale.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`Open sale ${sale.saleNumber}`}
                        onClick={() => router.push("/sales")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            router.push("/sales");
                          }
                        }}
                        className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                      >
                        <td className="font-medium">{sale.saleNumber}</td>
                        <td>{sale.customerName || "Walk-in"}</td>
                        <td>{sale.status}</td>
                        <td className="text-right">{formatCurrencyWhole(Number(sale.grandTotal || 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Recent Stock Activities */}
          <div className="stat-card">
            <div className="section-header">
              <div>
                <div className="section-title">Recent Stock Activities</div>
                <div className="section-subtitle">Latest inventory movements</div>
              </div>
              <Link href="/reports" className="btn btn-ghost">
                View All <ChevronRight className="h-3 w-3 ml-1" aria-hidden="true" />
              </Link>
            </div>
            <div className="table-container mt-4">
              <table className="table">
                <thead>
                  <tr>
                    <th>Activity</th>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>Warehouse</th>
                    <th>Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentStock.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center text-gray-500 py-8">No stock movements recorded yet</td>
                    </tr>
                  )}
                  {recentStock.map((entry) => (
                    <tr
                      key={entry.transactionId}
                      tabIndex={0}
                      role="link"
                      aria-label={`Open ${entry.transactionType} details`}
                      onClick={() => router.push(movementLink(entry.transactionType))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          router.push(movementLink(entry.transactionType));
                        }
                      }}
                      className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                    >
                      <td className="font-medium">{entry.transactionType}</td>
                      <td>{entry.productName || entry.productId}</td>
                      <td>{entry.quantity}</td>
                      <td>{entry.warehouseName || "—"}</td>
                      <td>{entry.date ? new Date(entry.date).toLocaleString() : "—"}</td>
                      <td>
                        <Badge variant={entry.transactionType?.includes("OUT") ? "warning" : "success"}>
                          {entry.transactionType?.includes("OUT") ? "Out" : "In"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Refresh affordance */}
            <div className="flex items-center justify-end mt-3">
              <button type="button" onClick={load} className="btn btn-ghost" aria-label="Refresh dashboard data">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>
        </>
      )}

      {/* Empty state (shown when KPI data failed to load and no error banner? covered by error) */}
      {!loading && !report && !error && (
        <div className="flex flex-col items-center justify-center py-20">
          <AlertTriangle className="h-8 w-8 text-yellow-500 mb-3" aria-hidden="true" />
          <p className="text-gray-700 font-medium">Dashboard data unavailable</p>
          <p className="text-gray-500 mt-1">
            The KPI service did not return any data. Please try refreshing the page.
          </p>
          <button type="button" onClick={load} className="btn btn-outline mt-4">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}
    </AppShell>
  );
}

function Badge({
  variant,
  children,
}: {
  variant: "success" | "warning" | "danger" | "info";
  children: React.ReactNode;
}) {
  const variants = {
    success: "bg-green-50 text-green-700",
    warning: "bg-yellow-50 text-yellow-700",
    danger: "bg-red-50 text-red-700",
    info: "bg-blue-50 text-blue-700",
  };
  return <span className={`badge ${variants[variant]}`}>{children}</span>;
}
