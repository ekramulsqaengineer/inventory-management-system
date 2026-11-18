import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Root always lands on the login page; authenticated users are forwarded from
// there straight to /dashboard by the login page itself.
export default function RootPage() {
  redirect("/login");
}
