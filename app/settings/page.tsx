import { redirect } from "next/navigation";
import { requireAuthAndPermission } from "@/lib/api-helpers";
import SettingsClient from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const auth = await requireAuthAndPermission(
    new Request("http://localhost/settings"),
    "SETTINGS_VIEW"
  );
  if (!auth.ok) {
    if (auth.response.status === 403) redirect("/dashboard");
    redirect("/login?from=/settings");
  }

  return <SettingsClient />;
}
