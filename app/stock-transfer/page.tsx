"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search, RefreshCw, Plus, Eye, Trash2, AlertTriangle, ChevronLeft, ChevronRight, Trash, CheckCircle2, Truck, PackageCheck, Undo2, XCircle,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

interface TransferItemRow { productId: string; quantity: number; }
interface ActionQty { transferItemId: string; productId: string; quantity: number; max: number; label: string; }

const EMPTY_ITEM: TransferItemRow = { productId: "", quantity: 1 };
const TRANSFER_STATUSES = ["Draft", "Pending", "Approved", "InTransit", "PartiallyReceived", "Received", "Rejected", "Cancelled", "LegacyReconciliationRequired"] as const;
const PAGE_SIZE = 10;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}
function inTransitQty(item: any) {
  const d = Number(item?.dispatchedQuantity ?? 0), r = Number(item?.receivedQuantity ?? 0), ret = Number(item?.returnedQuantity ?? 0);
  return Math.max(0, d - r - ret);
}

export default function StockTransferPage() {
  const [transfers, setTransfers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceWarehouseFilter, setSourceWarehouseFilter] = useState("");
  const [destinationWarehouseFilter, setDestinationWarehouseFilter] = useState("");
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [action, setAction] = useState<null | { type: "approve" | "dispatch" | "receive" | "return" | "cancel"; transfer: any }>(null);
  const [actionReason, setActionReason] = useState("");
  const [actionItems, setActionItems] = useState<ActionQty[]>([]);
  const [authPerms, setAuthPerms] = useState<Set<string> | null>(null); // null = not loaded; do not expose unauthorized actions

  const [transferNumber, setTransferNumber] = useState("");
  const [sourceWarehouseId, setSourceWarehouseId] = useState("");
  const [destinationWarehouseId, setDestinationWarehouseId] = useState("");
  const [status, setStatus] = useState<"Draft" | "Pending">("Draft");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<TransferItemRow[]>([{ ...EMPTY_ITEM }]);

  const showToast = useCallback((type: ToastData["type"], message: string) => setToast({ type, message }), []);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [transferRes, warehouseRes, productRes] = await Promise.all([
        fetch("/api/stock-transfer", { cache: "no-store" }),
        fetch("/api/warehouses", { cache: "no-store" }),
        fetch("/api/products?limit=500", { cache: "no-store" }),
      ]);
      const [transferData, warehouseData, productData] = await Promise.all([transferRes.json(), warehouseRes.json(), productRes.json()]);
      if (!transferRes.ok) throw new Error(transferData?.error || "Failed to load transfers");
      setTransfers(Array.isArray(transferData?.transfers) ? transferData.transfers : Array.isArray(transferData) ? transferData : []);
      setWarehouses(Array.isArray(warehouseData?.warehouses) ? warehouseData.warehouses : Array.isArray(warehouseData) ? warehouseData : []);
      setProducts(Array.isArray(productData?.products) ? productData.products : Array.isArray(productData) ? productData : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load transfers");
      setTransfers([]); setWarehouses([]); setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch triggers loading state

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth?action=me", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && Array.isArray(data?.user?.permissions)) {
          setAuthPerms(new Set(data.user.permissions.map((p: any) => String(p))));
        } else {
          setAuthPerms(new Set());
        }
      } catch {
        if (!cancelled) setAuthPerms(new Set());
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return transfers.filter((row) => {
      const matchesTerm = !term || String(row?.transferNumber ?? "").toLowerCase().includes(term) || String(row?.sourceWarehouse?.name ?? "").toLowerCase().includes(term) || String(row?.destinationWarehouse?.name ?? "").toLowerCase().includes(term);
      const matchesStatus = !statusFilter || row?.status === statusFilter;
      const matchesSourceWarehouse = !sourceWarehouseFilter || String(row?.sourceWarehouseId ?? row?.sourceWarehouse?.id ?? "") === sourceWarehouseFilter;
      const matchesDestinationWarehouse = !destinationWarehouseFilter || String(row?.destinationWarehouseId ?? row?.destinationWarehouse?.id ?? "") === destinationWarehouseFilter;
      return matchesTerm && matchesStatus && matchesSourceWarehouse && matchesDestinationWarehouse;
    });
  }, [transfers, query, statusFilter, sourceWarehouseFilter, destinationWarehouseFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetCreateForm = () => {
    setTransferNumber(`TRF-${Date.now()}`);
    setSourceWarehouseId(""); setDestinationWarehouseId(""); setStatus("Draft");
    setExpectedDeliveryDate(""); setNotes(""); setItems([{ ...EMPTY_ITEM }]);
  };
  const setItem = (index: number, patch: Partial<TransferItemRow>) => setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const warehousesDiffer = sourceWarehouseId && destinationWarehouseId && sourceWarehouseId !== destinationWarehouseId;
  const canSubmit = transferNumber.trim().length > 0 && Boolean(warehousesDiffer) && items.length > 0 && items.every((item) => item.productId && Number(item.quantity) > 0);

  const openAction = (type: "approve" | "dispatch" | "receive" | "return" | "cancel", transfer: any) => {
    setActionReason("");
    const rows = (transfer?.items || []).map((it: any) => {
      const max = type === "dispatch" ? Math.max(0, Number(it.quantity) - Number(it.dispatchedQuantity ?? 0))
        : type === "receive" ? inTransitQty(it)
        : type === "return" ? inTransitQty(it)
        : 0;
      return { transferItemId: it.id, productId: it.productId, quantity: max, max, label: it?.product?.name || it?.productId };
    }).filter((r: ActionQty) => type === "approve" || type === "cancel" || r.max > 0);
    setActionItems(rows);
    setAction({ type, transfer });
  };

  const handleCreate = async () => {
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      const payload = {
        transferNumber: transferNumber.trim(), sourceWarehouseId, destinationWarehouseId,
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString() : null,
        notes: notes.trim() || null,
        items: items.map((item) => ({ productId: item.productId, quantity: Number(item.quantity), unitPrice: Number(productMap.get(item.productId)?.sellingPrice ?? 0) })),
      };
      const response = await fetch("/api/stock-transfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
      showToast("success", `Transfer ${payload.transferNumber} created (no stock moved)`);
      setShowCreate(false); resetCreateForm(); await load();
    } catch (err: any) { showToast("error", err?.message || "Failed to create transfer"); }
    finally { setBusy(false); }
  };

  const runAction = async () => {
    if (!action || busy) return;
    setBusy(true);
    try {
      const { type, transfer } = action;
      const url = `/api/stock-transfer/${transfer.id}/${type === "return" ? "return" : type}`;
      let body: any = {};
      if (type === "approve") body = { reason: actionReason || null };
      if (type === "cancel") body = { reason: actionReason };
      if (type === "dispatch" || type === "receive" || type === "return") {
        body = {
          reason: actionReason || undefined,
          items: actionItems.filter((i) => Number(i.quantity) > 0).map((i) => ({ transferItemId: i.transferItemId, productId: i.productId, quantity: Number(i.quantity) })),
        };
        if (body.items.length === 0) throw new Error("At least one item quantity is required.");
      }
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result?.error || `Action failed (${res.status})`);
      showToast("success", `Transfer ${type} completed`);
      setAction(null);
      if (viewing?.id === transfer.id) setViewing(result.transfer || null);
      await load();
      if (result.transfer) setViewing(result.transfer);
    } catch (err: any) { showToast("error", err?.message || "Action failed"); }
    finally { setBusy(false); }
  };

  const handleDelete = async () => {
    if (busy || !deleting) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/stock-transfer/${deleting.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", result?.message || "Transfer deleted");
      setDeleting(null); await load();
    } catch (err: any) { showToast("error", err?.message || "Failed to delete transfer"); }
    finally { setBusy(false); }
  };

  const permsReady = authPerms !== null;
  const hasPerm = (p: string) => permsReady && authPerms.has(p);
  const canCreate = hasPerm("STOCK_TRANSFER_CREATE");
  const canApprove = (t: any) => hasPerm("STOCK_TRANSFER_APPROVE") && ["Draft", "Pending"].includes(t?.status) && !t?.legacyReconciliationRequired;
  const canDispatch = (t: any) => hasPerm("STOCK_TRANSFER_DISPATCH") && ["Approved", "InTransit", "PartiallyReceived"].includes(t?.status) && !t?.legacyReconciliationRequired;
  const canReceive = (t: any) => hasPerm("STOCK_TRANSFER_RECEIVE") && ["InTransit", "PartiallyReceived"].includes(t?.status) && !t?.legacyReconciliationRequired;
  const canReturn = (t: any) => hasPerm("STOCK_TRANSFER_RETURN") && ["InTransit", "PartiallyReceived"].includes(t?.status) && !t?.legacyReconciliationRequired;
  // Cancel follows existing API rule exactly: STOCK_TRANSFER_APPROVE || STOCK_TRANSFER_CREATE
  const canCancel = (t: any) => (hasPerm("STOCK_TRANSFER_APPROVE") || hasPerm("STOCK_TRANSFER_CREATE")) && !["Received", "Cancelled", "Rejected"].includes(t?.status) && !t?.legacyReconciliationRequired;
  // Delete follows existing DELETE route authorization rule exactly (route map: DELETE /api/stock-transfer => STOCK_TRANSFER_CREATE)
  const canDelete = (t: any) => hasPerm("STOCK_TRANSFER_CREATE") && ["Draft", "Pending", "Rejected", "Cancelled"].includes(t?.status) && !t?.legacyReconciliationRequired && !(t?.items || []).some((i: any) => Number(i.dispatchedQuantity ?? 0) > 0 || Number(i.receivedQuantity ?? 0) > 0 || Number(i.returnedQuantity ?? 0) > 0);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1"><Link href="/dashboard" className="hover:text-blue-600 transition-colors">Dashboard</Link><span className="text-gray-300">/</span><span className="text-gray-700">Stock Transfer</span></div>
          <h1 className="text-2xl font-bold text-gray-900">Stock Transfer</h1>
          <p className="text-gray-500 mt-1">Lifecycle-managed transfers: create/approve do not move stock; dispatch/receive/return are controlled transitions.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />Refresh</button>
          {canCreate && <button type="button" onClick={() => { resetCreateForm(); setShowCreate(true); }} className="btn btn-primary"><Plus className="h-4 w-4" aria-hidden="true" />New Transfer</button>}
        </div>
      </div>

      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="relative flex-1 max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" /><input type="text" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search by transfer number or warehouse..." aria-label="Search transfers" className="search-input" /></div>
        <select className="input w-auto" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by status"><option value="">All statuses</option>{TRANSFER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select className="input w-auto" value={sourceWarehouseFilter} onChange={(e) => { setSourceWarehouseFilter(e.target.value); setPage(1); }} aria-label="Filter by source warehouse"><option value="">All source warehouses</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}{w.code ? ` (${w.code})` : ""}</option>)}</select>
        <select className="input w-auto" value={destinationWarehouseFilter} onChange={(e) => { setDestinationWarehouseFilter(e.target.value); setPage(1); }} aria-label="Filter by destination warehouse"><option value="">All destination warehouses</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}{w.code ? ` (${w.code})` : ""}</option>)}</select>
      </div>

      {error && <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6"><AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" /><div><p className="font-medium">Could not load transfers</p><p className="text-sm mt-1">{error}</p><button type="button" onClick={load} className="btn btn-outline mt-3">Try again</button></div></div>}

      <div className="stat-card">
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Transfer #</th><th>From</th><th>To</th><th>Status</th><th>Requested/Disp/Recv/Ret</th><th>In Transit</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {loading && Array.from({ length: 5 }).map((_, index) => <tr key={`skeleton-${index}`}>{Array.from({ length: 7 }).map((__, col) => <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>)}</tr>)}
              {!loading && paged.map((row) => {
                const totals = (row.items || []).reduce((acc: any, it: any) => { acc.q += Number(it.quantity ?? 0); acc.d += Number(it.dispatchedQuantity ?? 0); acc.r += Number(it.receivedQuantity ?? 0); acc.ret += Number(it.returnedQuantity ?? 0); return acc; }, { q: 0, d: 0, r: 0, ret: 0 });
                const inTransit = Math.max(0, totals.d - totals.r - totals.ret);
                return (
                  <tr key={row.id}>
                    <td><span className="font-medium text-gray-900">{row?.transferNumber ?? "—"}</span></td>
                    <td>{row?.sourceWarehouse?.name || row?.sourceWarehouseId || "—"}</td>
                    <td>{row?.destinationWarehouse?.name || row?.destinationWarehouseId || "—"}</td>
                    <td><StatusPill value={row?.status} /></td>
                    <td className="text-xs text-gray-700">{totals.q}/{totals.d}/{totals.r}/{totals.ret}</td>
                    <td>{inTransit}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1 flex-wrap">
                        <button type="button" onClick={() => setViewing(row)} className="btn btn-ghost p-2" aria-label="View" title="View"><Eye className="h-4 w-4" aria-hidden="true" /></button>
                        {canApprove(row) && <button type="button" onClick={() => openAction("approve", row)} className="btn btn-ghost p-2 text-green-600" title="Approve"><CheckCircle2 className="h-4 w-4" /></button>}
                        {canDispatch(row) && <button type="button" onClick={() => openAction("dispatch", row)} className="btn btn-ghost p-2 text-blue-600" title="Dispatch"><Truck className="h-4 w-4" /></button>}
                        {canReceive(row) && <button type="button" onClick={() => openAction("receive", row)} className="btn btn-ghost p-2 text-indigo-600" title="Receive"><PackageCheck className="h-4 w-4" /></button>}
                        {canReturn(row) && <button type="button" onClick={() => openAction("return", row)} className="btn btn-ghost p-2 text-amber-600" title="Confirm Physical Return"><Undo2 className="h-4 w-4" /></button>}
                        {canCancel(row) && <button type="button" onClick={() => openAction("cancel", row)} className="btn btn-ghost p-2 text-orange-600" title="Cancel/Reject"><XCircle className="h-4 w-4" /></button>}
                        {canDelete(row) && <button type="button" onClick={() => setDeleting(row)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete" title="Delete (no-movement only)"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && !error && paged.length === 0 && <tr><td colSpan={7} className="text-center text-gray-500 py-10">No transfers found</td></tr>}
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

      {showCreate && (
        <Modal title="New Stock Transfer" onClose={() => setShowCreate(false)} maxWidth="max-w-3xl" footer={<div className="flex justify-end gap-3"><button type="button" className="btn btn-outline" onClick={() => setShowCreate(false)} disabled={busy}>Cancel</button><button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy || !canSubmit}>{busy ? "Saving..." : "Create Transfer (no stock moved)"}</button></div>}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-number">Transfer Number</label><input id="trf-number" className="input" value={transferNumber} onChange={(e) => setTransferNumber(e.target.value)} required /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-status">Initial Status</label><select id="trf-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as any)}><option value="Draft">Draft</option><option value="Pending">Pending</option></select><p className="text-xs text-gray-500 mt-1">Server-controlled. Create/Approve do not move stock.</p></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-source">From Warehouse *</label><select id="trf-source" className="input" value={sourceWarehouseId} onChange={(e) => setSourceWarehouseId(e.target.value)} required><option value="">Select source</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-dest">To Warehouse *</label><select id="trf-dest" className="input" value={destinationWarehouseId} onChange={(e) => setDestinationWarehouseId(e.target.value)} required><option value="">Select destination</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}</select>{sourceWarehouseId && destinationWarehouseId && sourceWarehouseId === destinationWarehouseId && <p className="text-xs text-red-600 mt-1">Source and destination must be different.</p>}</div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-delivery">Expected Delivery</label><input id="trf-delivery" type="date" className="input" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} /></div>
            <div className="md:col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="trf-notes">Notes</label><textarea id="trf-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" /></div>
          </div>
          <h3 className="text-sm font-semibold text-gray-700 mt-4 mb-2">Items</h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table"><thead><tr><th className="min-w-[220px]">Product</th><th className="w-24">Quantity</th><th className="w-28 text-right">Unit Price</th><th className="w-10"></th></tr></thead>
              <tbody>{items.map((item, index) => (
                <tr key={index}>
                  <td><select className="input" value={item.productId} onChange={(e) => setItem(index, { productId: e.target.value })} aria-label={`Product ${index + 1}`}><option value="">Select product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}</select></td>
                  <td><input type="number" min={1} step="1" className="input" value={item.quantity} onChange={(e) => setItem(index, { quantity: parseFloat(e.target.value) || 0 })} aria-label="Quantity" /></td>
                  <td className="text-right">{formatCurrency(productMap.get(item.productId)?.sellingPrice)}</td>
                  <td><button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))} className="btn btn-ghost p-2 text-red-500" aria-label="Remove item" disabled={items.length === 1}><Trash className="h-4 w-4" aria-hidden="true" /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <button type="button" onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])} className="btn btn-outline mt-3"><Plus className="h-4 w-4" aria-hidden="true" />Add Item</button>
        </Modal>
      )}

      {viewing && (
        <Modal title={`Transfer ${viewing.transferNumber}`} onClose={() => setViewing(null)} maxWidth="max-w-5xl" footer={<div className="flex justify-end"><button type="button" className="btn btn-outline" onClick={() => setViewing(null)}>Close</button></div>}>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3 text-sm mb-4">
            <div><dt className="text-xs text-gray-500 uppercase">From</dt><dd className="mt-1 font-medium">{viewing?.sourceWarehouse?.name || viewing?.sourceWarehouseId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">To</dt><dd className="mt-1 font-medium">{viewing?.destinationWarehouse?.name || viewing?.destinationWarehouseId}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd className="mt-1"><StatusPill value={viewing?.status} /></dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Transfer Date</dt><dd className="mt-1">{formatDate(viewing?.transferDate)}</dd></div>
            <div className="md:col-span-4"><dt className="text-xs text-gray-500 uppercase">Notes</dt><dd className="mt-1">{viewing?.notes || "—"}</dd></div>
            {viewing?.legacyReconciliationRequired && <div className="md:col-span-4 rounded-md bg-amber-50 border border-amber-200 p-3 text-amber-900"><strong>Legacy reconciliation required.</strong> {viewing?.legacyReconciliationNote || "This transfer is blocked from lifecycle transitions until manually reconciled."}</div>}
          </dl>
          <div className="overflow-x-auto border border-gray-200 rounded-lg mb-4">
            <table className="table"><thead><tr><th>Product</th><th className="text-right">Requested</th><th className="text-right">Dispatched</th><th className="text-right">Received</th><th className="text-right">Returned</th><th className="text-right">In Transit</th></tr></thead>
              <tbody>
                {(viewing?.items ?? []).map((item: any) => (
                  <tr key={item.id || item.productId}><td>{item?.product?.name || item?.productId}</td><td className="text-right">{item.quantity}</td><td className="text-right">{item.dispatchedQuantity ?? 0}</td><td className="text-right">{item.receivedQuantity ?? 0}</td><td className="text-right">{item.returnedQuantity ?? 0}</td><td className="text-right">{inTransitQty(item)}</td></tr>
                ))}
                {(!viewing?.items || viewing.items.length === 0) && <tr><td colSpan={6} className="text-center text-gray-500 py-6">No items</td></tr>}
              </tbody>
            </table>
          </div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Movement History</h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="table"><thead><tr><th>When</th><th>Type</th><th>Product</th><th className="text-right">Qty</th><th>Reason</th></tr></thead>
              <tbody>
                {(viewing?.movements ?? []).map((m: any) => <tr key={m.id}><td>{formatDate(m.occurredAt || m.createdAt)}</td><td>{m.movementType}</td><td>{m.productId}</td><td className="text-right">{m.quantity}</td><td>{m.reason || "—"}</td></tr>)}
                {(!viewing?.movements || viewing.movements.length === 0) && <tr><td colSpan={5} className="text-center text-gray-500 py-6">No movement history</td></tr>}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {action && (
        <Modal title={`${action.type.toUpperCase()} Transfer ${action.transfer?.transferNumber ?? ""}`} onClose={() => setAction(null)} maxWidth="max-w-3xl" footer={<div className="flex justify-end gap-3"><button type="button" className="btn btn-outline" onClick={() => setAction(null)} disabled={busy}>Cancel</button><button type="button" className="btn btn-primary" onClick={runAction} disabled={busy}>{busy ? "Processing..." : "Confirm"}</button></div>}>
          {(action.type === "cancel" || action.type === "return") && <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-3 mb-3">{action.type === "cancel" ? "Cancellation alone never restores stock. If any quantity is in transit, confirm physical return first." : "Source stock increases only after explicit physical return confirmation."}</p>}
          <div className="mb-4"><label className="block text-sm font-medium text-gray-700 mb-1">Reason {(action.type === "cancel" || action.type === "return") ? "*" : "(optional)"}</label><textarea className="input" rows={2} value={actionReason} onChange={(e) => setActionReason(e.target.value)} /></div>
          {(action.type === "dispatch" || action.type === "receive" || action.type === "return") && (
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="table"><thead><tr><th>Product</th><th className="text-right">Max</th><th className="text-right">Quantity</th></tr></thead>
                <tbody>{actionItems.map((it, idx) => (
                  <tr key={it.transferItemId}><td>{it.label}</td><td className="text-right">{it.max}</td><td className="text-right"><input type="number" min={0} max={it.max} step="any" className="input w-28 ml-auto" value={it.quantity} onChange={(e) => { const v = Number(e.target.value); setActionItems((prev) => prev.map((p, i) => i === idx ? { ...p, quantity: v } : p)); }} /></td></tr>
                ))}{actionItems.length === 0 && <tr><td colSpan={3} className="text-center text-gray-500 py-4">No eligible items for this action.</td></tr>}</tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete transfer (no-movement only)"
          message={`Delete ${deleting.transferNumber}? Only Draft, Pending, Rejected or Cancelled transfers with no dispatch/receive/return history can be deleted. No stock is reversed.`}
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
