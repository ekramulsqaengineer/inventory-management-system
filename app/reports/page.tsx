"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle as WarnIcon,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Box,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Folder,
  Package,
  RefreshCw,
  Search,
} from "lucide-react";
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

type ProductStockWarehouseRow = {
  warehouseId: string;
  warehouseName: string;
  totalStock: number;
  reservedStock: number;
  damagedStock: number;
  expiredStock: number;
  availableStock: number;
  stockValue: number;
};

type ProductStockItem = {
  productId: string;
  productName: string;
  sku: string;
  categoryId?: string | null;
  categoryName: string;
  minimumStock: number;
  grandTotal: {
    totalStock: number;
    reservedStock: number;
    damagedStock: number;
    expiredStock: number;
    availableStock: number;
    stockValue: number;
  };
  warehouses: ProductStockWarehouseRow[];
};

type ProductStockSummary = {
  totalProducts: number;
  totalStock: number;
  totalReservedStock: number;
  totalAvailableStock: number;
  totalStockValue: number;
};

type ProductStockResponse = {
  success?: boolean;
  summary?: ProductStockSummary;
  items?: ProductStockItem[];
  pagination?: { page: number; limit: number; total: number; totalPages: number };
  error?: string;
};

type SortDir = "asc" | "desc";
type SortBy = "name" | "sku" | "category" | "totalStock" | "reservedStock" | "damagedStock" | "expiredStock" | "availableStock" | "stockValue";

