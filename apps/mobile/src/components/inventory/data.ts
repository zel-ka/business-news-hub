import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  CalendarClock,
  Package,
  PackageCheck,
  Truck,
} from "lucide-react-native";
import type { InventoryCacheTable } from "../../lib/offline-db";
import type { InventoryRow, InventorySection } from "./types";

export type InventoryData = Record<InventoryCacheTable, InventoryRow[]>;

export const inventoryTables: InventoryCacheTable[] = [
  "products",
  "product_categories",
  "suppliers",
  "warehouses",
  "inventory_purchases",
  "inventory_purchase_items",
  "stock_transfers",
  "stock_movements",
  "stock_batches",
  "finance_accounts",
  "finance_payments",
];

export const blankInventoryData = (): InventoryData => ({
  products: [],
  product_categories: [],
  suppliers: [],
  warehouses: [],
  inventory_purchases: [],
  inventory_purchase_items: [],
  stock_transfers: [],
  stock_movements: [],
  stock_batches: [],
  finance_accounts: [],
  finance_payments: [],
});

export const inventoryTitles: Record<
  InventorySection,
  { title: string; subtitle: string; icon: typeof Package }
> = {
  products: { title: "Products", subtitle: "Catalogue, pricing and stock levels", icon: Package },
  categories: {
    title: "Categories",
    subtitle: "Group products for easier reporting",
    icon: Boxes,
  },
  suppliers: { title: "Suppliers", subtitle: "Vendors supplying your products", icon: Truck },
  warehouses: { title: "Warehouses", subtitle: "Storage locations for your stock", icon: Boxes },
  purchases: {
    title: "Purchases",
    subtitle: "Goods bought from suppliers — receiving adds stock",
    icon: PackageCheck,
  },
  stock: {
    title: "Stock & Adjustments",
    subtitle: "Record stock changes with an audit history",
    icon: Boxes,
  },
  transfers: {
    title: "Transfers",
    subtitle: "Move stock between warehouses",
    icon: ArrowLeftRight,
  },
  movements: {
    title: "Stock Movement",
    subtitle: "Read-only history of every stock change",
    icon: ArrowLeftRight,
  },
  expiring: {
    title: "Expiring Stock",
    subtitle: "Dated stock batches · tracking does not add or remove stock",
    icon: CalendarClock,
  },
  overview: {
    title: "Stock Overview",
    subtitle: "Live stock levels & low-stock alerts",
    icon: BarChart3,
  },
};
