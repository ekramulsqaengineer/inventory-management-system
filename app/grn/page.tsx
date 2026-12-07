"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Eye, Edit, Trash2, AlertTriangle, ChevronLeft, ChevronRight, Trash,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";
import { mapPoItemsToGrnLines } from "@/lib/grn-po";

interface GRNItemRow {
  productId: string;
  quantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  damagedQuantity: number;
  batchNumber: string;
  expiryDate: string;
  unitPrice: number;
}

const EMPTY_ITEM: GRNItemRow = {
  productId: "",
  quantity: 1,
  receivedQuantity: 1,
  acceptedQuantity: 1,
  damagedQuantity: 0,
  batchNumber: "",
  expiryDate: "",
  unitPrice: 0,
};
const GRN_STATUSES = ["Pending", "Partial", "Complete", "Cancelled"] as const;
const PAGE_SIZE = 10;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function GrnPage() {
  const [grns, setGrns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [pos, setPos] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  // Create form state
  const [grnNumber, setGrnNumber] = useState(`GRN-${Date.now()}`);
  const [poId, setPoId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [status, setStatus] = useState<(typeof GRN_STATUSES)[number]>("Complete");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<GRNItemRow[]>([{ ...EMPTY_ITEM }]);
  const [selectedPoDetail, setSelectedPoDetail] = useState<{ id: string; supplierId?: string | null; items?: unknown[]; [k: string]: unknown } | null>(null);
  const [poDetailLoading, setPoDetailLoading] = useState(false);
  const [poDetailError, setPoDetailError] = useState<string | null>(null);
  const poDetailRequestRef = useRef(0);
  const poDetailAbortRef = useRef<AbortController | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const selectedPo = useMemo(() => pos.find((po) => po.id === poId), [pos, poId]);
  const activePo = useMemo(
    () => (selectedPoDetail && selectedPoDetail.id === poId ? selectedPoDetail : null),
    [selectedPoDetail, poId]
  );

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const openView = async (row: any) => {
    setViewing(row);
    setViewLoading(true);
    try {
      const res = await fetch(`/api/grn/${row.id}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setViewing(data?.grn || row);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load goods receiving details");
    } finally {
      setViewLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/grn", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setGrns(Array.isArray(result?.grns) ? result.grns : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load GRNs");
      setGrns([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const loadRefs = async () => {
      const [po, s, w, p] = await Promise.all([
        fetch("/api/purchase", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/suppliers", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setPos(
        (Array.isArray(po?.pos) ? po.pos : []).filter(
          (item: any) => item?.status !== "Received" && item?.status !== "Cancelled"
        )
      );
      setSuppliers(Array.isArray(s?.suppliers) ? s.suppliers : []);
      setWarehouses(Array.isArray(w?.warehouses) ? w.warehouses : []);
      setProducts(Array.isArray(p?.products) ? p.products : []);
    };
    loadRefs();
  }, [load]);

  const filtered = useMemo(() => {
    let out = grns;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
    }
    if (statusFilter) out = out.filter((row) => row?.status === statusFilter);
    return out;
  }, [grns, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const resetCreateForm = () => {
    poDetailAbortRef.current?.abort();
    poDetailAbortRef.current = null;
    poDetailRequestRef.current += 1;
    setGrnNumber(`GRN-${Date.now()}`);
    setPoId("");
    setSupplierId("");
    setWarehouseId("");
    setStatus("Complete");
    setNotes("");
    setItems([{ ...EMPTY_ITEM }]);
    setSelectedPoDetail(null);
    setPoDetailLoading(false);
    setPoDetailError(null);
  };

  const mapPoDetailItems = useCallback((po: { items?: unknown[] } | null | undefined): GRNItemRow[] => {
    return mapPoItemsToGrnLines((Array.isArray(po?.items) ? po.items : []) as Parameters<typeof mapPoItemsToGrnLines>[0]);
  }, []);

  const loadPoDetail = useCallback(async (targetPoId: string) => {
    if (!targetPoId) return;
    poDetailAbortRef.current?.abort();
    const controller = new AbortController();
    poDetailAbortRef.current = controller;
    const requestId = ++poDetailRequestRef.current;

    setPoDetailLoading(true);
    setPoDetailError(null);
    setSelectedPoDetail(null);
    setItems([]);

    try {
      const response = await fetch(`/api/purchase/${encodeURIComponent(targetPoId)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Failed to load PO details (${response.status})`);
      const po = result?.po;
      if (!po || po.id !== targetPoId) throw new Error("Purchase order details could not be loaded.");

      if (poDetailRequestRef.current !== requestId || controller.signal.aborted) return;
      setSelectedPoDetail(po);
      setSupplierId(po.supplierId ?? "");
      const mappedItems = mapPoDetailItems(po);
      setItems(mappedItems);
    } catch (err: unknown) {
      if (controller.signal.aborted || poDetailRequestRef.current !== requestId) return;
      setSelectedPoDetail(null);
      setItems([]);
      const msg = err instanceof Error ? err.message : "Failed to load purchase order details";
      setPoDetailError(msg);
    } finally {
      if (poDetailRequestRef.current === requestId) {
        setPoDetailLoading(false);
      }
    }
  }, [mapPoDetailItems]);

  const handlePoSelectionChange = (nextPoId: string) => {
    setPoId(nextPoId);
    poDetailAbortRef.current?.abort();
    poDetailAbortRef.current = null;
    poDetailRequestRef.current += 1;

    if (!nextPoId) {
      setSelectedPoDetail(null);
      setPoDetailLoading(false);
      setPoDetailError(null);
      setItems([{ ...EMPTY_ITEM }]);
      return;
    }

    setSelectedPoDetail(null);
    setPoDetailError(null);
    setPoDetailLoading(false);
    setItems([]);
    void loadPoDetail(nextPoId);
  };

  const setItem = (index: number, patch: Partial<GRNItemRow>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = productMap.get(productId);
    setItem(index, {
      productId,
      unitPrice: product ? Number(product.purchasePrice ?? 0) : 0,
    });
  };

  const poItemMap = useMemo(
    () => new Map<string, any>((Array.isArray(activePo?.items) ? activePo.items : []).map((item: any) => [item.productId, item])),
    [activePo]
  );

  const canSubmit =
    grnNumber.trim().length > 0 &&
    supplierId &&
    warehouseId &&
    !poDetailLoading &&
    !poDetailError &&
    (!poId || Boolean(activePo)) &&
    items.length > 0 &&
    items.every((item) => {
      if (!item.productId) return false;
      if (!(item.quantity > 0) || !(item.receivedQuantity >= 0) || !(item.acceptedQuantity >= 0)) return false;
      if (item.acceptedQuantity > item.receivedQuantity) return false;
      if (poId) {
        const poItem = poItemMap.get(item.productId);
        if (!poItem) return false;
        const remaining = Number(poItem.quantity ?? 0) - Number(poItem.receivedQuantity ?? 0);
        if (item.receivedQuantity > remaining) return false;
      }
      return true;
    });

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        grnNumber: grnNumber.trim(),
        purchaseOrderId: poId || null,
        supplierId,
        warehouseId,
        status,
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          receivedQuantity: Number(item.receivedQuantity),
          acceptedQuantity: Number(item.acceptedQuantity),
          damagedQuantity: Number(item.damagedQuantity || 0),
          batchNumber: item.batchNumber.trim() || null,
          expiryDate: item.expiryDate ? new Date(item.expiryDate).toISOString() : null,
          unitPrice: Number(item.unitPrice),
          totalAmount: Number(item.quantity) * Number(item.unitPrice),
        })),
      };
      const response = await fetch("/api/grn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Goods receiving note ${payload.grnNumber} created — stock updated`);
      setShowCreate(false);
      resetCreateForm();
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create GRN");
    } finally {
      setBusy(false);
    }
  };

  const handleNotesSave = async () => {
    if (busy || !editing) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/grn/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: editing.notes?.trim() || null }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", "GRN notes updated");
      setEditing(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to update GRN");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/grn/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "GRN deleted and stock reversed");
      setDeleting(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete GRN");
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
            <span className="text-gray-700">Goods Receiving</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Goods Receiving Notes</h1>
          <p className="text-gray-500 mt-1">Receive purchased goods — stock and purchase order progress update automatically</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Receive Goods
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
            placeholder="Search by GRN number or supplier..."
            aria-label="Search GRNs"
            className="search-input"
          />
        </div>
        <select className="input w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {GRN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load GRNs</p>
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
                <th>GRN Number</th>
                <th>PO Number</th>
                <th>Supplier</th>
                <th>Warehouse</th>
                <th>Status</th>
                <th>Received Date</th>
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
                    <td><span className="font-medium text-gray-900">{row?.grnNumber ?? "—"}</span></td>
                    <td>{row?.poNumber ?? (row?.purchaseOrderId ? "Linked PO" : "—")}</td>
                    <td>{row?.supplier?.name || row?.supplierId || "—"}</td>
                    <td>{row?.warehouse?.name || row?.warehouseId || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td>{formatDate(row?.receivedDate)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openView(row)} className="btn btn-ghost p-2" aria-label="View" title="View">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setEditing({ ...row })} className="btn btn-ghost p-2" aria-label="Edit notes" title="Edit notes">
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete (reverses stock)" title="Delete (reverses stock)">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && paged.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-500 py-10">No GRNs found</td></tr>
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

      {/* Create GRN modal */}
      {showCreate && (
        <Modal
          title="Receive Goods"
          onClose={() => { poDetailAbortRef.current?.abort(); poDetailRequestRef.current += 1; setPoDetailLoading(false); setShowCreate(false); }}
          maxWidth="max-w-4xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => { poDetailAbortRef.current?.abort(); poDetailRequestRef.current += 1; setPoDetailLoading(false); setShowCreate(false); }} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy || !canSubmit}>{busy ? "Saving..." : "Post GRN (updates stock)"}</button>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-number">GRN Number</label>
              <input id="grn-number" className="input" value={grnNumber} onChange={(e) => setGrnNumber(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-po">Against PO (optional)</label>
              <div className="flex gap-2">
                <select
                  id="grn-po"
                  className="input"
                  value={poId}
                  onChange={(e) => handlePoSelectionChange(e.target.value)}
                  aria-describedby={poDetailError ? "grn-po-error" : undefined}
                >
                  <option value="">No PO — direct receipt</option>
                  {pos.map((po) => (
                    <option key={po.id} value={po.id}>{po.poNumber} — {po?.supplier?.name || ""} ({po.status})</option>
                  ))}
                </select>
                {poId && poDetailError && (
                  <button type="button" className="btn btn-outline" onClick={() => void loadPoDetail(poId)} disabled={poDetailLoading}>
                    Retry
                  </button>
                )}
              </div>
              {poDetailLoading && (
                <p className="text-xs text-gray-500 mt-1" role="status" aria-live="polite">Loading purchase order items...</p>
              )}
              {poDetailError && (
                <p id="grn-po-error" className="text-xs text-red-600 mt-1" role="alert">{poDetailError}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-supplier">Supplier *</label>
              <select id="grn-supplier" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                <option value="">Select supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-warehouse">Warehouse *</label>
              <select id="grn-warehouse" className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
                <option value="">Select warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-status">Status</label>
              <select id="grn-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as any)}>
                {GRN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-notes">Notes</label>
              <textarea id="grn-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </div>
          </div>

          <h3 className="text-sm font-semibold text-gray-700 mt-4 mb-2">Items</h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead>
                <tr>
                  <th className="min-w-[200px]">Product</th>
                  <th className="w-20">Ordered</th>
                  <th className="w-20">Received</th>
                  <th className="w-20">Accepted</th>
                  <th className="w-20">Damaged</th>
                  <th className="w-24">Unit Price</th>
                  <th className="w-28">Batch</th>
                  <th className="w-32">Expiry</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody>
                {poId && poDetailLoading ? (
                  <tr>
                    <td colSpan={9} className="text-center text-gray-500 py-6" role="status" aria-live="polite">
                      Loading purchase order items...
                    </td>
                  </tr>
                ) : poId && poDetailError ? (
                  <tr>
                    <td colSpan={9} className="text-center text-red-600 py-6" role="alert">
                      {poDetailError}
                    </td>
                  </tr>
                ) : poId && activePo && items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center text-gray-500 py-6">
                      No receivable items found for this purchase order.
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => {
                    const poItem = poItemMap.get(item.productId);
                    const remaining = poItem ? Number(poItem.quantity ?? 0) - Number(poItem.receivedQuantity ?? 0) : null;
                    const overReceived = poId && remaining !== null && item.receivedQuantity > remaining;
                    const overAccepted = item.acceptedQuantity > item.receivedQuantity;
                    return (
                      <tr key={index}>
                        <td>
                          <select className="input" value={item.productId} onChange={(e) => selectProduct(index, e.target.value)} disabled={!!poId} aria-label={`Product ${index + 1}`}>
                            <option value="">Select product</option>
                            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                          </select>
                          {remaining !== null && <p className="text-xs text-gray-500 mt-1">Remaining on PO: {remaining}</p>}
                        </td>
                        <td>
                          <input type="number" min={1} step="1" className="input" value={item.quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Ordered quantity" />
                        </td>
                        <td>
                          <input type="number" min={0} step="1" className={`input ${overReceived ? "border-red-500 ring-1 ring-red-500" : ""}`} value={item.receivedQuantity} onChange={(e) => setItem(index, { receivedQuantity: parseFloat(e.target.value) || 0 })} aria-label="Received quantity" />
                        </td>
                        <td>
                          <input type="number" min={0} step="1" className={`input ${overAccepted ? "border-red-500 ring-1 ring-red-500" : ""}`} value={item.acceptedQuantity} onChange={(e) => setItem(index, { acceptedQuantity: parseFloat(e.target.value) || 0 })} aria-label="Accepted quantity" />
                        </td>
                        <td>
                          <input type="number" min={0} step="1" className="input" value={item.damagedQuantity} onChange={(e) => setItem(index, { damagedQuantity: parseFloat(e.target.value) || 0 })} aria-label="Damaged quantity" />
                        </td>
                        <td>
                          <input type="number" min={0} step="0.01" className="input" value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: parseFloat(e.target.value) || 0 })} aria-label="Unit price" />
                        </td>
                        <td>
                          <input type="text" className="input" value={item.batchNumber} onChange={(e) => setItem(index, { batchNumber: e.target.value })} placeholder="Optional" aria-label="Batch number" />
                        </td>
                        <td>
                          <input type="date" className="input" value={item.expiryDate} onChange={(e) => setItem(index, { expiryDate: e.target.value })} aria-label="Expiry date" />
                        </td>
                        <td>
                          <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))} className="btn btn-ghost p-2 text-red-500" aria-label="Remove item" disabled={items.length === 1 || !!poId}>
                            <Trash className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {!poId && (
            <button type="button" onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])} className="btn btn-outline mt-3">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Item
            </button>
          )}
          {!canSubmit && !poDetailLoading && !poDetailError && items.some((i) => i.productId) && (
            <p className="text-xs text-red-600 mt-2">Check your items: accepted cannot exceed received, and received cannot exceed the PO remainder.</p>
          )}
        </Modal>
      )}

      {/* View modal */}
      {viewing && (
        <Modal
          title={`GRN ${viewing.grnNumber}`}
          onClose={() => setViewing(null)}
          maxWidth="max-w-3xl"
          footer={<div className="flex justify-end"><button type="button" className="btn btn-outline" onClick={() => setViewing(null)}>Close</button></div>}
        >
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm mb-4">
            <div><dt className="text-xs text-gray-500 uppercase">Supplier</dt><dd className="mt-1 font-medium">{viewing?.supplier?.name || viewing?.supplierId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Warehouse</dt><dd className="mt-1 font-medium">{viewing?.warehouse?.name || viewing?.warehouseId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd className="mt-1"><StatusPill value={viewing?.status} /></dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Received</dt><dd className="mt-1">{formatDate(viewing?.receivedDate)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-gray-500 uppercase">Notes</dt><dd className="mt-1">{viewing?.notes || "—"}</dd></div>
          </dl>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table">
              <thead><tr><th>Product</th><th className="text-right">Qty</th><th className="text-right">Received</th><th className="text-right">Accepted</th><th className="text-right">Damaged</th><th className="text-right">Unit Price</th></tr></thead>
              <tbody>
                {(viewing?.items ?? []).map((item: any) => (
                  <tr key={item.id || item.productId}>
                    <td>{item?.product?.name || item?.productId}</td>
                    <td className="text-right">{item.quantity}</td>
                    <td className="text-right">{item.receivedQuantity ?? 0}</td>
                    <td className="text-right">{item.acceptedQuantity ?? 0}</td>
                    <td className="text-right">{item.damagedQuantity ?? 0}</td>
                    <td className="text-right">{formatCurrency(item.unitPrice)}</td>
                  </tr>
                ))}
                {viewLoading ? (
                  <tr><td colSpan={6} className="text-center text-gray-500 py-6">Loading details...</td></tr>
                ) : (!viewing?.items || viewing.items.length === 0) ? (
                  <tr><td colSpan={6} className="text-center text-gray-500 py-6">No items</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* Edit notes modal */}
      {editing && (
        <Modal
          title={`Edit notes — ${editing.grnNumber}`}
          onClose={() => setEditing(null)}
          maxWidth="max-w-md"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleNotesSave} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
            </div>
          }
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="grn-edit-notes">Notes</label>
            <textarea id="grn-edit-notes" className="input" rows={4} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} autoFocus />
            <p className="text-xs text-gray-500 mt-2">Quantities and stock can only be changed by deleting and re-posting the GRN.</p>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {deleting && (
        <ConfirmDialog
          title="Delete GRN (reverses stock)"
          message={`Delete ${deleting.grnNumber}? The received quantities will be DEDUCTED from the warehouse stock and the purchase order progress rolled back.`}
          confirmLabel="Delete & Reverse"
          loading={busy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
