"use client";

import {
  Layout,
  LucideIcon,
  Users,
  Box,
  Package,
  Truck,
  BarChart2,
  Users2,
  Folder,
  FileText,
  FolderOpen,
  Settings,
  Shield,
  Mail,
  LogIn,
  LogOut,
  Circle,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  MapPin,
  Calendar,
  Phone,
  Mail as MailIcon,
  Home,
  CreditCard,
  BarChart,
  BarChart3,
  Globe,
  Image,
  Microscope,
  Palette,
  ShoppingBag,
  CalendarDays,
  Users as UsersAlt,
} from "lucide-react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart as ReBarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

interface KPICardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  className?: string;
  trend?: { up: boolean; percentage: number } | null;
  /** Optional visual variant (kept for compatibility with existing usages). */
  variant?: "primary" | "success" | "info" | "warning" | "danger";
  /** When set, the card is a link to this route and shows hover affordances. */
  href?: string;
}

const VARIANT_ICON_COLOR: Record<string, string> = {
  primary: "text-blue-600 bg-blue-50",
  success: "text-green-600 bg-green-50",
  info: "text-indigo-600 bg-indigo-50",
  warning: "text-yellow-600 bg-yellow-50",
  danger: "text-red-600 bg-red-50",
};

export function KPICard({
  title,
  value,
  icon: Icon,
  className,
  trend,
  variant = "primary",
  href,
}: KPICardProps) {
  const interactive = Boolean(href);
  const body = (
    <div
      className={`bg-white rounded-xl p-6 border border-gray-200 shadow-sm transition-all ${
        interactive ? "hover:shadow-md hover:-translate-y-0.5 cursor-pointer focus-within:ring-2 focus-within:ring-blue-500" : ""
      } ${className ?? ""}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2 rounded-lg flex-shrink-0 ${VARIANT_ICON_COLOR[variant]}`}>
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-gray-500 uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-semibold text-gray-900 mt-1">{value}</p>
          </div>
        </div>
        {trend && (
          <div className="self-start flex items-center gap-1 px-2 py-1 rounded bg-green-100 text-green-800 text-xs font-medium">
            {trend.up ? <TrendingUp className="h-3 w-3" aria-hidden="true" /> : <TrendingDown className="h-3 w-3" aria-hidden="true" />}
            <span>{trend.percentage}%</span>
          </div>
        )}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label={title}>
      {body}
    </Link>
  ) : (
    body
  );
}

export function SidebarMenuItem({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <a
      href={href}
      className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-gray-700 group hover:bg-gray-100 group-hover:text-primary transition-colors"
    >
      <Icon className="h-5 w-5" />
      <span>{label}</span>
    </a>
  );
}

export type ChartDatum = Record<string, string | number>;

interface ChartCardProps {
  title: string;
  data: ChartDatum[];
  chartType: "bar" | "line" | "pie";
  /** Optional axis keys (kept for compatibility with existing usages). */
  xKey?: string;
  yKey?: string;
  /** Optional colour series for pie charts. */
  colors?: string[];
  /** Optional tooltip formatter, e.g. (value) => `${value} units`. */
  tooltipFormatter?: (value: number, name?: string) => [string, string] | string;
  /** Navigate when a bar/point/pie segment is clicked. */
  onNavigate?: (datum: ChartDatum) => void;
  /** Optional unit suffix for axis labels (e.g. "BDT"). */
  unit?: string;
  /** Shown instead of the chart when `data` is empty. */
  emptyState?: React.ReactNode;
}

const DEFAULT_PIE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#84cc16", "#f97316"];

export function ChartCard({
  title,
  data,
  chartType,
  xKey = "month",
  yKey = "amount",
  colors = DEFAULT_PIE_COLORS,
  tooltipFormatter,
  onNavigate,
  unit,
  emptyState,
}: ChartCardProps) {
  const hasData = Array.isArray(data) && data.length > 0 && data.some((d) => Number(d[yKey] ?? 0) !== 0);

  const handleChartClick = (state: any) => {
    if (!onNavigate || !state) return;
    const payload: ChartDatum | undefined = state?.activePayload?.[0]?.payload ?? state?.payload ?? state;
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      onNavigate(payload as ChartDatum);
    }
  };

  const tooltip = (value: any, name: any): [React.ReactNode, React.ReactNode] => {
    if (tooltipFormatter) {
      const formatted = tooltipFormatter(Number(value) || 0, String(name ?? yKey));
      if (Array.isArray(formatted)) return [formatted[0], formatted[1]];
      return [formatted, String(name ?? yKey)];
    }
    return [typeof value === "number" ? value.toLocaleString() : String(value), String(name ?? yKey)];
  };

  return (
    <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-medium text-gray-900">{title}</h3>
        {unit && <span className="text-xs text-gray-400 uppercase tracking-wider">{unit}</span>}
      </div>

      {!hasData ? (
        <div className="flex flex-col items-center justify-center h-56 text-center px-4">
          <p className="text-sm text-gray-500">No data to display yet.</p>
          {emptyState && <div className="mt-2">{emptyState}</div>}
        </div>
      ) : chartType === "pie" ? (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey={yKey}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                outerRadius={78}
                strokeWidth={2}
                onClick={(entry: any) => {
                  const payload = entry?.payload ?? entry;
                  if (onNavigate && payload && typeof payload === "object") onNavigate(payload as ChartDatum);
                }}
                label={({ name, percent }: any) => `${name} (${Math.round((percent ?? 0) * 100)}%)`}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} cursor={onNavigate ? "pointer" : "default"} />
                ))}
              </Pie>
              <Tooltip formatter={tooltip as any} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : chartType === "bar" ? (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ReBarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%">
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
              <Tooltip formatter={tooltip as any} />
              <Bar dataKey={yKey} fill="#2563eb" radius={[6, 6, 0, 0]} onClick={(d: any) => onNavigate?.(d as ChartDatum)} cursor={onNavigate ? "pointer" : "default"} />
            </ReBarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={tooltip as any} />
              <Line type="monotone" dataKey={yKey} stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
