"use client";

import { useEffect } from "react";
import { CheckCircle, AlertTriangle, X } from "lucide-react";

export type ToastType = "success" | "error";

export interface ToastData {
  message: string;
  type: ToastType;
}

/** Lightweight page-scoped toast notification (auto-dismisses). */
export default function Toast({ toast, onDismiss }: { toast: ToastData | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isSuccess = toast.type === "success";
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-[60] flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg max-w-md ${
        isSuccess ? "bg-green-50 border-green-200 text-green-900" : "bg-red-50 border-red-200 text-red-900"
      }`}
    >
      {isSuccess ? (
        <CheckCircle className="h-5 w-5 flex-shrink-0 text-green-600 mt-0.5" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-600 mt-0.5" aria-hidden="true" />
      )}
      <div className="flex-1">
        <p className="text-sm font-medium leading-6">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 hover:bg-black/5 rounded"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
