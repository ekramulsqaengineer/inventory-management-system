"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

type ItemRow = { productId: string; quantity: string; unitCost: string; notes?: string };
type OpeningStockRow = {
  id: string;
  entryNumber: string;
  warehouseId: string;
  warehouseName?: string | null;
  status: string;
  source: string;
};
type ProductOptionRow = { id: string; name: string; sku?: string | null };
type WarehouseOptionRow = { id: string; name: string; code?: string | null };
type OpeningStockDetail = OpeningStockRow & {
  notes?: string | null;
  items?: Array<{
    id: string;
    productId: string;
    productName?: string | null;
    productSku?: string | null;
    quantity: number;
    unitCost: number;
    notes?: string | null;
  }>;
};

type ImportPreviewRow = {
  rowNumber: number;
  productSku: string;
  productId: string | null;
  productName: string | null;
  quantity: number;
  unitCost: number;
  notes: string | null;
  errors: string[];
};
type ImportPreview = {
  warehouse: { id: string; name: string; code: string };
  validCount: number;
  invalidCount: number;
  rows: ImportPreviewRow[];
  errors: Array<{ rowNumber: number; errors: string[] }>;
  canConfirm: boolean;
};

export default function OpeningStockPage() {
  const [rows, setRows] = useState<OpeningStockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [warehouses, setWarehouses] = useState<WarehouseOptionRow[]>([]);
  const [products, setProducts] = useState<ProductOptionRow[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showDetail, setShowDetail] = useState<OpeningStockDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<OpeningStockRow | null>(null);
  const [editing, setEditing] = useState<OpeningStockDetail | null>(null);

  const [warehouseId, setWarehouseId] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<ItemRow[]>([{ productId: "", quantity: "1", unitCost: "0", notes: "" }]);

  // Import state
  const [showImport, setShowImport] = useState(false);
  const [importWarehouseId, setImportWarehouseId] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importNotes, setImportNotes] = useState("");
  const [importBusy, setImportBusy] = useState(false);

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/opening-stock", { cache: "no-store" });
      const j = (await res.json()) as { error?: string; openingStocks?: OpeningStockRow[] };
      if (!res.ok) throw new Error(j?.error || "Failed to load");
      setRows(Array.isArray(j.openingStocks) ? j.openingStocks : []);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load";
      showToast("error", msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/opening-stock", { cache: "no-store" });
        const j = (await res.json()) as { error?: string; openingStocks?: OpeningStockRow[] };
        if (!res.ok) throw new Error(j?.error || "Failed to load");
        if (!cancelled) setRows(Array.isArray(j.openingStocks) ? j.openingStocks : []);
      } catch (e: unknown) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "Failed to load";
          showToast("error", msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    void Promise.all([
      fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/products", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([w, p]: [unknown, unknown]) => {
        if (cancelled) return;
        const wh = w as { warehouses?: WarehouseOptionRow[] };
        const pr = p as { products?: ProductOptionRow[] };
        setWarehouses(Array.isArray(wh?.warehouses) ? wh.warehouses : []);
        setProducts(Array.isArray(pr?.products) ? pr.products : []);
      })
      .catch(() => {
        if (!cancelled) {
          setWarehouses([]);
          setProducts([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const productOptions = products.map((p) => ({ value: p.id, label: `${p.name} (${p.sku || p.id})` }));

  const addItem = () => setItems((prev) => [...prev, { productId: "", quantity: "1", unitCost: "0", notes: "" }]);
  const removeItem = (i: number) => setItems((prev) => prev.filter((_, idx) => idx !== i));

  const resetDraftForm = () => {
    setWarehouseId("");
    setNotes("");
    setItems([{ productId: "", quantity: "1", unitCost: "0", notes: "" }]);
    setEditing(null);
  };

  const createDraft = async () => {
    if (!warehouseId) {
      showToast("error", "Warehouse is required");
      return;
    }
    const parsedItems = items
      .filter((it) => it.productId)
      .map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        unitCost: Number(it.unitCost),
        notes: it.notes?.trim() || null,
      }));
    if (parsedItems.length === 0) {
      showToast("error", "At least one item with a product is required");
      return;
    }
    setBusy(true);
    try {
      const isEdit = !!editing;
      const url = isEdit ? `/api/opening-stock/${editing.id}` : "/api/opening-stock";
      const method = isEdit ? "PUT" : "POST";
      const body = isEdit
        ? { notes: notes || null, source: "MANUAL", items: parsedItems }
        : { warehouseId, notes: notes || null, source: "MANUAL", items: parsedItems };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(j?.error || "Failed");
      showToast("success", isEdit ? "Draft updated" : "Draft created");
      setShowCreate(false);
      resetDraftForm();
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed";
      showToast("error", msg);
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (detail: OpeningStockDetail) => {
    setEditing(detail);
    setWarehouseId(detail.warehouseId);
    setNotes(detail.notes || "");
    setItems(
      (detail.items || []).map((it) => ({
        productId: it.productId,
        quantity: String(it.quantity),
        unitCost: String(it.unitCost),
        notes: it.notes || "",
      }))
    );
    setShowDetail(null);
    setShowCreate(true);
  };

  const confirmEntry = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/opening-stock/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm" }),
      });
      const j = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(j?.error || "Failed");
      showToast("success", "Opening stock confirmed and posted");
      setShowDetail(null);
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Confirm failed";
      showToast("error", msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/opening-stock/${deleting.id}`, { method: "DELETE" });
      const j = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(j?.error || "Failed");
      showToast("success", "Draft deleted");
      setDeleting(null);
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Delete failed";
      showToast("error", msg);
    } finally {
      setBusy(false);
    }
  };

  const viewEntry = async (id: string) => {
    try {
      const res = await fetch(`/api/opening-stock/${id}`, { cache: "no-store" });
      const j = (await res.json()) as { error?: string; openingStock?: OpeningStockDetail };
      if (!res.ok) throw new Error(j?.error || "Failed");
      setShowDetail(j.openingStock ?? null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed";
      showToast("error", msg);
    }
  };

  const runImportPreview = async () => {
    if (!importWarehouseId) { showToast("error", "Select a warehouse before preview."); return; }
    if (!importFile) { showToast("error", "Select a CSV file before preview."); return; }
    setImportBusy(true);
    try {
      const fd = new FormData();
      fd.append("warehouseId", importWarehouseId);
      fd.append("file", importFile);
      const res = await fetch("/api/opening-stock/import/preview", { method: "POST", body: fd });
      const j = (await res.json()) as { error?: string; preview?: ImportPreview; errors?: unknown };
      if (!res.ok) throw new Error(j?.error || "Preview failed");
      setImportPreview(j.preview ?? null);
      if (j.preview?.canConfirm) showToast("success", "Preview ready. Review rows before confirming.");
      else showToast("error", "Preview has validation errors. Fix the file before confirming.");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Preview failed";
      showToast("error", msg);
      setImportPreview(null);
    } finally {
      setImportBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!importWarehouseId || !importFile) { showToast("error", "Warehouse and CSV file are required."); return; }
    if (!importPreview || !importPreview.canConfirm) { showToast("error", "Run a successful preview with no errors before confirming."); return; }
    setImportBusy(true);
    try {
      const fd = new FormData();
      fd.append("warehouseId", importWarehouseId);
      fd.append("file", importFile);
      fd.append("notes", importNotes);
      const idempotencyKey = (globalThis.crypto?.randomUUID?.() || `os-imp-${Date.now()}-${Math.random().toString(16).slice(2)}`);
      const res = await fetch("/api/opening-stock/import/confirm", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: fd,
      });
      const j = (await res.json()) as { error?: string; errors?: Array<{ rowNumber: number; errors: string[] }>; idempotent?: boolean };
      if (!res.ok) {
        const detail = Array.isArray(j?.errors) ? " " + j.errors.map((e) => `Row ${e.rowNumber}: ${e.errors.join("; ")}`).join(" | ") : "";
        throw new Error((j?.error || "Import confirm failed") + detail);
      }
      showToast("success", j.idempotent ? "Import already confirmed (idempotent)." : "Opening stock imported and confirmed.");
      setShowImport(false);
      setImportWarehouseId("");
      setImportFile(null);
      setImportPreview(null);
      setImportNotes("");
      await load();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Import confirm failed";
      showToast("error", msg);
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Opening Stock</h1>
            <p className="text-gray-500 mt-1">Draft, confirm, or import opening stock. Confirm posts through governed stock engine (pair lock/pairVersion).</p>
          </div>
          <div className="flex gap-2">
            <a className="btn btn-outline" href="/api/opening-stock/import/template">Download CSV Template</a>
            <button className="btn btn-outline" onClick={() => { setShowImport(true); setImportPreview(null); }}>Import CSV</button>
            <button className="btn btn-primary" onClick={() => { resetDraftForm(); setShowCreate(true); }}>New Draft</button>
          </div>
        </div>
        {loading && <p className="text-gray-500">Loading...</p>}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Entry #</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Warehouse</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Source</th>
                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 font-medium">{r.entryNumber}</td>
                  <td className="px-4 py-2">{r.warehouseName || r.warehouseId}</td>
                  <td className="px-4 py-2"><StatusPill value={r.status} /></td>
                  <td className="px-4 py-2">{r.source}</td>
                  <td className="px-4 py-2 text-right space-x-2">
                    <button className="text-blue-600 hover:underline text-sm" onClick={() => void viewEntry(r.id)}>View</button>
                    {r.status === "Draft" && (
                      <>
                        <button className="text-green-600 hover:underline text-sm" onClick={() => void confirmEntry(r.id)} disabled={busy}>Confirm</button>
                        <button className="text-red-600 hover:underline text-sm" onClick={() => setDeleting(r)} disabled={busy}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && rows.length === 0 && <p className="p-4 text-gray-500 text-sm">No opening stock entries.</p>}
        </div>
      </div>

      {showCreate && (
        <Modal
          title={editing ? `Edit Opening Stock Draft ${editing.entryNumber}` : "New Opening Stock Draft"}
          onClose={() => !busy && (setShowCreate(false), resetDraftForm())}
          maxWidth="max-w-2xl"
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn btn-outline" onClick={() => { setShowCreate(false); resetDraftForm(); }} disabled={busy}>Cancel</button>
              <button className="btn btn-primary" onClick={() => void createDraft()} disabled={busy}>{busy ? "Saving..." : (editing ? "Save Draft" : "Create Draft")}</button>
            </div>
          }
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Warehouse *</label>
              <select className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} disabled={!!editing}>
                <option value="">Select...</option>
                {warehouses.map((w) => (<option key={w.id} value={w.id}>{w.name} ({w.code})</option>))}
              </select>
              {editing && <p className="text-xs text-gray-500 mt-1">Warehouse cannot be changed for an existing draft.</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Notes</label>
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium">Items</span>
                <button type="button" className="text-sm text-blue-600" onClick={addItem}>+ Add item</button>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 mb-2 items-end">
                  <div className="col-span-5">
                    <label className="text-xs text-gray-500">Product</label>
                    <select className="input text-sm" value={it.productId} onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))}>
                      <option value="">Select...</option>
                      {productOptions.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs text-gray-500">Qty</label>
                    <input type="number" min="0.0001" step="any" className="input text-sm" value={it.quantity} onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))} />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs text-gray-500">Unit cost</label>
                    <input type="number" min="0" step="any" className="input text-sm" value={it.unitCost} onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitCost: e.target.value } : x)))} />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs text-gray-500">Notes</label>
                    <input className="input text-sm" value={it.notes || ""} onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x)))} />
                  </div>
                  <div className="col-span-1">
                    {items.length > 1 && <button type="button" className="text-red-600 text-sm" onClick={() => removeItem(idx)}>Remove</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {showImport && (
        <Modal title="Import Opening Stock (CSV)" onClose={() => !importBusy && setShowImport(false)} maxWidth="max-w-4xl"
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn btn-outline" onClick={() => setShowImport(false)} disabled={importBusy}>Close</button>
              <button className="btn btn-outline" onClick={() => void runImportPreview()} disabled={importBusy}>{importBusy ? "Working..." : "Preview (no writes)"}</button>
              <button className="btn btn-primary" onClick={() => void confirmImport()} disabled={importBusy || !importPreview?.canConfirm}>Confirm Import</button>
            </div>
          }>
          <div className="space-y-4 text-sm">
            <p className="text-gray-600">Preview validates the file with no database writes. Confirm revalidates server-side, creates the same Opening Stock Entry + Items used by manual entry, then posts through the governed stock engine atomically.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Warehouse *</label>
                <select className="input" value={importWarehouseId} onChange={(e) => { setImportWarehouseId(e.target.value); setImportPreview(null); }}>
                  <option value="">Select...</option>
                  {warehouses.map((w) => (<option key={w.id} value={w.id}>{w.name} ({w.code})</option>))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">CSV file *</label>
                <input type="file" accept=".csv,text/csv" className="input" onChange={(e) => { setImportFile(e.target.files?.[0] || null); setImportPreview(null); }} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Notes (optional)</label>
              <input className="input" value={importNotes} onChange={(e) => setImportNotes(e.target.value)} />
            </div>
            {importPreview && (
              <div className="space-y-2">
                <div className="flex gap-4">
                  <span>Valid rows: <strong>{importPreview.validCount}</strong></span>
                  <span>Invalid rows: <strong className={importPreview.invalidCount > 0 ? "text-red-600" : ""}>{importPreview.invalidCount}</strong></span>
                  <span>{importPreview.canConfirm ? <span className="text-green-700">Ready to confirm</span> : <span className="text-red-700">Fix errors before confirming</span>}</span>
                </div>
                {importPreview.errors.length > 0 && (
                  <div className="border border-red-200 bg-red-50 rounded p-2">
                    <p className="font-medium text-red-700 mb-1">Row errors</p>
                    <ul className="list-disc pl-5 text-red-700">
                      {importPreview.errors.map((er, i) => (<li key={i}>Row {er.rowNumber}: {er.errors.join("; ")}</li>))}
                    </ul>
                  </div>
                )}
                <div className="overflow-auto border rounded">
                  <table className="min-w-full text-xs">
                    <thead className="bg-gray-50"><tr><th className="px-2 py-1 text-left">Row</th><th className="px-2 py-1 text-left">SKU</th><th className="px-2 py-1 text-left">Product</th><th className="px-2 py-1 text-right">Qty</th><th className="px-2 py-1 text-right">Unit cost</th><th className="px-2 py-1 text-left">Status</th></tr></thead>
                    <tbody>
                      {importPreview.rows.map((r) => (
                        <tr key={r.rowNumber} className={r.errors.length ? "bg-red-50" : ""}>
                          <td className="px-2 py-1">{r.rowNumber}</td>
                          <td className="px-2 py-1">{r.productSku}</td>
                          <td className="px-2 py-1">{r.productName || r.productId || "-"}</td>
                          <td className="px-2 py-1 text-right">{r.quantity}</td>
                          <td className="px-2 py-1 text-right">{formatCurrency(r.unitCost)}</td>
                          <td className="px-2 py-1">{r.errors.length ? <span className="text-red-700">{r.errors.join("; ")}</span> : <span className="text-green-700">Valid</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {showDetail && (
        <Modal title={`Opening Stock ${showDetail.entryNumber}`} onClose={() => setShowDetail(null)} maxWidth="max-w-2xl"
          footer={showDetail.status === "Draft" ? (
            <div className="flex justify-end gap-2">
              <button className="btn btn-outline" onClick={() => openEdit(showDetail)}>Edit Draft</button>
              <button className="btn btn-primary" onClick={() => void confirmEntry(showDetail.id)} disabled={busy}>Confirm</button>
            </div>
          ) : undefined}
        >
          <div className="space-y-2 text-sm">
            <p><strong>Status:</strong> {showDetail.status}</p>
            <p><strong>Warehouse:</strong> {showDetail.warehouseName || showDetail.warehouseId}</p>
            <p><strong>Source:</strong> {showDetail.source}</p>
            {showDetail.notes && <p><strong>Notes:</strong> {showDetail.notes}</p>}
            <div className="mt-3">
              <strong>Items</strong>
              <table className="w-full mt-1 text-xs border">
                <thead><tr className="bg-gray-50"><th className="p-1 text-left">Product</th><th className="p-1 text-right">Qty</th><th className="p-1 text-right">Unit cost</th></tr></thead>
                <tbody>
                  {(showDetail.items || []).map((it) => (
                    <tr key={it.id} className="border-t">
                      <td className="p-1">{it.productName || it.productSku || it.productId}</td>
                      <td className="p-1 text-right">{it.quantity}</td>
                      <td className="p-1 text-right">{formatCurrency(it.unitCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete draft"
          message="Delete this Draft opening stock entry?"
          confirmLabel="Delete"
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleting(null)}
          loading={busy}
        />
      )}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
