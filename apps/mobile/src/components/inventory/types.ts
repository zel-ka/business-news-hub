import type { ImagePickerAsset } from "expo-image-picker";

export type InventorySection =
  | "products"
  | "categories"
  | "suppliers"
  | "warehouses"
  | "purchases"
  | "stock"
  | "transfers"
  | "movements"
  | "expiring"
  | "overview";

export type InventoryRow = Record<string, unknown>;

export type PurchaseLine = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
};

export type ProductPhoto = ImagePickerAsset;
