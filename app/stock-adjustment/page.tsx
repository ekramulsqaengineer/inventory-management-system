"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

const ADJUSTMENT_TYPES = [
  { value: "INCREASE", label: "Increase" },
  { value: "DECREASE", label: "Decrease" },
  { value: "DAMAGED", label: "Damaged" },
  { value: "LOST", label: "Lost" },
  { value: "EXPIRED", label: "Expired" },
];

export default function StockAdjustmentPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      const [p, w] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/warehouses", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);
      setProducts(Array.isArray(p?.products) ? p.products : []);
      setWarehouses(Array.isArray(w?.warehouses) ? w.warehouses : []);
    };
    load();
  }, []);

  const productOptions = useMemo(
    () => products.map((item) => ({ value: item.id, label: `${item.name} (${item.sku})` })),
    [products]
  );
  const warehouseOptions = useMemo(
    () => warehouses.map((item) => ({ value: item.id, label: `${item.name} (${item.code})` })),
    [warehouses]
  );

  const columns: CrudColumn[] = [
    { header: "Adjustment #", render: (row) => <span className="font-medium text-gray-900">{row?.adjustmentNumber ?? "—"}</span> },
    { header: "Product", render: (row) => row?.product?.name || row?.productId || "—" },
    { header: "Warehouse", render: (row) => row?.warehouse?.name || "—" },
    { header: "Type", render: (row) => <StatusPill value={row?.adjustmentType} /> },
    { header: "Quantity", render: (row) => row?.quantity ?? "—" },
    { header: "Previous", render: (row) => row?.previousStock ?? "—" },
    { header: "New", render: (row) => row?.newStock ?? "—" },
    { header: "Reason", render: (row) => row?.reason || "—" },
    { header: "Status", render: (row) => <StatusPill value={row?.status} /> },
    { header: "Date", render: (row) => formatDate(row?.createdAt) },
  ];

  return (
    <AppShell>
      <CrudPage
        title="Stock Adjustment"
        subtitle="Manual stock corrections — the server validates stock never goes negative"
        endpoint="/api/stock-adjustment"
        responseKey="adjustments"
        columns={columns}
        searchPlaceholder="Search adjustments..."
        addLabel="New Adjustment"
        canEdit={false}
        filters={[
          { key: "adjustmentType", label: "Type", options: ADJUSTMENT_TYPES },
          {
            key: "status",
            label: "Status",
            options: [
              { value: "Pending", label: "Pending" },
              { value: "Approved", label: "Approved" },
            ],
          },
        ]}
        defaults={() => ({
          adjustmentNumber: "",
          productId: "",
          warehouseId: "",
          adjustmentType: "INCREASE",
          quantity: 1,
          reason: "",
          status: "Pending",
        })}
        fields={[
          { name: "adjustmentNumber", label: "Adjustment # (optional)", maxLength: 100, placeholder: "Auto-generated when blank" },
          { name: "productId", label: "Product", type: "select", options: productOptions, required: true },
          { name: "warehouseId", label: "Warehouse", type: "select", options: warehouseOptions, required: true },
          { name: "adjustmentType", label: "Adjustment Type", type: "select", options: ADJUSTMENT_TYPES, required: true },
          { name: "quantity", label: "Quantity", type: "number", min: 1, step: "1", required: true },
          { name: "reason", label: "Reason", type: "textarea", required: true, maxLength: 500, placeholder: "Why is this adjustment needed?" },
        ]}
      />
    </AppShell>
  );
}
