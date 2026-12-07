"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Plus,
  Eye,
  Edit,
  Trash2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Modal from "./Modal";
import ConfirmDialog from "./ConfirmDialog";
import Toast, { ToastData } from "./Toast";

export interface CrudField {
  name: string;
  label: string;
  type?: "text" | "number" | "email" | "select" | "date" | "textarea" | "checkbox" | "radio";
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: string;
  maxLength?: number;
  /** textarea rows */
  rows?: number;
  /** Hide this field unless the predicate passes for the current form state. */
  visibleWhen?: (form: Record<string, any>) => boolean;
  /** Mark this field required (visually and via native validation) conditionally. */
  requiredWhen?: (form: Record<string, any>) => boolean;
  /** Never include this field in the request payload (UI-only state). */
  excludeFromPayload?: boolean;
  /** Derive the initial value when opening the edit modal and the row lacks this field. */
  defaultFromRow?: (row: any) => any;
  /** Extra form updates to merge when this field's value changes (e.g. clear dependent fields). */
  onChangeExtra?: (value: any) => Record<string, any>;
}

export interface CrudColumn {
  header: string;
  render: (row: any) => React.ReactNode;
  className?: string;
}

interface CrudFilter {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

interface CrudPageProps {
  title: string;
  subtitle?: string;
  /** Collection endpoint, e.g. "/api/products" */
  endpoint: string;
  /** Array key in the GET response, e.g. "products" */
  responseKey: string;
  columns: CrudColumn[];
  fields: CrudField[];
  /** Initial form values for the create form */
  defaults: () => Record<string, any>;
  /** Row id accessor (defaults to row.id) */
  rowId?: (row: any) => string;
  searchPlaceholder?: string;
  filters?: CrudFilter[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canEditRow?: (row: any) => boolean;
  canDeleteRow?: (row: any) => boolean;
  pageSize?: number;
  /** Label for the create button */
  addLabel?: string;
  headerActions?: React.ReactNode;
  extraRowActions?: (row: any, ctx: { refresh: () => Promise<void>; showToast: (type: ToastData["type"], message: string) => void }) => React.ReactNode;
  extraViewActions?: (row: any, ctx: { close: () => void; refresh: () => Promise<void>; showToast: (type: ToastData["type"], message: string) => void; setRow: (row: any) => void }) => React.ReactNode;
  /** Called after a successful create/update/delete (e.g. to refresh parent option lists) */
  onChanged?: () => void;
}

function formatCell(value: any): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toLocaleString();
  if (typeof value === "object") {
    // common shapes: { name }, { ... } fall back to JSON-ish preview
    if (typeof value?.name === "string") return value.name;
    try {
      return JSON.stringify(value);
    } catch {
      return "—";
    }
  }
  return String(value);
}

function matchesQuery(row: any, query: string): boolean {
  try {
    return JSON.stringify(row).toLowerCase().includes(query.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Generic, database-backed CRUD page: list + search + filter + pagination,
 * create/edit modal, view-details modal and delete with confirmation.
 * All operations call the real API and refresh the list afterwards.
 */
export default function CrudPage({
  title,
  subtitle,
  endpoint,
  responseKey,
  columns,
  fields,
  defaults,
  rowId,
  searchPlaceholder = "Search...",
  filters,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canEditRow,
  canDeleteRow,
  pageSize = 10,
  addLabel = "Add New",
  headerActions,
  extraRowActions,
  extraViewActions,
  onChanged,
}: CrudPageProps) {
  const getRowId = rowId ?? ((row: any) => row?.id as string);

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<null | "create" | "edit" | "view">(null);
  const [editingRow, setEditingRow] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<any>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Request failed with status ${response.status}`);
      }
      setRows(Array.isArray(result?.[responseKey]) ? result[responseKey] : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load data");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);



  const filteredRows = useMemo(() => {
    let out = rows;
    const trimmed = query.trim();
    if (trimmed) out = out.filter((row) => matchesQuery(row, trimmed));
    for (const [key, value] of Object.entries(filterValues)) {
      if (!value) continue;
      out = out.filter((row) => String(row?.[key] ?? "") === value);
    }
    return out;
  }, [rows, query, filterValues]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [query, filterValues]);

  const openCreate = () => {
    setForm(defaults());
    setEditingRow(null);
    setModal("create");
  };

  // Deep-link support for dashboard quick actions and global search:
  //   /x?add=1    → open the create modal once on mount (param is stripped after use)
  //   /x?query=q  → seed the search box
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const queryParam = params.get("query");
    if (queryParam) setQuery(queryParam);
    if (params.get("add") === "1") {
      openCreate();
      params.delete("add");
      const rest = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = (row: any) => {
    const next: Record<string, any> = { ...row };
    for (const field of fields) {
      if (next[field.name] === undefined) {
        next[field.name] = field.defaultFromRow
          ? field.defaultFromRow(row)
          : field.type === "checkbox"
            ? false
            : "";
      } else if (
        field.type === "select" &&
        next[field.name] !== null &&
        next[field.name] !== ""
      ) {
        next[field.name] = String(next[field.name]);
      }
    }
    setForm(next);
    setEditingRow(row);
    setModal("edit");
  };

  const openView = (row: any) => {
    setEditingRow(row);
    setModal("view");
  };

  const closeModal = () => {
    setModal(null);
    setEditingRow(null);
    setForm({});
  };

  const buildPayload = () => {
    const payload: Record<string, any> = {};
    for (const field of fields) {
      if (field.excludeFromPayload) continue;
      const raw = form[field.name];
      if (field.type === "number") {
        payload[field.name] = raw === "" || raw === null || raw === undefined ? (field.required ? 0 : undefined) : Number(raw);
      } else if (field.type === "checkbox") {
        payload[field.name] = Boolean(raw);
      } else if (field.type === "date") {
        payload[field.name] = raw ? new Date(raw).toISOString() : null;
      } else {
        const value = typeof raw === "string" ? raw.trim() : raw;
        payload[field.name] = value === "" ? (field.required ? "" : undefined) : value;
      }
    }
    return payload;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = buildPayload();
      const isEdit = modal === "edit" && editingRow;
      const url = isEdit ? `${endpoint}/${getRowId(editingRow)}` : endpoint;
      const response = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Save failed with status ${response.status}`);
      }
      showToast("success", isEdit ? `${title.replace(/s$/, "")} updated successfully` : `${title.replace(/s$/, "")} created successfully`);
      closeModal();
      await load();
      onChanged?.();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    try {
      const response = await fetch(`${endpoint}/${getRowId(deleting)}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Delete failed with status ${response.status}`);
      }
      showToast("success", "Deleted successfully");
      setDeleting(null);
      await load();
      onChanged?.();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete");
    } finally {
      setDeletingBusy(false);
    }
  };

