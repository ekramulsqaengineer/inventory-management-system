"use client";

import React, { useState, useEffect } from "react";

import {
  Home,
  Box,
  Package,
  Folder,
  Palette,
  Truck,
  Users,
  MapPin,
  TrendingUp,
  AlertTriangle,
  FileText,
  ChartBar,
  Settings,
  Search,
  Bell,
  User,
  TrendingDown,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Activity,
  CreditCard,
} from "lucide-react";

import { KPICard, ChartCard, SidebarMenuItem } from "../components/dashboard/KPIComponents";
import { KPIData } from "../lib/types";

interface SidebarMenuItemProps {
  href: string;
  icon: React.ElementType;
  label: string;
  active?: boolean;
}

function SidebarMenuItemNew({ href, icon: Icon, label, active = false }: SidebarMenuItemProps) {
  return (
    <a
      href={href}
      className={`flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-all duration-200 cursor-pointer border-transparent ${
        active
          ? "bg-blue-50 text-blue-600 border-r-2 border-blue-600"
          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
      }`}
    >
      <Icon className="h-5 w-5 flex-shrink-0" />
      <span>{label}</span>
    </a>
  );
}

export default function DashboardPage() {
  const [kpis, setKpis] = useState<KPIData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileOverlayOpen, setMobileOverlayOpen] = useState(false);

  useEffect(() => {
    const loadKPIs = async () => {
      try {
        const response = await fetch("/api/dashboard/kpis", {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`Failed to fetch KPIs: ${response.statusText}`);
        }
        const result = await response.json();
        setKpis(result.kpis);
      } catch (error) {
        console.error("Failed to load KPIs", error);
      } finally {
        setLoading(false);
      }
    };
    loadKPIs();
  }, []);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Mobile Overlay */}
      {mobileOverlayOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 opacity-100 pointer-events-auto"
          onClick={() => {
            setMobileOverlayOpen(false);
            setSidebarOpen(false);
          }}
        />
      )}

      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-shrink-0 w-64 min-h-screen bg-white border-r border-gray-200">
        <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-200">
          <Home className="h-7 w-7 text-blue-600" />
          <span className="text-xl font-bold text-gray-900 tracking-tight">Inventory</span>
        </div>
        <nav className="pt-4 pb-6">
          <SidebarMenuItemNew
            href="/dashboard"
            icon={Home}
            label="Dashboard"
            active={true}
          />
          <SidebarMenuItemNew href="/products" icon={Box} label="Products" />
          <SidebarMenuItemNew href="/categories" icon={Folder} label="Categories" />
          <SidebarMenuItemNew href="/brands" icon={Palette} label="Brands" />
          <SidebarMenuItemNew href="/units" icon={Truck} label="Units" />
          <SidebarMenuItemNew href="/suppliers" icon={Users} label="Suppliers" />
          <SidebarMenuItemNew href="/customers" icon={User} label="Customers" />
          <SidebarMenuItemNew href="/warehouses" icon={MapPin} label="Warehouses" />
          <SidebarMenuItemNew href="/stock-transfer" icon={TrendingUp} label="Stock Transfer" />
          <SidebarMenuItemNew href="/stock-adjustment" icon={AlertTriangle} label="Stock Adjustment" />
          <SidebarMenuItemNew href="/purchase" icon={Truck} label="Purchase" />
          <SidebarMenuItemNew href="/grn" icon={FileText} label="Goods Receiving" />
          <SidebarMenuItemNew href="/reports" icon={ChartBar} label="Reports" />
          <SidebarMenuItemNew href="/users" icon={Users} label="Users & Roles" />
          <SidebarMenuItemNew href="/settings" icon={Settings} label="Settings" />
          <SidebarMenuItemNew href="/settings" icon={LogOut} label="Sign Out" />
        </nav>
      </aside>

      {/* Mobile Sidebar Toggle Button */}
      <div className="md:hidden fixed left-0 top-0 z-50 p-3 bg-white border-b border-gray-200 w-full">
        <button
          onClick={() => {
            setSidebarOpen(true);
            setMobileOverlayOpen(true);
          }}
          className="mobile-menu-button"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Menu</span>
        </button>
      </div>

      {/* Mobile Sidebar Panel */}
      {sidebarOpen && (
        <div className="fixed left-0 top-0 h-full w-64 bg-white border-r border-gray-200 z-50 transform transition-transform duration-300">
          <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-200">
            <Home className="h-7 w-7 text-blue-600" />
            <span className="text-xl font-bold text-gray-900 tracking-tight">Inventory</span>
          </div>
          <nav className="pt-4 pb-6">
            <SidebarMenuItemNew href="/dashboard" icon={Home} label="Dashboard" active={true} />
            <SidebarMenuItemNew href="/products" icon={Box} label="Products" />
            <SidebarMenuItemNew href="/categories" icon={Folder} label="Categories" />
            <SidebarMenuItemNew href="/brands" icon={Palette} label="Brands" />
            <SidebarMenuItemNew href="/units" icon={Truck} label="Units" />
            <SidebarMenuItemNew href="/suppliers" icon={Users} label="Suppliers" />
            <SidebarMenuItemNew href="/customers" icon={User} label="Customers" />
            <SidebarMenuItemNew href="/warehouses" icon={MapPin} label="Warehouses" />
            <SidebarMenuItemNew href="/stock-transfer" icon={TrendingUp} label="Stock Transfer" />
            <SidebarMenuItemNew href="/stock-adjustment" icon={AlertTriangle} label="Stock Adjustment" />
            <SidebarMenuItemNew href="/purchase" icon={Truck} label="Purchase" />
            <SidebarMenuItemNew href="/grn" icon={FileText} label="Goods Receiving" />
            <SidebarMenuItemNew href="/reports" icon={ChartBar} label="Reports" />
            <SidebarMenuItemNew href="/users" icon={Users} label="Users & Roles" />
            <SidebarMenuItemNew href="/settings" icon={Settings} label="Settings" />
            <SidebarMenuItemNew href="/settings" icon={LogOut} label="Sign Out" />
          </nav>
          <button
            onClick={() => {
              setSidebarOpen(false);
              setMobileOverlayOpen(false);
            }}
            className="absolute bottom-4 left-5 w-full btn btn-ghost"
          >
            Close Menu
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div className="flex-1">
              <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
                <a href="/dashboard" className="hover:text-blue-600 transition-colors">
                  Dashboard
                </a>
                <ChevronRight className="text-gray-300" />
                <span>Overview</span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Inventory Overview</h1>
              <p className="text-gray-500 mt-1">
                Manage your inventory, track stock levels, and view sales performance.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <input
                  type="text"
                  placeholder="Search products, orders..."
                  className="search-input"
                />
              </div>
              <button className="btn btn-ghost relative">
                <Bell className="h-5 w-5" />
                <span className="absolute top-1 right-1 h-2 w-2 bg-red-500 rounded-full" />
              </button>
              <button className="btn btn-ghost">
                <User className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
              <p className="text-gray-500">Loading dashboard data...</p>
            </div>
          )}

          {!loading && kpis && (
            <>
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
                <KPICard
                  title="Total Products"
                  value={kpis.totalProducts}
                  icon={Box}
                  trend={{ up: true, percentage: 12 }}
                  variant="primary"
                />
                <KPICard
                  title="Total Categories"
                  value={kpis.totalCategories}
                  icon={Folder}
                  trend={{ up: true, percentage: 8 }}
                  variant="success"
                />
                <KPICard
                  title="Total Stock"
                  value={kpis.totalStock}
                  icon={Package}
                  trend={{ up: true, percentage: 15 }}
                  variant="info"
                />
                <KPICard
                  title="Total Inventory Value"
                  value={kpis.totalInventoryValue}
                  icon={CreditCard}
                  trend={{ up: true, percentage: 22 }}
                  variant="warning"
                />
                <KPICard
                  title="Low Stock Products"
                  value={kpis.lowStockProducts}
                  icon={AlertTriangle}
                  trend={{ up: false, percentage: 0 }}
                  variant="danger"
                />
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                <ChartCard
                  title="Monthly Purchases"
                  chartType="bar"
                  data={[
                    { month: "Jan", amount: 12400 },
                    { month: "Feb", amount: 15800 },
                    { month: "Mar", amount: 18200 },
                    { month: "Apr", amount: 21000 },
                    { month: "May", amount: 19500 },
                    { month: "Jun", amount: 23500 },
                  ]}
                  xKey="month"
                  yKey="amount"
                />
                <ChartCard
                  title="Monthly Sales"
                  chartType="line"
                  data={[
                    { month: "Jan", amount: 9800 },
                    { month: "Feb", amount: 12500 },
                    { month: "Mar", amount: 14800 },
                    { month: "Apr", amount: 17200 },
                    { month: "May", amount: 15900 },
                    { month: "Jun", amount: 19800 },
                  ]}
                  xKey="month"
                  yKey="amount"
                />
              </div>

              {/* Summary Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="stat-card">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="stat-title">Total Suppliers</div>
                      <div className="stat-value">{kpis.totalSuppliers}</div>
                      <div className="stat-subtitle text-green-600">
                        <TrendingUp className="h-3 w-3 inline mr-1" />
                        Active suppliers
                      </div>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg">
                      <Users className="h-6 w-6 text-green-600" />
                    </div>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="stat-title">Total Customers</div>
                      <div className="stat-value">{kpis.totalCustomers}</div>
                      <div className="stat-subtitle text-blue-600">
                        <User className="h-3 w-3 inline mr-1" />
                        Active customers
                      </div>
                    </div>
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <User className="h-6 w-6 text-blue-600" />
                    </div>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="stat-title">Out of Stock</div>
                      <div className="stat-value text-red-600">{kpis.outOfStockProducts}</div>
                      <div className="stat-subtitle text-gray-500">
                        Products with zero stock
                      </div>
                    </div>
                    <div className="p-3 bg-red-50 rounded-lg">
                      <AlertTriangle className="h-6 w-6 text-red-600" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Activities */}
              <div className="stat-card">
                <div className="section-header">
                  <div>
                    <div className="section-title">Recent Stock Activities</div>
                    <div className="section-subtitle">Latest inventory movements</div>
                  </div>
                  <button className="btn btn-ghost">
                    View All <ChevronRight className="h-3 w-3 ml-1" />
                  </button>
                </div>
                <div className="table-container mt-4">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Activity</th>
                        <th>Product</th>
                        <th>Quantity</th>
                        <th>Warehouse</th>
                        <th>Time</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          id: 1,
                          type: "Stock In",
                          product: "Wireless Mouse",
                          quantity: 50,
                          warehouse: "Main Warehouse",
                          time: "2 hours ago",
                          status: "success",
                        },
                        {
                          id: 2,
                          type: "Stock Out",
                          product: "Laptop Stand",
                          quantity: 12,
                          warehouse: "East Warehouse",
                          time: "4 hours ago",
                          status: "warning",
                        },
                        {
                          id: 3,
                          type: "Stock Adjustment",
                          product: "USB-C Cable",
                          quantity: -5,
                          warehouse: "Main Warehouse",
                          time: "6 hours ago",
                          status: "info",
                        },
                        {
                          id: 4,
                          type: "Stock Transfer",
                          product: "Mechanical Keyboard",
                          quantity: 25,
                          warehouse: "East → West",
                          time: "1 day ago",
                          status: "success",
                        },
                        {
                          id: 5,
                          type: "Stock Out",
                          product: "Webcam HD",
                          quantity: 8,
                          warehouse: "Main Warehouse",
                          time: "2 days ago",
                          status: "warning",
                        },
                      ].map((activity) => (
                        <tr key={activity.id}>
                          <td className="font-medium">{activity.type}</td>
                          <td>{activity.product}</td>
                          <td>{activity.quantity}</td>
                          <td>{activity.warehouse}</td>
                          <td>{activity.time}</td>
                          <td>
                            <Badge variant={activity.status as "success" | "warning" | "info"}>
                              {activity.status.charAt(0).toUpperCase() + activity.status.slice(1)}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Empty state */}
          {!kpis && (
            <div className="flex flex-col items-center justify-center py-20">
              <p className="text-gray-500">Loading dashboard data...</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Badge({ variant, children }: { variant: "success" | "warning" | "danger" | "info"; children: React.ReactNode }) {
  const variants = {
    success: "bg-green-50 text-green-700",
    warning: "bg-yellow-50 text-yellow-700",
    danger: "bg-red-50 text-red-700",
    info: "bg-blue-50 text-blue-700",
  };
  return (
    <span className={`badge ${variants[variant]}`}>{children}</span>
  );
}

function SmallBadge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${className}`}>
      {children}
    </span>
  );
}
