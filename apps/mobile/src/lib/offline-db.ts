import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { SQLiteDatabase } from "expo-sqlite";
import { supabase } from "./supabase";
import { readAllPages } from "./offline-rules";

const DB_KEY_NAME = "bizz.mobile.sqlite.key.v1";
const DB_SCHEMA_VERSION = 6;

export type SalesCacheTable =
  | "sales"
  | "sale_items"
  | "quotations"
  | "quotation_items"
  | "sales_orders"
  | "sales_order_items"
  | "sales_returns"
  | "sales_return_items"
  | "sales_payments"
  | "cash_register_shifts"
  | "profiles";

export type SalesLinePayload = {
  id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  tax_amount?: number;
  line_total: number;
};

export type MobileCompleteSale = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  amountPaid: number;
  paymentMethod: string;
  shiftId?: string;
  notes: string;
  items: SalesLinePayload[];
};

export type SalesOperation =
  | { kind: "quotation.upsert"; record: Record<string, unknown>; items: SalesLinePayload[] }
  | { kind: "quotation.status"; id: string; status: string }
  | { kind: "quotation.delete"; id: string }
  | { kind: "quotation.convert"; quotationId: string; sale: MobileCompleteSale }
  | { kind: "order.upsert"; record: Record<string, unknown>; items: SalesLinePayload[] }
  | { kind: "order.status"; id: string; status: string }
  | { kind: "order.delete"; id: string }
  | { kind: "order.fulfill"; orderId: string; sale: MobileCompleteSale }
  | {
      kind: "return.upsert";
      record: Record<string, unknown>;
      items: SalesLinePayload[];
    }
  | { kind: "return.approve"; id: string }
  | {
      kind: "return.refund";
      id: string;
      refundId: string;
      method: string;
      shiftId?: string;
    }
  | { kind: "return.delete"; id: string }
  | { kind: "invoice.delete"; id: string }
  | { kind: "draft.complete"; sale: MobileCompleteSale }
  | { kind: "payment.create"; record: Record<string, unknown> }
  | { kind: "payment.pending"; record: Record<string, unknown> }
  | { kind: "payment.delete"; id: string }
  | { kind: "customer.create"; record: Record<string, unknown> }
  | { kind: "cashShift.open"; record: Record<string, unknown> }
  | { kind: "cashShift.close"; record: Record<string, unknown> };

export type QueuedSalesOperation = {
  id: string;
  operation: SalesOperation;
  status: "pending" | "failed" | "synced";
  error: string;
  createdAt: string;
};

export type SalesCacheChange =
  | { table: SalesCacheTable; record: Record<string, unknown> }
  | { table: SalesCacheTable; recordId: string }
  | {
      catalogTable: "products" | "customers";
      record: Record<string, unknown>;
    }
  | {
      table: SalesCacheTable;
      parentColumn: "sale_id" | "quotation_id" | "order_id" | "return_id";
      parentId: string;
    };

export type CachedProduct = {
  id: string;
  name: string;
  description: string;
  sku: string;
  barcode: string;
  category: string;
  imagePath: string;
  sellingPrice: number;
  retailPrice: number;
  wholesalePrice: number;
  vipPrice: number;
  corporatePrice: number;
  taxRate: number;
  stockQuantity: number;
};

export type CachedCustomer = {
  id: string;
  name: string;
  phone: string;
  customerType: "retail" | "wholesale" | "vip" | "corporate";
  location?: string;
  status?: string;
  lifecycleStage?: string;
  source?: string;
};

export type DraftLine = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxAmount: number;
  lineTotal: number;
};

export type LocalSaleDraft = {
  id: string;
  invoiceNumber: string;
  isCompleted?: boolean;
  customerId: string;
  customerName: string;
  saleDate: string;
  notes?: string;
  priceGroup: CachedCustomer["customerType"];
  subtotal: number;
  taxAmount: number;
  discountAmount?: number;
  total: number;
  amountPaid?: number;
  paymentMethod?: string;
  shiftId?: string;
  items: DraftLine[];
};

export type QueuedDraft = {
  id: string;
  draft: LocalSaleDraft;
  status: "pending" | "failed" | "synced";
  error: string;
  createdAt: string;
};

export type LocalMediaUpload = {
  id: string;
  target: "product" | "document";
  targetId: string;
  category: string;
  name: string;
  mimeType: string;
  fileSize: number;
  base64: string;
  uploadedAt: string;
};

export type QueuedMediaUpload = {
  id: string;
  payload: LocalMediaUpload;
  status: "pending" | "failed" | "synced";
  error: string;
};

export type InventoryCacheTable =
  | "products"
  | "product_categories"
  | "suppliers"
  | "warehouses"
  | "inventory_purchases"
  | "inventory_purchase_items"
  | "stock_transfers"
  | "stock_movements"
  | "stock_batches"
  | "finance_accounts"
  | "finance_payments";

export type InventoryOperation =
  | {
      kind: "record.upsert";
      table: "products" | "product_categories" | "suppliers" | "warehouses" | "stock_transfers";
      record: Record<string, unknown>;
    }
  | {
      kind: "record.delete";
      table: "product_categories" | "suppliers" | "warehouses" | "stock_transfers";
      id: string;
    }
  | {
      kind: "product.delete";
      id: string;
    }
  | {
      kind: "purchase.upsert";
      record: Record<string, unknown>;
      items: Record<string, unknown>[];
    }
  | { kind: "purchase.delete"; id: string }
  | { kind: "purchase.receive"; id: string }
  | { kind: "purchase.return"; id: string }
  | {
      kind: "stock.adjust";
      movementId: string;
      productId: string;
      type: "Stock In" | "Stock Out" | "Adjustment";
      quantity: number;
      notes: string;
    }
  | { kind: "transfer.complete"; id: string }
  | { kind: "batch.create"; record: Record<string, unknown> }
  | { kind: "payment.create"; record: Record<string, unknown> };

