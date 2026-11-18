"use client";

import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";
import { formatCurrency } from "@/lib/format";

const columns: CrudColumn[] = [
  { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
  { header: "Company", render: (row) => row?.companyName || "—" },
  { header: "Contact Person", render: (row) => row?.contactPerson || "—" },
  { header: "Phone", render: (row) => row?.phone || "—" },
  { header: "City", render: (row) => row?.city || "—" },
  { header: "Outstanding", render: (row) => formatCurrency(row?.outstandingBalance) },
  { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
];

export default function SuppliersPage() {
  return (
    <AppShell>
      <CrudPage
        title="Suppliers"
        subtitle="Supplier master data and balances"
        endpoint="/api/suppliers"
        responseKey="suppliers"
        columns={columns}
        searchPlaceholder="Search suppliers..."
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
          companyName: "",
          contactPerson: "",
          email: "",
          phone: "",
          address: "",
          city: "",
          country: "Bangladesh",
          taxId: "",
          paymentTerms: "Net 30",
          openingBalance: 0,
          outstandingBalance: 0,
          isActive: true,
        })}
        fields={[
          { name: "name", label: "Supplier Name", required: true, maxLength: 255, placeholder: "e.g. Bangla Tech Distributors" },
          { name: "companyName", label: "Company Name", maxLength: 255, placeholder: "Legal company name" },
          { name: "contactPerson", label: "Contact Person", maxLength: 255, placeholder: "Full name" },
          { name: "email", label: "Email", type: "email", placeholder: "name@company.com" },
          { name: "phone", label: "Phone", maxLength: 50, placeholder: "+880..." },
          { name: "address", label: "Address", type: "textarea", maxLength: 500, placeholder: "Street address" },
          { name: "city", label: "City", maxLength: 100, placeholder: "e.g. Dhaka" },
          { name: "country", label: "Country", maxLength: 100, placeholder: "e.g. Bangladesh" },
          { name: "taxId", label: "Tax ID", maxLength: 50, placeholder: "VAT/BIN/TIN" },
          { name: "paymentTerms", label: "Payment Terms", maxLength: 50, placeholder: "Net 30" },
          { name: "openingBalance", label: "Opening Balance (৳)", type: "number", min: 0, step: "0.01" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
