"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Loader2,
  AlertTriangle,
  ShieldCheck,
  PackageCheck,
  Truck,
  BarChart3,
} from "lucide-react";

interface LoginFormProps {
  /** Where to send the user after a successful login (sanitized server-side). */
  from?: string;
}

export default function LoginForm({ from }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email: trimmedEmail, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || "Invalid email or password");
      }
      router.replace(from && from.startsWith("/") ? from : "/dashboard");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Unable to sign in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Branding panel — desktop only */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 text-white flex-col justify-between p-12 xl:p-16 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <div className="flex items-center justify-center h-11 w-11 rounded-xl bg-white/15 ring-1 ring-white/25">
            <Box className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-bold leading-tight">Inventory</p>
            <p className="text-xs text-blue-100 tracking-wide uppercase">Management System</p>
          </div>
        </div>

        <div className="relative">
          <p className="text-4xl xl:text-5xl font-bold leading-[1.15] tracking-tight">
            Every item,<br />
            every movement,<br />
            one place.
          </p>
          <p className="mt-6 text-blue-100 max-w-md leading-7">
            Track stock across warehouses, receive purchases, move inventory between
            locations and see exactly what is selling — all behind one secure sign-in.
          </p>
          <ul className="mt-10 space-y-4 text-blue-50">
            <li className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-blue-200 flex-shrink-0" aria-hidden="true" />
              <span>Role-based access for your whole team</span>
            </li>
            <li className="flex items-center gap-3">
              <PackageCheck className="h-5 w-5 text-blue-200 flex-shrink-0" aria-hidden="true" />
              <span>Purchase orders, GRNs and stock adjustments</span>
            </li>
            <li className="flex items-center gap-3">
              <Truck className="h-5 w-5 text-blue-200 flex-shrink-0" aria-hidden="true" />
              <span>Live stock levels in every warehouse</span>
            </li>
            <li className="flex items-center gap-3">
              <BarChart3 className="h-5 w-5 text-blue-200 flex-shrink-0" aria-hidden="true" />
              <span>Reports that show what needs attention</span>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-blue-200">
          © {new Date().getFullYear()} Inventory Management System
        </p>
      </div>

      {/* Sign-in panel */}
      <div className="flex-1 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          {/* Mobile brand */}
          <div className="flex items-center gap-3 mb-10 lg:hidden">
            <div className="flex items-center justify-center h-11 w-11 rounded-xl bg-blue-600">
              <Box className="h-6 w-6 text-white" aria-hidden="true" />
            </div>
            <div>
              <p className="text-lg font-bold text-gray-900 leading-tight">Inventory</p>
              <p className="text-xs text-gray-500 tracking-wide uppercase">Management System</p>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Sign in to continue</h1>
          <p className="mt-2 text-sm text-gray-500">
            Use your account credentials to access the inventory workspace.
          </p>

          {/* Error banner */}
          {error && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-800"
            >
              <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5 text-red-500" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">Unable to sign in</p>
                <p className="text-sm mt-0.5">{error}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  disabled={loading}
                  className="input pl-11 py-2.5"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  disabled={loading}
                  className="input pl-11 py-2.5 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  disabled={loading}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary w-full justify-center py-2.5 text-base">
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                  Sign in
                </>
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-gray-400 leading-5">
            Protected by role-based access control.<br />
            No account? Contact an administrator to get one.
          </p>
        </div>
      </div>
    </div>
  );
}
