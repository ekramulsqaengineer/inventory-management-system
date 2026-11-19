"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

interface ModalProps {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  /** Optional max-width class override (default: max-w-2xl). */
  maxWidth?: string;
  footer?: React.ReactNode;
}

/**
 * Accessible modal dialog used across all CRUD modules.
 * - closes on Escape and on overlay click
 * - locks body scroll while open
 * - blocks duplicate submissions via the caller's disabled state
 */
export default function Modal({ title, children, onClose, maxWidth = "max-w-2xl", footer }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  // Always call the latest onClose from the document-level listener without
  // re-running the mount effect (re-running steals focus from form inputs).
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
    // Focus the dialog once on mount only. Depending on onClose here re-ran the
    // effect on every parent render, yanking focus out of inputs after each keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`bg-white rounded-xl shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col outline-none`}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-gray-200 flex-shrink-0">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="btn btn-ghost p-2"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="px-6 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-gray-200 flex-shrink-0">{footer}</div>}
      </div>
    </div>
  );
}