function formatDate(value: unknown): string {
  if (value == null || value === "") return "—";
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function num(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function escapeCsv(value: unknown): string {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadBlob(content: BlobPart, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recentPos, setRecentPos] = useState<Array<{ id: string; poNumber?: string; status?: string; grandTotal?: number; supplier?: { name?: string } | null }>>([]);

  // Product-wise stock report state
  const [psItems, setPsItems] = useState<ProductStockItem[]>([]);
  const [psSummary, setPsSummary] = useState<ProductStockSummary | null>(null);
  const [psLoading, setPsLoading] = useState(false);
  const [psError, setPsError] = useState<string | null>(null);
  const [psPage, setPsPage] = useState(1);
  const [psLimit] = useState(20);
  const [psTotalPages, setPsTotalPages] = useState(1);
  const [psTotal, setPsTotal] = useState(0);
  const [psSearch, setPsSearch] = useState("");
  const [psCategoryId, setPsCategoryId] = useState("");
  const [psBrandId, setPsBrandId] = useState("");
  const [psWarehouseId, setPsWarehouseId] = useState("");
  const [psLowStock, setPsLowStock] = useState(false);
  const [psOutOfStock, setPsOutOfStock] = useState(false);
  const [psSortBy, setPsSortBy] = useState<SortBy>("name");
  const [psSortDir, setPsSortDir] = useState<SortDir>("asc");
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [brands, setBrands] = useState<Array<{ id: string; name: string }>>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string }>>([]);
  const [psApplied, setPsApplied] = useState({
    search: "",
    categoryId: "",
    brandId: "",
    warehouseId: "",
    lowStock: false,
    outOfStock: false,
    sortBy: "name" as SortBy,
    sortDir: "asc" as SortDir,
    page: 1,
  });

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const loadFilterOptions = useCallback(async () => {
    try {
      const [catRes, brandRes, whRes] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/brands", { cache: "no-store" }),
        fetch("/api/warehouses", { cache: "no-store" }),
      ]);
      const catJson = await catRes.json().catch(() => ({}));
      const brandJson = await brandRes.json().catch(() => ({}));
      const whJson = await whRes.json().catch(() => ({}));
      const catList = Array.isArray(catJson?.categories) ? catJson.categories : Array.isArray(catJson) ? catJson : [];
      const brandList = Array.isArray(brandJson?.brands) ? brandJson.brands : Array.isArray(brandJson) ? brandJson : [];
      const whList = Array.isArray(whJson?.warehouses) ? whJson.warehouses : Array.isArray(whJson) ? whJson : [];
      setCategories(catList);
      setBrands(brandList);
      setWarehouses(whList);
    } catch {
      // Filters remain usable without options; user can still generate report.
    }
  }, []);

  const loadProductStock = useCallback(async (opts?: Partial<typeof psApplied>) => {
    const next = { ...psApplied, ...opts };
    setPsLoading(true);
    setPsError(null);
    try {
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.categoryId) params.set("categoryId", next.categoryId);
      if (next.brandId) params.set("brandId", next.brandId);
      if (next.warehouseId) params.set("warehouseId", next.warehouseId);
      if (next.lowStock) params.set("lowStock", "true");
      if (next.outOfStock) params.set("outOfStock", "true");
      params.set("sortBy", next.sortBy);
      params.set("sortDir", next.sortDir);
      params.set("page", String(next.page));
      params.set("limit", String(psLimit));

      const res = await fetch(`/api/reports/product-stock?${params.toString()}`, { cache: "no-store" });
      const json: ProductStockResponse = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Request failed with status ${res.status}`);

      setPsItems(Array.isArray(json.items) ? json.items : []);
      setPsSummary(json.summary ?? null);
      setPsTotal(Number(json.pagination?.total ?? 0));
      setPsTotalPages(Math.max(1, Number(json.pagination?.totalPages ?? 1)));
      setPsPage(Number(json.pagination?.page ?? next.page));
      setPsApplied(next);
    } catch (err: unknown) {
      setPsError(err instanceof Error ? err.message : "Failed to load product-wise stock report");
      setPsItems([]);
      setPsSummary(null);
      setPsTotal(0);
      setPsTotalPages(1);
    } finally {
      setPsLoading(false);
    }
  }, [psApplied, psLimit]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial page load
    load();
    void loadFilterOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial report load
    void loadProductStock({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = data?.kpis;

  const onGenerateProductStock = () => {
    void loadProductStock({
      search: psSearch,
      categoryId: psCategoryId,
      brandId: psBrandId,
      warehouseId: psWarehouseId,
      lowStock: psLowStock,
      outOfStock: psOutOfStock,
      sortBy: psSortBy,
      sortDir: psSortDir,
      page: 1,
    });
  };

  const onSort = (col: SortBy) => {
    const nextDir: SortDir = psApplied.sortBy === col && psApplied.sortDir === "asc" ? "desc" : "asc";
    setPsSortBy(col);
    setPsSortDir(nextDir);
    void loadProductStock({ ...psApplied, sortBy: col, sortDir: nextDir, page: 1 });
  };

  const sortIcon = (col: SortBy) => {
    if (psApplied.sortBy !== col) return <ArrowUpDown className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />;
    return psApplied.sortDir === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />;
  };

  const exportRows = useMemo(() => {
    const rows: Array<Record<string, unknown>> = [];
    for (const item of psItems) {
      for (const wh of item.warehouses) {
        rows.push({
          "Product Name": item.productName,
          SKU: item.sku,
          Category: item.categoryName,
          Warehouse: wh.warehouseName,
          "Total Stock": wh.totalStock,
          "Reserved Stock": wh.reservedStock,
          "Damaged Stock": wh.damagedStock,
          "Expired Stock": wh.expiredStock,
          "Available Stock": wh.availableStock,
          "Stock Value": wh.stockValue,
          RowType: "Warehouse",
        });
      }
      rows.push({
        "Product Name": item.productName,
        SKU: item.sku,
        Category: item.categoryName,
        Warehouse: "GRAND TOTAL (All Warehouses)",
        "Total Stock": item.grandTotal.totalStock,
        "Reserved Stock": item.grandTotal.reservedStock,
        "Damaged Stock": item.grandTotal.damagedStock,
        "Expired Stock": item.grandTotal.expiredStock,
        "Available Stock": item.grandTotal.availableStock,
        "Stock Value": item.grandTotal.stockValue,
        RowType: "Grand Total",
      });
    }
    return rows;
  }, [psItems]);

  const exportCsv = () => {
    if (exportRows.length === 0) return;
    const headers = Object.keys(exportRows[0]);
    const lines = [headers.map(escapeCsv).join(",")];
    for (const row of exportRows) lines.push(headers.map((h) => escapeCsv(row[h])).join(","));
    const csv = "\uFEFF" + lines.join("\n");
    downloadBlob(csv, `product-wise-stock-report-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv;charset=utf-8;");
  };

  const exportExcel = () => {
    if (exportRows.length === 0) return;
    const headers = Object.keys(exportRows[0]);
    const table = `
      <table border="1">
        <thead><tr>${headers.map((h) => `<th>${String(h).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</th>`).join("")}</tr></thead>
        <tbody>
          ${exportRows.map((row) => `<tr>${headers.map((h) => {
            const v = row[h];
            const s = String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            return `<td>${s}</td>`;
          }).join("")}</tr>`).join("")}
        </tbody>
      </table>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${table}</body></html>`;
    downloadBlob(html, `product-wise-stock-report-${new Date().toISOString().slice(0, 10)}.xls`, "application/vnd.ms-excel;charset=utf-8;");
  };

  const exportPdf = () => {
    if (exportRows.length === 0) return;
    const headers = Object.keys(exportRows[0]);
    const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>Product-wise Stock Report</title>
<style>
  body{font-family:Arial,sans-serif;padding:24px;color:#111827;}
  h1{font-size:20px;margin:0 0 4px;} p{color:#6b7280;margin:0 0 16px;font-size:12px;}
  table{width:100%;border-collapse:collapse;font-size:11px;}
  th,td{border:1px solid #d1d5db;padding:6px 8px;text-align:left;}
  th{background:#f3f4f6;} .num{text-align:right;} .total{background:#eff6ff;font-weight:600;}
</style></head><body>
  <h1>Product-wise Stock Report</h1>
  <p>Generated ${new Date().toLocaleString()}</p>
  <table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
  <tbody>${exportRows.map((row) => {
    const isTotal = row.RowType === "Grand Total";
    return `<tr class="${isTotal ? "total" : ""}">${headers.map((h) => {
      const v = row[h];
      const isNum = typeof v === "number";
      const text = isNum ? (h === "Stock Value" ? formatCurrency(num(v)) : num(v).toLocaleString()) : String(v ?? "");
      return `<td class="${isNum ? "num" : ""}">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td>`;
    }).join("")}</tr>`;
  }).join("")}</tbody></table>
  <script>window.onload=()=>{window.print();};</script>
</body></html>`;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const productStockSummaryCards = psSummary ?? {
    totalProducts: 0,
    totalStock: 0,
    totalReservedStock: 0,
    totalAvailableStock: 0,
    totalStockValue: 0,
  };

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

          {/* Product-wise Stock Report */}
          <div className="stat-card mb-8">
            <div className="section-header">
              <div>
                <div className="section-title">Product-wise Stock Report</div>
                <div className="section-subtitle">
                  Warehouse-wise stock with grand total per product. Available = Total - Reserved - Damaged - Expired.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline" onClick={exportCsv} disabled={psLoading || exportRows.length === 0}>
                  <Download className="h-4 w-4" aria-hidden="true" /> CSV
                </button>
                <button type="button" className="btn btn-outline" onClick={exportExcel} disabled={psLoading || exportRows.length === 0}>
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Excel
                </button>
                <button type="button" className="btn btn-outline" onClick={exportPdf} disabled={psLoading || exportRows.length === 0}>
                  <FileText className="h-4 w-4" aria-hidden="true" /> PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 mt-4">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Products</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{num(productStockSummaryCards.totalProducts).toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Stock</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{num(productStockSummaryCards.totalStock).toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Reserved Stock</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{num(productStockSummaryCards.totalReservedStock).toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Available Stock</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{num(productStockSummaryCards.totalAvailableStock).toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Stock Value</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(num(productStockSummaryCards.totalStockValue))}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
              <div>
                <label className="label" htmlFor="ps-search">Search</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                  <input
                    id="ps-search"
                    className="search-input"
                    placeholder="Product name or SKU"
                    value={psSearch}
                    onChange={(e) => setPsSearch(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="ps-category">Category</label>
                <select id="ps-category" className="input" value={psCategoryId} onChange={(e) => setPsCategoryId(e.target.value)}>
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ps-brand">Brand</label>
                <select id="ps-brand" className="input" value={psBrandId} onChange={(e) => setPsBrandId(e.target.value)}>
                  <option value="">All Brands</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ps-warehouse">Warehouse</label>
                <select id="ps-warehouse" className="input" value={psWarehouseId} onChange={(e) => setPsWarehouseId(e.target.value)}>
                  <option value="">All Warehouses</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div className="flex items-end gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 pb-2">
                  <input type="checkbox" checked={psLowStock} onChange={(e) => setPsLowStock(e.target.checked)} />
                  Low Stock
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 pb-2">
                  <input type="checkbox" checked={psOutOfStock} onChange={(e) => setPsOutOfStock(e.target.checked)} />
                  Out of Stock
                </label>
              </div>
              <div className="flex items-end">
                <button type="button" className="btn btn-primary w-full" onClick={onGenerateProductStock} disabled={psLoading}>
                  {psLoading ? "Generating..." : "Generate Report"}
                </button>
              </div>
            </div>

            {psError && (
              <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mt-4">
                <WarnIcon className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium">Could not load product-wise stock report</p>
                  <p className="text-sm mt-1">{psError}</p>
                </div>
              </div>
            )}

            <div className="table-container mt-4 overflow-x-auto">
              <table className="table min-w-[1100px]">
                <thead>
                  <tr>
                    <th>
                      <button type="button" className="inline-flex items-center gap-1 font-semibold" onClick={() => onSort("name")}>
                        Product Name {sortIcon("name")}
                      </button>
                    </th>
                    <th>
                      <button type="button" className="inline-flex items-center gap-1 font-semibold" onClick={() => onSort("sku")}>
                        SKU {sortIcon("sku")}
                      </button>
                    </th>
                    <th>
                      <button type="button" className="inline-flex items-center gap-1 font-semibold" onClick={() => onSort("category")}>
                        Category {sortIcon("category")}
                      </button>
                    </th>
                    <th>Warehouse</th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("totalStock")}>
                        Total Stock {sortIcon("totalStock")}
                      </button>
                    </th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("reservedStock")}>
                        Reserved {sortIcon("reservedStock")}
                      </button>
                    </th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("damagedStock")}>
                        Damaged {sortIcon("damagedStock")}
                      </button>
                    </th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("expiredStock")}>
                        Expired {sortIcon("expiredStock")}
                      </button>
                    </th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("availableStock")}>
                        Available {sortIcon("availableStock")}
                      </button>
                    </th>
                    <th className="text-right">
                      <button type="button" className="inline-flex items-center gap-1 font-semibold justify-end w-full" onClick={() => onSort("stockValue")}>
                        Stock Value {sortIcon("stockValue")}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {psLoading && (
                    <tr>
                      <td colSpan={10} className="text-center text-gray-500 py-10">
                        <div className="inline-flex items-center gap-2">
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                          Loading product-wise stock report...
                        </div>
                      </td>
                    </tr>
                  )}
                  {!psLoading && psItems.length === 0 && !psError && (
                    <tr>
                      <td colSpan={10} className="text-center text-gray-500 py-10">
                        No stock data found for the selected filters.
                      </td>
                    </tr>
                  )}
                  {!psLoading && psItems.flatMap((item) => {
                    const warehouseRows = item.warehouses.length > 0 ? item.warehouses : [{
                      warehouseId: "none",
                      warehouseName: "No warehouse stock",
                      totalStock: 0,
                      reservedStock: 0,
                      damagedStock: 0,
                      expiredStock: 0,
                      availableStock: 0,
                      stockValue: 0,
                    }];
                    const rows = warehouseRows.map((wh, idx) => (
                      <tr key={`${item.productId}-${wh.warehouseId}-${idx}`}>
                        <td className="font-medium text-gray-900">{idx === 0 ? item.productName : ""}</td>
                        <td className="font-mono text-xs">{idx === 0 ? item.sku : ""}</td>
                        <td>{idx === 0 ? item.categoryName : ""}</td>
                        <td>{wh.warehouseName}</td>
                        <td className="text-right">{num(wh.totalStock).toLocaleString()}</td>
                        <td className="text-right">{num(wh.reservedStock).toLocaleString()}</td>
                        <td className="text-right">{num(wh.damagedStock).toLocaleString()}</td>
                        <td className="text-right">{num(wh.expiredStock).toLocaleString()}</td>
                        <td className="text-right">{num(wh.availableStock).toLocaleString()}</td>
                        <td className="text-right">{formatCurrency(num(wh.stockValue))}</td>
                      </tr>
                    ));
                    rows.push(
                      <tr key={`${item.productId}-grand-total`} className="bg-blue-50/60 font-semibold">
                        <td className="text-gray-900">{item.productName}</td>
                        <td className="font-mono text-xs">{item.sku}</td>
                        <td>{item.categoryName}</td>
                        <td className="text-blue-800">Grand Total (All Warehouses)</td>
                        <td className="text-right">{num(item.grandTotal.totalStock).toLocaleString()}</td>
                        <td className="text-right">{num(item.grandTotal.reservedStock).toLocaleString()}</td>
                        <td className="text-right">{num(item.grandTotal.damagedStock).toLocaleString()}</td>
                        <td className="text-right">{num(item.grandTotal.expiredStock).toLocaleString()}</td>
                        <td className="text-right">{num(item.grandTotal.availableStock).toLocaleString()}</td>
                        <td className="text-right">{formatCurrency(num(item.grandTotal.stockValue))}</td>
                      </tr>
                    );
                    return rows;
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 text-sm text-gray-600">
              <div>
                Showing page {psPage} of {psTotalPages} ({psTotal.toLocaleString()} products)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={psLoading || psPage <= 1}
                  onClick={() => void loadProductStock({ ...psApplied, page: Math.max(1, psApplied.page - 1) })}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={psLoading || psPage >= psTotalPages}
                  onClick={() => void loadProductStock({ ...psApplied, page: Math.min(psTotalPages, psApplied.page + 1) })}
                >
                  Next
                </button>
              </div>
            </div>
          </div>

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
