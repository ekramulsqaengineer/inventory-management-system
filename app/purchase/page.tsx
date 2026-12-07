"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Eye, Edit, Trash2, AlertTriangle, ChevronLeft, ChevronRight, X,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

interface POItemRow {
  productId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
}

const EMPTY_ITEM: POItemRow = { productId: "", quantity: 1, unitPrice: 0, discount: 0, tax: 0 };
const PO_STATUSES = ["Draft", "Pending", "Approved", "PartiallyReceived", "Received", "Cancelled"] as const;
const PO_MANUAL_STATUSES = ["Draft", "Pending", "Approved", "Cancelled"] as const;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function PurchasePage() {
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  // Create form state
  const [poNumber, setPoNumber] = useState(`PO-${Date.now()}`);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [shippingCost, setShippingCost] = useState(0);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<POItemRow[]>([{ ...EMPTY_ITEM }]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const openView = async (row: any) => {
    setViewing(row);
    setViewLoading(true);
    try {
      const res = await fetch(`/api/purchase/${row.id}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setViewing(data?.po || row);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load purchase order details");
    } finally {
      setViewLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/purchase", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setPos(Array.isArray(result?.pos) ? result.pos : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load purchase orders");
      setPos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const loadRefs = async () => {
      const [s, p] = await Promise.all([
        fetch("/api/suppliers", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setSuppliers(Array.isArray(s?.suppliers) ? s.suppliers : []);
      setProducts(Array.isArray(p?.products) ? p.products : []);
    };
    loadRefs();
  }, [load]);

  const filtered = useMemo(() => {
    let out = pos;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
    }
    if (statusFilter) out = out.filter((row) => row?.status === statusFilter);
    return out;
  }, [pos, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Totals (mirrors server-side calculation)
  const itemCalculations = items.map((item) => {
    const product = productMap.get(item.productId);
    const gross = Number(item.quantity || 0) * Number(item.unitPrice || 0);
    const total = gross - Number(item.discount || 0) + Number(item.tax || 0);
    return { product, gross, total };
  });
  const totalAmount = itemCalculations.reduce((sum, item) => sum + item.total, 0);
  const grandTotal = totalAmount - Number(discount || 0) + Number(tax || 0) + Number(shippingCost || 0);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const setItem = (index: number, patch: Partial<POItemRow>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = productMap.get(productId);
    setItem(index, {
      productId,
      unitPrice: product ? Number(product.purchasePrice ?? 0) : 0,
    });
  };

  const resetCreateForm = () => {
    setPoNumber(`PO-${Date.now()}`);
    setSupplierId("");
    setExpectedDeliveryDate("");
    setDiscount(0);
    setTax(0);
    setShippingCost(0);
    setNotes("");
    setItems([{ ...EMPTY_ITEM }]);
  };

  const canSubmit =
    supplierId &&
    items.length > 0 &&
    items.every((item) => item.productId && item.quantity > 0 && item.unitPrice >= 0);

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        poNumber: poNumber.trim(),
        supplierId,
        status: "Draft",
        discount: Number(discount || 0),
        tax: Number(tax || 0),
        shippingCost: Number(shippingCost || 0),
        receivingStatus: "None",
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString() : null,
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          discount: Number(item.discount || 0),
          tax: Number(item.tax || 0),
        })),
      };
      const response = await fetch("/api/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Purchase order ${payload.poNumber} created`);
      setShowCreate(false);
      resetCreateForm();
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create purchase order");
    } finally {
      setBusy(false);
    }
  };

  const handleEditSave = async () => {
    if (busy || !editing) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/purchase/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editing.status,
          expectedDeliveryDate: editing.expectedDeliveryDate ? new Date(editing.expectedDeliveryDate).toISOString() : null,
          notes: editing.notes ?? null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", "Purchase order updated");
      setEditing(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to update purchase order");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/purchase/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "Purchase order deleted");
      setDeleting(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete purchase order");
    } finally {
      setBusy(false);
    }
  };

  const editingDate = editing?.expectedDeliveryDate
    ? new Date(editing.expectedDeliveryDate).toISOString().slice(0, 10)
    : "";

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">Dashboard</Link>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">Purchase Orders</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Purchase Orders</h1>
          <p className="text-gray-500 mt-1">Raise purchase orders to suppliers — totals are calculated server-side</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Purchase Order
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
            placeholder="Search by PO number or supplier..."
            aria-label="Search purchase orders"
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
          {PO_STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load purchase orders</p>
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
                <th>PO Number</th>
                <th>Supplier</th>
                <th>Status</th>
                <th className="text-right">Grand Total</th>
                <th>Expected Delivery</th>
                <th>Created</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {Array.from({ length: 7 }).map((__, col) => (
                      <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                paged.map((row) => (
                  <tr key={row.id}>
                    <td><span className="font-medium text-gray-900">{row?.poNumber ?? "—"}</span></td>
                    <td>{row?.supplier?.name || row?.supplierId || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td className="text-right font-medium">{formatCurrency(row?.grandTotal)}</td>
                    <td>{formatDate(row?.expectedDeliveryDate)}</td>
                    <td>{formatDate(row?.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openView(row)} className="btn btn-ghost p-2" aria-label="View" title="View">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setEditing({ ...row })} className="btn btn-ghost p-2" aria-label="Edit" title="Edit">
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete" title="Delete">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && paged.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-500 py-10">No purchase orders found</td></tr>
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

      {/* Create PO modal */}
      {showCreate && (
        <Modal
          title="New Purchase Order"
          onClose={() => setShowCreate(false)}
          maxWidth="max-w-4xl"
          footer={
            <div className="flex items-center justify-between gap-4 w-full">
              <div className="text-sm text-gray-700">
                <span className="font-semibold">Grand Total: {formatCurrency(grandTotal)}</span>
                <span className="text-gray-500 ml-3">({items.length} item{items.length === 1 ? "" : "s"})</span>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreate(false)} className="btn btn-outline" disabled={busy}>Cancel</button>
                <button type="button" onClick={handleCreate} className="btn btn-primary" disabled={busy || !canSubmit}>
                  {busy ? "Saving..." : "Create Purchase Order"}
                </button>
              </div>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="po-number">PO Number</label>
              <input id="po-number" className="input" value={poNumber} onChange={(e) => setPoNumber(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="po-supplier">Supplier *</label>
              <select id="po-supplier" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="po-delivery">Expected Delivery</label>
              <input id="po-delivery" type="date" className="input" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="po-discount">Discount</label>
                <input id="po-discount" type="number" min={0} step="0.01" className="input" value={discount} onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="po-tax">Tax</label>
                <input id="po-tax" type="number" min={0} step="0.01" className="input" value={tax} onChange={(e) => setTax(parseFloat(e.target.value) || 0)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1" htmlFor="po-shipping">Shipping</label>
                <input id="po-shipping" type="number" min={0} step="0.01" className="input" value={shippingCost} onChange={(e) => setShippingCost(parseFloat(e.target.value) || 0)} />
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="po-notes">Notes</label>
              <textarea id="po-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </div>
          </div>

          <h3 className="text-sm font-semibold text-gray-700 mt-4 mb-2">Items</h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead>
                <tr>
                  <th className="min-w-[220px]">Product</th>
                  <th className="w-28">Qty</th>
                  <th className="w-28">Unit Price</th>
                  <th className="w-24">Discount</th>
                  <th className="w-24">Tax</th>
                  <th className="w-28 text-right">Total</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <select className="input" value={item.productId} onChange={(e) => selectProduct(index, e.target.value)} aria-label={`Product ${index + 1}`}>
                        <option value="">Select product</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input type="number" min={1} step="1" className="input" value={item.quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Quantity" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: parseFloat(e.target.value) || 0 })} aria-label="Unit price" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={item.discount} onChange={(e) => setItem(index, { discount: parseFloat(e.target.value) || 0 })} aria-label="Discount" />
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="input" value={item.tax} onChange={(e) => setItem(index, { tax: parseFloat(e.target.value) || 0 })} aria-label="Tax" />
                    </td>
                    <td className="text-right font-medium">{formatCurrency(itemCalculations[index].total)}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                        className="btn btn-ghost p-2 text-red-500"
                        aria-label="Remove item"
                        disabled={items.length === 1}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])} className="btn btn-outline mt-3">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Item
          </button>

          <div className="flex justify-end mt-4">
            <dl className="text-sm text-gray-700 min-w-[240px] space-y-1">
              <div className="flex justify-between gap-6"><dt>Subtotal</dt><dd>{formatCurrency(totalAmount)}</dd></div>
              <div className="flex justify-between gap-6"><dt>Discount</dt><dd>-{formatCurrency(discount)}</dd></div>
              <div className="flex justify-between gap-6"><dt>Tax</dt><dd>+{formatCurrency(tax)}</dd></div>
              <div className="flex justify-between gap-6"><dt>Shipping</dt><dd>+{formatCurrency(shippingCost)}</dd></div>
              <div className="flex justify-between gap-6 font-semibold text-gray-900 border-t pt-1"><dt>Grand Total</dt><dd>{formatCurrency(grandTotal)}</dd></div>
            </dl>
          </div>
        </Modal>
      )}

      {/* View modal */}
      {viewing && (
        <Modal
          title={`Purchase Order ${viewing.poNumber}`}
          onClose={() => setViewing(null)}
          maxWidth="max-w-3xl"
          footer={<div className="flex justify-end"><button type="button" className="btn btn-outline" onClick={() => setViewing(null)}>Close</button></div>}
        >
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm mb-4">
            <div><dt className="text-xs text-gray-500 uppercase">Supplier</dt><dd className="mt-1 font-medium">{viewing?.supplier?.name || viewing?.supplierId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd className="mt-1"><StatusPill value={viewing?.status} /></dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Grand Total</dt><dd className="mt-1 font-medium">{formatCurrency(viewing?.grandTotal)}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Expected Delivery</dt><dd className="mt-1">{formatDate(viewing?.expectedDeliveryDate)}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Receiving</dt><dd className="mt-1">{viewing?.receivingStatus || "—"}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Created</dt><dd className="mt-1">{formatDate(viewing?.createdAt)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-gray-500 uppercase">Notes</dt><dd className="mt-1">{viewing?.notes || "—"}</dd></div>
          </dl>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead><tr><th>Product</th><th className="text-right">Qty</th><th className="text-right">Received</th><th className="text-right">Unit Price</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {(viewing?.items ?? []).map((item: any) => (
                  <tr key={item.id || item.productId}>
                    <td>{item?.product?.name || item?.productId}</td>
                    <td className="text-right">{item.quantity}</td>
                    <td className="text-right">{item.receivedQuantity ?? 0}</td>
                    <td className="text-right">{formatCurrency(item.unitPrice)}</td>
                    <td className="text-right">{formatCurrency(item.totalAmount)}</td>
                  </tr>
                ))}
                {viewLoading ? (
                  <tr><td colSpan={5} className="text-center text-gray-500 py-6">Loading items...</td></tr>
                ) : (!viewing?.items || viewing.items.length === 0) ? (
                  <tr><td colSpan={5} className="text-center text-gray-500 py-6">No items</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* Edit modal (status / delivery / notes) */}
      {editing && (
        <Modal
          title={`Edit ${editing.poNumber}`}
          onClose={() => setEditing(null)}
          maxWidth="max-w-md"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleEditSave} disabled={busy}>{busy ? "Saving..." : "Save Changes"}</button>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-status">Status</label>
              <select id="edit-status" className="input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                {!(PO_MANUAL_STATUSES as readonly string[]).includes(String(editing.status)) && (
                  <option value={String(editing.status)} disabled>{String(editing.status)} (system-derived)</option>
                )}
                {PO_MANUAL_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">Receiving status (Received/PartiallyReceived) is system-derived from GRN postings and cannot be set manually. Received or Cancelled orders cannot be edited or deleted.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-delivery">Expected Delivery</label>
              <input id="edit-delivery" type="date" className="input" value={editingDate} onChange={(e) => setEditing({ ...editing, expectedDeliveryDate: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="edit-notes">Notes</label>
              <textarea id="edit-notes" className="input" rows={3} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </div>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {deleting && (
        <ConfirmDialog
          title="Delete purchase order"
          message={`Delete ${deleting.poNumber}? Only Draft or Cancelled orders can be deleted. Items are removed with the order.`}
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