  const activeFilters = filters ?? [];

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">
              Dashboard
            </Link>
            <ChevronRight className="h-3 w-3 text-gray-300" aria-hidden="true" />
            <span className="text-gray-700">{title}</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          {subtitle && <p className="text-gray-500 mt-1">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addLabel}
            </button>
          )}

          {headerActions}
        </div>
      </div>

      {/* Search + filters */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={`Search ${title}`}
            className="search-input"
          />
        </div>
        {activeFilters.map((filter) => (
          <div key={filter.key}>
            <label htmlFor={`filter-${filter.key}`} className="sr-only">
              {filter.label}
            </label>
            <select
              id={`filter-${filter.key}`}
              className="input w-auto"
              value={filterValues[filter.key] ?? ""}
              onChange={(event) => setFilterValues({ ...filterValues, [filter.key]: event.target.value })}
            >
              <option value="">All {filter.label}</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load {title.toLowerCase()}</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="stat-card">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.header} className={column.className}>
                    {column.header}
                  </th>
                ))}
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {columns.map((column) => (
                      <td key={column.header}>
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                    <td>
                      <div className="h-4 bg-gray-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))}
              {!loading &&
                pagedRows.map((row, index) => (
                  <tr key={getRowId(row) ?? index}>
                    {columns.map((column) => (
                      <td key={column.header} className={column.className}>
                        {column.render(row)}
                      </td>
                    ))}
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openView(row)}
                          className="btn btn-ghost p-2"
                          aria-label="View details"
                          title="View details"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {extraRowActions?.(row, { refresh: async () => { await load(); onChanged?.(); }, showToast })}
                        {canEdit && (!canEditRow || canEditRow(row)) && (
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="btn btn-ghost p-2"
                            aria-label="Edit record"
                            title="Edit"
                          >
                            <Edit className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {canDelete && (!canDeleteRow || canDeleteRow(row)) && (
                          <button
                            type="button"
                            onClick={() => setDeleting(row)}
                            className="btn btn-ghost p-2 text-red-500 hover:text-red-600"
                            aria-label="Delete record"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && !error && pagedRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 1} className="text-center text-gray-500 py-10">
                    No records found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && filteredRows.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 text-sm text-gray-600">
            <p>
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredRows.length)} of{" "}
              {filteredRows.length} record{filteredRows.length === 1 ? "" : "s"}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-outline px-2 py-1"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-outline px-2 py-1"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / edit modal */}
      {(modal === "create" || modal === "edit") && (
        <Modal
          title={modal === "create" ? `Add ${title.replace(/s$/, "")}` : `Edit ${title.replace(/s$/, "")}`}
          onClose={closeModal}
          maxWidth="max-w-2xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" onClick={closeModal} className="btn btn-outline" disabled={saving}>
                Cancel
              </button>
              <button
                type="submit"
                form="crud-form"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? "Saving..." : modal === "create" ? "Create" : "Save Changes"}
              </button>
            </div>
          }
        >
          <form id="crud-form" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map((field) => {
              if (field.visibleWhen && !field.visibleWhen(form)) return null;
              const value = form[field.name];
              const isRequired = field.requiredWhen ? Boolean(field.requiredWhen(form)) : field.required;
              const common = {
                id: `field-${field.name}`,
                name: field.name,
                required: isRequired,
                disabled: saving,
              };
              const label = (
                <label htmlFor={`field-${field.name}`} className="block text-sm font-medium text-gray-700 mb-1">
                  {field.label}
                  {isRequired && <span className="text-red-500 ml-0.5">*</span>}
                </label>
              );

              if (field.type === "radio") {
                return (
                  <div key={field.name} className="md:col-span-2" role="radiogroup" aria-label={field.label}>
                    <span className="block text-sm font-medium text-gray-700 mb-2">
                      {field.label}
                      {isRequired && <span className="text-red-500 ml-0.5">*</span>}
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {(field.options ?? []).map((option) => (
                        <label
                          key={option.value}
                          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
                            value === option.value
                              ? "border-blue-500 bg-blue-50 text-blue-700"
                              : "border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={option.value}
                            checked={value === option.value}
                            onChange={() =>
                              setForm({
                                ...form,
                                [field.name]: option.value,
                                ...(field.onChangeExtra ? field.onChangeExtra(option.value) : {}),
                              })
                            }
                            disabled={saving}
                            className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          {option.label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              }
              if (field.type === "checkbox") {
                return (
                  <div key={field.name} className="flex items-center gap-3 pt-6">
                    <input
                      {...common}
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(event) => setForm({ ...form, [field.name]: event.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label htmlFor={`field-${field.name}`} className="text-sm font-medium text-gray-700">
                      {field.label}
                    </label>
                  </div>
                );
              }
              if (field.type === "select") {
                const options = field.options ?? [];
                const selectValue = value === null || value === undefined ? "" : String(value);
                const hasValueInOptions =
                  selectValue === "" || options.some((option) => String(option.value) === selectValue);
                const fallbackLabel =
                  (typeof editingRow?.[field.name.replace(/Id$/, "")]?.name === "string" &&
                    editingRow[field.name.replace(/Id$/, "")].name) ||
                  selectValue;

                return (
                  <div key={field.name}>
                    {label}
                    <select
                      {...common}
                      className="input"
                      value={selectValue}
                      onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                    >
                      <option value="">Select {field.label}</option>
                      {!hasValueInOptions && (
                        <option value={selectValue}>{fallbackLabel}</option>
                      )}
                      {options.map((option) => (
                        <option key={option.value} value={String(option.value)}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }
              if (field.type === "textarea") {
                return (
                  <div key={field.name} className="md:col-span-2">
                    {label}
                    <textarea
                      {...common}
                      className="input"
                      rows={field.rows ?? 3}
                      maxLength={field.maxLength}
                      placeholder={field.placeholder}
                      value={value ?? ""}
                      onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                    />
                  </div>
                );
              }
              return (
                <div key={field.name}>
                  {label}
                  <input
                    {...common}
                    type={field.type ?? "text"}
                    className="input"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                    value={value ?? ""}
                    onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                  />
                </div>
              );
            })}
          </form>
        </Modal>
      )}

      {/* View details modal */}
      {modal === "view" && editingRow && (
        <Modal
          title={`${title.replace(/s$/, "")} details`}
          onClose={closeModal}
          maxWidth="max-w-2xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" onClick={closeModal} className="btn btn-outline">
                Close
              </button>
              {extraViewActions?.(editingRow, { close: closeModal, refresh: async () => { await load(); onChanged?.(); }, showToast, setRow: setEditingRow })}
              {canEdit && (!canEditRow || canEditRow(editingRow)) && (
                <button type="button" onClick={() => openEdit(editingRow)} className="btn btn-primary">
                  <Edit className="h-4 w-4" aria-hidden="true" />
                  Edit
                </button>
              )}
            </div>
          }
        >
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            {fields.filter((field) => !field.excludeFromPayload).map((field) => (
              <div key={field.name}>
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wider">{field.label}</dt>
                <dd className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">
                  {field.type === "checkbox"
                    ? editingRow[field.name]
                      ? "Yes"
                      : "No"
                    : formatCell(editingRow[field.name])}
                </dd>
              </div>
            ))}
            {editingRow?.createdAt && (
              <div>
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wider">Created</dt>
                <dd className="mt-1 text-sm text-gray-900">{new Date(editingRow.createdAt).toLocaleString()}</dd>
              </div>
            )}
            {editingRow?.updatedAt && (
              <div>
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wider">Updated</dt>
                <dd className="mt-1 text-sm text-gray-900">{new Date(editingRow.updatedAt).toLocaleString()}</dd>
              </div>
            )}
          </dl>
        </Modal>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <ConfirmDialog
          title="Delete record"
          message="Are you sure you want to delete this record? This action cannot be undone. Records referenced by other data will be rejected by the server."
          confirmLabel="Delete"
          loading={deletingBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
