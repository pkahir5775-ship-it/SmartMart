import {
  Award,
  BarChart3,
  Bell,
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  History,
  LayoutDashboard,
  LineChart,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TicketPercent,
  Truck,
  UserCheck,
  UserCog,
  Users,
  Warehouse
} from "lucide-react";
import { ROLES } from "./roles";

export const ADMIN_NAV_ITEMS = [
  {
    path: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Store sales, stock health, and operational overview."
  },
  {
    path: "/pos",
    label: "POS",
    icon: ShoppingCart,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
    implemented: true,
    description: "Product search, barcode scanning, cart, and preliminary GST totals."
  },
  {
    path: "/products",
    label: "Products",
    icon: Package,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Product catalog, SKUs, barcodes, MRP, selling price, and GST slabs."
  },
  {
    path: "/inventory",
    label: "Inventory",
    icon: Boxes,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Batch management, expiry tracking, stock levels, and adjustments."
  },
  {
    path: "/categories",
    label: "Categories",
    icon: FolderTree,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Hierarchical product categories and subcategories."
  },
  {
    path: "/suppliers",
    label: "Suppliers",
    icon: Truck,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Supplier directory, GSTIN details, and payable balances."
  },
  {
    path: "/purchases",
    label: "Purchases",
    icon: ShoppingBag,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Purchase orders, Goods Received Notes (GRN), and supplier payments."
  },
  {
    path: "/supplier-payments",
    label: "Supplier Payments",
    icon: CreditCard,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Track supplier balances, outstanding purchase bills, and payment history."
  },
  {
    path: "/customers",
    label: "Customers",
    icon: Users,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Manage customer profiles and view purchase history."
  },
  {
    path: "/sales",
    label: "Sales",
    icon: Receipt,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
    implemented: true,
    description: "Completed sales, saved receipt details, and printing."
  },
  {
    path: "/analytics",
    label: "Sales Analytics",
    icon: ChartNoAxesCombined,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Live sales summaries, trends, top products, and category analysis."
  },
  {
    path: "/cashier-report",
    label: "Cashier Sales",
    icon: UserCheck,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Date-filtered cashier revenue, transaction counts, and sale details."
  },
  {
    path: "/returns",
    label: "Returns",
    icon: RotateCcw,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
    implemented: true,
    description: "Invoice returns, stock restocking, and refund processing."
  },
  {
    path: "/reports",
    label: "Reports",
    icon: BarChart3,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Date-filtered sales totals and CSV reports."
  },
  {
    path: "/gst-report",
    label: "Detailed GST Report",
    icon: FileSpreadsheet,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Historical GST summaries, returns, and transaction details."
  },
  {
    path: "/stock-valuation",
    label: "Stock Valuation",
    icon: Warehouse,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Value remaining inventory from recorded purchase costs."
  },
  {
    path: "/profit-loss",
    label: "Profit & Loss Report",
    icon: LineChart,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Review revenue, cost coverage, expenses, and reported profit."
  },
  {
    path: "/employees",
    label: "Employee Requests",
    icon: UserCog,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Review staff signup requests and manage employee account status."
  },
  {
    path: "/audit-logs",
    label: "Audit Logs",
    icon: ClipboardList,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Inspect immutable user activity and important business changes."
  },
  {
    path: "/coupons",
    label: "Coupons",
    icon: TicketPercent,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Create promotional coupons and manage redemption limits."
  },
  {
    path: "/coupon-redemptions",
    label: "Coupon Redemptions",
    icon: History,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Review coupon redemption history and usage analytics."
  },
  {
    path: "/loyalty",
    label: "Loyalty Rules",
    icon: Award,
    roles: [ROLES.ADMIN],
    implemented: true,
    description: "Configure earning/redemption rules and manage customer points."
  },
  {
    path: "/notifications",
    label: "Notifications",
    icon: Bell,
    roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
    implemented: true,
    description: "Low-stock, expiry, sales, purchasing, and supplier payment updates."
  },
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    roles: [ROLES.ADMIN],
    implemented: false,
    description: "Store profile, GSTIN, and invoice numbering."
  }
];
