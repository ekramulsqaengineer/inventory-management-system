"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Building2,
  Phone,
  MapPin,
  Coins,
  FileText,
  Copyright,
  Upload,
  Trash2,
  RefreshCw,
  Save,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Box,
  Image as ImageIcon,
} from "lucide-react";
import AppShell from "@/components/layout/AppShell";
import {
  defaultCompanySettings,
  invalidateCompanySettings,
  resolveCopyright,
  type CompanySettingsData,
} from "@/lib/company-settings";

type Tab = "profile" | "contact" | "address" | "financial" | "invoice" | "copyright";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "profile", label: "Company Profile", icon: Building2 },
  { id: "contact", label: "Contact Information", icon: Phone },
  { id: "address", label: "Address Information", icon: MapPin },
  { id: "financial", label: "Financial & Regional", icon: Coins },
  { id: "invoice", label: "Invoice & Documents", icon: FileText },
  { id: "copyright", label: "Copyright & Footer", icon: Copyright },
];

const TIMEZONES = [
  "Asia/Dhaka",
  "Asia/Kolkata",
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Singapore",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
];

const CURRENCIES = [
  { value: "BDT", label: "BDT — Bangladeshi Taka (৳)" },
  { value: "USD", label: "USD — US Dollar ($)" },
  { value: "INR", label: "INR — Indian Rupee (₹)" },
  { value: "EUR", label: "EUR — Euro (€)" },
  { value: "GBP", label: "GBP — British Pound (£)" },
];

const NUMBER_FORMATS = [
  { value: "en-BD", label: "en-BD (Bangladeshi)" },
  { value: "bn-BD", label: "bn-BD (বাংলা)" },
  { value: "en-US", label: "en-US (US)" },
  { value: "en-GB", label: "en-GB (British)" },
];

const FINANCIAL_YEAR_STARTS = [
  { value: "04-01", label: "1 April (BD fiscal year)" },
  { value: "01-01", label: "1 January (calendar year)" },
  { value: "07-01", label: "1 July" },
];

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

