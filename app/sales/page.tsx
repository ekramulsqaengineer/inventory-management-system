"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Eye, Edit, Trash2, AlertTriangle, ChevronLeft, ChevronRight, X, Printer,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

interface SaleItemRow {
  productId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
}

const EMPTY_ITEM: SaleItemRow = { productId: "", quantity: 1, unitPrice: 0, discount: 0, tax: 0 };
const SALE_STATUSES = ["Completed", "Cancelled"] as const;
const PAYMENT_STATUSES = ["Unpaid", "Partial", "Paid"] as const;
const PAYMENT_METHODS = ["Cash", "Card", "Bank Transfer", "Mobile Banking", "Cheque"] as const;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function SalesPage() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const [customers, setCustomers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  // Create form state
  const [saleNumber, setSaleNumber] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [walkIn, setWalkIn] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<SaleItemRow[]>([{ ...EMPTY_ITEM }]);
  const [productFilter, setProductFilter] = useState("");

  // Edit/payment state
  const [editStatus, setEditStatus] = useState("Completed");
  const [editNotes, setEditNotes] = useState("");
  const [paymentInput, setPaymentInput] = useState(0);
  const [paymentMethodInput, setPaymentMethodInput] = useState("Cash");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/sales", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setSales(Array.isArray(result?.pos) ? result.pos : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load sales");
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const loadRefs = async () => {
      const [c, w, p] = await Promise.all([
        fetch("/api/customers", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setCustomers(Array.isArray(c?.customers) ? c.customers : []);
      setWarehouses(Array.isArray(w?.warehouses) ? w.warehouses : []);
      setProducts(Array.isArray(p?.products) ? p.products : []);
    };
    loadRefs();
  }, [load]);

  const filtered = useMemo(() => {
    let out = sales;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
    }
    if (statusFilter) out = out.filter((row) => row?.status === statusFilter);
    if (paymentFilter) out = out.filter((row) => row?.paymentStatus === paymentFilter);
    return out;
  }, [sales, query, statusFilter, paymentFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Totals (mirrors the authoritative server-side calculation)
  const itemCalculations = items.map((item) => {
    const product = productMap.get(item.productId);
    const gross = Number(item.quantity || 0) * Number(item.unitPrice || 0);
    const total = gross - Number(item.discount || 0) + Number(item.tax || 0);
    return { product, gross, total };
  });
  const totalAmount = itemCalculations.reduce((sum, item) => sum + item.total, 0);
  const grandTotal = totalAmount - Number(discount || 0) + Number(tax || 0);
  const dueAmount = Math.max(0, grandTotal - Number(paidAmount || 0));

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, paymentFilter]);

  const setItem = (index: number, patch: Partial<SaleItemRow>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = productMap.get(productId);
    setItem(index, {
      productId,
      unitPrice: product ? Number(product.sellingPrice ?? 0) : 0,
    });
  };

  const visibleProducts = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p?.name ?? ""} ${p?.sku ?? ""}`.toLowerCase().includes(q)
    );
  }, [products, productFilter]);

  const resetCreateForm = () => {
    setSaleNumber(`SALE-${Date.now()}`);
    setWarehouseId("");
    setWalkIn(false);
    setCustomerId("");
    setCustomerName("");
    setDiscount(0);
    setTax(0);
    setPaidAmount(0);
    setPaymentMethod("Cash");
    setNotes("");
    setItems([{ ...EMPTY_ITEM }]);
    setProductFilter("");
  };

  // Deep link: /sales?add=1 opens the create modal once on mount (param stripped after use)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("add") === "1") {
      resetCreateForm();
      setShowCreate(true);
      params.delete("add");
      const rest = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSubmit =
    Boolean(warehouseId) &&
    (walkIn ? Boolean(customerName.trim()) : Boolean(customerId)) &&
    items.length > 0 &&
    items.every((item) => item.productId && Number(item.quantity) > 0 && Number(item.unitPrice) >= 0) &&
    paidAmount >= 0 &&
    paidAmount <= grandTotal;

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        saleNumber: saleNumber.trim(),
        warehouseId,
        customerId: walkIn ? null : customerId || null,
        customerName: walkIn ? customerName.trim() : null,
        status: "Completed",
        discount: Number(discount || 0),
        tax: Number(tax || 0),
        totalAmount,
        grandTotal,
        paidAmount: Number(paidAmount || 0),
        paymentMethod,
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          discount: Number(item.discount || 0),
          tax: Number(item.tax || 0),
        })),
      };
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Sale ${payload.saleNumber} recorded — stock deducted`);
      setShowCreate(false);
      resetCreateForm();
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create sale");
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setEditStatus(row?.status === "Cancelled" ? "Cancelled" : "Completed");
    setEditNotes(row?.notes ?? "");
    setPaymentMethodInput(row?.paymentMethod || "Cash");
    setPaymentInput(0);
  };

  const handleEditSave = async () => {
    if (busy || !editing) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sales/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: editing.warehouseId,
          customerId: editing.customerId ?? null,
          customerName: editing.customerName || null,
          status: editStatus,
          totalAmount: Number(editing.totalAmount ?? 0),
          discount: Number(editing.discount ?? 0),
          tax: Number(editing.tax ?? 0),
          grandTotal: Number(editing.grandTotal ?? 0),
          paidAmount: Number(editing.paidAmount ?? 0),
          paymentMethod: paymentMethodInput,
          notes: editNotes.trim() || null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", editStatus === "Cancelled" ? "Sale cancelled and stock restored" : "Sale updated");
      setEditing(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to update sale");
    } finally {
      setBusy(false);
    }
  };

  const handlePayment = async () => {
    if (busy || !editing) return;
    const amount = Number(paymentInput || 0);
    setBusy(true);
    try {
      const response = await fetch(`/api/sales/${editing.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, method: paymentMethodInput, notes: null }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Payment failed (${response.status})`);
      showToast("success", `Payment of ${formatCurrency(amount)} recorded`);
      setPaymentInput(0);
      await load();
      // Refresh the open edit dialog with fresh server data
      setEditing(result?.salesOrder ?? null);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to record payment");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sales/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "Sale deleted");
      setDeleting(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete sale");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">Dashboard</Link>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">Sales</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Sales</h1>
          <p className="text-gray-500 mt-1">Record sales — stock is deducted automatically and totals are calculated server-side</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Sale
          </button>
        </div>
      </div>

      {/* Search + filters */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by sale number or customer..."
            aria-label="Search sales"
            className="search-input"
          />
        </div>
        <select
          className="input w-auto"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {SALE_STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
        <select
          className="input w-auto"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          aria-label="Filter by payment status"
        >
          <option value="">All payments</option>
          {PAYMENT_STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load sales</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">Try again</button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="stat-card">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Sale #</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th>Status</th>
                <th>Payment</th>
                <th className="text-right">Grand Total</th>
                <th className="text-right">Due</th>
                <th>Created</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {Array.from({ length: 9 }).map((__, col) => (
                      <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                paged.map((row) => (
                  <tr key={row.id}>
                    <td><span className="font-medium text-gray-900">{row?.saleNumber ?? "—"}</span></td>
                    <td>{row?.customerName || "—"}</td>
                    <td>{row?.warehouseName || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td>{row?.paymentStatus ?? "—"}</td>
                    <td className="text-right font-medium">{formatCurrency(row?.grandTotal)}</td>
                    <td className="text-right">{formatCurrency(row?.dueAmount)}</td>
                    <td>{formatDate(row?.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setViewing(row)} className="btn btn-ghost p-2" aria-label="View sale" title="View / Invoice">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => openEdit(row)} className="btn btn-ghost p-2" aria-label="Edit sale" title="Edit">
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete sale" title="Delete">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && paged.length === 0 && (
                <tr><td colSpan={9} className="text-center text-gray-500 py-10">No sales found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && filtered.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 text-sm text-gray-600">
            <p>Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}</p>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-outline px-2 py-1" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span>Page {currentPage} of {totalPages}</span>
              <button type="button" className="btn btn-outline px-2 py-1" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next page">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Sale modal */}
      {showCreate && (
        <Modal
          title="New Sale"
          onClose={() => setShowCreate(false)}
          maxWidth="max-w-4xl"
          footer={
            <div className="flex items-center justify-between gap-4 w-full">
              <div className="text-sm text-gray-700">
                <span className="font-semibold">Grand Total: {formatCurrency(grandTotal)}</span>
                <span className="text-gray-500 ml-3">Due: {formatCurrency(dueAmount)}</span>
                <span className="text-gray-500 ml-3">({items.length} item{items.length === 1 ? "" : "s"})</span>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreate(false)} className="btn btn-outline" disabled={busy}>Cancel</button>
                <button type="button" onClick={handleCreate} className="btn btn-primary" disabled={busy || !canSubmit}>
                  {busy ? "Saving..." : "Complete Sale"}
                </button>
              </div>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sale-number">Sale Number</label>
              <input id="sale-number" className="input" value={saleNumber} onChange={(e) => setSaleNumber(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sale-warehouse">Warehouse *</label>
              <select id="sale-warehouse" className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
                <option value="">Select warehouse (stock deducts from here)</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700" htmlFor="sale-customer">Customer *</label>
                <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={walkIn} onChange={(e) => setWalkIn(e.target.checked)} className="h-3 w-3" />
                  Walk-in customer
                </label>
              </div>
              {!walkIn ? (
                <select id="sale-customer" className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required={!walkIn}>
                  <option value="">Select customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="sale-customer-name"
                  className="input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in customer name"
                  required={walkIn}
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 md:col-span-2">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="sale-discount">Discount</label>
                <input id="sale-discount" type="number" min={0} step="0.01" className="input" value={discount} onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="sale-tax">Tax</label>
                <input id="sale-tax" type="number" min={0} step="0.01" className="input" value={tax} onChange={(e) => setTax(Math.max(0, parseFloat(e.target.value) || 0))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="sale-paid">Paid Amount</label>
                <input id="sale-paid" type="number" min={0} step="0.01" className="input" value={paidAmount} onChange={(e) => setPaidAmount(Math.max(0, parseFloat(e.target.value) || 0))} max={grandTotal} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sale-method">Payment Method</label>
              <select id="sale-method" className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sale-notes">Notes</label>
              <textarea id="sale-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 mt-4 mb-2">
            <h3 className="text-sm font-semibold text-gray-700">Items</h3>
            <input
              type="text"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              placeholder="Filter products by name or SKU..."
              aria-label="Filter products"
              className="input w-64"
            />
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead>
                <tr>
                  <th className="min-w-[220px]">Product</th>
                  <th className="w-24">Qty</th>
                  <th className="w-28">Unit Price</th>
                  <th className="w-24">Discount</th>
                  <th className="w-24">Tax</th>
                  <th className="w-28 text-right">Total</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody>
                {itemCalculations.map(({ product, total }, index) => (
                  <tr key={index}>
                    <td>
                      <select
                        className="input"
                        value={items[index].productId}
                        onChange={(e) => selectProduct(index, e.target.value)}
                        aria-label={`Product for line ${index + 1}`}
                        required
                      >
                        <option value="">Select product</option>
                        {visibleProducts.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input type="number" min={1} step="1" className="input py-2.5" value={items[index].quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Quantity" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={items[index].unitPrice} onChange={(e) => setItem(index, { unitPrice: parseFloat(e.target.value) || 0 })} aria-label="Unit price" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={items[index].discount} onChange={(e) => setItem(index, { discount: parseFloat(e.target.value) || 0 })} aria-label="Line discount" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={items[index].tax} onChange={(e) => setItem(index, { tax: parseFloat(e.target.value) || 0 })} aria-label="Line tax" />
                    </td>
                    <td className="text-right font-medium">{formatCurrency(total)}</td>
                    <td>
                      <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))} className="btn btn-ghost p-2 text-gray-400 hover:text-red-500" aria-label="Remove item" disabled={items.length === 1}>
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])} className="btn btn-outline mt-3">
            <Plus className="h-4 w-4" aria-hidden="true" /> Add Item
          </button>
        </Modal>
      )}

      {/* View / Invoice modal */}
      {viewing && (
        <ViewSaleModal
          sale={viewing}
          companyName="Inventory Management System"
          onClose={() => setViewing(null)}
        />
      )}

      {/* Edit modal */}
      {editing && (
        <Modal
          title={`Edit Sale ${editing?.saleNumber ?? ""}`}
          onClose={() => setEditing(null)}
          maxWidth="max-w-2xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)} disabled={busy}>Close</button>
              <button type="button" className="btn btn-primary" onClick={handleEditSave} disabled={busy}>
                {busy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-status">Status</label>
              <select id="edit-status" className="input" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                {SALE_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">Setting status to Cancelled restores stock in one transaction.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-method">Payment Method</label>
              <select id="edit-method" className="input" value={paymentMethodInput} onChange={(e) => setPaymentMethodInput(e.target.value)}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-notes">Notes</label>
              <textarea id="edit-notes" className="input" rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
          </div>

          {/* Payment recorder */}
          <div className="mt-5 border border-gray-200 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-700">Record Payment</h3>
              <div className="text-xs text-gray-500">
                Paid: <span className="font-semibold text-gray-800">{formatCurrency(editing?.paidAmount)}</span> · Due: <span className="font-semibold text-gray-800">{formatCurrency(editing?.dueAmount)}</span> · {editing?.paymentStatus}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                step="0.01"
                max={editing?.dueAmount ?? 0}
                className="input"
                value={paymentInput}
                onChange={(e) => setPaymentInput(Math.max(0, parseFloat(e.target.value) || 0))}
                placeholder="Amount"
                aria-label="Payment amount"
              />
              <button type="button" className="btn btn-outline" onClick={() => setPaymentInput(Number(editing?.dueAmount ?? 0))} disabled={busy || !(Number(editing?.dueAmount) > 0)}>
                Pay Full
              </button>
              <button type="button" className="btn btn-primary" onClick={handlePayment} disabled={busy || !(paymentInput > 0) || paymentInput > Number(editing?.dueAmount ?? 0)}>
                {busy ? "Working..." : "Record Payment"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <ConfirmDialog
          title="Delete sale"
          message="Only Draft or Cancelled sales can be deleted. This action cannot be undone. Deleting a Completed sale is rejected — cancel it instead to restore stock."
          confirmLabel="Delete"
          loading={busy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}

/** Fetch full sale + render the printable invoice. */
function ViewSaleModal({
  sale: listRow,
  onClose,
}: {
  sale: any;
  companyName: string;
  onClose: () => void;
}) {
  const [sale, setSale] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/sales/${listRow.id}`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || `Failed to load sale (${response.status})`);
        if (!cancelled) setSale(result.salesOrder ?? null);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || "Failed to load sale");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [listRow.id]);

  return (
    <Modal
      title={`Sale ${sale?.saleNumber ?? listRow?.saleNumber ?? ""}`}
      onClose={onClose}
      maxWidth="max-w-3xl"
      footer={
        <div className="flex justify-end gap-3 print-hidden">
          <button type="button" onClick={onClose} className="btn btn-outline">Close</button>
          <button type="button" onClick={() => window.print()} className="btn btn-primary" disabled={!sale}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Invoice
          </button>
        </div>
      }
    >
      {loading && <p className="text-sm text-gray-500 py-8 text-center">Loading invoice...</p>}
      {error && <p className="text-sm text-red-600 py-4">{error}</p>}

      {sale && (
        <div className="invoice-print">
          <div className="flex items-start justify-between border-b border-gray-200 pb-4 mb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Sales Invoice</h2>
              <p className="text-sm text-gray-500 mt-1">Sale #: <span className="font-mono">{sale.saleNumber}</span></p>
              <p className="text-sm text-gray-500">Date: {formatDate(sale.createdAt)}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-gray-700">{sale.paymentStatus}</p>
              <p className="text-xs text-gray-500">{sale.paymentMethod}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 text-sm">
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs uppercase text-gray-500 tracking-wider mb-1">Customer</p>
              <p className="font-semibold text-gray-900">{sale.customerName || "Walk-in"}</p>
              {sale.customerPhone && <p className="text-gray-600">{sale.customerPhone}</p>}
              {sale.customerEmail && <p className="text-gray-600">{sale.customerEmail}</p>}
              {sale.customerAddress && <p className="text-gray-600">{sale.customerAddress}</p>}
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs uppercase text-gray-500 tracking-wider mb-1">Warehouse</p>
              <p className="font-semibold text-gray-900">{sale.warehouseName || "—"}</p>
              {sale.notes && <p className="text-gray-600 mt-1">Notes: {sale.notes}</p>}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Discount</th>
                  <th>Tax</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(sale.items ?? []).map((item: any) => (
                  <tr key={item.id}>
                    <td>
                      <div className="font-medium">{item.productName || item.productId}</div>
                      {item.productSku && <div className="text-xs text-gray-500">{item.productSku}</div>}
                    </td>
                    <td>{item.quantity}</td>
                    <td>{formatCurrency(item.unitPrice)}</td>
                    <td>{formatCurrency(item.discount)}</td>
                    <td>{formatCurrency(item.tax)}</td>
                    <td className="text-right">{formatCurrency(item.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs uppercase text-gray-500 tracking-wider mb-1">Payment History</p>
              {(sale.payments ?? []).length === 0 && <p className="text-sm text-gray-500">No payments recorded yet</p>}
              {(sale.payments ?? []).map((payment: any) => (
                <div key={payment.id} className="flex items-center justify-between text-sm py-1 border-b border-gray-100 last:border-0">
                  <span>{formatDate(payment.paidAt)} — {payment.method}</span>
                  <span className="font-medium">{formatCurrency(payment.amount)}</span>
                </div>
              ))}
            </div>
            <div className="border border-gray-200 rounded-lg p-3 text-sm">
              <div className="flex justify-between py-1"><span className="text-gray-600">Subtotal</span><span>{formatCurrency(sale.totalAmount)}</span></div>
              <div className="flex justify-between py-1"><span className="text-gray-600">Discount</span><span>−{formatCurrency(sale.discount)}</span></div>
              <div className="flex justify-between py-1"><span className="text-gray-600">Tax</span><span>+{formatCurrency(sale.tax)}</span></div>
              <div className="flex justify-between py-1 border-t border-gray-200 font-semibold"><span>Grand Total</span><span>{formatCurrency(sale.grandTotal)}</span></div>
              <div className="flex justify-between py-1"><span className="text-gray-600">Paid</span><span>{formatCurrency(sale.paidAmount)}</span></div>
              <div className="flex justify-between py-1 font-semibold text-gray-900"><span>Due</span><span>{formatCurrency(sale.dueAmount)}</span></div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
