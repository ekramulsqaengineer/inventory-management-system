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

interface KPICardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  className?: string;
  trend?: { up: boolean; percentage: number } | null;
  /** Optional visual variant (kept for compatibility with existing usages). */
  variant?: "primary" | "success" | "info" | "warning" | "danger";
}

export function KPICard({
  title,
  value,
  icon: Icon,
  className,
  trend,
}: KPICardProps) {
  return (
    <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm hover:shadow-md transition-shadow group-hover:-translate-y-1 cursor-default">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Icon className="h-6 w-6 text-gray-500 group-hover:text-primary transition-colors" />
          <div>
            <p className="text-sm text-gray-500 uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-medium text-gray-900">{typeof value === "number" ? value : value}</p>
          </div>
        </div>
        <div className="self-center flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
          {trend && (
            <div className="flex items-center gap-1 px-2 py-1 rounded bg-green-100 text-green-800 text-xs font-medium">
              <TrendingUp className="h-3 w-3" />
              <span>{trend.percentage}%</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ChartCardProps {
  title: string;
  data: any[];
  chartType: "bar" | "line";
  /** Optional axis keys (kept for compatibility with existing usages). */
  xKey?: string;
  yKey?: string;
}

export function ChartCard({
  title,
  data,
  chartType,
}: ChartCardProps) {
  // This would use Recharts in the actual implementation
  return (
    <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
      <h3 className="text-lg font-medium text-gray-900 mb-4">{title}</h3>
      <p className="text-sm text-gray-500">
        {chartType === "bar" ? "Bar chart placeholder" : "Line chart placeholder"}
      </p>
    </div>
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