"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  RefreshCw, Plus, Edit, Trash2, AlertTriangle, Shield, Users as UsersIcon, Search, X,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/crud/Modal";
import ConfirmDialog from "@/components/crud/ConfirmDialog";
import Toast, { ToastData } from "@/components/crud/Toast";
import { StatusPill } from "@/components/layout/ListPage";

const ROLE_OPTIONS = [
  "SUPER_ADMIN",
  "ADMIN",
  "INVENTORY_MANAGER",
  "WAREHOUSE_MANAGER",
  "PURCHASE_MANAGER",
  "SALES_MANAGER",
  "ACCOUNTANT",
  "STAFF",
] as const;

function formatDate(value: any): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [roleQuery, setRoleQuery] = useState("");

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [deactivating, setDeactivating] = useState<any>(null);

  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [deletingRole, setDeletingRole] = useState<any>(null);

  // User form state
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userRole, setUserRole] = useState<(typeof ROLE_OPTIONS)[number]>("STAFF");
  const [userIsActive, setUserIsActive] = useState(true);

  // Role form state
  const [roleName, setRoleName] = useState<(typeof ROLE_OPTIONS)[number]>("STAFF");
  const [roleDescription, setRoleDescription] = useState("");

  const showToast = (type: ToastData["type"], message: string) => setToast({ type, message });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/UserRole", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
      setUsers(Array.isArray(result?.users) ? result.users : []);
      setRoles(Array.isArray(result?.roles) ? result.roles : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load users and roles");
      setUsers([]);
      setRoles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredUsers = useMemo(() => {
    if (!userQuery.trim()) return users;
    const q = userQuery.trim().toLowerCase();
    return users.filter(
      (user) =>
        String(user.name ?? "").toLowerCase().includes(q) ||
        String(user.email ?? "").toLowerCase().includes(q) ||
        String(user.role ?? "").toLowerCase().includes(q)
    );
  }, [users, userQuery]);

  const filteredRoles = useMemo(() => {
    if (!roleQuery.trim()) return roles;
    const q = roleQuery.trim().toLowerCase();
    return roles.filter(
      (role) =>
        String(role.name ?? "").toLowerCase().includes(q) ||
        String(role.description ?? "").toLowerCase().includes(q)
    );
  }, [roles, roleQuery]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUserName("");
    setUserEmail("");
    setUserPassword("");
    setUserRole("STAFF");
    setUserIsActive(true);
    setShowUserModal(true);
  };

  const openEditUser = (user: any) => {
    setEditingUser(user);
    setUserName(user.name ?? "");
    setUserEmail(user.email ?? "");
    setUserPassword("");
    setUserRole(user.role ?? "STAFF");
    setUserIsActive(user.isActive !== false);
    setShowUserModal(true);
  };

  const handleSaveUser = async () => {
    if (busy) return;
    if (!userEmail.trim()) {
      showToast("error", "Email is required");
      return;
    }
    const isEdit = Boolean(editingUser);
    if (!isEdit && userPassword.length < 6) {
      showToast("error", "Password must be at least 6 characters");
      return;
    }
    setBusy(true);
    try {
      if (isEdit) {
        const response = await fetch(`/api/UserRole/${editingUser.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "user",
            name: userName.trim() || undefined,
            email: userEmail.trim(),
            role: userRole,
            isActive: userIsActive,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
        showToast("success", "User updated");
      } else {
        const response = await fetch("/api/UserRole", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "user",
            name: userName.trim() || undefined,
            email: userEmail.trim(),
            password: userPassword,
            role: userRole,
            isActive: userIsActive,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || `Create failed (${response.status})`);
        showToast("success", "User created");
      }
      setShowUserModal(false);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save user");
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateUser = async () => {
    if (busy || !deactivating) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/UserRole/${deactivating.id}?type=user`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Deactivate failed (${response.status})`);
      showToast("success", "User deactivated");
      setDeactivating(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to deactivate user");
    } finally {
      setBusy(false);
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName("STAFF");
    setRoleDescription("");
    setShowRoleModal(true);
  };

  const openEditRole = (role: any) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description ?? "");
    setShowRoleModal(true);
  };

  const handleSaveRole = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (editingRole) {
        const response = await fetch(`/api/UserRole/${editingRole.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "role", description: roleDescription.trim() || null }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || `Save failed (${response.status})`);
        showToast("success", "Role updated");
      } else {
        const response = await fetch("/api/UserRole", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "role", name: roleName, description: roleDescription.trim() || null }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || `Create failed (${response.status})`);
        showToast("success", "Role created");
      }
      setShowRoleModal(false);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save role");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async () => {
    if (busy || !deletingRole) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/UserRole/${deletingRole.id}?type=role`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || `Delete failed (${response.status})`);
      showToast("success", "Role deleted");
      setDeletingRole(null);
      await load();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete role");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">Dashboard</Link>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">Users &amp; Roles</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Users &amp; Roles</h1>
          <p className="text-gray-500 mt-1">System users and their roles — role deletion is blocked while users are assigned</p>
        </div>
        <button type="button" onClick={load} className="btn btn-outline" disabled={loading} aria-label="Refresh">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium">Could not load users and roles</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">Try again</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Users */}
        <div className="stat-card xl:col-span-2">
          <div className="section-header">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-50 rounded-lg">
                <UsersIcon className="h-5 w-5 text-blue-600" aria-hidden="true" />
              </div>
              <div>
                <div className="section-title">Users</div>
                <div className="section-subtitle">{users.length} registered user{users.length === 1 ? "" : "s"}</div>
              </div>
            </div>
            <button type="button" onClick={openCreateUser} className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add User
            </button>
          </div>

          <div className="relative mt-4 mb-4 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search users..."
              aria-label="Search users"
              className="search-input pl-9"
            />
          </div>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Last Login</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading &&
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={`skeleton-${index}`}>
                      {Array.from({ length: 6 }).map((__, col) => (
                        <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>
                      ))}
                    </tr>
                  ))}
                {!loading &&
                  filteredUsers.map((user) => (
                    <tr key={user.id}>
                      <td className="font-medium text-gray-900">{user.name || "—"}</td>
                      <td>{user.email}</td>
                      <td><span className="font-mono text-xs">{user.role}</span></td>
                      <td>{formatDate(user.lastLogin)}</td>
                      <td><StatusPill value={user.isActive} /></td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEditUser(user)} className="btn btn-ghost p-2" aria-label="Edit user" title="Edit">
                            <Edit className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" onClick={() => setDeactivating(user)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Deactivate user" title="Deactivate">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                {!loading && filteredUsers.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-gray-500 py-8">No users found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Roles */}
        <div className="stat-card">
          <div className="section-header">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-50 rounded-lg">
                <Shield className="h-5 w-5 text-purple-600" aria-hidden="true" />
              </div>
              <div>
                <div className="section-title">Roles</div>
                <div className="section-subtitle">{roles.length} defined role{roles.length === 1 ? "" : "s"}</div>
              </div>
            </div>
            <button type="button" onClick={openCreateRole} className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Role
            </button>
          </div>

          <div className="relative mt-4 mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
            <input
              type="text"
              value={roleQuery}
              onChange={(e) => setRoleQuery(e.target.value)}
              placeholder="Search roles..."
              aria-label="Search roles"
              className="search-input pl-9"
            />
          </div>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Description</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading &&
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={`skeleton-${index}`}>
                      {Array.from({ length: 3 }).map((__, col) => (
                        <td key={col}><div className="h-4 bg-gray-100 rounded animate-pulse" /></td>
                      ))}
                    </tr>
                  ))}
                {!loading &&
                  filteredRoles.map((role) => (
                    <tr key={role.id}>
                      <td><span className="font-mono text-xs font-semibold">{role.name}</span></td>
                      <td className="text-sm text-gray-600">{role.description || "—"}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEditRole(role)} className="btn btn-ghost p-2" aria-label="Edit role" title="Edit">
                            <Edit className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" onClick={() => setDeletingRole(role)} className="btn btn-ghost p-2 text-red-500 hover:text-red-600" aria-label="Delete role" title="Delete">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                {!loading && filteredRoles.length === 0 && (
                  <tr><td colSpan={3} className="text-center text-gray-500 py-8">No roles found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* User modal */}
      {showUserModal && (
        <Modal
          title={editingUser ? `Edit user — ${editingUser.email}` : "Add User"}
          onClose={() => setShowUserModal(false)}
          maxWidth="max-w-md"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setShowUserModal(false)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleSaveUser} disabled={busy}>{busy ? "Saving..." : editingUser ? "Save Changes" : "Create User"}</button>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="user-name">Name</label>
              <input id="user-name" className="input" value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Full name" autoFocus />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="user-email">Email *</label>
              <input id="user-email" type="email" className="input" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} placeholder="name@company.com" required />
            </div>
            {!editingUser && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="user-password">Password *</label>
                <input id="user-password" type="password" className="input" value={userPassword} onChange={(e) => setUserPassword(e.target.value)} placeholder="Min. 6 characters" autoComplete="new-password" required />
                <p className="text-xs text-gray-500 mt-1">Stored as a scrypt "salt:hash" — never shown again.</p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="user-role">Role</label>
              <select id="user-role" className="input" value={userRole} onChange={(e) => setUserRole(e.target.value as any)}>
                {ROLE_OPTIONS.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-3">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={userIsActive} onChange={(e) => setUserIsActive(e.target.checked)} />
              <span className="text-sm font-medium text-gray-700">Active</span>
            </label>
          </div>
        </Modal>
      )}

      {/* Deactivate user confirm */}
      {deactivating && (
        <ConfirmDialog
          title="Deactivate user"
          message={`Deactivate ${deactivating.email}? They will no longer be able to log in. The last active SUPER_ADMIN cannot be deactivated.`}
          confirmLabel="Deactivate"
          loading={busy}
          onConfirm={handleDeactivateUser}
          onCancel={() => setDeactivating(null)}
        />
      )}

      {/* Role modal */}
      {showRoleModal && (
        <Modal
          title={editingRole ? `Edit role — ${editingRole.name}` : "Add Role"}
          onClose={() => setShowRoleModal(false)}
          maxWidth="max-w-md"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setShowRoleModal(false)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleSaveRole} disabled={busy}>{busy ? "Saving..." : editingRole ? "Save Changes" : "Create Role"}</button>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="role-name">Role</label>
              <select id="role-name" className="input" value={roleName} onChange={(e) => setRoleName(e.target.value as any)} disabled={Boolean(editingRole)}>
                {ROLE_OPTIONS.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
              {editingRole && (
                <p className="text-xs text-gray-500 mt-1">Role names are tied to user accounts and cannot be renamed here.</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="role-desc">Description</label>
              <textarea id="role-desc" className="input" rows={3} value={roleDescription} onChange={(e) => setRoleDescription(e.target.value)} placeholder="What can this role do?" autoFocus />
            </div>
          </div>
        </Modal>
      )}

      {/* Delete role confirm */}
      {deletingRole && (
        <ConfirmDialog
          title="Delete role"
          message={`Delete role ${deletingRole.name}? Roles assigned to users cannot be deleted.`}
          confirmLabel="Delete"
          loading={busy}
          onConfirm={handleDeleteRole}
          onCancel={() => setDeletingRole(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
