"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import CrudPage, { CrudColumn } from "@/components/crud/CrudPage";
import { StatusPill } from "@/components/layout/ListPage";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);

  const loadCategories = useCallback(() => {
    fetch("/api/categories", { cache: "no-store" })
      .then((res) => res.json())
      .then((result) => setCategories(Array.isArray(result?.categories) ? result.categories : []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  // Hierarchical, indented options for the Parent Category dropdown.
  const categoryOptions = useMemo(
    () =>
      categories.map((category) => ({
        value: category.id,
        label: `${"— ".repeat(category.depth ?? 0)}${category.name}`,
      })),
    [categories]
  );

  const columns: CrudColumn[] = [
    {
      header: "Name",
      render: (row) => (
        <span className="font-medium text-gray-900" style={{ paddingLeft: (row?.depth ?? 0) * 18 }}>
          {(row?.depth ?? 0) > 0 ? "└ " : ""}
          {row?.name ?? "—"}
        </span>
      ),
    },
    {
      header: "Type",
      render: (row) =>
        row?.parentId ? (
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            Subcategory
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
            Parent
          </span>
        ),
    },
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
        onChanged={loadCategories}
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
          description: "",
          categoryType: "parent",
          parentId: "",
          imageUrl: "",
          isActive: true,
        })}
        fields={[
          { name: "name", label: "Category Name", required: true, maxLength: 255, placeholder: "e.g. Electronics" },
          { name: "description", label: "Description", type: "textarea", maxLength: 1000, placeholder: "Optional description" },
          {
            name: "categoryType",
            label: "Category Type",
            type: "radio",
            required: true,
            excludeFromPayload: true,
            options: [
              { value: "parent", label: "Parent Category" },
              { value: "subcategory", label: "Subcategory" },
            ],
            defaultFromRow: (row) => (row?.parentId ? "subcategory" : "parent"),
            onChangeExtra: (value) => (value === "parent" ? { parentId: "" } : {}),
          },
          {
            name: "parentId",
            label: "Parent Category",
            type: "select",
            placeholder: "Select parent category",
            options: categoryOptions,
            visibleWhen: (form) => form.categoryType === "subcategory",
            requiredWhen: (form) => form.categoryType === "subcategory",
          },
          { name: "imageUrl", label: "Image URL", type: "text", placeholder: "https://... (optional)" },
          { name: "isActive", label: "Active", type: "checkbox" },
        ]}
      />
    </AppShell>
  );
}
