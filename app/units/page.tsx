"use client";

import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

const columns: CrudColumn[] = [
  { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
  { header: "Symbol", render: (row) => row?.symbol || "—" },
  { header: "Conversion Factor", render: (row) => (row?.conversionFactor != null ? Number(row.conversionFactor) : "—") },
  { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
];

export default function UnitsPage() {
  return (
    <AppShell>
      <CrudPage
        title="Units"
        subtitle="Units of measure and conversion factors"
        endpoint="/api/units"
        responseKey="units"
        columns={columns}
        searchPlaceholder="Search units..."
        filters={[
          {
            key: "isActive",
            label: "Status",
            options: [
              { value: "true", label: "Active" },
              { value: "false", label: "Inactive" },
            ],
          },
        ]}
        defaults={() => ({ name: "", symbol: "", conversionFactor: 1, isActive: true })}
        fields={[
          { name: "name", label: "Unit Name", required: true, maxLength: 50, placeholder: "e.g. Piece" },
          { name: "symbol", label: "Symbol", maxLength: 20, placeholder: "e.g. PCS" },
          { name: "conversionFactor", label: "Conversion Factor", type: "number", min: 0.0001, step: "any", required: true },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
