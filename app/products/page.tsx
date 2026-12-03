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
export default function ProductsPage() {
  const [categories, setCategories] = useState<LookupItem[]>([]);
  const [brands, setBrands] = useState<LookupItem[]>([]);
  const [units, setUnits] = useState<LookupItem[]>([]);
  const [warehouses, setWarehouses] = useState<LookupItem[]>([]);
const [showBulkUpload, setShowBulkUpload] = useState(false);
const [defaultWarehouseId, setDefaultWarehouseId] = useState("");
const [bulkFile, setBulkFile] = useState<File | null>(null);

  useEffect(() => {
    const load = async () => {
      const [c, b, u, w] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/brands", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/units", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/warehouses", { cache: "no-store" })
  .then((r) => r.json())
  .catch(() => ({})),
      ]);
      setCategories(Array.isArray(c?.categories) ? c.categories : []);
      setBrands(Array.isArray(b?.brands) ? b.brands : []);
      setUnits(Array.isArray(u?.units) ? u.units : []);
      setWarehouses(
  Array.isArray(w?.warehouses)
    ? w.warehouses.filter((item: LookupItem) => item.is_active === true || item.isActive === true)
    : []);
    };
    load();
  }, []);

  const categoryOptions = useMemo(
    () => categories.map((item) => ({ value: item.id, label: item.name })),
    [categories]
  );
  const brandOptions = useMemo(
    () => brands.map((item) => ({ value: item.id, label: item.name })),
    [brands]
  );
  const unitOptions = useMemo(
    () => units.map((item) => ({ value: item.id, label: `${item.name}${item.symbol ? ` (${item.symbol})` : ""}` })),
    [units]
  );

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
          <h2 className="text-lg font-semibold text-gray-900">Product Bulk Upload</h2>
          <p className="mt-1 text-sm text-gray-500">Upload XLSX or CSV. Maximum 5MB and 1,000 rows.</p>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Default Warehouse</label>
              <select value={defaultWarehouseId} onChange={(event) => setDefaultWarehouseId(event.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2">
                <option value="">Select Warehouse</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} ({warehouse.code})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500">A row&apos;s Warehouse Code overrides this default.</p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Select XLSX / CSV File</label>
              <input type="file" accept=".xlsx,.csv" onChange={(event) => setBulkFile(event.target.files?.[0] ?? null)} className="w-full rounded-lg border border-gray-300 p-2" />
              <p className="mt-1 text-xs text-gray-500">Maximum file size: 5MB</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => { window.location.href = "/api/products/bulk-upload/template?format=xlsx"; }} className="btn btn-outline">Download XLSX Template</button>
            <button type="button" onClick={() => { window.location.href = "/api/products/bulk-upload/template?format=csv"; }} className="btn btn-outline">Download CSV Template</button>
          </div>

          <p className="mt-3 text-sm text-gray-500">Selected file: {bulkFile?.name ?? "No file selected"}</p>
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
