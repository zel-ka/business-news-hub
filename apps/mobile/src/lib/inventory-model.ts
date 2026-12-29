export type ProductRow = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category: string | null;
  category_id: string | null;
  supplier_id: string | null;
  warehouse_id: string | null;
  description: string | null;
  image_path: string | null;
  selling_price: number | string | null;
  retail_price: number | string | null;
  wholesale_price: number | string | null;
  vip_price: number | string | null;
  corporate_price: number | string | null;
  cost_price: number | string | null;
  stock_quantity: number | string | null;
  reorder_level: number | string | null;
  active: boolean | null;
  expiry_warning_days?: number | string | null;
  [key: string]: unknown;
};

export type CategoryRow = { id: string; name: string; description: string | null };
export type SupplierRow = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  status: string;
};
export type WarehouseRow = {
  id: string;
  name: string;
  location: string | null;
  manager: string | null;
  capacity: number | string | null;
  status: string;
};
export type PurchaseRow = {
  id: string;
  purchase_no: string;
  supplier_id: string | null;
  supplier_name: string;
  warehouse_id: string | null;
  purchase_date: string;
  total: number | string;
  notes: string | null;
  status: string;
};
export type PurchaseItemRow = {
  id: string;
  purchase_id: string;
  product_id: string;
  product_name: string;
  quantity: number | string;
  unit_cost: number | string;
  line_total: number | string;
};
export type TransferRow = {
  id: string;
  product_id: string | null;
  product_name: string;
  from_warehouse_id: string | null;
  from_warehouse: string;
  to_warehouse_id: string | null;
  to_warehouse: string;
  quantity: number | string;
  notes: string | null;
  transfer_date: string;
  status: string;
};
export type MovementRow = {
  id: string;
  product_id: string | null;
  product_name: string;
  type: string;
  quantity: number | string;
  reference: string | null;
  notes: string | null;
  movement_date: string;
};
export type BatchRow = {
  id: string;
  product_id: string;
  batch_number: string;
  expiry_date: string;
  quantity: number | string;
  created_at?: string;
};
export type AccountRow = {
  id: string;
  name: string;
  account_number: string | null;
  payment_method: string;
  status: string;
};
export type FinancePaymentRow = {
  id: string;
  payment_type: string;
  payment_method: string;
  account_id: string | null;
  direction: string;
  amount: number | string;
  payment_date: string;
  reference: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  description: string | null;
  notes: string | null;
  status: string;
};

export const asNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const asText = (value: unknown) => (value == null ? "" : String(value));

export function retailPriceOf(product: ProductRow) {
  const retail = asNumber(product.retail_price);
  return retail > 0 ? retail : asNumber(product.selling_price);
}

export function groupPriceOf(value: unknown, retail: number) {
  const price = asNumber(value);
  return price > 0 ? price : retail;
}

export function stockStatus(product: ProductRow) {
  const stock = asNumber(product.stock_quantity);
  if (stock <= 0) return "Out of Stock";
  return stock <= asNumber(product.reorder_level) ? "Low Stock" : "In Stock";
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

const FILLER_WORDS = new Set(["ya", "wa", "za", "la", "cha", "vya", "na", "of", "the", "and", "a"]);

function initials(value: string, max = 3) {
  const words = value
    .replace(/[^A-Za-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word && !FILLER_WORDS.has(word.toLowerCase()));
  const letters = (
    words.length ? words.map((word) => word[0]!) : value.replace(/[^A-Za-z0-9]/g, "").split("")
  )
    .join("")
    .toUpperCase()
    .slice(0, max);
  return letters || "XX";
}

export function generateProductSku(businessName: string, productName: string, existing: string[]) {
  const prefix = `${initials(businessName || "Bizz")}-${initials(productName || "Product")}-`;
  const taken = new Set(existing.map((sku) => sku.trim().toUpperCase()));
  const used = existing
    .map((sku) => sku.trim().toUpperCase())
    .filter((sku) => sku.startsWith(prefix))
    .map((sku) => Number(sku.slice(prefix.length)))
    .filter(Number.isFinite);
  let next = (used.length ? Math.max(...used) : 0) + 1;
  while (taken.has(`${prefix}${String(next).padStart(4, "0")}`)) next += 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

export function expiryStatus(expiryDate: string, today: string, warningDays: number) {
  if (expiryDate < today) return "Expired";
  const days = Math.ceil(
    (new Date(`${expiryDate}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) /
      86_400_000,
  );
  return days <= warningDays ? "Expiring Soon" : "Valid";
}

export function linkedPurchasePayments(payments: FinancePaymentRow[], purchaseId: string) {
  const token = `[src:purchase:${purchaseId}]`;
  return payments.filter(
    (payment) =>
      payment.direction === "out" &&
      payment.status === "Completed" &&
      (payment.reference ?? "").includes(token),
  );
}
