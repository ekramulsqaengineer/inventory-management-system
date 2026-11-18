import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import LoginForm from "@/components/auth/LoginForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign in — Inventory Management System",
  description: "Secure sign-in for the Inventory Management System",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const session = verifySessionToken(token);
  if (session) {
    // Authenticated users never see the login page again.
    redirect("/dashboard");
  }

  const { from } = await searchParams;
  const destination = typeof from === "string" && from.startsWith("/") ? from : undefined;
  return <LoginForm from={destination} />;
}
