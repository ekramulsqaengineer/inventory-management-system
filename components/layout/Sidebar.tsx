"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getCompanySettings, defaultCompanySettings, type CompanySettingsData } from "@/lib/company-settings";
import {
  Home,
  Box,
  Folder,
  Palette,
  Truck,
  Users,
  User,
  MapPin,
  TrendingUp,
  AlertTriangle,
  FileText,
  ChartBar,
  ShoppingCart,
  Settings,
  LogOut,
  ChevronDown,
} from "lucide-react";

export interface SidebarMenuItem {
  label: string;
  /** Route for leaf items. Parent (group) items with children omit href. */
  href?: string;
  icon: React.ElementType;
  /** Optional submenu. When present the item renders as an expandable group. */
  children?: SidebarMenuItem[];
}

/**
 * Single source of truth for the sidebar menu.
 * Mirrors the existing menu configuration — no routes were invented.
 * Items may declare `children` to become expandable parent groups; the
 * current configuration is flat, so nothing here renders as a group today.
 */
export const sidebarMenuItems: SidebarMenuItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: Home },
  { label: "Products", href: "/products", icon: Box },
  { label: "Categories", href: "/categories", icon: Folder },
  { label: "Brands", href: "/brands", icon: Palette },
  { label: "Units", href: "/units", icon: Truck },
  { label: "Suppliers", href: "/suppliers", icon: Users },
  { label: "Customers", href: "/customers", icon: User },
  { label: "Warehouses", href: "/warehouses", icon: MapPin },
  { label: "Stock Transfer", href: "/stock-transfer", icon: TrendingUp },
  { label: "Stock Adjustment", href: "/stock-adjustment", icon: AlertTriangle },
  { label: "Purchase", href: "/purchase", icon: Truck },
  { label: "Sales", href: "/sales", icon: ShoppingCart },
  { label: "Goods Receiving", href: "/grn", icon: FileText },
  { label: "Reports", href: "/reports", icon: ChartBar },
  { label: "Users & Roles", href: "/users", icon: Users },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Bottom-of-sidebar item. */
export const sidebarFooterItem: SidebarMenuItem = {
  label: "Sign Out",
  icon: LogOut,
};

function isPathActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function findPathToActive(
  items: SidebarMenuItem[],
  pathname: string,
  trail: string[] = []
): string[] | null {
  for (const item of items) {
    const key = item.href ?? item.label;
    if (item.href && isPathActive(pathname, item.href)) {
      return [...trail, key];
    }
    if (item.children) {
      const found = findPathToActive(item.children, pathname, [...trail, key]);
      if (found) return found;
    }
  }
  return null;
}

interface MenuEntryProps {
  item: SidebarMenuItem;
  pathname: string;
  expanded: Record<string, boolean>;
  onToggle: (key: string) => void;
  onNavigate: () => void;
  depth?: number;
}

function MenuEntry({ item, pathname, expanded, onToggle, onNavigate, depth = 0 }: MenuEntryProps) {
  const Icon = item.icon;

  // Parent (group) item with an expandable submenu
  if (item.children && item.children.length > 0) {
    const key = item.href ?? item.label;
    const childActive = item.children.some((child) => {
      if (child.href && isPathActive(pathname, child.href)) return true;
      if (child.children) {
        return child.children.some(
          (grandChild) => grandChild.href && isPathActive(pathname, grandChild.href)
        );
      }
      return false;
    });
    const isOpen = expanded[key] ?? childActive;
    const panelId = `submenu-${key.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;

    return (
      <li>
        <button
          type="button"
          className={`sidebar-item w-full text-left ${childActive ? "active" : ""}`}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => onToggle(key)}
        >
          <Icon aria-hidden="true" />
          <span className="flex-1">{item.label}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 flex-shrink-0 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        <ul
          id={panelId}
          className={`overflow-hidden transition-all duration-200 ${
            isOpen ? "max-h-96 opacity-100 mt-1" : "max-h-0 opacity-0"
          }`}
        >
          {item.children.map((child) => (
            <MenuEntry
              key={child.href ?? child.label}
              item={child}
              pathname={pathname}
              expanded={expanded}
              onToggle={onToggle}
              onNavigate={onNavigate}
              depth={depth + 1}
            />
          ))}
        </ul>
      </li>
    );
  }

  // Leaf item
  const href = item.href ?? "/";
  const active = isPathActive(pathname, href);
  return (
    <li className={depth > 0 ? "pl-6" : undefined}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`sidebar-item ${active ? "active" : ""}`}
      >
        <Icon aria-hidden="true" />
        <span>{item.label}</span>
      </Link>
    </li>
  );
}

interface SidebarProps {
  /** Mobile drawer open state (desktop sidebar is always visible on md+). */
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [signingOut, setSigningOut] = useState(false);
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
  }, [pathname]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } finally {
      onClose();
      router.replace("/login");
      router.refresh();
    }
  };

  // Close the mobile drawer and auto-expand groups whenever the route changes.
  useEffect(() => {
    onClose();
    const activePath = findPathToActive(sidebarMenuItems, pathname);
    if (activePath) {
      setExpanded((prev) => {
        const next = { ...prev };
        for (const key of activePath) next[key] = true;
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Escape key closes the mobile drawer.
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const toggleGroup = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !(prev[key] ?? false) }));

  const brandName = company.companyName?.trim() || "Inventory";
  const brand = (
    <Link
      href="/dashboard"
      onClick={onClose}
      className="flex items-center gap-2 px-5 py-5 border-b border-gray-200"
      aria-label={`${brandName} - Dashboard`}
      title={brandName}
    >
      {company.logoPath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={company.logoPath}
          alt={`${brandName} logo`}
          className="h-8 w-8 object-contain flex-shrink-0"
        />
      ) : (
        <Box className="h-7 w-7 text-blue-600 flex-shrink-0" aria-hidden="true" />
      )}
      <span className="text-xl font-bold text-gray-900 tracking-tight truncate">{brandName}</span>
    </Link>
  );

  const nav = (
    <nav aria-label="Main navigation" className="flex-1 overflow-y-auto pt-4 pb-6">
      <ul className="space-y-1 px-2">
        {sidebarMenuItems.map((item) => (
          <MenuEntry
            key={item.href ?? item.label}
            item={item}
            pathname={pathname}
            expanded={expanded}
            onToggle={toggleGroup}
            onNavigate={onClose}
          />
        ))}
      </ul>
    </nav>
  );

  const FooterIcon = sidebarFooterItem.icon;
  const footer = (
    <div className="border-t border-gray-200 pt-3 pb-5 px-2">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className="sidebar-item w-full text-left disabled:opacity-60"
        aria-label="Sign out"
      >
        <FooterIcon aria-hidden="true" />
        <span>{signingOut ? "Signing out..." : sidebarFooterItem.label}</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar — always visible on md and larger */}
      <aside
        className="hidden md:flex md:flex-col fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-gray-200"
        aria-label="Sidebar"
      >
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      {/* Mobile sidebar drawer */}
      <aside
        id="mobile-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-white border-r border-gray-200 transition-all duration-300 ease-in-out md:hidden ${
          open ? "translate-x-0 visible" : "-translate-x-full invisible"
        }`}
        aria-label="Sidebar"
        aria-hidden={!open}
      >
        {brand}
        {nav}
        {footer}
      </aside>
    </>
  );
}
