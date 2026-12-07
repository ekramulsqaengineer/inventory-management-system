"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Trash2, AlertTriangle, ChevronLeft, ChevronRight, X, CheckCircle2, Send, Ban,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

const RETURN_STATUSES = ["Draft", "Approved", "Posted", "Cancelled"] as const;
const ITEM_CONDITIONS = [
  { value: "resellable", label: "Resellable" },
  { value: "damaged", label: "Damaged" },
  { value: "lost", label: "Lost" },
] as const;

interface ReturnItemRow {
  productId: string;
  quantity: number;
  unitPrice: number;
  condition: "resellable" | "damaged" | "lost";
}

const EMPTY_ITEM: ReturnItemRow = { productId: "", quantity: 1, unitPrice: 0, condition: "resellable" };

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function SalesReturnPage() {
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const [customers, setCustomers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<any>(null);
  const [toast, setToast] = useState<ToastData | null>(null);

  // Create form state
  const [returnNumber, setReturnNumber] = useState("");
  const [saleId, setSaleId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<ReturnItemRow[]>([{ ...EMPTY_ITEM }]);
  const [productFilter, setProductFilter] = useState("");

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/sales-return", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setReturns(Array.isArray(result?.returns) ? result.returns : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load sales returns");
      setReturns([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const loadRefs = async () => {
      const [c, w, p, s] = await Promise.all([
        fetch("/api/customers", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/sales", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setCustomers(Array.isArray(c?.customers) ? c.customers : []);
      setWarehouses(Array.isArray(w?.warehouses) ? w.warehouses : []);
      setProducts(Array.isArray(p?.products) ? p.products : []);
      setSales(Array.isArray(s?.pos) ? s.pos : []);
    };
    loadRefs();
  }, [load]);

  const filtered = useMemo(() => {
    let out = returns;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
    }
    if (statusFilter) out = out.filter((row) => row?.status === statusFilter);
    return out;
  }, [returns, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const visibleProducts = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => `${p?.name ?? ""} ${p?.sku ?? ""}`.toLowerCase().includes(q));
  }, [products, productFilter]);

  const itemTotal = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0),
    [items]
  );

  const resetCreateForm = () => {
    setReturnNumber(`SR-${Date.now()}`);
    setSaleId("");
    setCustomerId("");
    setWarehouseId("");
    setReason("");
    setNotes("");
    setItems([{ ...EMPTY_ITEM }]);
    setProductFilter("");
  };

  const canSubmit =
    Boolean(warehouseId) &&
    reason.trim().length > 0 &&
    items.length > 0 &&
    items.every((item) => item.productId && Number(item.quantity) > 0);

  const setItem = (index: number, patch: Partial<ReturnItemRow>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = products.find((p) => p.id === productId);
    setItem(index, { productId, unitPrice: product ? Number(product.sellingPrice ?? 0) : 0 });
  };

  // Selecting a linked sale locks warehouse AND customer to the sale for consistency
  const selectSale = (value: string) => {
    setSaleId(value);
    const sale = sales.find((s) => s.id === value);
    if (sale) {
      if (sale.warehouseId) setWarehouseId(sale.warehouseId);
      if (sale.customerId) setCustomerId(sale.customerId);
    }
  };

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        returnNumber: returnNumber.trim(),
        saleId: saleId || null,
        customerId: customerId || null,
        warehouseId,
        reason: reason.trim(),
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice || 0),
          condition: item.condition,
        })),
      };
      const response = await fetch("/api/sales-return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Sales return ${payload.returnNumber} created as Draft`);
      setShowCreate(false);
      resetCreateForm();
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create sales return");
    } finally {
      setBusy(false);
    }
  };

  const transition = async (row: any, status: string, successMessage: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sales-return/${row.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Action failed (${response.status})`);
      showToast("success", successMessage);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sales-return/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "Sales return deleted");
      setDeleting(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete sales return");
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (row: any) => {
    try {
      const response = await fetch(`/api/sales-return/${row.id}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || "Failed to load return");
      setViewing(result.salesReturn);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load return");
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
            <span className="text-gray-700">Sales Return</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Return</h1>
          <p className="text-gray-500 mt-1">Return sold goods — resellable items are restocked when posted; damaged items go to the damaged bucket</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Return
          </button>
        </div>
      </div>

      {/* Search + filter */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by return number or customer..."
            aria-label="Search sales returns"
            className="search-input"
          />
        </div>
        <select className="input w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {RETURN_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load sales returns</p>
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
                <th>Return #</th>
                <th>Sale</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th>Status</th>
                <th>Reason</th>
                <th>Created</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {Array.from({ length: 8 }).map((__, col) => (
                      <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                paged.map((row) => (
                  <tr key={row.id}>
                    <td><span className="font-medium text-gray-900">{row?.returnNumber ?? "—"}</span></td>
                    <td>{row?.saleNumber || "—"}</td>
                    <td>{row?.customerName || "—"}</td>
                    <td>{row?.warehouseName || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td className="max-w-[200px] truncate" title={row?.reason}>{row?.reason || "—"}</td>
                    <td>{formatDate(row?.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openDetail(row)} className="btn btn-ghost p-2" aria-label="View return" title="View">
                          <Search className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {row?.status === "Draft" && (
                          <button type="button" onClick={() => transition(row, "Approved", "Return approved")} className="btn btn-ghost p-2 text-blue-600" aria-label="Approve return" title="Approve (no stock change)">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {row?.status === "Approved" && (
                          <button type="button" onClick={() => transition(row, "Posted", "Return posted — resellable stock added")} className="btn btn-ghost p-2 text-green-700" aria-label="Post return" title="Post (restocks resellable items)">
                            <Send className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {(row?.status === "Draft" || row?.status === "Approved" || row?.status === "Posted") && (
                          <button type="button" onClick={() => transition(row, "Cancelled", row?.status === "Posted" ? "Return cancelled — stock reversed" : "Return cancelled")} className="btn btn-ghost p-2 text-amber-700" aria-label="Cancel return" title={row?.status === "Posted" ? "Cancel & reverse stock" : "Cancel"}>
                            <Ban className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete return" title="Delete">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && paged.length === 0 && (
                <tr><td colSpan={8} className="text-center text-gray-500 py-10">No sales returns found</td></tr>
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

      {/* Create modal */}
      {showCreate && (
        <Modal
          title="New Sales Return"
          onClose={() => setShowCreate(false)}
          maxWidth="max-w-4xl"
          footer={
            <div className="flex items-center justify-between gap-4 w-full">
              <div className="text-sm text-gray-700"><span className="font-semibold">Total: {formatCurrency(itemTotal)}</span><span className="text-gray-500 ml-3">({items.length} item{items.length === 1 ? "" : "s"})</span></div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreate(false)} className="btn btn-outline" disabled={busy}>Cancel</button>
                <button type="button" onClick={handleCreate} className="btn btn-primary" disabled={busy || !canSubmit}>
                  {busy ? "Saving..." : "Create Return"}
                </button>
              </div>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-number">Return Number</label>
              <input id="sr-number" className="input" value={returnNumber} onChange={(e) => setReturnNumber(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-sale">Link to Sale</label>
              <select id="sr-sale" className="input" value={saleId} onChange={(e) => selectSale(e.target.value)}>
                <option value="">None (manual return)</option>
                {sales.map((s) => (<option key={s.id} value={s.id}>{s.saleNumber}</option>))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-customer">Customer</label>
              <select id="sr-customer" className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Walk-in</option>
                {customers.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-warehouse">Warehouse *</label>
              <select id="sr-warehouse" className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
                <option value="">Select warehouse (stock returns here)</option>
                {warehouses.map((w) => (<option key={w.id} value={w.id}>{w.name}</option>))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-reason">Reason *</label>
              <textarea id="sr-reason" className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this return needed?" required />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="sr-notes">Notes</label>
              <textarea id="sr-notes" className="input" rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 mt-4 mb-2">
            <h3 className="text-sm font-semibold text-gray-700">Items</h3>
            <input type="text" value={productFilter} onChange={(e) => setProductFilter(e.target.value)} placeholder="Filter products..." aria-label="Filter products" className="input w-64" />
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead>
                <tr>
                  <th className="min-w-[200px]">Product</th>
                  <th className="w-28">Qty</th>
                  <th className="w-24">Unit Price</th>
                  <th className="w-28">Condition</th>
                  <th className="w-24 text-right">Total</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <select className="input" value={item.productId} onChange={(e) => selectProduct(index, e.target.value)} aria-label={`Product for line ${index + 1}`} required>
                        <option value="">Select product</option>
                        {visibleProducts.map((p) => (<option key={p.id} value={p.id}>{p.name} ({p.sku})</option>))}
                      </select>
                    </td>
                    <td><input type="number" min={1} step="1" className="input h-10 min-w-[100px]" value={item.quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Quantity" /></td>
                    <td><input type="number" min={0} step="0.01" className="input" value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: parseFloat(e.target.value) || 0 })} aria-label="Unit price" /></td>
                    <td>
                      <select className="input" value={item.condition} onChange={(e) => setItem(index, { condition: e.target.value as ReturnItemRow["condition"] })} aria-label="Condition">
                        {ITEM_CONDITIONS.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
                      </select>
                    </td>
                    <td className="text-right font-medium">{formatCurrency(item.quantity * item.unitPrice)}</td>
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

      {/* View modal */}
      {viewing && (
        <Modal
          title={`Sales Return ${viewing.returnNumber}`}
          onClose={() => setViewing(null)}
          maxWidth="max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mb-4">
            <div><span className="text-gray-500">Customer:</span> <span className="font-medium">{viewing.customerName || "Walk-in"}</span></div>
            <div><span className="text-gray-500">Warehouse:</span> <span className="font-medium">{viewing.warehouseName || "—"}</span></div>
            <div><span className="text-gray-500">Status:</span> <StatusPill value={viewing.status} /></div>
            <div><span className="text-gray-500">Linked Sale:</span> <span className="font-medium">{viewing.saleNumber || "—"}</span></div>
            <div className="md:col-span-2"><span className="text-gray-500">Reason:</span> <span>{viewing.reason}</span></div>
            {viewing.notes && <div className="md:col-span-2"><span className="text-gray-500">Notes:</span> <span>{viewing.notes}</span></div>}
          </div>
          <table className="table">
            <thead>
              <tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Condition</th><th className="text-right">Total</th></tr>
            </thead>
            <tbody>
              {(viewing.items ?? []).map((item: any) => (
                <tr key={item.id}>
                  <td>{item.productName} <span className="text-xs text-gray-500">({item.productSku})</span></td>
                  <td>{item.quantity}</td>
                  <td>{formatCurrency(item.unitPrice)}</td>
                  <td>{item.condition}</td>
                  <td className="text-right">{formatCurrency(item.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <ConfirmDialog
          title="Delete return"
          message="Only Draft or Cancelled returns can be deleted. Posted returns must be cancelled first (resellable stock will be reversed)."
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
