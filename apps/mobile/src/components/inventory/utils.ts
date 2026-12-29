import { asText, groupPriceOf, retailPriceOf, type ProductRow } from "../../lib/inventory-model";
import type { InventoryRow } from "./types";

export const rowId = (row: InventoryRow) => asText(row.id);
export const currentDate = () => new Date().toISOString().slice(0, 10);
export const sourcePaymentToken = (id: string) => `[src:purchase:${id}]`;
export const purchaseReturnReference = (purchase: InventoryRow) =>
  `RTN ${asText(purchase.purchase_no)} [purchase:${rowId(purchase)}]`;

export const productPrice = (product: InventoryRow, key: string) =>
  groupPriceOf(product[key], retailPriceOf(product as ProductRow));
