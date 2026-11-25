import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/api-helpers";
import UsersClient from "./UsersClient";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const auth = await requireAuth(new Request("http://localhost/users"));
  if (!auth.ok) {
    redirect("/login?from=/users");
  }

  // Page shows Users & Roles; sidebar gate is anyOf USER_VIEW/ROLE_VIEW.
  // Enforce authoritative DB-backed effective permissions (not token claims).
  if (!auth.effectivePerms.has("USER_VIEW") && !auth.effectivePerms.has("ROLE_VIEW")) {
    redirect("/dashboard");
  }

  return <UsersClient />;
}
