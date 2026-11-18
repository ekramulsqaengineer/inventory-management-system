"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/categories", { cache: "no-store" })
      .then((res) => res.json())
      .then((result) => setCategories(Array.isArray(result?.categories) ? result.categories : []))
      .catch(() => setCategories([]));
  }, []);

  const categoryOptions = useMemo(
    () => categories.map((category) => ({ value: category.id, label: category.name })),
    [categories]
  );

  const columns: CrudColumn[] = [
    { header: "Name", render: (row) => <span className="font-medium text-gray-900">{row?.name ?? "—"}</span> },
    { header: "Description", render: (row) => row?.description || "—" },
    {
      header: "Parent",
      render: (row) => categories.find((category) => category.id === row?.parentId)?.name || "—",
    },
    { header: "Status", render: (row) => <StatusPill value={row?.isActive} /> },
  ];

  return (
    <AppShell>
      <CrudPage
        title="Categories"
        subtitle="Product categories used across the catalog"
        endpoint="/api/categories"
        responseKey="categories"
        columns={columns}
        searchPlaceholder="Search categories..."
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
        defaults={() => ({ name: "", description: "", parentId: "", imageUrl: "", isActive: true })}
        fields={[
          { name: "name", label: "Category Name", required: true, maxLength: 255, placeholder: "e.g. Electronics" },
          { name: "description", label: "Description", type: "textarea", maxLength: 1000, placeholder: "Optional description" },
          { name: "parentId", label: "Parent Category", type: "select", options: categoryOptions },
          { name: "imageUrl", label: "Image URL", type: "text", placeholder: "https://... (optional)" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
