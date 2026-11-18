"use client";

import { useState, useEffect } from "react";
import { Menu } from "lucide-react";
import Sidebar from "./Sidebar";
import { getCompanySettings, defaultCompanySettings, resolveCopyright, type CompanySettingsData } from "@/lib/company-settings";

/**
 * Shared application shell: fixed sidebar (desktop), slide-in drawer +
 * overlay (mobile) and the scrollable main content region.
 * Every routed page wraps its content in this component so navigation
 * stays consistent across the app.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [company, setCompany] = useState<CompanySettingsData>({ ...defaultCompanySettings });

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getCompanySettings()
        .then((data) => {
          if (!cancelled) setCompany(data);
        })
        .catch(() => {
          /* keep defaults */
        });
    load();
    window.addEventListener("company-settings-updated", load);
    return () => {
      cancelled = true;
      window.removeEventListener("company-settings-updated", load);
    };
  }, []);

  const brandName = company.companyName?.trim() || "Inventory";
  const copyright = resolveCopyright(company);
  const websiteLink = company.footerLink?.trim();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Content column, offset by the fixed sidebar width on md+ */}
      <div className="md:pl-64 flex-1 flex flex-col">
        {/* Mobile top bar with drawer toggle */}
        <div className="md:hidden sticky top-0 z-30 flex items-center gap-3 h-14 px-4 bg-white border-b border-gray-200">
          <button
            type="button"
            className="mobile-menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            aria-controls="mobile-sidebar"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>Menu</span>
          </button>
          <span className="text-base font-bold text-gray-900 tracking-tight truncate">{brandName}</span>
        </div>

        <main className="p-4 md:p-6 lg:p-8 overflow-y-auto flex-1">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>

        {/* Footer — driven by the saved company settings */}
        {(company.showCopyright || company.footerMessage) && (
          <footer className="border-t border-gray-200 bg-white px-4 md:px-6 lg:px-8 py-4">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-gray-500">
              <div className="flex items-center gap-3 min-w-0">
                {company.showLogoInFooter && company.logoPath && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={company.logoPath}
                    alt={`${brandName} logo`}
                    className="h-5 w-auto object-contain flex-shrink-0"
                  />
                )}
                {company.showCopyright && (
                  <span className="truncate">{copyright}</span>
                )}
              </div>
              <div className="flex items-center gap-4 min-w-0">
                {company.footerMessage && (
                  <span className="truncate">{company.footerMessage}</span>
                )}
                {websiteLink && (
                  <a
                    href={websiteLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Visit website
                  </a>
                )}
              </div>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
