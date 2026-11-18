"use client";

import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

const columns: CrudColumn[] = [
  { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
  { header: "Contact Person", render: (row) => row?.contactPerson || "—" },
  { header: "Type", render: (row) => row?.customerType || "—" },
  { header: "Phone", render: (row) => row?.phone || "—" },
  { header: "Credit Limit", render: (row) => formatCurrency(row?.creditLimit) },
  { header: "Outstanding", render: (row) => formatCurrency(row?.outstandingBalance) },
  { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
];

export default function CustomersPage() {
  return (
    <AppShell>
      <CrudPage
        title="Customers"
        subtitle="Customer master data and balances"
        endpoint="/api/customers"
        responseKey="customers"
        columns={columns}
        searchPlaceholder="Search customers..."
        filters={[
          {
            key: "customerType",
            label: "Type",
            options: [
              { value: "Retail", label: "Retail" },
              { value: "Wholesale", label: "Wholesale" },
              { value: "Corporate", label: "Corporate" },
            ],
          },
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
          contactPerson: "",
          email: "",
          phone: "",
          address: "",
          customerType: "Retail",
          creditLimit: 0,
          openingBalance: 0,
          outstandingBalance: 0,
          isActive: true,
        })}
        fields={[
          { name: "name", label: "Customer Name", required: true, maxLength: 255, placeholder: "e.g. City Retail Hub" },
          { name: "contactPerson", label: "Contact Person", maxLength: 255, placeholder: "Full name" },
          { name: "email", label: "Email", type: "email", placeholder: "name@company.com" },
          { name: "phone", label: "Phone", maxLength: 50, placeholder: "+880..." },
          { name: "address", label: "Address", type: "textarea", maxLength: 500, placeholder: "Street address" },
          {
            name: "customerType",
            label: "Customer Type",
            type: "select",
            options: [
              { value: "Retail", label: "Retail" },
              { value: "Wholesale", label: "Wholesale" },
              { value: "Corporate", label: "Corporate" },
            ],
          },
          { name: "creditLimit", label: "Credit Limit (৳)", type: "number", min: 0, step: "0.01" },
          { name: "openingBalance", label: "Opening Balance (৳)", type: "number", min: 0, step: "0.01" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
