"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle, XCircle } from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import Modal from "@/components/crud/Modal";
import { StatusPill } from "@/components/layout/ListPage";
import { ToastData } from "@/components/crud/Toast";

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

type ActionDialog = { type: "approve" | "reject"; row: any } | null;

export default function StockAdjustmentPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [actionDialog, setActionDialog] = useState<ActionDialog>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const actionCtxRef = useRef<{ refresh: () => Promise<void>; showToast: (t: ToastData["type"], m: string) => void; setRow?: (r: any) => void; close?: () => void } | null>(null);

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

  const openAction = (type: "approve" | "reject", row: any, ctx: { refresh: () => Promise<void>; showToast: (t: ToastData["type"], m: string) => void; setRow?: (r: any) => void; close?: () => void }) => {
    actionCtxRef.current = ctx;
    setRejectReason("");
    setActionDialog({ type, row });
  };

  const submitAction = async () => {
    if (!actionDialog || actionBusy) return;
    const { type, row } = actionDialog;
    if (type === "reject" && !rejectReason.trim()) {
      actionCtxRef.current?.showToast("error", "Rejection reason is required.");
      return;
    }
    setActionBusy(true);
    try {
      const body: any = { status: type === "approve" ? "Approved" : "Rejected" };
      if (type === "reject") body.reason = rejectReason.trim();
      const res = await fetch(`/api/stock-adjustment/${row.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result?.error || `Request failed (${res.status})`);
      actionCtxRef.current?.showToast("success", type === "approve" ? "Stock adjustment approved." : "Stock adjustment rejected.");
      setActionDialog(null);
      setRejectReason("");
      await actionCtxRef.current?.refresh();
      if (result?.adjustment && actionCtxRef.current?.setRow) {
        actionCtxRef.current.setRow(result.adjustment);
      }
    } catch (err: any) {
      actionCtxRef.current?.showToast("error", err?.message || "Action failed.");
    } finally {
      setActionBusy(false);
    }
  };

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
        canDeleteRow={() => false}
        filters={[
          { key: "adjustmentType", label: "Type", options: ADJUSTMENT_TYPES },
          {
            key: "status",
            label: "Status",
            options: [
              { value: "Pending", label: "Pending" },
              { value: "Approved", label: "Approved" },
              { value: "Rejected", label: "Rejected" },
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
        extraRowActions={(row, ctx) =>
          row?.status === "Pending" ? (
            <>
              <button
                type="button"
                onClick={() => openAction("approve", row, ctx)}
                className="btn btn-ghost p-2 text-green-600 hover:text-green-700"
                aria-label="Approve adjustment"
                title="Approve"
              >
                <CheckCircle className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => openAction("reject", row, ctx)}
                className="btn btn-ghost p-2 text-red-500 hover:text-red-600"
                aria-label="Reject adjustment"
                title="Reject"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : null
        }
        extraViewActions={(row, ctx) =>
          row?.status === "Pending" ? (
            <>
              <button
                type="button"
                onClick={() => openAction("approve", row, ctx)}
                className="btn bg-green-600 text-white hover:bg-green-700"
              >
                <CheckCircle className="h-4 w-4" aria-hidden="true" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => openAction("reject", row, ctx)}
                className="btn bg-red-600 text-white hover:bg-red-700"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject
              </button>
            </>
          ) : null
        }
      />

      {actionDialog && (
        <Modal
          title={actionDialog.type === "approve" ? "Approve Stock Adjustment" : "Reject Stock Adjustment"}
          onClose={() => { if (!actionBusy) { setActionDialog(null); setRejectReason(""); } }}
          maxWidth="max-w-md"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => { setActionDialog(null); setRejectReason(""); }} disabled={actionBusy}>Cancel</button>
              <button
                type="button"
                className={`btn ${actionDialog.type === "approve" ? "bg-green-600 text-white hover:bg-green-700" : "bg-red-600 text-white hover:bg-red-700"} disabled:opacity-50`}
                onClick={submitAction}
                disabled={actionBusy}
              >
                {actionBusy ? "Working..." : actionDialog.type === "approve" ? "Approve" : "Reject"}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              {actionDialog.type === "approve"
                ? `Are you sure you want to approve adjustment ${actionDialog.row?.adjustmentNumber || ""}? This will apply the stock change.`
                : `Are you sure you want to reject adjustment ${actionDialog.row?.adjustmentNumber || ""}?`}
            </p>
            {actionDialog.type === "reject" && (
              <div>
                <label htmlFor="reject-reason" className="block text-sm font-medium text-gray-700 mb-1">
                  Rejection Reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="reject-reason"
                  className="input"
                  rows={3}
                  maxLength={500}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Why is this adjustment being rejected?"
                  disabled={actionBusy}
                />
              </div>
            )}
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
