"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

export default function ProductsPage() {
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);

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

  return (
    <AppShell>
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