function inputClass(hasError?: boolean) {
  return `input ${hasError ? "border-red-500 ring-1 ring-red-500" : ""}`;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<CompanySettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("profile");

  // Logo state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Request failed with status ${response.status}`);
      }
      setSettings({ ...defaultCompanySettings, ...(result?.settings ?? {}) });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load company settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const setField = <K extends keyof CompanySettingsData>(key: K, value: CompanySettingsData[K]) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaved(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Save failed with status ${response.status}`);
      }
      setSettings({ ...defaultCompanySettings, ...(result?.settings ?? {}) });
      invalidateCompanySettings();
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // reset the input so the same file can be picked again
    event.target.value = "";
    if (!file || !settings) return;

    setLogoError(null);
    setSaved(false);

    // Client-side guardrails (server enforces them again)
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError(`"${file.name}" is too large (${(file.size / 1024 / 1024).toFixed(2)} MB). Maximum allowed is 2 MB.`);
      return;
    }
    const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setLogoError(`Unsupported file type "${ext}". Use PNG, JPG, JPEG or WEBP.`);
      return;
    }

    setLogoBusy(true);
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const response = await fetch("/api/settings/logo", {
        method: "POST",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Logo upload failed with status ${response.status}`);
      }
      setSettings({ ...settings, logoPath: result.logoPath ?? null });
      invalidateCompanySettings();
    } catch (err: unknown) {
      setLogoError(err instanceof Error ? err.message : "Logo upload failed");
    } finally {
      setLogoBusy(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!settings?.logoPath || logoBusy) return;
    setLogoBusy(true);
    setLogoError(null);
    try {
      const response = await fetch("/api/settings/logo", { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || `Logo removal failed with status ${response.status}`);
      }
      setSettings({ ...settings, logoPath: null });
      invalidateCompanySettings();
    } catch (err: unknown) {
      setLogoError(err instanceof Error ? err.message : "Failed to remove logo");
    } finally {
      setLogoBusy(false);
    }
  };

  if (loading || !settings) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center py-24">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4" />
          <p className="text-gray-500">Loading company settings...</p>
        </div>
      </AppShell>
    );
  }

  const copyrightPreview = resolveCopyright(settings);

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <span>Settings</span>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700">Company Profile</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Company Profile &amp; Branding</h1>
          <p className="text-gray-500 mt-1">
            Manage how your company appears across the system — sidebar, documents, reports and invoices.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn btn-outline" disabled={saving || logoBusy}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reload
          </button>
          <button type="submit" form="company-settings-form" className="btn btn-primary" disabled={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>

      {/* Status banners */}
      {error && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium">Could not save company settings</p>
            <p className="text-sm mt-1">{error}</p>
            <button type="button" onClick={load} className="btn btn-outline mt-3">Try again</button>
          </div>
        </div>
      )}
      {saved && (
        <div role="status" className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 mb-6">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
          <p className="font-medium">Company settings saved successfully. Changes are live across the app.</p>
        </div>
      )}

      <form id="company-settings-form" onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* Tab rail */}
        <nav className="xl:col-span-1 stat-card p-3 xl:sticky xl:top-6 self-start" aria-label="Settings sections">
          <ul className="flex xl:flex-col gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <li key={tab.id} className="flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={active ? "page" : undefined}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap xl:whitespace-normal ${
                      active ? "bg-blue-50 text-blue-700" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="hidden xl:block border-t border-gray-100 mt-3 pt-4 px-2">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <ShieldCheck className="h-4 w-4 text-blue-500" aria-hidden="true" />
              Changes are database-backed and persist across restarts.
            </div>
          </div>
        </nav>

        {/* Panels */}
        <div className="xl:col-span-3 stat-card p-6">
          {/* ===== TAB 1: COMPANY PROFILE & LOGO ===== */}
          {activeTab === "profile" && (
            <section aria-labelledby="tab-profile">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-blue-50 rounded-lg">
                  <Building2 className="h-5 w-5 text-blue-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-profile" className="text-lg font-semibold text-gray-900">Company Profile</h2>
                  <p className="text-sm text-gray-500">Legal identity and branding of your business</p>
                </div>
              </div>

              {/* Logo management */}
              <div className="mb-8">
                <label className="block text-sm font-medium text-gray-700 mb-2">Company Logo</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                  <div className="flex-shrink-0 h-28 w-28 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden">
                    {settings.logoPath ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={settings.logoPath}
                        alt={`${settings.companyName} logo`}
                        className="h-full w-full object-contain p-2"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-blue-600">
                        <Box className="h-10 w-10" aria-hidden="true" />
                        <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">Default</span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="btn btn-primary"
                        disabled={logoBusy}
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        {logoBusy ? "Uploading..." : settings.logoPath ? "Change Logo" : "Upload Logo"}
                      </button>
                      {settings.logoPath && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="btn btn-outline text-red-600 border-red-200 hover:bg-red-50"
                          disabled={logoBusy}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Remove
                        </button>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        onChange={handleLogoSelected}
                        className="hidden"
                        aria-label="Upload company logo"
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-2 leading-5">
                      PNG, JPG, JPEG or WEBP. Maximum file size <strong>2 MB</strong>.
                      <br />Logo appears in the sidebar and (optionally) the page footer.
                    </p>
                    {logoError && (
                      <p role="alert" className="flex items-center gap-2 text-xs text-red-600 mt-2">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                        {logoError}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label htmlFor="companyName" className="block text-sm font-medium text-gray-700 mb-1">Company Name <span className="text-red-500">*</span></label>
                  <input id="companyName" className={inputClass(!settings.companyName.trim())} required value={settings.companyName} onChange={(e) => setField("companyName", e.target.value)} placeholder="e.g. Acme Bangladesh Ltd" />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="companyLegalName" className="block text-sm font-medium text-gray-700 mb-1">Company Legal Name</label>
                  <input id="companyLegalName" className="input" value={settings.companyLegalName ?? ""} onChange={(e) => setField("companyLegalName", e.target.value)} placeholder="Registered legal entity name" />
                </div>
                <div>
                  <label htmlFor="companyEmail" className="block text-sm font-medium text-gray-700 mb-1">Company Email</label>
                  <input id="companyEmail" type="email" className="input" value={settings.companyEmail ?? ""} onChange={(e) => setField("companyEmail", e.target.value)} placeholder="info@company.com" />
                </div>
                <div>
                  <label htmlFor="website" className="block text-sm font-medium text-gray-700 mb-1">Website URL</label>
                  <input id="website" type="url" className="input" value={settings.website ?? ""} onChange={(e) => setField("website", e.target.value)} placeholder="https://www.company.com" />
                </div>
                <div>
                  <label htmlFor="businessRegistrationNumber" className="block text-sm font-medium text-gray-700 mb-1">Business Registration Number</label>
                  <input id="businessRegistrationNumber" className="input" value={settings.businessRegistrationNumber ?? ""} onChange={(e) => setField("businessRegistrationNumber", e.target.value)} placeholder="RJSC / Trade License no." />
                </div>
                <div>
                  <label htmlFor="taxRegistrationNumber" className="block text-sm font-medium text-gray-700 mb-1">Tax / VAT Registration Number</label>
                  <input id="taxRegistrationNumber" className="input" value={settings.taxRegistrationNumber ?? ""} onChange={(e) => setField("taxRegistrationNumber", e.target.value)} placeholder="TIN / BIN / VAT no." />
                </div>
              </div>
            </section>
          )}

          {/* ===== TAB 2: CONTACT INFORMATION ===== */}
          {activeTab === "contact" && (
            <section aria-labelledby="tab-contact">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-green-50 rounded-lg">
                  <Phone className="h-5 w-5 text-green-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-contact" className="text-lg font-semibold text-gray-900">Contact Information</h2>
                  <p className="text-sm text-gray-500">Who to reach, and how</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label htmlFor="contactPerson" className="block text-sm font-medium text-gray-700 mb-1">Contact Person</label>
                  <input id="contactPerson" className="input" value={settings.contactPerson ?? ""} onChange={(e) => setField("contactPerson", e.target.value)} placeholder="Primary point of contact" />
                </div>
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                  <input id="phone" type="tel" className="input" value={settings.phone ?? ""} onChange={(e) => setField("phone", e.target.value)} placeholder="+880 1XXX-XXXXXX" />
                </div>
                <div>
                  <label htmlFor="altPhone" className="block text-sm font-medium text-gray-700 mb-1">Alternative Phone</label>
                  <input id="altPhone" type="tel" className="input" value={settings.altPhone ?? ""} onChange={(e) => setField("altPhone", e.target.value)} placeholder="Secondary phone number" />
                </div>
              </div>
            </section>
          )}

          {/* ===== TAB 3: ADDRESS INFORMATION ===== */}
          {activeTab === "address" && (
            <section aria-labelledby="tab-address">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-purple-50 rounded-lg">
                  <MapPin className="h-5 w-5 text-purple-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-address" className="text-lg font-semibold text-gray-900">Address Information</h2>
                  <p className="text-sm text-gray-500">Registered office address</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-1">Company Address</label>
                  <textarea id="address" className="input" rows={3} value={settings.address ?? ""} onChange={(e) => setField("address", e.target.value)} placeholder="Street address, building, floor..." />
                </div>
                <div>
                  <label htmlFor="city" className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input id="city" className="input" value={settings.city ?? ""} onChange={(e) => setField("city", e.target.value)} placeholder="e.g. Dhaka" />
                </div>
                <div>
                  <label htmlFor="state" className="block text-sm font-medium text-gray-700 mb-1">State / Division</label>
                  <input id="state" className="input" value={settings.state ?? ""} onChange={(e) => setField("state", e.target.value)} placeholder="e.g. Dhaka Division" />
                </div>
                <div>
                  <label htmlFor="country" className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                  <input id="country" className="input" value={settings.country} onChange={(e) => setField("country", e.target.value)} placeholder="e.g. Bangladesh" />
                </div>
                <div>
                  <label htmlFor="postalCode" className="block text-sm font-medium text-gray-700 mb-1">Postal Code</label>
                  <input id="postalCode" className="input" value={settings.postalCode ?? ""} onChange={(e) => setField("postalCode", e.target.value)} placeholder="e.g. 1205" />
                </div>
              </div>
            </section>
          )}

          {/* ===== TAB 4: FINANCIAL & REGIONAL SETTINGS ===== */}
          {activeTab === "financial" && (
            <section aria-labelledby="tab-financial">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-amber-50 rounded-lg">
                  <Coins className="h-5 w-5 text-amber-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-financial" className="text-lg font-semibold text-gray-900">Financial &amp; Regional Settings</h2>
                  <p className="text-sm text-gray-500">Tax, currency, timezone and localization</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="taxRate" className="block text-sm font-medium text-gray-700 mb-1">Tax Rate (%)</label>
                  <input id="taxRate" type="number" min={0} max={100} step="0.01" className="input" value={settings.taxRate} onChange={(e) => setField("taxRate", parseFloat(e.target.value) || 0)} />
                  <p className="text-xs text-gray-500 mt-1">Applied to new documents that use the default tax rate.</p>
                </div>
                <div>
                  <label htmlFor="currency" className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                  <select id="currency" className="input" value={settings.currency} onChange={(e) => setField("currency", e.target.value as CompanySettingsData["currency"])}>
                    {CURRENCIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="timezone" className="block text-sm font-medium text-gray-700 mb-1">Timezone</label>
                  <select id="timezone" className="input" value={settings.timezone} onChange={(e) => setField("timezone", e.target.value)}>
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="dateFormat" className="block text-sm font-medium text-gray-700 mb-1">Date Format</label>
                  <select id="dateFormat" className="input" value={settings.dateFormat} onChange={(e) => setField("dateFormat", e.target.value as CompanySettingsData["dateFormat"])}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="numberFormat" className="block text-sm font-medium text-gray-700 mb-1">Number Format</label>
                  <select id="numberFormat" className="input" value={settings.numberFormat} onChange={(e) => setField("numberFormat", e.target.value)}>
                    {NUMBER_FORMATS.map((n) => (
                      <option key={n.value} value={n.value}>{n.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="financialYearStart" className="block text-sm font-medium text-gray-700 mb-1">Financial Year Start</label>
                  <select id="financialYearStart" className="input" value={settings.financialYearStart} onChange={(e) => setField("financialYearStart", e.target.value)}>
                    {FINANCIAL_YEAR_STARTS.map((fy) => (
                      <option key={fy.value} value={fy.value}>{fy.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-4 border-t border-gray-100 pt-4">
                Default currency for the system is <strong>BDT (৳)</strong> and the default timezone is <strong>Asia/Dhaka</strong>.
                Changing the currency here updates formatting app-wide; stored numeric values are never converted.
              </p>
            </section>
          )}

          {/* ===== TAB 5: INVOICE & DOCUMENT SETTINGS ===== */}
          {activeTab === "invoice" && (
            <section aria-labelledby="tab-invoice">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-indigo-50 rounded-lg">
                  <FileText className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-invoice" className="text-lg font-semibold text-gray-900">Invoice &amp; Document Settings</h2>
                  <p className="text-sm text-gray-500">Prefixes, footers, terms and signatory used on documents</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="invoicePrefix" className="block text-sm font-medium text-gray-700 mb-1">Invoice Prefix</label>
                  <input id="invoicePrefix" className="input" maxLength={20} value={settings.invoicePrefix} onChange={(e) => setField("invoicePrefix", e.target.value)} placeholder="INV-" />
                </div>
                <div>
                  <label htmlFor="purchaseOrderPrefix" className="block text-sm font-medium text-gray-700 mb-1">Purchase Order Prefix</label>
                  <input id="purchaseOrderPrefix" className="input" maxLength={20} value={settings.purchaseOrderPrefix} onChange={(e) => setField("purchaseOrderPrefix", e.target.value)} placeholder="PO-" />
                </div>
                <div>
                  <label htmlFor="grnPrefix" className="block text-sm font-medium text-gray-700 mb-1">GRN Prefix</label>
                  <input id="grnPrefix" className="input" maxLength={20} value={settings.grnPrefix} onChange={(e) => setField("grnPrefix", e.target.value)} placeholder="GRN-" />
                </div>
                <div className="md:col-span-3">
                  <label htmlFor="invoiceFooter" className="block text-sm font-medium text-gray-700 mb-1">Default Invoice Footer Message</label>
                  <textarea id="invoiceFooter" className="input" rows={2} value={settings.invoiceFooter ?? ""} onChange={(e) => setField("invoiceFooter", e.target.value)} placeholder="e.g. Thank you for your business!" />
                </div>
                <div className="md:col-span-3">
                  <label htmlFor="termsConditions" className="block text-sm font-medium text-gray-700 mb-1">Company Terms &amp; Conditions</label>
                  <textarea id="termsConditions" className="input" rows={5} value={settings.termsConditions ?? ""} onChange={(e) => setField("termsConditions", e.target.value)} placeholder="Terms printed on invoices, purchase orders and GRNs..." />
                </div>
                <div>
                  <label htmlFor="signatoryName" className="block text-sm font-medium text-gray-700 mb-1">Authorized Signatory Name</label>
                  <input id="signatoryName" className="input" value={settings.signatoryName ?? ""} onChange={(e) => setField("signatoryName", e.target.value)} placeholder="e.g. Rahim Uddin" />
                </div>
                <div>
                  <label htmlFor="signatoryDesignation" className="block text-sm font-medium text-gray-700 mb-1">Authorized Signatory Designation</label>
                  <input id="signatoryDesignation" className="input" value={settings.signatoryDesignation ?? ""} onChange={(e) => setField("signatoryDesignation", e.target.value)} placeholder="e.g. Managing Director" />
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-4 border-t border-gray-100 pt-4">
                These values are stored in the database and are ready to be used by print/PDF layouts for invoices, purchase orders and GRNs.
              </p>
            </section>
          )}

          {/* ===== TAB 6: COPYRIGHT & FOOTER ===== */}
          {activeTab === "copyright" && (
            <section aria-labelledby="tab-copyright">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-rose-50 rounded-lg">
                  <Copyright className="h-5 w-5 text-rose-600" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="tab-copyright" className="text-lg font-semibold text-gray-900">Copyright &amp; Footer</h2>
                  <p className="text-sm text-gray-500">Ownership notice and site footer shown on every page</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="copyrightYear" className="block text-sm font-medium text-gray-700 mb-1">Copyright Year</label>
                  <input id="copyrightYear" type="number" min={1970} max={9999} className="input" value={settings.copyrightYear} onChange={(e) => setField("copyrightYear", parseInt(e.target.value) || new Date().getFullYear())} />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="copyrightText" className="block text-sm font-medium text-gray-700 mb-1">Copyright Text</label>
                  <textarea id="copyrightText" className="input" rows={2} value={settings.copyrightText ?? ""} onChange={(e) => setField("copyrightText", e.target.value)} placeholder={`Copyright © ${settings.copyrightYear} ${settings.companyName.trim() || "Your Company"}. All Rights Reserved.`} />
                  <p className="text-xs text-gray-500 mt-1">
                    Leave blank to auto-generate. Supports tokens: <code>{"{year}"}</code>, <code>{"{companyName}"}</code>, <code>{"{companyLegalName}"}</code>.
                  </p>
                </div>
                <div>
                  <label htmlFor="footerMessage" className="block text-sm font-medium text-gray-700 mb-1">Footer Message</label>
                  <input id="footerMessage" className="input" value={settings.footerMessage ?? ""} onChange={(e) => setField("footerMessage", e.target.value)} placeholder="e.g. Managed with Inventory Management System" />
                </div>
                <div>
                  <label htmlFor="footerLink" className="block text-sm font-medium text-gray-700 mb-1">Company Website Link</label>
                  <input id="footerLink" type="url" className="input" value={settings.footerLink ?? ""} onChange={(e) => setField("footerLink", e.target.value)} placeholder="https://www.company.com" />
                </div>
                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 border border-gray-100 rounded-lg p-4 bg-gray-50">
                  <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
                    <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={settings.showLogoInFooter} onChange={(e) => setField("showLogoInFooter", e.target.checked)} />
                    Show logo in footer
                  </label>
                  <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
                    <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={settings.showCopyright} onChange={(e) => setField("showCopyright", e.target.checked)} />
                    Show copyright information
                  </label>
                </div>
              </div>

              {/* Live footer preview */}
              <div className="mt-6">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Footer preview</p>
                <div className="border border-gray-200 rounded-lg bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-gray-500">
                  <div className="flex items-center gap-3 min-w-0">
                    {settings.showLogoInFooter && settings.logoPath && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={settings.logoPath} alt="" className="h-5 w-auto object-contain" />
                    )}
                    {settings.showCopyright && <span className="truncate">{copyrightPreview}</span>}
                  </div>
                  <div className="flex items-center gap-4 min-w-0">
                    {settings.footerMessage && <span className="truncate">{settings.footerMessage}</span>}
                    {settings.footerLink && (
                      <span className="text-blue-600 whitespace-nowrap">{settings.footerLink.replace(/^https?:\/\//, "")}</span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Form footer actions (always visible) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-100 mt-6 pt-5">
            <p className="text-xs text-gray-400 flex items-center gap-2">
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Logo and settings are stored in PostgreSQL — they survive refresh and restarts.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={load}
                className="btn btn-outline"
                disabled={saving || logoBusy}
              >
                Reset Changes
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || logoBusy}>
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}

