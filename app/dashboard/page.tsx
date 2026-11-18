"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Box,
  Package,
  Folder,
  Search,
  Bell,
  User,
  TrendingUp,
  AlertTriangle,
  ChevronRight,
  CreditCard,
  Users,
} from "lucide-react";

import AppShell from "@/components/layout/AppShell";
import { KPICard, ChartCard } from "@/components/dashboard/KPIComponents";
import { formatCurrencyWhole } from "@/lib/format";
import { KPIData } from "@/lib/types";

export default function DashboardPage() {
  const [kpis, setKpis] = useState<KPIData | null>(null);
  const [loading, setLoading] = useState(true);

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

  // Mock monthly data for charts (since API returns empty arrays)
  const monthlyPurchaseData = [
    { month: "Jan", amount: 12400 },
    { month: "Feb", amount: 15800 },
    { month: "Mar", amount: 18200 },
    { month: "Apr", amount: 21000 },
    { month: "May", amount: 19500 },
    { month: "Jun", amount: 23500 },
  ];

  const monthlySalesData = [
    { month: "Jan", amount: 9800 },
    { month: "Feb", amount: 12500 },
    { month: "Mar", amount: 14800 },
    { month: "Apr", amount: 17200 },
    { month: "May", amount: 15900 },
    { month: "Jun", amount: 19800 },
  ];

  const recentActivities = [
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
  ];

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex-1">
          <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-blue-600 transition-colors">
              Dashboard
            </Link>
            <ChevronRight className="text-gray-300" aria-hidden="true" />
            <span>Overview</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Overview</h1>
          <p className="text-gray-500 mt-1">
            Manage your inventory, track stock levels, and view sales performance.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Search products, orders..."
              aria-label="Search products, orders"
              className="search-input pl-9"
            />
          </div>
          <button className="btn btn-ghost relative" aria-label="Notifications">
            <Bell className="h-5 w-5" aria-hidden="true" />
            <span className="absolute top-1 right-1 h-2 w-2 bg-red-500 rounded-full" />
          </button>
          <button className="btn btn-ghost" aria-label="Account">
            <User className="h-5 w-5" aria-hidden="true" />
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
              value={formatCurrencyWhole(kpis.totalInventoryValue)}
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
              data={monthlyPurchaseData}
              xKey="month"
              yKey="amount"
            />
            <ChartCard
              title="Monthly Sales"
              chartType="line"
              data={monthlySalesData}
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
                    <TrendingUp className="h-3 w-3 inline mr-1" aria-hidden="true" />
                    Active suppliers
                  </div>
                </div>
                <div className="p-3 bg-green-50 rounded-lg">
                  <Users className="h-6 w-6 text-green-600" aria-hidden="true" />
                </div>
              </div>
            </div>
            <div className="stat-card">
              <div className="flex items-center justify-between">
                <div>
                  <div className="stat-title">Total Customers</div>
                  <div className="stat-value">{kpis.totalCustomers}</div>
                  <div className="stat-subtitle text-blue-600">
                    <User className="h-3 w-3 inline mr-1" aria-hidden="true" />
                    Active customers
                  </div>
                </div>
                <div className="p-3 bg-blue-50 rounded-lg">
                  <User className="h-6 w-6 text-blue-600" aria-hidden="true" />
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
                  <AlertTriangle className="h-6 w-6 text-red-600" aria-hidden="true" />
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
                View All <ChevronRight className="h-3 w-3 ml-1" aria-hidden="true" />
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
                  {recentActivities.map((activity) => (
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

      {/* Empty state (shown when KPI data failed to load) */}
      {!loading && !kpis && (
        <div className="flex flex-col items-center justify-center py-20">
          <AlertTriangle className="h-8 w-8 text-yellow-500 mb-3" aria-hidden="true" />
          <p className="text-gray-700 font-medium">Dashboard data unavailable</p>
          <p className="text-gray-500 mt-1">
            The KPI service did not return any data. Please try refreshing the page.
          </p>
        </div>
      )}
    </AppShell>
  );
}

function Badge({
  variant,
  children,
}: {
  variant: "success" | "warning" | "danger" | "info";
  children: React.ReactNode;
}) {
  const variants = {
    success: "bg-green-50 text-green-700",
    warning: "bg-yellow-50 text-yellow-700",
    danger: "bg-red-50 text-red-700",
    info: "bg-blue-50 text-blue-700",
  };
  return <span className={`badge ${variants[variant]}`}>{children}</span>;
}
