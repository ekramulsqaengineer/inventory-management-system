"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

interface LookupItem {
  id: string;
  name: string;
  symbol?: string | null;
  code?: string | null;
  is_active?: boolean;
  isActive?: boolean;
}

type BulkPreviewRow = {
  id?: string;
  rowNumber: number;
  status: string;
  normalizedData?: Record<string, unknown>;
  errors?: Array<{ field: string; message: string }>;
  reviewFlags?: string[];
  errorMessage?: string | null;
  importedProductId?: string | null;
};

type BulkPreviewBatch = {
  id: string;
  status: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  reviewRows: number;
  previewExpiresAt?: string | null;
  importedRows?: number;
  failedRows?: number;
  completedAt?: string | null;
};

export default function ProductsPage() {
  const [categories, setCategories] = useState<LookupItem[]>([]);
  const [brands, setBrands] = useState<LookupItem[]>([]);
  const [units, setUnits] = useState<LookupItem[]>([]);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [previewBatch, setPreviewBatch] = useState<BulkPreviewBatch | null>(null);
  const [previewRows, setPreviewRows] = useState<BulkPreviewRow[]>([]);

  useEffect(() => {
    const load = async () => {
      const [c, b, u] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/brands", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/units", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setCategories(Array.isArray(c?.categories) ? c.categories : []);
      setBrands(Array.isArray(b?.brands) ? b.brands : []);
      setUnits(Array.isArray(u?.units) ? u.units : []);
    };
    load();
  }, []);

  const categoryOptions = useMemo(() => categories.map((item) => ({ value: item.id, label: item.name })), [categories]);
  const brandOptions = useMemo(() => brands.map((item) => ({ value: item.id, label: item.name })), [brands]);
  const unitOptions = useMemo(
    () => units.map((item) => ({ value: item.id, label: `${item.name}${item.symbol ? ` (${item.symbol})` : ""}` })),
    [units]
  );

  const resetPreview = () => {
    setPreviewBatch(null);
    setPreviewRows([]);
    setBulkError(null);
    setBulkMessage(null);
  };

  const handlePreview = async () => {
    if (!bulkFile) {
      setBulkError("Please select an XLSX or CSV file.");
      return;
    }
    setBulkBusy(true);
    setBulkError(null);
    setBulkMessage(null);
    try {
      const form = new FormData();
      form.append("file", bulkFile);
      const idempotencyKey = crypto.randomUUID();
      const res = await fetch("/api/products/bulk-upload/preview", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Unable to create preview.");
      }
      setPreviewBatch(data.batch ?? null);
      setPreviewRows(Array.isArray(data.rows) ? data.rows : []);
      setBulkMessage(data.message || "Preview created.");
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : "Unable to create preview.");
      setPreviewBatch(null);
      setPreviewRows([]);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!previewBatch?.id) return;
    if (!confirm("Confirm import of eligible rows? This will create product records only. Missing Units may be created automatically for eligible rows. Stock will not be changed.")) return;
    setBulkBusy(true);
    setBulkError(null);
    setBulkMessage(null);
    try {
      const res = await fetch("/api/products/bulk-upload/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: previewBatch.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Unable to confirm import.");
      }
      setPreviewBatch(data.batch ?? previewBatch);
      setPreviewRows(Array.isArray(data.rows) ? data.rows : previewRows);
      const summary = data.summary;
      const summaryText = summary
        ? ` Imported: ${summary.importedRows}, Failed: ${summary.failedRows}, Skipped: ${summary.skippedRows}.`
        : "";
      setBulkMessage((data.message || "Import completed.") + summaryText);
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : "Unable to confirm import.");
    } finally {
      setBulkBusy(false);
    }
  };

  const columns: CrudColumn[] = [
    {
      header: "Product",
      render: (row) => (
        <div>
          <div className="font-medium text-gray-900">{row?.name}</div>
          <div className="text-xs text-gray-500 font-mono">{row?.sku}</div>
        </div>
      ),
    },
    { header: "Category", render: (row) => row?.category?.name || "—" },
    { header: "Brand", render: (row) => row?.brand?.name || "—" },
    { header: "Unit", render: (row) => row?.unit?.name || "—" },
    { header: "Purchase", render: (row) => formatCurrency(row?.purchasePrice) },
    { header: "Selling", render: (row) => formatCurrency(row?.sellingPrice) },
    { header: "Min Stock", render: (row) => row?.minimumStock ?? "—" },
    { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
  ];

  const hasPendingUnitCreateRows = previewRows.some((r) => {
    const flags = Array.isArray(r.reviewFlags) ? r.reviewFlags : [];
    const errs = Array.isArray(r.errors) ? r.errors : [];
    return r.status === "needs_review" && errs.length === 0 && flags.length === 1 && flags[0] === "UNIT_MISSING_CREATE_ON_CONFIRM";
  });

  const canConfirm =
    !!previewBatch &&
    previewBatch.status === "preview_ready" &&
    (previewBatch.validRows > 0 || hasPendingUnitCreateRows) &&
    !bulkBusy;

  const bulkUploadAction = (
    <button
      type="button"
      onClick={() => setShowBulkUpload((value) => !value)}
      className="btn btn-outline"
    >
      Bulk Upload
    </button>
  );

  return (
    <AppShell>
      {showBulkUpload && (
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Product Bulk Upload</h2>
              <p className="mt-1 text-sm text-gray-500">Upload XLSX or CSV. Maximum 5MB and 1,000 rows. Preview first, then confirm to import valid product rows. This creates products only and does not change stock.</p>
            </div>
            {previewBatch?.status && (
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">Batch: {previewBatch.status}</span>
            )}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Select XLSX / CSV File</label>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={(event) => { setBulkFile(event.target.files?.[0] ?? null); resetPreview(); }}
                className="w-full rounded-lg border border-gray-300 p-2"
              />
              <p className="mt-1 text-xs text-gray-500">Maximum file size: 5MB. Selected: {bulkFile?.name ?? "No file selected"}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Stock is not added by bulk import. To add received stock, use <span className="font-medium">Purchase → Goods Received (GRN) → Accept/Receive</span>.
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const a = document.createElement("a");
                a.href = "/api/products/bulk-upload/template?format=xlsx";
                a.download = "";
                document.body.appendChild(a);
                a.click();
                a.remove();
              }}
              className="btn btn-outline"
            >
              Download XLSX Template
            </button>
            <button
              type="button"
              onClick={() => {
                const a = document.createElement("a");
                a.href = "/api/products/bulk-upload/template?format=csv";
                a.download = "";
                document.body.appendChild(a);
                a.click();
                a.remove();
              }}
              className="btn btn-outline"
            >
              Download CSV Template
            </button>
            <button type="button" onClick={handlePreview} disabled={bulkBusy || !bulkFile} className="btn btn-primary">{bulkBusy ? "Working..." : "Upload & Preview"}</button>
            <button type="button" onClick={handleConfirm} disabled={!canConfirm} className="btn btn-outline">Confirm Import</button>
            {previewBatch?.status === "completed" || previewBatch?.status === "completed_with_errors" ? (
              <button type="button" onClick={() => window.location.reload()} className="btn btn-outline">Refresh Products</button>
            ) : null}
          </div>

          {bulkError && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{bulkError}</div>}
          {bulkMessage && <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{bulkMessage}</div>}

          {previewBatch && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Total</div><div className="text-lg font-semibold text-gray-900">{previewBatch.totalRows}</div></div>
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Valid</div><div className="text-lg font-semibold text-green-700">{previewBatch.validRows}</div></div>
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Invalid</div><div className="text-lg font-semibold text-red-700">{previewBatch.invalidRows}</div></div>
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Needs Review</div><div className="text-lg font-semibold text-amber-700">{previewBatch.reviewRows}</div></div>
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Imported</div><div className="text-lg font-semibold text-gray-900">{previewBatch.importedRows ?? 0}</div></div>
              <div className="rounded-lg border border-gray-200 p-3"><div className="text-xs text-gray-500">Failed</div><div className="text-lg font-semibold text-gray-900">{previewBatch.failedRows ?? 0}</div></div>
            </div>
          )}

          {previewRows.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Row</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Status</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">SKU</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Name</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Unit</th>
                    <th className="px-3 py-2 text-left font-medium text-gray-600">Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {previewRows.map((row) => {
                    const nd = (row.normalizedData ?? {}) as Record<string, unknown>;
                    const flagLabel = (flag: string) => {
                      if (flag === "UNIT_MISSING_CREATE_ON_CONFIRM") return "Unit will be created on confirm.";
                      if (flag === "UNIT_AMBIGUOUS_MATCH") return "Unit is ambiguous; manual correction required.";
                      return flag;
                    };
                    const issues = [
                      ...(Array.isArray(row.errors) ? row.errors.map((e) => `${e.field}: ${e.message}`) : []),
                      ...(Array.isArray(row.reviewFlags) ? row.reviewFlags.map(flagLabel) : []),
                      ...(row.errorMessage ? [row.errorMessage] : []),
                    ];
                    return (
                      <tr key={`${row.rowNumber}-${row.id ?? "row"}`}>
                        <td className="px-3 py-2 text-gray-700">{row.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            row.status === "valid" ? "bg-green-100 text-green-700" :
                            row.status === "imported" ? "bg-blue-100 text-blue-700" :
                            row.status === "invalid" || row.status === "failed" ? "bg-red-100 text-red-700" :
                            row.status === "needs_review" ? "bg-amber-100 text-amber-700" :
                            "bg-gray-100 text-gray-700"
                          }`}>{row.status}</span>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-gray-700">{String(nd.sku ?? "")}</td>
                        <td className="px-3 py-2 text-gray-700">{String(nd.name ?? "")}</td>
                        <td className="px-3 py-2 text-gray-700">{String(nd.unit ?? "") || "—"}</td>
                        <td className="px-3 py-2 text-xs text-gray-600">{issues.length > 0 ? issues.join(" | ") : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <CrudPage
        title="Products"
        subtitle="Product catalog with SKUs, pricing and reorder levels"
        endpoint="/api/products"
        responseKey="products"
        columns={columns}
        searchPlaceholder="Search by name or SKU..."
        filters={[
          { key: "categoryId", label: "Category", options: categoryOptions },
          { key: "brandId", label: "Brand", options: brandOptions },
          {
            key: "isActive",
            label: "Status",
            options: [
              { value: "true", label: "Active" },
              { value: "false", label: "Inactive" },
            ],
          },
        ]}
        addLabel="Add Product"
        headerActions={bulkUploadAction}
        defaults={() => ({
          name: "",
          sku: "",
          barcode: "",
          description: "",
          categoryId: "",
          brandId: "",
          unitId: "",
          purchasePrice: 0,
          sellingPrice: 0,
          minimumStock: 0,
          maximumStock: "",
          taxRate: 0,
          reorderPoint: 0,
          isActive: true,
        })}
        fields={[
          { name: "name", label: "Product Name", required: true, maxLength: 255, placeholder: "e.g. Logitech Wireless Mouse" },
          { name: "sku", label: "SKU", required: true, maxLength: 100, placeholder: "e.g. MOUSE-001" },
          { name: "barcode", label: "Barcode", maxLength: 100, placeholder: "Optional" },
          { name: "description", label: "Description", type: "textarea", maxLength: 2000, placeholder: "Optional description" },
          { name: "categoryId", label: "Category", type: "select", options: categoryOptions },
          { name: "brandId", label: "Brand", type: "select", options: brandOptions },
          { name: "unitId", label: "Unit", type: "select", options: unitOptions, required: true },
          { name: "purchasePrice", label: "Purchase Price (৳)", type: "number", min: 0, step: "0.01", required: true },
          { name: "sellingPrice", label: "Selling Price (৳)", type: "number", min: 0, step: "0.01", required: true },
          { name: "minimumStock", label: "Minimum Stock", type: "number", min: 0, step: "1" },
          { name: "maximumStock", label: "Maximum Stock", type: "number", min: 0, step: "1" },
          { name: "taxRate", label: "Tax Rate (%)", type: "number", min: 0, max: 100, step: "0.01" },
          { name: "reorderPoint", label: "Reorder Point", type: "number", min: 0, step: "1" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
