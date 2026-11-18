/**
 * Centralized access to the application's company profile & branding settings.
 *
 * - `CompanySettingsData` is the shared type used by the API, the settings page,
 *   the sidebar and the app shell footer.
 * - The client getter caches the settings in-memory per page load and exposes
 *   `invalidateCompanySettings()` so editors see their changes immediately.
 * - NO secrets/server-only code in this module — it is imported by client components.
 */

export interface CompanySettingsData {
  companyName: string;
  companyLegalName: string | null;
  logoPath: string | null;
  companyEmail: string | null;
  contactPerson: string | null;
  businessRegistrationNumber: string | null;
  taxRegistrationNumber: string | null;
  website: string | null;

  phone: string | null;
  altPhone: string | null;

  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  postalCode: string | null;

  taxRate: number;
  currency: string;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  financialYearStart: string;

  invoicePrefix: string;
  purchaseOrderPrefix: string;
  grnPrefix: string;
  invoiceFooter: string | null;
  termsConditions: string | null;
  signatoryName: string | null;
  signatoryDesignation: string | null;

  copyrightText: string | null;
  copyrightYear: number;
  footerMessage: string | null;
  footerLink: string | null;
  showLogoInFooter: boolean;
  showCopyright: boolean;
}

export const defaultCompanySettings: CompanySettingsData = {
  companyName: "Inventory Management System",
  companyLegalName: null,
  logoPath: null,
  companyEmail: null,
  contactPerson: null,
  businessRegistrationNumber: null,
  taxRegistrationNumber: null,
  website: null,

  phone: null,
  altPhone: null,

  address: null,
  city: null,
  state: null,
  country: "Bangladesh",
  postalCode: null,

  taxRate: 0,
  currency: "BDT",
  timezone: "Asia/Dhaka",
  dateFormat: "DD/MM/YYYY",
  numberFormat: "en-BD",
  financialYearStart: "04-01",

  invoicePrefix: "INV-",
  purchaseOrderPrefix: "PO-",
  grnPrefix: "GRN-",
  invoiceFooter: null,
  termsConditions: null,
  signatoryName: null,
  signatoryDesignation: null,

  copyrightText: null,
  copyrightYear: new Date().getFullYear(),
  footerMessage: null,
  footerLink: null,
  showLogoInFooter: true,
  showCopyright: true,
};

/** Fill any missing fields with defaults so consumers never crash on partial payloads. */
export function mergeCompanySettings(data: Partial<CompanySettingsData> | null | undefined): CompanySettingsData {
  return { ...defaultCompanySettings, ...(data ?? {}) };
}

/** Resolve the copyright line shown in footers/print layouts. Supports {year} and {companyName} tokens. */
export function resolveCopyright(settings: CompanySettingsData): string {
  const raw = settings.copyrightText?.trim();
  const year = settings.copyrightYear ?? new Date().getFullYear();
  const name = settings.companyName?.trim() || defaultCompanySettings.companyName;
  if (raw) {
    return raw
      .replaceAll("{year}", String(year))
      .replaceAll("{companyName}", name)
      .replaceAll("{companyLegalName}", settings.companyLegalName?.trim() || name);
  }
  return `Copyright © ${year} ${name}. All Rights Reserved.`;
}

let cache: CompanySettingsData | null = null;
let inflight: Promise<CompanySettingsData> | null = null;

/** Client-side fetch with in-memory caching (per page load). Falls back to defaults on failure. */
export async function getCompanySettings(): Promise<CompanySettingsData> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      if (!response.ok) return { ...defaultCompanySettings };
      const result = await response.json();
      const merged = mergeCompanySettings(result?.settings);
      cache = merged;
      return merged;
    } catch {
      return { ...defaultCompanySettings };
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Call after saving settings so every consumer re-fetches fresh data on next read. */
export function invalidateCompanySettings(): void {
  cache = null;
  inflight = null;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("company-settings-updated"));
  }
}
