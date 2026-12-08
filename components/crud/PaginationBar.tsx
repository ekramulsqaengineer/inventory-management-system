"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  /** Hide the bar when total is 0? Usually still show "0–0 of 0" per spec says "Empty result: 0–0 of 0" */
  showWhenEmpty?: boolean;
  className?: string;
  disabled?: boolean;
}

export default function PaginationBar({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  showWhenEmpty = true,
  className = "",
  disabled = false,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = total === 0 ? 0 : Math.min(safePage * pageSize, total);

  if (!showWhenEmpty && total === 0) return null;

  // Build page numbers to show: simple window around current
  const pages: number[] = [];
  const maxButtons = 7;
  if (totalPages <= maxButtons) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    // always show 1, last, and window around current
    let start = Math.max(1, safePage - 2);
    let end = Math.min(totalPages, safePage + 2);
    if (safePage <= 3) {
      start = 1;
      end = 5;
    } else if (safePage >= totalPages - 2) {
      start = totalPages - 4;
      end = totalPages;
    }
    for (let i = start; i <= end; i++) pages.push(i);
  }

  const canPrev = safePage > 1 && !disabled;
  const canNext = safePage < totalPages && !disabled;

  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-gray-600 ${className}`}
    >
      <div className="text-gray-600 whitespace-nowrap">
        {from}–{to} of {total.toLocaleString()}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className="p-1.5 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-500"
          onClick={() => canPrev && onPageChange(safePage - 1)}
          disabled={!canPrev}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        {pages[0] > 1 && (
          <>
            <button
              type="button"
              className={`min-w-[2.25rem] h-9 px-2 rounded-md text-sm ${safePage === 1 ? "border border-blue-500 text-blue-600 font-medium" : "text-gray-700 hover:bg-gray-100"}`}
              onClick={() => onPageChange(1)}
              disabled={disabled}
            >
              1
            </button>
            {pages[0] > 2 && <span className="px-1 text-gray-400">…</span>}
          </>
        )}

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className={`min-w-[2.25rem] h-9 px-2 rounded-md text-sm transition-colors ${
              p === safePage
                ? "border border-blue-500 text-blue-600 font-medium bg-white"
                : "text-gray-700 hover:bg-gray-100"
            } disabled:opacity-40 disabled:cursor-not-allowed`}
            onClick={() => onPageChange(p)}
            disabled={disabled}
          >
            {p}
          </button>
        ))}

        {pages[pages.length - 1] < totalPages && (
          <>
            {pages[pages.length - 1] < totalPages - 1 && <span className="px-1 text-gray-400">…</span>}
            <button
              type="button"
              className={`min-w-[2.25rem] h-9 px-2 rounded-md text-sm ${safePage === totalPages ? "border border-blue-500 text-blue-600 font-medium" : "text-gray-700 hover:bg-gray-100"}`}
              onClick={() => onPageChange(totalPages)}
              disabled={disabled}
            >
              {totalPages}
            </button>
          </>
        )}

        <button
          type="button"
          className="p-1.5 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-500"
          onClick={() => canNext && onPageChange(safePage + 1)}
          disabled={!canNext}
          aria-label="Next page"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {onPageSizeChange && (
        <div className="flex items-center justify-end">
          <select
            className="h-9 rounded-md border border-gray-300 bg-white px-2 pr-7 text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            disabled={disabled}
            aria-label="Rows per page"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / page
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
