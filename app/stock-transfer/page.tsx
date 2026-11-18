"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Eye, Trash2, AlertTriangle, ChevronLeft, ChevronRight, Trash,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

interface TransferItemRow {
  productId: string;
  quantity: number;
}

const EMPTY_ITEM: TransferItemRow = { productId: "", quantity: 1 };
const TRANSFER_STATUSES = ["Draft", "Pending", "Approved", "InTransit", "Received", "Rejected", "Cancelled"] as const;
const PAGE_SIZE = 10;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function StockTransferPage() {
  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const [transferNumber, setTransferNumber] = useState(`TRF-${Date.now()}`);
  const [sourceWarehouseId, setSourceWarehouseId] = useState("");
  const [destinationWarehouseId, setDestinationWarehouseId] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<(typeof TRANSFER_STATUSES)[number]>("Draft");
  const [items, setItems] = useState<TransferItemRow[]>([{ ...EMPTY_ITEM }]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/stock-transfer", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setTransfers(Array.isArray(result?.transfers) ? result.transfers : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load transfers");
      setTransfers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const loadRefs = async () => {
      const [w, p] = await Promise.all([
        fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setWarehouses(Array.isArray(w?.warehouses) ? w.warehouses : []);
      setProducts(Array.isArray(p?.products) ? p.products : []);
    };
    loadRefs();
  }, [load]);

  const filtered = useMemo(() => {
    let out = transfers;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
    }
    if (statusFilter) out = out.filter((row) => row?.status === statusFilter);
    return out;
  }, [transfers, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const resetCreateForm = () => {
    setTransferNumber(`TRF-${Date.now()}`);
    setSourceWarehouseId("");
    setDestinationWarehouseId("");
    setExpectedDeliveryDate("");
    setNotes("");
    setStatus("Draft");
    setItems([{ ...EMPTY_ITEM }]);
  };

  const setItem = (index: number, patch: Partial<TransferItemRow>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const warehousesDiffer = sourceWarehouseId && destinationWarehouseId && sourceWarehouseId !== destinationWarehouseId;
  const canSubmit =
    transferNumber.trim().length > 0 &&
    Boolean(warehousesDiffer) &&
    items.length > 0 &&
    items.every((item) => item.productId && Number(item.quantity) > 0);

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        transferNumber: transferNumber.trim(),
        sourceWarehouseId,
        destinationWarehouseId,
        status,
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString() : null,
        actualDeliveryDate: null,
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitPrice: Number(productMap.get(item.productId)?.sellingPrice ?? 0),
        })),
      };
      const response = await fetch("/api/stock-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Transfer ${payload.transferNumber} created — stock moved`);
      setShowCreate(false);
      resetCreateForm();
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create transfer");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/stock-transfer/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "Transfer deleted — stock restored to source");
      setDeleting(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete transfer");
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
            <span className="text-gray-700">Stock Transfer</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Stock Transfer</h1>
          <p className="text-gray-500 mt-1">Move stock between warehouses — availability is validated server-side</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Transfer
          </button>
        </div>
      </div>

      {/* Search + filter */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by transfer number or warehouse..."
            aria-label="Search transfers"
            className="search-input pl-9"
          />
        </div>
        <select className="input w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {TRANSFER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load transfers</p>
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
                <th>Transfer #</th>
                <th>From</th>
                <th>To</th>
                <th>Status</th>
                <th>Transfer Date</th>
                <th>Expected Delivery</th>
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
                    <td><span className="font-medium text-gray-900">{row?.transferNumber ?? "—"}</span></td>
                    <td>{row?.sourceWarehouse?.name || row?.sourceWarehouseId || "—"}</td>
                    <td>{row?.destinationWarehouse?.name || row?.destinationWarehouseId || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td>{formatDate(row?.transferDate)}</td>
                    <td>{formatDate(row?.expectedDeliveryDate)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setViewing(row)} className="btn btn-ghost p-2" aria-label="View" title="View">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete (restores stock)" title="Delete (restores stock)">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && paged.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-500 py-10">No transfers found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && filtered.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 text-sm text-gray-600">
            <p>Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}</p>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-outline px-2 py-1" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
              <span>Page {currentPage} of {totalPages}</span>
              <button type="button" className="btn btn-outline px-2 py-1" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next page"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Create transfer modal */}
      {showCreate && (
        <Modal
          title="New Stock Transfer"
          onClose={() => setShowCreate(false)}
          maxWidth="max-w-3xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy || !canSubmit}>{busy ? "Saving..." : "Create Transfer (moves stock)"}</button>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-number">Transfer Number</label>
              <input id="trf-number" className="input" value={transferNumber} onChange={(e) => setTransferNumber(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-status">Status</label>
              <select id="trf-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as any)}>
                {TRANSFER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-source">From Warehouse *</label>
              <select id="trf-source" className="input" value={sourceWarehouseId} onChange={(e) => setSourceWarehouseId(e.target.value)} required>
                <option value="">Select source</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-dest">To Warehouse *</label>
              <select id="trf-dest" className="input" value={destinationWarehouseId} onChange={(e) => setDestinationWarehouseId(e.target.value)} required>
                <option value="">Select destination</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
              </select>
              {sourceWarehouseId && destinationWarehouseId && sourceWarehouseId === destinationWarehouseId && (
                <p className="text-xs text-red-600 mt-1">Source and destination must be different.</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-delivery">Expected Delivery</label>
              <input id="trf-delivery" type="date" className="input" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-notes">Notes</label>
              <textarea id="trf-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </div>
          </div>

          <h3 className="text-sm font-semibold text-gray-700 mt-4 mb-2">Items</h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead>
                <tr>
                  <th className="min-w-[220px]">Product</th>
                  <th className="w-24">Quantity</th>
                  <th className="w-28 text-right">Unit Price</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <select className="input" value={item.productId} onChange={(e) => setItem(index, { productId: e.target.value })} aria-label={`Product ${index + 1}`}>
                        <option value="">Select product</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input type="number" min={1} step="1" className="input" value={item.quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Quantity" />
                    </td>
                    <td className="text-right">{formatCurrency(productMap.get(item.productId)?.sellingPrice)}</td>
                    <td>
                      <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))} className="btn btn-ghost p-2 text-red-500" aria-label="Remove item" disabled={items.length === 1}>
                        <Trash className="h-4 w-4" aria-hidden="true" />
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
        </Modal>
      )}

      {/* View modal */}
      {viewing && (
        <Modal
          title={`Transfer ${viewing.transferNumber}`}
          onClose={() => setViewing(null)}
          maxWidth="max-w-3xl"
          footer={<div className="flex justify-end"><button type="button" className="btn btn-outline" onClick={() => setViewing(null)}>Close</button></div>}
        >
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm mb-4">
            <div><dt className="text-xs text-gray-500 uppercase">From</dt><dd className="mt-1 font-medium">{viewing?.sourceWarehouse?.name || viewing?.sourceWarehouseId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">To</dt><dd className="mt-1 font-medium">{viewing?.destinationWarehouse?.name || viewing?.destinationWarehouseId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd className="mt-1"><StatusPill value={viewing?.status} /></dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Transfer Date</dt><dd className="mt-1">{formatDate(viewing?.transferDate)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-gray-500 uppercase">Notes</dt><dd className="mt-1">{viewing?.notes || "—"}</dd></div>
          </dl>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead><tr><th>Product</th><th className="text-right">Quantity</th><th className="text-right">Unit Price</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {(viewing?.items ?? []).map((item: any) => (
                  <tr key={item.id || item.productId}>
                    <td>{item?.product?.name || item?.productId}</td>
                    <td className="text-right">{item.quantity}</td>
                    <td className="text-right">{formatCurrency(item.unitPrice)}</td>
                    <td className="text-right">{formatCurrency(item.totalAmount)}</td>
                  </tr>
                ))}
                {(!viewing?.items || viewing.items.length === 0) && (
                  <tr><td colSpan={4} className="text-center text-gray-500 py-6">No items</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {deleting && (
        <ConfirmDialog
          title="Delete transfer (restores stock)"
          message={`Delete ${deleting.transferNumber}? The quantities will be moved BACK to the source warehouse. Only Draft, Pending, Rejected or Cancelled transfers can be deleted.`}
          confirmLabel="Delete & Restore"
          loading={busy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
