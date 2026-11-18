"use client";

import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

const columns: CrudColumn[] = [
  { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
  { header: "Description", render: (row) => row?.description || "—" },
  { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
];

export default function BrandsPage() {
  return (
    <AppShell>
      <CrudPage
        title="Brands"
        subtitle="Brands associated with your products"
        endpoint="/api/brands"
        responseKey="brands"
        columns={columns}
        searchPlaceholder="Search brands..."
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
        defaults={() => ({ name: "", description: "", isActive: true })}
        fields={[
          { name: "name", label: "Brand Name", required: true, maxLength: 255, placeholder: "e.g. Samsung" },
          { name: "description", label: "Description", type: "textarea", maxLength: 1000, placeholder: "Optional description" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
