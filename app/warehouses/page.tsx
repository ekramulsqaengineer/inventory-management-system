"use client";

import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

const columns: CrudColumn[] = [
  { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
  { header: "Code", render: (row) => <span className="font-mono text-sm">{row?.code ?? "—"}</span> },
  { header: "Contact Person", render: (row) => row?.contactPerson || "—" },
  { header: "Phone", render: (row) => row?.phone || "—" },
  { header: "Capacity", render: (row) => (row?.capacity != null ? `${Number(row.capacity).toLocaleString()} units` : "—") },
  { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
];

export default function WarehousesPage() {
  return (
    <AppShell>
      <CrudPage
        title="Warehouses"
        subtitle="Storage locations, codes and capacity — warehouses holding stock cannot be deactivated"
        endpoint="/api/warehouses"
        responseKey="warehouses"
        columns={columns}
        searchPlaceholder="Search warehouses..."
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
        defaults={() => ({
          name: "",
          code: "",
          address: "",
          contactPerson: "",
          phone: "",
          capacity: "",
          isActive: true,
        })}
        fields={[
          { name: "name", label: "Warehouse Name", required: true, maxLength: 255, placeholder: "e.g. Main Warehouse" },
          { name: "code", label: "Code", required: true, maxLength: 50, placeholder: "e.g. WH-01" },
          { name: "contactPerson", label: "Contact Person", maxLength: 255, placeholder: "Full name" },
          { name: "phone", label: "Phone", maxLength: 50, placeholder: "+880..." },
          { name: "address", label: "Address", type: "textarea", maxLength: 500, placeholder: "Storage address" },
          { name: "capacity", label: "Capacity (units)", type: "number", min: 0, step: "1" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