export type InventoryCacheChange =
  | { table: InventoryCacheTable; record: Record<string, unknown> }
  | { table: InventoryCacheTable; recordId: string };

export type QueuedInventoryOperation = {
  id: string;
  operation: InventoryOperation;
  status: "pending" | "failed" | "synced";
  error: string;
  createdAt: string;
};

export async function initializeOfflineDatabase(db: SQLiteDatabase) {
  const cipher = await db.getFirstAsync<{ cipher_version: string }>("PRAGMA cipher_version");
  if (!cipher?.cipher_version) {
    throw new Error(
      "Encrypted storage is unavailable. Install an Android development build with SQLCipher enabled.",
    );
  }

  let key = await SecureStore.getItemAsync(DB_KEY_NAME);
  if (!key) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    await SecureStore.setItemAsync(DB_KEY_NAME, key);
  }
  if (!/^[a-f0-9]{64}$/i.test(key)) {
    throw new Error("The local database encryption key is invalid.");
  }

  await db.execAsync(`PRAGMA key = "x'${key}'"`);
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  const version = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  if (!version) throw new Error("Could not read the local database schema version.");
  if (version.user_version > DB_SCHEMA_VERSION) {
    throw new Error("This app version cannot open the newer local database.");
  }
  if (version.user_version === DB_SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (version.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE cache_records (
          owner_id TEXT NOT NULL,
          table_name TEXT NOT NULL CHECK (table_name IN ('products', 'customers')),
          record_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          PRIMARY KEY (owner_id, table_name, record_id)
        );
        CREATE TABLE sale_drafts (
          id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'failed', 'synced')),
          error TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          synced_at TEXT
        );
        CREATE INDEX sale_drafts_owner_status_idx ON sale_drafts(owner_id, status, created_at);
      `);
    }
    if (version.user_version < 2) {
      await db.execAsync(`
        CREATE TABLE media_uploads (
          id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'failed', 'synced')),
          error TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          synced_at TEXT
        );
        CREATE INDEX media_uploads_owner_status_idx ON media_uploads(owner_id, status, created_at);
      `);
    }
    if (version.user_version < 3) {
      await db.execAsync(`
        CREATE TABLE sales_cache_records (
          owner_id TEXT NOT NULL,
          table_name TEXT NOT NULL CHECK (table_name IN (
            'sales', 'sale_items', 'quotations', 'quotation_items',
            'sales_orders', 'sales_order_items', 'sales_returns',
            'sales_return_items', 'sales_payments', 'profiles'
          )),
          record_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          PRIMARY KEY (owner_id, table_name, record_id)
        );
        CREATE TABLE sales_sync_queue (
          id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'failed', 'synced')),
          error TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          synced_at TEXT
        );
        CREATE INDEX sales_cache_owner_table_idx
          ON sales_cache_records(owner_id, table_name, record_id);
        CREATE INDEX sales_sync_owner_status_idx
          ON sales_sync_queue(owner_id, status, created_at);
      `);
    }
    if (version.user_version < 4) {
      await db.execAsync(`
        CREATE TABLE sales_cache_records_v4 (
          owner_id TEXT NOT NULL,
          table_name TEXT NOT NULL CHECK (table_name IN (
            'sales', 'sale_items', 'quotations', 'quotation_items',
            'sales_orders', 'sales_order_items', 'sales_returns',
            'sales_return_items', 'sales_payments', 'cash_register_shifts',
            'profiles'
          )),
          record_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          PRIMARY KEY (owner_id, table_name, record_id)
        );
        INSERT INTO sales_cache_records_v4
          SELECT owner_id, table_name, record_id, payload, cached_at
          FROM sales_cache_records;
        DROP TABLE sales_cache_records;
        ALTER TABLE sales_cache_records_v4 RENAME TO sales_cache_records;
        CREATE INDEX sales_cache_owner_table_idx
          ON sales_cache_records(owner_id, table_name, record_id);
      `);
    }
    if (version.user_version < 5) {
      await db.execAsync(
        "ALTER TABLE sales_sync_queue ADD COLUMN local_changes TEXT NOT NULL DEFAULT '[]'",
      );
    }
    if (version.user_version < 6) {
      await db.execAsync(`
        CREATE TABLE inventory_cache_records (
          owner_id TEXT NOT NULL,
          table_name TEXT NOT NULL CHECK (table_name IN (
            'products', 'product_categories', 'suppliers', 'warehouses',
            'inventory_purchases', 'inventory_purchase_items', 'stock_transfers',
            'stock_movements', 'stock_batches', 'finance_accounts', 'finance_payments'
          )),
          record_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          cached_at TEXT NOT NULL,
          PRIMARY KEY (owner_id, table_name, record_id)
        );
        CREATE TABLE inventory_sync_queue (
          id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          payload TEXT NOT NULL,
          local_changes TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL CHECK (status IN ('pending', 'failed', 'synced')),
          error TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          synced_at TEXT
        );
        CREATE INDEX inventory_cache_owner_table_idx
          ON inventory_cache_records(owner_id, table_name, record_id);
        CREATE INDEX inventory_sync_owner_status_idx
          ON inventory_sync_queue(owner_id, status, created_at);
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${DB_SCHEMA_VERSION}`);
  });
}

type CacheTable = "products" | "customers";

const SALES_TABLES: SalesCacheTable[] = [
  "sales",
  "sale_items",
  "quotations",
  "quotation_items",
  "sales_orders",
  "sales_order_items",
  "sales_returns",
  "sales_return_items",
  "sales_payments",
  "cash_register_shifts",
  "profiles",
];

export async function refreshSalesWorkspace(db: SQLiteDatabase, ownerId: string) {
  const client = supabase;
  if (!client) throw new Error("Supabase is not configured.");
  const recordsByTable = await Promise.all(
    SALES_TABLES.map(async (table) => {
      const result =
        table === "profiles"
          ? await client
              .from("profiles")
              .select("id,business_name,full_name,phone,logo_path,business_address")
              .eq("id", ownerId)
              .maybeSingle()
          : { data: await readAllPages((from, to) => client.from(table).select("*").order("id").range(from, to)), error: null };
      if (result.error) throw result.error;
      return Array.isArray(result.data) ? result.data : result.data ? [result.data] : [];
    }),
  );

  await db.withTransactionAsync(async () => {
    const cachedAt = new Date().toISOString();
    for (let index = 0; index < SALES_TABLES.length; index += 1) {
      const table = SALES_TABLES[index]!;
      await db.runAsync(
        "DELETE FROM sales_cache_records WHERE owner_id = ? AND table_name = ?",
        ownerId,
        table,
      );
      for (const record of recordsByTable[index] ?? []) {
        if (typeof record.id !== "string") continue;
        await db.runAsync(
          "INSERT INTO sales_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
          ownerId,
          table,
          record.id,
          JSON.stringify(record),
          cachedAt,
        );
      }
    }
  });
  await reapplyLocalSalesOutbox(db, ownerId);
}

async function applySalesCacheChanges(
  db: SQLiteDatabase,
  ownerId: string,
  changes: SalesCacheChange[],
) {
  for (const change of changes) {
    if ("catalogTable" in change) {
      const recordId = change.record.id;
      if (typeof recordId !== "string" || !recordId) continue;
      await db.runAsync(
        "INSERT OR REPLACE INTO cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
        ownerId,
        change.catalogTable,
        recordId,
        JSON.stringify(change.record),
        new Date().toISOString(),
      );
    } else if ("record" in change) {
      const recordId = change.record.id;
      if (typeof recordId !== "string" || !recordId) continue;
      await db.runAsync(
        "INSERT OR REPLACE INTO sales_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
        ownerId,
        change.table,
        recordId,
        JSON.stringify(change.record),
        new Date().toISOString(),
      );
    } else if ("recordId" in change) {
      await db.runAsync(
        "DELETE FROM sales_cache_records WHERE owner_id = ? AND table_name = ? AND record_id = ?",
        ownerId,
        change.table,
        change.recordId,
      );
    } else {
      const rows = await db.getAllAsync<{ record_id: string; payload: string }>(
        "SELECT record_id, payload FROM sales_cache_records WHERE owner_id = ? AND table_name = ?",
        ownerId,
        change.table,
      );
      for (const row of rows) {
        const payload = JSON.parse(row.payload) as Record<string, unknown>;
        if (payload[change.parentColumn] !== change.parentId) continue;
        await db.runAsync(
          "DELETE FROM sales_cache_records WHERE owner_id = ? AND table_name = ? AND record_id = ?",
          ownerId,
          change.table,
          row.record_id,
        );
      }
    }
  }
}

export async function reapplyLocalSalesOutbox(db: SQLiteDatabase, ownerId: string) {
  const queued = await db.getAllAsync<{ local_changes: string }>(
    "SELECT local_changes FROM sales_sync_queue WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  const drafts = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM sale_drafts WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  await db.withTransactionAsync(async () => {
    for (const row of queued) {
      const changes = JSON.parse(row.local_changes) as SalesCacheChange[];
      await applySalesCacheChanges(db, ownerId, changes);
    }
    for (const row of drafts) {
      const draft = JSON.parse(row.payload) as LocalSaleDraft;
      const sale = {
        id: draft.id,
        invoice_number: draft.invoiceNumber,
        customer_id: draft.customerId || null,
        customer_name: draft.customerName,
        sale_date: draft.saleDate,
        subtotal: draft.subtotal,
        tax_amount: draft.taxAmount,
        discount_amount: draft.discountAmount ?? 0,
        total: draft.total,
        amount_paid: draft.isCompleted ? (draft.amountPaid ?? draft.total) : 0,
        payment_method: draft.paymentMethod ?? "cash",
        shift_id: draft.shiftId ?? null,
        status: draft.isCompleted ? "completed" : "draft",
        notes: draft.notes || `Created in Expo mobile app · ${draft.priceGroup} pricing`,
      };
      await db.runAsync(
        "INSERT OR REPLACE INTO sales_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, 'sales', ?, ?, ?)",
        ownerId,
        draft.id,
        JSON.stringify(sale),
        new Date().toISOString(),
      );
      for (const item of draft.items) {
        await db.runAsync(
          "INSERT OR REPLACE INTO sales_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, 'sale_items', ?, ?, ?)",
          ownerId,
          item.id,
          JSON.stringify({
            id: item.id,
            sale_id: draft.id,
            product_id: item.productId || null,
            product_name: item.productName,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            tax_amount: item.taxAmount,
            line_total: item.lineTotal,
          }),
          new Date().toISOString(),
        );
      }
    }
  });
}

export async function readSalesCache<T>(
  db: SQLiteDatabase,
  ownerId: string,
  table: SalesCacheTable,
): Promise<T[]> {
  const rows = await db.getAllAsync<{ payload: string }>(
    "SELECT payload FROM sales_cache_records WHERE owner_id = ? AND table_name = ? ORDER BY record_id",
    ownerId,
    table,
  );
  return rows.map((row) => JSON.parse(row.payload) as T);
}

export async function readSalesOperations(
  db: SQLiteDatabase,
  ownerId: string,
): Promise<QueuedSalesOperation[]> {
  const rows = await db.getAllAsync<{
    id: string;
    payload: string;
    status: QueuedSalesOperation["status"];
    error: string;
    created_at: string;
  }>(
    "SELECT id, payload, status, error, created_at FROM sales_sync_queue WHERE owner_id = ? ORDER BY created_at DESC, rowid DESC",
    ownerId,
  );
  return rows.map((row) => ({
    id: row.id,
    operation: JSON.parse(row.payload) as SalesOperation,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
  }));
}

export async function enqueueSalesOperation(
  db: SQLiteDatabase,
  ownerId: string,
  id: string,
  operation: SalesOperation,
  cacheChanges: SalesCacheChange[] = [],
) {
  await enqueueSalesOperations(db, ownerId, [{ id, operation, cacheChanges }]);
}

export async function enqueueSalesOperations(
  db: SQLiteDatabase,
  ownerId: string,
  operations: {
    id: string;
    operation: SalesOperation;
    cacheChanges?: SalesCacheChange[];
  }[],
) {
  await db.withTransactionAsync(async () => {
    for (const entry of operations) {
      const cacheChanges = entry.cacheChanges ?? [];
      await db.runAsync(
        "INSERT INTO sales_sync_queue (id, owner_id, payload, status, created_at, local_changes) VALUES (?, ?, ?, 'pending', ?, ?)",
        entry.id,
        ownerId,
        JSON.stringify(entry.operation),
        new Date().toISOString(),
        JSON.stringify(cacheChanges),
      );
      await applySalesCacheChanges(db, ownerId, cacheChanges);
    }
  });
}

async function upsertSalesRows(
  table: string,
  foreignKey: string,
  parentId: string,
  record: Record<string, unknown>,
  items: SalesLinePayload[],
) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const parent = await supabase.from(table).upsert(record, { onConflict: "id" });
  if (parent.error) throw parent.error;
  const childTable =
    foreignKey === "quotation_id"
      ? "quotation_items"
      : foreignKey === "order_id"
        ? "sales_order_items"
        : "sales_return_items";
  const cleared = await supabase.from(childTable).delete().eq(foreignKey, parentId);
  if (cleared.error) throw cleared.error;
  if (!items.length) return;
  const children = await supabase.from(childTable).upsert(
    items.map((item) => {
      const row = {
        id: item.id,
        [foreignKey]: parentId,
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.line_total,
      };
      return foreignKey === "return_id" ? row : { ...row, tax_amount: item.tax_amount ?? 0 };
    }),
    { onConflict: "id" },
  );
  if (children.error) throw children.error;
}

async function completeQueuedSale(sale: MobileCompleteSale) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const result = await supabase.rpc("complete_sale_from_mobile", {
    _sale_id: sale.id,
    _invoice_number: sale.invoiceNumber,
    _customer_id: sale.customerId || null,
    _customer_name: sale.customerName,
    _sale_date: sale.saleDate,
    _subtotal: sale.subtotal,
    _tax_amount: sale.taxAmount,
    _discount_amount: sale.discountAmount,
    _total: sale.total,
    _amount_paid: sale.amountPaid,
    _payment_method: sale.paymentMethod,
    _notes: sale.notes,
    _items: sale.items,
  });
  if (result.error) throw result.error;
  if (sale.shiftId) {
    const assigned = await supabase.rpc("assign_mobile_sale_cash_shift", {
      _sale_id: sale.id,
      _shift_id: sale.shiftId,
    });
    if (assigned.error) throw assigned.error;
  }
}

async function syncSalesOperation(operation: SalesOperation) {
  if (!supabase) throw new Error("Supabase is not configured.");
  switch (operation.kind) {
    case "quotation.upsert":
      await upsertSalesRows(
        "quotations",
        "quotation_id",
        String(operation.record.id),
        operation.record,
        operation.items,
      );
      return;
    case "quotation.status": {
      const result = await supabase
        .from("quotations")
        .update({ status: operation.status })
        .eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "quotation.delete": {
      const result = await supabase.from("quotations").delete().eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "quotation.convert": {
      await completeQueuedSale(operation.sale);
      const result = await supabase
        .from("quotations")
        .update({ status: "Accepted" })
        .eq("id", operation.quotationId);
      if (result.error) throw result.error;
      return;
    }
    case "order.upsert":
      await upsertSalesRows(
        "sales_orders",
        "order_id",
        String(operation.record.id),
        operation.record,
        operation.items,
      );
      return;
    case "order.status": {
      const result = await supabase
        .from("sales_orders")
        .update({ status: operation.status })
        .eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "order.delete": {
      const result = await supabase.from("sales_orders").delete().eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "order.fulfill": {
      await completeQueuedSale(operation.sale);
      const result = await supabase
        .from("sales_orders")
        .update({ status: "Fulfilled" })
        .eq("id", operation.orderId);
      if (result.error) throw result.error;
      return;
    }
    case "return.upsert":
      await upsertSalesRows(
        "sales_returns",
        "return_id",
        String(operation.record.id),
        operation.record,
        operation.items,
      );
      return;
    case "return.approve": {
      const result = await supabase.rpc("approve_sales_return_from_mobile", {
        _return_id: operation.id,
      });
      if (result.error) throw result.error;
      return;
    }
    case "return.refund": {
      const result = await supabase.rpc("refund_sales_return_from_mobile", {
        _return_id: operation.id,
        _refund_id: operation.refundId,
        _method: operation.method,
        _shift_id: operation.shiftId ?? null,
      });
      if (result.error) throw result.error;
      return;
    }
    case "return.delete": {
      const result = await supabase.from("sales_returns").delete().eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "invoice.delete": {
      const result = await supabase.from("sales").delete().eq("id", operation.id);
      if (result.error) throw result.error;
      return;
    }
    case "draft.complete":
      await completeQueuedSale(operation.sale);
      return;
    case "payment.create": {
      const result = await supabase.rpc("record_sales_payment_from_mobile", {
        _payment_id: operation.record.id,
        _sale_id: operation.record.sale_id,
        _payment_date: operation.record.payment_date,
        _amount: operation.record.amount,
        _method: operation.record.method,
        _reference: operation.record.reference,
        _notes: operation.record.notes,
      });
      if (result.error) throw result.error;
      if (typeof operation.record.shift_id === "string") {
        const assigned = await supabase.rpc("assign_mobile_payment_cash_shift", {
          _payment_id: operation.record.id,
          _shift_id: operation.record.shift_id,
        });
        if (assigned.error) throw assigned.error;
      }
      return;
    }
    case "payment.pending": {
      const result = await supabase
        .from("sales_payments")
        .upsert(operation.record, { onConflict: "id" });
      if (result.error) throw result.error;
      return;
    }
    case "customer.create": {
      const result = await supabase
        .from("customers")
        .upsert(operation.record, { onConflict: "id" });
      if (result.error) throw result.error;
      return;
    }
    case "cashShift.open": {
      const result = await supabase.rpc("open_cash_register_shift_from_mobile", {
        _shift_id: operation.record.id,
        _opened_amount: operation.record.opened_amount,
        _notes: operation.record.notes,
      });
      if (result.error) throw result.error;
      return;
    }
    case "cashShift.close": {
      const result = await supabase.rpc("close_cash_register_shift_from_mobile", {
        _shift_id: operation.record.id,
        _closing_amount: operation.record.closing_amount,
        _notes: operation.record.notes,
      });
      if (result.error) throw result.error;
      return;
    }
    case "payment.delete": {
      const result = await supabase.rpc("delete_sales_payment_from_mobile", {
        _payment_id: operation.id,
      });
      if (result.error) throw result.error;
      return;
    }
  }
}

export async function syncSalesOperations(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const queued = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM sales_sync_queue WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  const failures: string[] = [];
  for (const row of queued) {
    await db.runAsync(
      "UPDATE sales_sync_queue SET status = 'pending', error = '' WHERE id = ? AND owner_id = ?",
      row.id,
      ownerId,
    );
    try {
      await syncSalesOperation(JSON.parse(row.payload) as SalesOperation);
      await db.runAsync(
        "UPDATE sales_sync_queue SET status = 'synced', error = '', synced_at = ? WHERE id = ? AND owner_id = ?",
        new Date().toISOString(),
        row.id,
        ownerId,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not sync this sales update.";
      failures.push(message);
      await db.runAsync(
        "UPDATE sales_sync_queue SET status = 'failed', error = ? WHERE id = ? AND owner_id = ?",
        message,
        row.id,
        ownerId,
      );
      break;
    }
  }
  if (failures.length) throw new Error(failures.join(" · "));
}

async function replaceCachedRecords(
  db: SQLiteDatabase,
  ownerId: string,
  table: CacheTable,
  records: unknown[],
) {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "DELETE FROM cache_records WHERE owner_id = ? AND table_name = ?",
      ownerId,
      table,
    );
    const cachedAt = new Date().toISOString();
    for (const record of records) {
      const row = record as { id?: unknown };
      if (typeof row.id !== "string" || !row.id) continue;
      await db.runAsync(
        "INSERT INTO cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
        ownerId,
        table,
        row.id,
        JSON.stringify(record),
        cachedAt,
      );
    }
  });
}

export async function readCachedRecords<T>(
  db: SQLiteDatabase,
  ownerId: string,
  table: CacheTable,
): Promise<T[]> {
  const rows = await db.getAllAsync<{ payload: string }>(
    "SELECT payload FROM cache_records WHERE owner_id = ? AND table_name = ? ORDER BY record_id",
    ownerId,
    table,
  );
  return rows.map((row) => JSON.parse(row.payload) as T);
}

export async function refreshOfflineCatalog(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const [products, customers] = await Promise.all([
    readAllPages((from, to) => supabase!.from("products").select("*").eq("active", true).order("id").range(from, to)),
    readAllPages((from, to) => supabase!.from("customers").select("*").order("id").range(from, to)),
  ]);
  const sellingPrice = (row: (typeof products)[number]) => {
    const retail = Number(row.retail_price ?? 0);
    return retail > 0 ? retail : Number(row.selling_price ?? 0);
  };
  const groupPrice = (value: unknown, fallback: number) => {
    const price = Number(value ?? 0);
    return price > 0 ? price : fallback;
  };
  await replaceCachedRecords(
    db,
    ownerId,
    "products",
    products.map((row) => ({
      id: row.id,
      name: String(row.name ?? ""),
      description: String(row.description ?? ""),
      sku: String(row.sku ?? ""),
      barcode: String(row.barcode ?? ""),
      category: String(row.category ?? ""),
      imagePath: String(row.image_path ?? ""),
      sellingPrice: sellingPrice(row),
      retailPrice: groupPrice(row.retail_price, sellingPrice(row)),
      wholesalePrice: groupPrice(row.wholesale_price, sellingPrice(row)),
      vipPrice: groupPrice(row.vip_price, sellingPrice(row)),
      corporatePrice: groupPrice(row.corporate_price, sellingPrice(row)),
      taxRate: Number(row.tax_rate ?? 0),
      stockQuantity: Number(row.stock_quantity ?? 0),
    })),
  );
  await replaceCachedRecords(
    db,
    ownerId,
    "customers",
    customers.map((row) => ({
      id: row.id,
      name: String(row.name ?? ""),
      phone: String(row.phone ?? ""),
      location: String(row.location ?? ""),
      status: String(row.status ?? "active"),
      lifecycleStage: String(row.lifecycle_stage ?? "prospect"),
      source: String(row.source ?? ""),
      customerType: ["retail", "wholesale", "vip", "corporate"].includes(
        String(row.customer_type ?? "").toLowerCase(),
      )
        ? String(row.customer_type).toLowerCase()
        : "retail",
    })),
  );
}

const INVENTORY_TABLES: InventoryCacheTable[] = [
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

export async function refreshInventoryWorkspace(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const results = await Promise.all(
    INVENTORY_TABLES.map((table) => readAllPages((from, to) => supabase!.from(table).select("*").eq("user_id", ownerId).order("id").range(from, to))),
  );

  await db.withTransactionAsync(async () => {
    const cachedAt = new Date().toISOString();
    for (let index = 0; index < INVENTORY_TABLES.length; index += 1) {
      const table = INVENTORY_TABLES[index]!;
      await db.runAsync(
        "DELETE FROM inventory_cache_records WHERE owner_id = ? AND table_name = ?",
        ownerId,
        table,
      );
      for (const record of results[index] ?? []) {
        if (typeof record.id !== "string" || !record.id) continue;
        await db.runAsync(
          "INSERT INTO inventory_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
          ownerId,
          table,
          record.id,
          JSON.stringify(record),
          cachedAt,
        );
      }
    }
  });
}

export async function readInventoryCache<T>(
  db: SQLiteDatabase,
  ownerId: string,
  table: InventoryCacheTable,
): Promise<T[]> {
  const rows = await db.getAllAsync<{ payload: string }>(
    "SELECT payload FROM inventory_cache_records WHERE owner_id = ? AND table_name = ? ORDER BY record_id",
    ownerId,
    table,
  );
  return rows.map((row) => JSON.parse(row.payload) as T);
}

async function applyInventoryCacheChanges(
  db: SQLiteDatabase,
  ownerId: string,
  changes: InventoryCacheChange[],
) {
  for (const change of changes) {
    if ("record" in change) {
      const id = change.record.id;
      if (typeof id !== "string" || !id) continue;
      await db.runAsync(
        "INSERT OR REPLACE INTO inventory_cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, ?, ?, ?, ?)",
        ownerId,
        change.table,
        id,
        JSON.stringify(change.record),
        new Date().toISOString(),
      );
      if (change.table === "products") {
        const record = change.record;
        if (record.active === false) {
          await db.runAsync(
            "DELETE FROM cache_records WHERE owner_id = ? AND table_name = 'products' AND record_id = ?",
            ownerId,
            id,
          );
          continue;
        }
        const listedRetail = Number(record.retail_price ?? 0);
        const retail = listedRetail > 0 ? listedRetail : Number(record.selling_price ?? 0);
        const price = (value: unknown) => (Number(value) > 0 ? Number(value) : retail);
        const cached = {
          id,
          name: String(record.name ?? ""),
          description: String(record.description ?? ""),
          sku: String(record.sku ?? ""),
          barcode: String(record.barcode ?? ""),
          category: String(record.category ?? ""),
          imagePath: String(record.image_path ?? ""),
          sellingPrice: retail,
          retailPrice: price(record.retail_price),
          wholesalePrice: price(record.wholesale_price),
          vipPrice: price(record.vip_price),
          corporatePrice: price(record.corporate_price),
          taxRate: Number(record.tax_rate ?? 0),
          stockQuantity: Number(record.stock_quantity ?? 0),
        };
        await db.runAsync(
          "INSERT OR REPLACE INTO cache_records (owner_id, table_name, record_id, payload, cached_at) VALUES (?, 'products', ?, ?, ?)",
          ownerId,
          id,
          JSON.stringify(cached),
          new Date().toISOString(),
        );
      }
    } else {
      await db.runAsync(
        "DELETE FROM inventory_cache_records WHERE owner_id = ? AND table_name = ? AND record_id = ?",
        ownerId,
        change.table,
        change.recordId,
      );
      if (change.table === "products") {
        await db.runAsync(
          "DELETE FROM cache_records WHERE owner_id = ? AND table_name = 'products' AND record_id = ?",
          ownerId,
          change.recordId,
        );
      }
    }
  }
}

export async function enqueueInventoryOperation(
  db: SQLiteDatabase,
  ownerId: string,
  id: string,
  operation: InventoryOperation,
  changes: InventoryCacheChange[] = [],
  media: LocalMediaUpload[] = [],
) {
  return enqueueInventoryOperations(db, ownerId, [{ id, operation, changes, media }]);
}

export async function enqueueInventoryOperations(
  db: SQLiteDatabase,
  ownerId: string,
  operations: {
    id: string;
    operation: InventoryOperation;
    changes?: InventoryCacheChange[];
    media?: LocalMediaUpload[];
  }[],
) {
  await db.withTransactionAsync(async () => {
    for (const entry of operations) {
      const changes = entry.changes ?? [];
      await db.runAsync(
        "INSERT INTO inventory_sync_queue (id, owner_id, payload, local_changes, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
        entry.id,
        ownerId,
        JSON.stringify(entry.operation),
        JSON.stringify(changes),
        new Date().toISOString(),
      );
      await applyInventoryCacheChanges(db, ownerId, changes);
      for (const upload of entry.media ?? []) {
        await db.runAsync(
          "INSERT INTO media_uploads (id, owner_id, payload, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
          upload.id,
          ownerId,
          JSON.stringify(upload),
          upload.uploadedAt,
        );
      }
    }
  });
}

export async function readInventoryOperations(
  db: SQLiteDatabase,
  ownerId: string,
): Promise<QueuedInventoryOperation[]> {
  const rows = await db.getAllAsync<{
    id: string;
    payload: string;
    status: QueuedInventoryOperation["status"];
    error: string;
    created_at: string;
  }>(
    "SELECT id, payload, status, error, created_at FROM inventory_sync_queue WHERE owner_id = ? ORDER BY created_at DESC, rowid DESC",
    ownerId,
  );
  return rows.map((row) => ({
    id: row.id,
    operation: JSON.parse(row.payload) as InventoryOperation,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
  }));
}

export async function reapplyLocalInventoryOutbox(db: SQLiteDatabase, ownerId: string) {
  const queued = await db.getAllAsync<{ local_changes: string }>(
    "SELECT local_changes FROM inventory_sync_queue WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  const pendingMedia = await db.getAllAsync<{ payload: string }>(
    "SELECT payload FROM media_uploads WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  await db.withTransactionAsync(async () => {
    for (const row of queued) {
      await applyInventoryCacheChanges(
        db,
        ownerId,
        JSON.parse(row.local_changes) as InventoryCacheChange[],
      );
    }
    for (const row of pendingMedia) {
      const upload = JSON.parse(row.payload) as LocalMediaUpload;
      if (upload.target !== "product") continue;
      const cached = await db.getFirstAsync<{ payload: string }>(
        "SELECT payload FROM inventory_cache_records WHERE owner_id = ? AND table_name = 'products' AND record_id = ?",
        ownerId,
        upload.targetId,
      );
      if (!cached) continue;
      const product = JSON.parse(cached.payload) as Record<string, unknown>;
      await applyInventoryCacheChanges(db, ownerId, [
        {
          table: "products",
          record: {
            ...product,
            image_path: `data:${upload.mimeType};base64,${upload.base64}`,
          },
        },
      ]);
    }
  });
}

export async function syncInventoryOperations(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const queued = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM inventory_sync_queue WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at, rowid",
    ownerId,
  );
  const failures: string[] = [];
  for (const row of queued) {
    await db.runAsync(
      "UPDATE inventory_sync_queue SET status = 'pending', error = '' WHERE id = ? AND owner_id = ?",
      row.id,
      ownerId,
    );
    try {
      const result = await supabase.rpc("mobile_inventory_operation", {
        _operation_id: row.id,
        _operation: JSON.parse(row.payload) as InventoryOperation,
      });
      if (result.error) throw result.error;
      await db.runAsync(
        "UPDATE inventory_sync_queue SET status = 'synced', error = '', synced_at = ? WHERE id = ? AND owner_id = ?",
        new Date().toISOString(),
        row.id,
        ownerId,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not sync this inventory update.";
      failures.push(message);
      await db.runAsync(
        "UPDATE inventory_sync_queue SET status = 'failed', error = ? WHERE id = ? AND owner_id = ?",
        message,
        row.id,
        ownerId,
      );
      break;
    }
  }
  if (failures.length) throw new Error(failures.join(" · "));
}

export async function addSaleDraft(db: SQLiteDatabase, ownerId: string, draft: LocalSaleDraft) {
  await db.runAsync(
    "INSERT INTO sale_drafts (id, owner_id, payload, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    draft.id,
    ownerId,
    JSON.stringify(draft),
    new Date().toISOString(),
  );
}

export async function readSaleDrafts(db: SQLiteDatabase, ownerId: string): Promise<QueuedDraft[]> {
  const rows = await db.getAllAsync<{
    id: string;
    payload: string;
    status: QueuedDraft["status"];
    error: string;
    created_at: string;
  }>(
    "SELECT id, payload, status, error, created_at FROM sale_drafts WHERE owner_id = ? ORDER BY created_at DESC",
    ownerId,
  );
  return rows.map((row) => ({
    id: row.id,
    draft: JSON.parse(row.payload) as LocalSaleDraft,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
  }));
}

export async function updateSaleDraft(
  db: SQLiteDatabase,
  ownerId: string,
  id: string,
  update: Partial<LocalSaleDraft>,
) {
  const row = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM sale_drafts WHERE id = ? AND owner_id = ?",
    id,
    ownerId,
  );
  if (!row) throw new Error("The saved sale draft could not be found.");
  const draft = { ...(JSON.parse(row.payload) as LocalSaleDraft), ...update };
  await db.runAsync(
    "UPDATE sale_drafts SET payload = ?, status = 'pending', error = '', synced_at = NULL WHERE id = ? AND owner_id = ?",
    JSON.stringify(draft),
    id,
    ownerId,
  );
}

export async function deleteSaleDraft(db: SQLiteDatabase, ownerId: string, id: string) {
  await db.runAsync("DELETE FROM sale_drafts WHERE id = ? AND owner_id = ?", id, ownerId);
}

export async function syncSaleDrafts(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const queued = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM sale_drafts WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at",
    ownerId,
  );

  const failures: string[] = [];
  for (const row of queued) {
    const draft = JSON.parse(row.payload) as LocalSaleDraft;
    await db.runAsync("UPDATE sale_drafts SET status = 'pending', error = '' WHERE id = ?", row.id);
    try {
      if (draft.isCompleted) {
        const result = await supabase.rpc("complete_sale_from_mobile", {
          _sale_id: draft.id,
          _invoice_number: draft.invoiceNumber,
          _customer_id: draft.customerId || null,
          _customer_name: draft.customerName,
          _sale_date: draft.saleDate,
          _subtotal: draft.subtotal,
          _tax_amount: draft.taxAmount,
          _discount_amount: draft.discountAmount ?? 0,
          _total: draft.total,
          _amount_paid: draft.amountPaid ?? draft.total,
          _payment_method: draft.paymentMethod ?? "cash",
          _notes: draft.notes || `Created in Expo mobile app · ${draft.priceGroup} pricing`,
          _items: draft.items.map((item) => ({
            id: item.id,
            product_id: item.productId || null,
            product_name: item.productName,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            tax_amount: item.taxAmount,
            line_total: item.lineTotal,
          })),
        });
        if (result.error) throw result.error;
        if (draft.shiftId) {
          const assigned = await supabase.rpc("assign_mobile_sale_cash_shift", {
            _sale_id: draft.id,
            _shift_id: draft.shiftId,
          });
          if (assigned.error) throw assigned.error;
        }
      } else {
        const saleResult = await supabase.from("sales").upsert(
          {
            id: draft.id,
            invoice_number: draft.invoiceNumber,
            customer_id: draft.customerId || null,
            customer_name: draft.customerName,
            sale_date: draft.saleDate,
            due_date: null,
            subtotal: draft.subtotal,
            tax_amount: draft.taxAmount,
            discount_amount: draft.discountAmount ?? 0,
            total: draft.total,
            amount_paid: 0,
            payment_method: "cash",
            status: "draft",
            notes: draft.notes || `Created in Expo mobile app · ${draft.priceGroup} pricing`,
          },
          { onConflict: "id" },
        );
        if (saleResult.error) throw saleResult.error;

        if (draft.items.length) {
          const itemsResult = await supabase.from("sale_items").upsert(
            draft.items.map((item) => ({
              id: item.id,
              sale_id: draft.id,
              product_id: item.productId || null,
              product_name: item.productName,
              quantity: item.quantity,
              unit_price: item.unitPrice,
              tax_amount: item.taxAmount,
              line_total: item.lineTotal,
            })),
            { onConflict: "id" },
          );
          if (itemsResult.error) throw itemsResult.error;
        }
      }

      await db.runAsync(
        "UPDATE sale_drafts SET status = 'synced', error = '', synced_at = ? WHERE id = ? AND owner_id = ?",
        new Date().toISOString(),
        row.id,
        ownerId,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not sync this draft.";
      failures.push(message);
      await db.runAsync(
        "UPDATE sale_drafts SET status = 'failed', error = ? WHERE id = ? AND owner_id = ?",
        message,
        row.id,
        ownerId,
      );
      break;
    }
  }
  if (failures.length) throw new Error(failures.join(" · "));
}

export async function addMediaUpload(
  db: SQLiteDatabase,
  ownerId: string,
  upload: LocalMediaUpload,
) {
  await db.runAsync(
    "INSERT INTO media_uploads (id, owner_id, payload, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    upload.id,
    ownerId,
    JSON.stringify(upload),
    upload.uploadedAt,
  );
}

export async function readMediaUploads(
  db: SQLiteDatabase,
  ownerId: string,
): Promise<QueuedMediaUpload[]> {
  const rows = await db.getAllAsync<{
    id: string;
    payload: string;
    status: QueuedMediaUpload["status"];
    error: string;
  }>(
    "SELECT id, payload, status, error FROM media_uploads WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20",
    ownerId,
  );
  return rows.map((row) => ({
    id: row.id,
    payload: JSON.parse(row.payload) as LocalMediaUpload,
    status: row.status,
    error: row.error,
  }));
}

function decodeBase64(value: string) {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function fileExtension(mimeType: string) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

function humanFileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function syncMediaUploads(db: SQLiteDatabase, ownerId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const queued = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM media_uploads WHERE owner_id = ? AND status IN ('pending', 'failed') ORDER BY created_at",
    ownerId,
  );
  const failures: string[] = [];

  for (const row of queued) {
    const upload = JSON.parse(row.payload) as LocalMediaUpload;
    await db.runAsync(
      "UPDATE media_uploads SET status = 'pending', error = '' WHERE id = ? AND owner_id = ?",
      row.id,
      ownerId,
    );
    try {
      const extension = fileExtension(upload.mimeType);
      const path =
        upload.target === "product"
          ? `products/${upload.targetId}/${upload.id}.${extension}`
          : `receipts/${upload.id}.${extension}`;
      const bucket = upload.target === "product" ? "product-images" : "tax-documents";
      const storageResult = await supabase.storage
        .from(bucket)
        .upload(path, decodeBase64(upload.base64), {
          contentType: upload.mimeType,
          upsert: true,
        });
      if (storageResult.error) throw storageResult.error;

      if (upload.target === "product") {
        const result = await supabase
          .from("products")
          .update({ image_path: path })
          .eq("id", upload.targetId)
          .select("id")
          .maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw new Error("The selected product is no longer available.");
      } else {
        const result = await supabase.from("tax_documents").upsert(
          {
            id: upload.id,
            name: upload.name,
            category: upload.category,
            type: "Image",
            size: humanFileSize(upload.fileSize),
            file_size: upload.fileSize,
            status: "Pending",
            uploaded_at: upload.uploadedAt.slice(0, 10),
            file_path: path,
          },
          { onConflict: "id" },
        );
        if (result.error) throw result.error;
      }

      await db.runAsync(
        "UPDATE media_uploads SET status = 'synced', error = '', synced_at = ? WHERE id = ? AND owner_id = ?",
        new Date().toISOString(),
        row.id,
        ownerId,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not sync this photo.";
      failures.push(message);
      await db.runAsync(
        "UPDATE media_uploads SET status = 'failed', error = ? WHERE id = ? AND owner_id = ?",
        message,
        row.id,
        ownerId,
      );
    }
  }
  if (failures.length) throw new Error(failures.join(" · "));
}
