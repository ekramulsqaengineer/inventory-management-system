import { redirect } from "next/navigation";

// Duplicate root page for the shadow tree; kept in sync with the active one.
export default function RootPage() {
  redirect("/login");
}
