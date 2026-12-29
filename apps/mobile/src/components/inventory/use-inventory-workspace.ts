import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, useWindowDimensions } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import {
  enqueueInventoryOperations,
  readInventoryCache,
  readInventoryOperations,
  type InventoryCacheChange,
  type InventoryOperation,
  type LocalMediaUpload,
} from "../../lib/offline-db";
import {
  asNumber,
  asText,
  expiryStatus,
  formatMoney,
  generateProductSku,
  linkedPurchasePayments,
  retailPriceOf,
  stockStatus,
  type FinancePaymentRow,
  type ProductRow,
} from "../../lib/inventory-model";
import {
  shareInventoryCsv,
  shareInventoryExcel,
  printInventoryPdf,
} from "../../lib/inventory-export";
import { inventoryTables, blankInventoryData, inventoryTitles, type InventoryData } from "./data";
import {
  currentDate,
  productPrice,
  purchaseReturnReference,
  rowId,
  sourcePaymentToken,
} from "./utils";
import { createInventoryRecordData } from "./inventory-record-data";
import { supabase } from "../../lib/supabase";
import type { InventoryRow, InventorySection, ProductPhoto, PurchaseLine } from "./types";

type Row = InventoryRow;

export function useInventoryWorkspace(section: InventorySection) {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const { barcode } = useLocalSearchParams<{ barcode?: string }>();
  const { width } = useWindowDimensions();
  const [data, setData] = useState<InventoryData>(blankInventoryData);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [queue, setQueue] = useState<{ pending: number; failed: number }>({
    pending: 0,
    failed: 0,
  });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [lineSearch, setLineSearch] = useState("");
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [quickType, setQuickType] = useState<"category" | "supplier" | "payment" | null>(null);
  const [quickValues, setQuickValues] = useState<Record<string, string>>({});
  const [exportOpen, setExportOpen] = useState(false);
  const [overviewDays, setOverviewDays] = useState(30);
  const [batchPage, setBatchPage] = useState(1);
  const [signedImages, setSignedImages] = useState<Record<string, string>>({});
  const [handledBarcode, setHandledBarcode] = useState("");

  const products = data.products as unknown as ProductRow[];
  const categories = data.product_categories;
  const suppliers = data.suppliers;
  const warehouses = data.warehouses;
  const purchases = data.inventory_purchases;
  const purchaseItems = data.inventory_purchase_items;
  const transfers = data.stock_transfers;
  const movements = data.stock_movements;
  const batches = data.stock_batches;
  const accounts = data.finance_accounts.filter((row) => asText(row.status) === "Active");
  const payments = data.finance_payments as unknown as FinancePaymentRow[];

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [records, operations] = await Promise.all([
        Promise.all(
          inventoryTables.map((table) => readInventoryCache<Row>(db, session.user.id, table)),
        ),
        readInventoryOperations(db, session.user.id),
      ]);
      const next = blankInventoryData();
      inventoryTables.forEach((table, index) => {
        next[table] = records[index] ?? [];
      });
      setData(next);
      setQueue({
        pending: operations.filter((operation) => operation.status === "pending").length,
        failed: operations.filter((operation) => operation.status === "failed").length,
      });
      setLoadError("");
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Could not read saved inventory.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (!syncing) void load();
  }, [load, syncing]);

  useEffect(() => {
    let alive = true;
    const paths = products
      .map((product) => asText(product.image_path))
      .filter((path) => path && !path.startsWith("data:") && !signedImages[path]);
    if (!isOnline || !supabase || !paths.length) return;
    void Promise.all(
      paths.map(async (path) => {
        const result = await supabase!.storage.from("product-images").createSignedUrl(path, 3600);
        if (result.error) return null;
        return result.data?.signedUrl ? ([path, result.data.signedUrl] as const) : null;
      }),
    ).then((results) => {
      if (!alive) return;
      setSignedImages((current) => ({
        ...current,
        ...Object.fromEntries(
          results.filter((entry): entry is readonly [string, string] => entry !== null),
        ),
      }));
    });
    return () => {
      alive = false;
    };
  }, [isOnline, products, signedImages]);

  const persistMany = useCallback(
    async (
      operations: {
        operation: InventoryOperation;
        changes: InventoryCacheChange[];
        media?: LocalMediaUpload[];
      }[],
      message = "Inventory update saved.",
    ) => {
      if (!session) throw new Error("Sign in to save inventory updates.");
      await enqueueInventoryOperations(
        db,
        session.user.id,
        operations.map((entry) => ({
          id: Crypto.randomUUID(),
          operation: entry.operation,
          changes: entry.changes,
          media: entry.media,
        })),
      );
      await load();
      Alert.alert(
        "Saved",
        isOnline
          ? `${message} Syncing to your workspace.`
          : `${message} It will sync when you are online.`,
      );
      if (isOnline) void syncNow().then(load);
    },
    [db, isOnline, load, session, syncNow],
  );
  const persist = useCallback(
    (
      operation: InventoryOperation,
      changes: InventoryCacheChange[],
      media: LocalMediaUpload[] = [],
      message = "Inventory update saved.",
    ) => persistMany([{ operation, changes, media }], message),
    [persistMany],
  );

  useEffect(() => {
    if (section !== "products" || !barcode || barcode === handledBarcode) return;
    setHandledBarcode(barcode);
    setEditing(null);
    setPhoto(null);
    setValues({
      name: "",
      category: "",
      barcode,
      retail_price: "",
      wholesale_price: "",
      vip_price: "",
      corporate_price: "",
      reorder_level: "5",
      stock_quantity: "0",
      cost_price: "0",
      description: "",
    });
    setFormOpen(true);
  }, [barcode, handledBarcode, section]);

  const stockValue = useMemo(
    () =>
      products.reduce(
        (sum, product) => sum + asNumber(product.stock_quantity) * asNumber(product.cost_price),
        0,
      ),
    [products],
  );
  const totalStock = useMemo(
    () => products.reduce((sum, product) => sum + asNumber(product.stock_quantity), 0),
    [products],
  );

  const currentTitle = inventoryTitles[section];
  const productCountForCategory = (category: Row) =>
    products.filter(
      (product) => product.category_id === category.id || product.category === category.name,
    ).length;
  const purchasesForSupplier = (supplierId: string) =>
    purchases.filter((purchase) => purchase.supplier_id === supplierId);
  const purchaseItemsFor = (purchaseId: string) =>
    purchaseItems.filter((item) => item.purchase_id === purchaseId);
  const purchasePaid = (purchaseId: string) =>
    linkedPurchasePayments(payments, purchaseId).reduce(
      (sum, payment) => sum + asNumber(payment.amount),
      0,
    );
  const isPurchaseReturned = (purchase: Row) =>
    movements.some(
      (movement) =>
        movement.reference === purchaseReturnReference(purchase) ||
        movement.reference === `RTN ${asText(purchase.purchase_no)}`,
    );

  const visibleRows = useMemo(() => {
    const source: Row[] =
      section === "products" || section === "stock"
        ? data.products
        : section === "categories"
          ? data.product_categories
          : section === "suppliers"
            ? data.suppliers
            : section === "warehouses"
              ? data.warehouses
              : section === "purchases"
                ? data.inventory_purchases
                : section === "transfers"
                  ? data.stock_transfers
                  : section === "movements"
                    ? data.stock_movements
                    : section === "expiring"
                      ? data.stock_batches
                      : [];
    const needle = search.trim().toLowerCase();
    return source.filter((row) => {
      if (section === "expiring" && filter !== "all") {
        const product = products.find((item) => item.id === row.product_id);
        const state = expiryStatus(
          asText(row.expiry_date),
          currentDate(),
          asNumber(product?.expiry_warning_days ?? 30),
        );
        if (state !== filter) return false;
      } else if (filter !== "all") {
        const state =
          section === "products"
            ? asText(row.active) === "false"
              ? "Archived"
              : stockStatus(row as ProductRow)
            : section === "stock"
              ? stockStatus(row as ProductRow)
              : asText(row.status || row.type);
        if (state !== filter) return false;
      }
      if (!needle) return true;
      const searchable =
        section === "products" || section === "stock"
          ? `${row.name} ${row.sku} ${row.barcode} ${row.category}`
          : section === "categories"
            ? `${row.name} ${row.description}`
            : section === "suppliers"
              ? `${row.name} ${row.phone}`
              : section === "warehouses"
                ? `${row.name} ${row.location} ${row.manager}`
                : section === "purchases"
                  ? `${row.purchase_no} ${row.supplier_name} ${row.purchase_date} ${row.status}`
                  : section === "transfers"
                    ? `${row.product_name} ${row.from_warehouse} ${row.to_warehouse} ${row.status}`
                    : section === "movements"
                      ? `${row.product_name} ${row.type} ${row.reference} ${row.movement_date}`
                      : `${row.batch_number} ${products.find((item) => item.id === row.product_id)?.name}`;
      return String(searchable).toLowerCase().includes(needle);
    });
  }, [data, filter, products, search, section]);

  const filterOptions = useMemo(() => {
    if (section === "products") return ["In Stock", "Low Stock", "Out of Stock", "Archived"];
    if (section === "stock") return ["In Stock", "Low Stock", "Out of Stock"];
    if (section === "suppliers" || section === "warehouses") return ["Active", "Inactive"];
    if (section === "purchases") return ["Received", "Pending", "Cancelled"];
    if (section === "transfers") return ["Pending", "Completed", "Cancelled"];
    if (section === "movements")
      return ["Stock In", "Stock Out", "Purchase", "Adjustment", "Transfer"];
    if (section === "expiring") return ["Expired", "Expiring Soon", "Valid"];
    return [];
  }, [section]);

  const summaryItems = useMemo(() => {
    const totalPurchaseValue = purchases.reduce(
      (sum, purchase) => sum + asNumber(purchase.total),
      0,
    );
    const totalPaid = purchases.reduce(
      (sum, purchase) =>
        sum +
        linkedPurchasePayments(payments, rowId(purchase)).reduce(
          (paid, payment) => paid + asNumber(payment.amount),
          0,
        ),
      0,
    );
    const receivedUnits = purchases
      .filter((purchase) => purchase.status === "Received")
      .reduce(
        (sum, purchase) =>
          sum +
          purchaseItems
            .filter((item) => item.purchase_id === rowId(purchase))
            .reduce((units, item) => units + asNumber(item.quantity), 0),
        0,
      );
    const summary: Record<
      InventorySection,
      {
        label: string;
        value: string;
        hint?: string;
        tone?: "accent" | "success" | "warning" | "danger";
      }[]
    > = {
      products: [
        { label: "Products", value: String(products.length), tone: "accent" },
        { label: "Stock Value", value: formatMoney(stockValue) },
      ],
      categories: [
        { label: "Categories", value: String(categories.length), tone: "accent" },
        { label: "Products", value: String(products.length) },
      ],
      suppliers: [
        { label: "Suppliers", value: String(suppliers.length), tone: "accent" },
        {
          label: "Active",
          value: String(suppliers.filter((row) => row.status === "Active").length),
        },
      ],
      warehouses: [
        { label: "Warehouses", value: String(warehouses.length), tone: "accent" },
        {
          label: "Active",
          value: String(warehouses.filter((row) => row.status === "Active").length),
        },
      ],
      purchases: [
        {
          label: "Purchases",
          value: formatMoney(totalPurchaseValue),
          hint: `${purchases.length} records`,
          tone: "accent",
        },
        { label: "Units received", value: String(receivedUnits) },
        { label: "Paid", value: formatMoney(totalPaid), tone: "success" },
        {
          label: "Outstanding",
          value: formatMoney(Math.max(0, totalPurchaseValue - totalPaid)),
          tone: "warning",
        },
      ],
      stock: [
        { label: "Total Stock", value: String(totalStock), tone: "accent" },
        { label: "Stock Value", value: formatMoney(stockValue) },
      ],
      transfers: [
        { label: "Transfers", value: String(transfers.length), tone: "accent" },
        {
          label: "Pending",
          value: String(transfers.filter((row) => row.status === "Pending").length),
          tone: "warning",
        },
        {
          label: "Completed",
          value: String(transfers.filter((row) => row.status === "Completed").length),
          tone: "success",
        },
      ],
      movements: [
        { label: "Movements", value: String(movements.length), tone: "accent" },
        {
          label: "Stock In",
          value: String(movements.filter((row) => row.type === "Stock In").length),
        },
        {
          label: "Stock Out",
          value: String(movements.filter((row) => row.type === "Stock Out").length),
        },
        {
          label: "Purchases",
          value: String(movements.filter((row) => row.type === "Purchase").length),
        },
      ],
      expiring: [
        { label: "Dated batches", value: String(batches.length), tone: "accent" },
        {
          label: "Expiring soon",
          value: String(
            batches.filter((batch) => {
              const product = products.find((item) => item.id === batch.product_id);
              return (
                expiryStatus(
                  asText(batch.expiry_date),
                  currentDate(),
                  asNumber(product?.expiry_warning_days ?? 30),
                ) === "Expiring Soon"
              );
            }).length,
          ),
          tone: "warning",
        },
      ],
      overview: [],
    };
    return summary[section];
  }, [
    batches,
    categories.length,
    movements,
    payments,
    products,
    purchaseItems,
    purchases,
    section,
    stockValue,
    suppliers,
    totalStock,
    transfers,
    warehouses,
  ]);

  const updateValue = (key: string, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const openForm = (record?: Row) => {
    setEditing(record ?? null);
    setPhoto(null);
    setPhotoError("");
    setLineSearch("");
    if (section === "products") {
      setValues(
        record
          ? {
              name: asText(record.name),
              category: asText(record.category),
              barcode: asText(record.barcode),
              retail_price: String(retailPriceOf(record as ProductRow)),
              wholesale_price: String(productPrice(record, "wholesale_price")),
              vip_price: String(productPrice(record, "vip_price")),
              corporate_price: String(productPrice(record, "corporate_price")),
              reorder_level: String(asNumber(record.reorder_level)),
              description: asText(record.description),
            }
          : {
              name: "",
              category: "",
              barcode: "",
              retail_price: "",
              wholesale_price: "",
              vip_price: "",
              corporate_price: "",
              reorder_level: "5",
              stock_quantity: "0",
              cost_price: "0",
              description: "",
            },
      );
    } else if (section === "categories") {
      setValues({ name: asText(record?.name), description: asText(record?.description) });
    } else if (section === "suppliers") {
      setValues({
        name: asText(record?.name),
        phone: asText(record?.phone),
        address: asText(record?.address),
        notes: asText(record?.notes),
        status: asText(record?.status || "Active"),
      });
    } else if (section === "warehouses") {
      setValues({
        name: asText(record?.name),
        location: asText(record?.location),
        manager: asText(record?.manager),
        capacity: String(asNumber(record?.capacity)),
        status: asText(record?.status || "Active"),
      });
    } else if (section === "purchases") {
      const purchaseId = record ? rowId(record) : "";
      setValues({
        supplier_id: asText(record?.supplier_id),
        purchase_date: asText(record?.purchase_date || currentDate()),
        status: asText(record?.status || "Pending"),
        notes: asText(record?.notes),
      });
      setLines(
        record
          ? purchaseItemsFor(purchaseId).map((item) => ({
              id: rowId(item),
              productId: asText(item.product_id),
              productName: asText(item.product_name),
              quantity: asNumber(item.quantity),
              unitCost: asNumber(item.unit_cost),
            }))
          : [],
      );
    } else if (section === "transfers") {
      setValues({
        product_id: asText(
          record?.product_id || products.find((product) => product.active !== false)?.id,
        ),
        from_warehouse_id: asText(record?.from_warehouse_id || warehouses[0]?.id),
        to_warehouse_id: asText(record?.to_warehouse_id || warehouses[1]?.id || warehouses[0]?.id),
        quantity: String(asNumber(record?.quantity) || 1),
        transfer_date: asText(record?.transfer_date || currentDate()),
        status: asText(record?.status || "Pending"),
        notes: asText(record?.notes),
      });
    } else if (section === "stock") {
      setValues({
        product_id: asText(record?.id || products[0]?.id),
        type: "Stock In",
        quantity: "1",
        reason: "Counting Error",
        notes: "",
      });
    } else if (section === "expiring") {
      setValues({
        product_id: asText(products.find((product) => product.active !== false)?.id),
        batch_number: "",
        expiry_date: currentDate(),
        quantity: "0",
      });
    }
    setFormOpen(true);
  };

  const openQuickForm = (kind: "category" | "supplier") => {
    setQuickType(kind);
    setQuickValues(
      kind === "category"
        ? { name: "", description: "" }
        : { name: "", phone: "", address: "", status: "Active" },
    );
  };

  const saveQuickRecord = async () => {
    if (quickType === "category") {
      const name = quickValues.name?.trim() ?? "";
      if (!name) return Alert.alert("Required", "Enter a category name.");
      const id = Crypto.randomUUID();
      const record = {
        id,
        user_id: session?.user.id,
        name,
        description: quickValues.description?.trim() || null,
      };
      try {
        await persist(
          { kind: "record.upsert", table: "product_categories", record },
          [{ table: "product_categories", record }],
          [],
          "Category added.",
        );
        updateValue("category", name);
        setQuickType(null);
      } catch (cause) {
        Alert.alert(
          "Could not save category",
          cause instanceof Error ? cause.message : "Try again.",
        );
      }
    } else if (quickType === "supplier") {
      const name = quickValues.name?.trim() ?? "";
      if (!name) return Alert.alert("Required", "Enter a supplier name.");
      const id = Crypto.randomUUID();
      const record = {
        id,
        user_id: session?.user.id,
        name,
        phone: quickValues.phone?.trim() || null,
        address: quickValues.address?.trim() || null,
        notes: null,
        status: quickValues.status || "Active",
      };
      try {
        await persist(
          { kind: "record.upsert", table: "suppliers", record },
          [{ table: "suppliers", record }],
          [],
          "Supplier added.",
        );
        updateValue("supplier_id", id);
        setQuickType(null);
      } catch (cause) {
        Alert.alert(
          "Could not save supplier",
          cause instanceof Error ? cause.message : "Try again.",
        );
      }
    } else if (quickType === "payment" && detail) {
      const amount = Number(quickValues.amount || 0);
      const outstanding = Math.max(0, asNumber(detail.total) - purchasePaid(rowId(detail)));
      if (amount <= 0 || amount > outstanding + 0.005) {
        return Alert.alert(
          "Invalid amount",
          amount <= 0
            ? "Enter an amount greater than zero."
            : "Amount is more than the outstanding balance.",
        );
      }
      const id = Crypto.randomUUID();
      const accountId = quickValues.account_id || "";
      const account = accounts.find((row) => row.id === accountId);
      const record = {
        id,
        user_id: session?.user.id,
        payment_type: "Supplier Payment",
        payment_method: quickValues.payment_method || asText(account?.payment_method) || "Cash",
        account_id: accountId || null,
        direction: "out",
        amount,
        payment_date: quickValues.payment_date || currentDate(),
        reference: `${quickValues.reference?.trim() ? `${quickValues.reference.trim()} ` : ""}${sourcePaymentToken(rowId(detail))}`,
        supplier_id: detail.supplier_id || null,
        supplier_name: detail.supplier_name || null,
        invoice_number: detail.purchase_no || null,
        description: `Payment for ${asText(detail.purchase_no)}`,
        notes: quickValues.notes?.trim() || null,
        status: "Completed",
      };
      try {
        await persist(
          { kind: "payment.create", record },
          [{ table: "finance_payments", record }],
          [],
          "Supplier payment recorded.",
        );
        setQuickType(null);
      } catch (cause) {
        Alert.alert(
          "Could not record payment",
          cause instanceof Error ? cause.message : "Try again.",
        );
      }
    }
  };

  const selectPhoto = async (source: "camera" | "library") => {
    setPhotoError("");
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted)
          throw new Error("Camera permission is required to take a product photo.");
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            });
      if (!result.canceled) setPhoto(result.assets[0] ?? null);
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : "Could not open the image picker.");
    }
  };

  const addPurchaseLine = (product: ProductRow) => {
    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (existing) {
        return current.map((line) =>
          line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [
        ...current,
        {
          id: Crypto.randomUUID(),
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitCost: asNumber(product.cost_price),
        },
      ];
    });
  };

  const updatePurchaseLine = (id: string, patch: Partial<PurchaseLine>) =>
    setLines((current) =>
      current
        .map((line) => (line.id === id ? { ...line, ...patch } : line))
        .filter((line) => line.quantity > 0),
    );

  const purchaseTotal = lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);

  const submitForm = async () => {
    const required: Record<InventorySection, string[]> = {
      products: ["name", "retail_price", "wholesale_price", "vip_price", "corporate_price"],
      categories: ["name"],
      suppliers: ["name"],
      warehouses: ["name"],
      purchases: ["supplier_id", "purchase_date"],
      stock: ["product_id", "type", "quantity", "reason"],
      transfers: [
        "product_id",
        "from_warehouse_id",
        "to_warehouse_id",
        "quantity",
        "transfer_date",
      ],
      expiring: ["product_id", "batch_number", "expiry_date", "quantity"],
      movements: [],
      overview: [],
    };
    const missing = required[section].find((key) => !String(values[key] ?? "").trim());
    if (missing) return Alert.alert("Required field", `Complete ${missing.replaceAll("_", " ")}.`);
    if (section === "products" && !editing && !photo) {
      return Alert.alert("Product photo required", "Add a product photo before saving.");
    }
    if (section === "products" && photo && !photo.base64) {
      return Alert.alert("Photo could not be saved", "Please choose or capture the image again.");
    }
    if (section === "purchases" && lines.length === 0) {
      return Alert.alert("Purchase items required", "Add at least one product to this purchase.");
    }
    if (
      section === "purchases" &&
      lines.some(
        (line) =>
          !Number.isSafeInteger(line.quantity) ||
          line.quantity <= 0 ||
          !Number.isFinite(line.unitCost) ||
          line.unitCost < 0,
      )
    ) {
      return Alert.alert(
        "Invalid purchase item",
        "Use a whole-number quantity and a valid non-negative unit cost.",
      );
    }
    if (section === "products") {
      const prices = [
        "retail_price",
        "wholesale_price",
        "vip_price",
        "corporate_price",
        "cost_price",
      ].map((key) => Number(values[key] || 0));
      if (prices.some((price) => !Number.isFinite(price) || price < 0)) {
        return Alert.alert("Invalid price", "Prices and cost must be valid non-negative amounts.");
      }
      if (
        !Number.isSafeInteger(Number(values.reorder_level || 0)) ||
        Number(values.reorder_level || 0) < 0 ||
        (!editing &&
          (!Number.isSafeInteger(Number(values.stock_quantity || 0)) ||
            Number(values.stock_quantity || 0) < 0))
      ) {
        return Alert.alert(
          "Invalid stock count",
          "Opening stock and reorder level must be whole numbers.",
        );
      }
    }
    if (
      section === "warehouses" &&
      (!Number.isSafeInteger(Number(values.capacity || 0)) || Number(values.capacity || 0) < 0)
    ) {
      return Alert.alert(
        "Invalid capacity",
        "Warehouse capacity must be a non-negative whole number.",
      );
    }
    if (
      section === "transfers" &&
      (!Number.isSafeInteger(Number(values.quantity)) || Number(values.quantity) <= 0)
    ) {
      return Alert.alert("Invalid quantity", "Transfer quantity must be a positive whole number.");
    }
    if (
      section === "stock" &&
      (!Number.isSafeInteger(Number(values.quantity)) || Number(values.quantity) <= 0)
    ) {
      return Alert.alert(
        "Invalid quantity",
        "Stock movement quantity must be a positive whole number.",
      );
    }
    if (
      section === "expiring" &&
      (!Number.isSafeInteger(Number(values.quantity)) || Number(values.quantity) < 0)
    ) {
      return Alert.alert("Invalid quantity", "Batch quantity must be a non-negative whole number.");
    }

    try {
      if (section === "products") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const category = categories.find((row) => row.name === values.category);
        const extension =
          photo?.mimeType === "image/png"
            ? "png"
            : photo?.mimeType === "image/webp"
              ? "webp"
              : "jpg";
        const mediaId = photo ? Crypto.randomUUID() : "";
        const remoteImagePath = photo
          ? `products/${id}/${mediaId}.${extension}`
          : asText(editing?.image_path) || null;
        const preview = photo?.base64
          ? `data:${photo.mimeType || "image/jpeg"};base64,${photo.base64}`
          : remoteImagePath;
        const retail = Number(values.retail_price);
        const record: Row = {
          ...(editing ?? {}),
          id,
          user_id: session?.user.id,
          name: values.name.trim(),
          sku:
            asText(editing?.sku) ||
            generateProductSku(
              asText(session?.user.user_metadata?.business_name) || "Bizz",
              values.name,
              products.map((product) => asText(product.sku)),
            ),
          barcode: values.barcode.trim() || null,
          category: values.category || null,
          category_id: category?.id || null,
          supplier_id: editing?.supplier_id || null,
          warehouse_id: editing?.warehouse_id || null,
          description: values.description?.trim() || null,
          image_path: preview,
          selling_price: retail,
          retail_price: retail,
          wholesale_price: Number(values.wholesale_price),
          vip_price: Number(values.vip_price),
          corporate_price: Number(values.corporate_price),
          tax_rate: asNumber(editing?.tax_rate) || 18,
          cost_price: editing
            ? asNumber(editing.cost_price)
            : Math.max(0, Number(values.cost_price || 0)),
          stock_quantity: editing
            ? asNumber(editing.stock_quantity)
            : Math.max(0, Math.floor(Number(values.stock_quantity || 0))),
          reorder_level: Math.max(0, Math.floor(Number(values.reorder_level || 0))),
          active: editing?.active !== false,
        };
        const serverRecord = { ...record, image_path: remoteImagePath };
        const media: LocalMediaUpload[] = photo
          ? [
              {
                id: mediaId,
                target: "product",
                targetId: id,
                category: "Products",
                name: photo.fileName || `${values.name.trim()} product photo`,
                mimeType: photo.mimeType || "image/jpeg",
                fileSize: photo.fileSize ?? 0,
                base64: photo.base64!,
                uploadedAt: new Date().toISOString(),
              },
            ]
          : [];
        await persist(
          { kind: "record.upsert", table: "products", record: serverRecord },
          [{ table: "products", record }],
          media,
          editing ? "Product updated." : `Product added · SKU ${record.sku}.`,
        );
      } else if (section === "categories") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const record = {
          id,
          user_id: session?.user.id,
          name: values.name.trim(),
          description: values.description?.trim() || null,
        };
        await persist(
          { kind: "record.upsert", table: "product_categories", record },
          [{ table: "product_categories", record }],
          [],
          editing ? "Category updated." : "Category added.",
        );
      } else if (section === "suppliers") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const record = {
          id,
          user_id: session?.user.id,
          name: values.name.trim(),
          phone: values.phone?.trim() || null,
          address: values.address?.trim() || null,
          notes: values.notes?.trim() || null,
          status: values.status || "Active",
        };
        await persist(
          { kind: "record.upsert", table: "suppliers", record },
          [{ table: "suppliers", record }],
          [],
          editing ? "Supplier updated." : "Supplier added.",
        );
      } else if (section === "warehouses") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const record = {
          id,
          user_id: session?.user.id,
          name: values.name.trim(),
          location: values.location?.trim() || null,
          manager: values.manager?.trim() || null,
          capacity: Math.max(0, Math.floor(Number(values.capacity || 0))),
          status: values.status || "Active",
        };
        await persist(
          { kind: "record.upsert", table: "warehouses", record },
          [{ table: "warehouses", record }],
          [],
          editing ? "Warehouse updated." : "Warehouse added.",
        );
      } else if (section === "purchases") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const supplier = suppliers.find((row) => row.id === values.supplier_id);
        const purchaseNo = asText(editing?.purchase_no) || `PUR-${Date.now().toString().slice(-6)}`;
        const record = {
          id,
          user_id: session?.user.id,
          purchase_no: purchaseNo,
          supplier_id: supplier?.id || null,
          supplier_name: asText(supplier?.name),
          warehouse_id: editing?.warehouse_id || null,
          purchase_date: values.purchase_date,
          total: purchaseTotal,
          notes: values.notes?.trim() || null,
          status: values.status || "Pending",
        };
        const itemRecords = lines.map((line) => ({
          id: line.id,
          user_id: session?.user.id,
          purchase_id: id,
          product_id: line.productId,
          product_name: line.productName,
          quantity: line.quantity,
          unit_cost: line.unitCost,
          line_total: line.quantity * line.unitCost,
        }));
        const changes: InventoryCacheChange[] = [
          { table: "inventory_purchases", record },
          ...purchaseItemsFor(id).map((item) => ({
            table: "inventory_purchase_items" as const,
            recordId: rowId(item),
          })),
          ...itemRecords.map((item) => ({
            table: "inventory_purchase_items" as const,
            record: item,
          })),
        ];
        await persist(
          { kind: "purchase.upsert", record, items: itemRecords },
          changes,
          [],
          editing ? "Purchase updated." : "Purchase recorded — mark it Received to add stock.",
        );
      } else if (section === "transfers") {
        const id = rowId(editing ?? {}) || Crypto.randomUUID();
        const product = products.find((row) => row.id === values.product_id);
        const from = warehouses.find((row) => row.id === values.from_warehouse_id);
        const to = warehouses.find((row) => row.id === values.to_warehouse_id);
        if (from?.id && to?.id && from.id === to.id) {
          return Alert.alert("Invalid transfer", "Choose two different warehouses.");
        }
        const record = {
          id,
          user_id: session?.user.id,
          product_id: product?.id || null,
          product_name: asText(product?.name),
          from_warehouse_id: from?.id || null,
          from_warehouse: asText(from?.name),
          to_warehouse_id: to?.id || null,
          to_warehouse: asText(to?.name),
          quantity: Number(values.quantity),
          notes: values.notes?.trim() || null,
          transfer_date: values.transfer_date,
          status: values.status || "Pending",
        };
        const needsCompletion = record.status === "Completed" && editing?.status !== "Completed";
        if (needsCompletion) {
          const pendingRecord = { ...record, status: "Pending" };
          const movement = {
            id: Crypto.randomUUID(),
            user_id: session?.user.id,
            product_id: record.product_id,
            product_name: record.product_name,
            type: "Transfer",
            quantity: record.quantity,
            reference: `${record.from_warehouse} → ${record.to_warehouse}`,
            notes: record.notes,
            movement_date: record.transfer_date,
          };
          await persistMany(
            [
              {
                operation: {
                  kind: "record.upsert",
                  table: "stock_transfers",
                  record: pendingRecord,
                },
                changes: [{ table: "stock_transfers", record: pendingRecord }],
              },
              {
                operation: { kind: "transfer.complete", id },
                changes: [
                  { table: "stock_transfers", record: { ...record, status: "Completed" } },
                  { table: "stock_movements", record: movement },
                ],
              },
            ],
            editing ? "Transfer updated and completed." : "Transfer created and completed.",
          );
        } else {
          await persist(
            { kind: "record.upsert", table: "stock_transfers", record },
            [{ table: "stock_transfers", record }],
            [],
            editing ? "Transfer updated." : "Transfer created.",
          );
        }
      } else if (section === "stock") {
        const product = products.find((row) => row.id === values.product_id);
        if (!product) return Alert.alert("Product unavailable", "Choose a saved product.");
        const quantity = Number(values.quantity);
        const type = values.type as "Stock In" | "Stock Out" | "Adjustment";
        const notes = [values.reason, values.notes?.trim()].filter(Boolean).join(" — ");
        const movementId = Crypto.randomUUID();
        const current = asNumber(product.stock_quantity);
        const next =
          type === "Adjustment"
            ? quantity
            : type === "Stock Out"
              ? current - quantity
              : current + quantity;
        if (next < 0) return Alert.alert("Not enough stock", "Stock out exceeds available stock.");
        const updatedProduct = { ...product, stock_quantity: next };
        const movement = {
          id: movementId,
          user_id: session?.user.id,
          product_id: product.id,
          product_name: product.name,
          type,
          quantity: next - current,
          reference: type === "Adjustment" ? "set" : null,
          notes,
          movement_date: currentDate(),
        };
        await persist(
          { kind: "stock.adjust", movementId, productId: product.id, type, quantity, notes },
          [
            { table: "products", record: updatedProduct },
            { table: "stock_movements", record: movement },
          ],
          [],
          `${type} recorded for ${product.name}.`,
        );
      } else if (section === "expiring") {
        const id = Crypto.randomUUID();
        const record = {
          id,
          user_id: session?.user.id,
          product_id: values.product_id,
          batch_number: values.batch_number.trim(),
          expiry_date: values.expiry_date,
          quantity: Number(values.quantity),
          created_at: new Date().toISOString(),
        };
        await persist(
          { kind: "batch.create", record },
          [{ table: "stock_batches", record }],
          [],
          "Stock batch saved.",
        );
      }
      setFormOpen(false);
    } catch (cause) {
      Alert.alert(
        "Could not save inventory update",
        cause instanceof Error ? cause.message : "Try again.",
      );
    }
  };

  const completePurchase = async (purchase: Row) => {
    if (purchase.status === "Received") return;
    const items = purchaseItemsFor(rowId(purchase));
    const changes: InventoryCacheChange[] = [
      { table: "inventory_purchases", record: { ...purchase, status: "Received" } },
    ];
    for (const item of items) {
      const product = products.find((row) => row.id === item.product_id);
      if (!product) continue;
      const qty = asNumber(item.quantity);
      const oldQuantity = asNumber(product.stock_quantity);
      const newQuantity = oldQuantity + qty;
      const oldCost = asNumber(product.cost_price);
      const nextCost =
        newQuantity > 0
          ? Math.round(
              ((Math.max(0, oldQuantity) * oldCost + qty * asNumber(item.unit_cost)) /
                newQuantity) *
                100,
            ) / 100
          : asNumber(item.unit_cost);
      changes.push({
        table: "products",
        record: { ...product, stock_quantity: newQuantity, cost_price: nextCost },
      });
      changes.push({
        table: "stock_movements",
        record: {
          id: Crypto.randomUUID(),
          user_id: session?.user.id,
          product_id: product.id,
          product_name: product.name,
          type: "Purchase",
          quantity: qty,
          reference: asText(purchase.purchase_no),
          notes: `Received from ${asText(purchase.supplier_name) || "supplier"} @ ${asNumber(item.unit_cost)}/unit`,
          movement_date: asText(purchase.purchase_date) || currentDate(),
        },
      });
    }
    try {
      await persist(
        { kind: "purchase.receive", id: rowId(purchase) },
        changes,
        [],
        `${asText(purchase.purchase_no)} received — stock updated.`,
      );
    } catch (cause) {
      Alert.alert(
        "Could not receive purchase",
        cause instanceof Error ? cause.message : "Try again.",
      );
    }
  };

  const returnPurchase = async (purchase: Row) => {
    if (purchase.status !== "Received" || isPurchaseReturned(purchase)) return;
    const reference = purchaseReturnReference(purchase);
    const changes: InventoryCacheChange[] = [];
    for (const item of purchaseItemsFor(rowId(purchase))) {
      const product = products.find((row) => row.id === item.product_id);
      if (!product) continue;
      const quantity = asNumber(item.quantity);
      if (asNumber(product.stock_quantity) < quantity) {
        Alert.alert(
          "Insufficient stock to return",
          `${product.name} has ${asNumber(product.stock_quantity)} units available, but ${quantity} units are in this purchase.`,
        );
        return;
      }
      changes.push({
        table: "products",
        record: {
          ...product,
          stock_quantity: Math.max(0, asNumber(product.stock_quantity) - quantity),
        },
      });
      changes.push({
        table: "stock_movements",
        record: {
          id: Crypto.randomUUID(),
          user_id: session?.user.id,
          product_id: product.id,
          product_name: product.name,
          type: "Stock Out",
          quantity: -quantity,
          reference,
          notes: `Returned to ${asText(purchase.supplier_name) || "supplier"}`,
          movement_date: currentDate(),
        },
      });
    }
    try {
      await persist(
        { kind: "purchase.return", id: rowId(purchase) },
        changes,
        [],
        "Purchase return recorded — stock reduced.",
      );
    } catch (cause) {
      Alert.alert(
        "Could not return purchase",
        cause instanceof Error ? cause.message : "Try again.",
      );
    }
  };

  const completeTransfer = async (transfer: Row) => {
    if (transfer.status !== "Pending") return;
    const movement = {
      id: Crypto.randomUUID(),
      user_id: session?.user.id,
      product_id: transfer.product_id,
      product_name: transfer.product_name,
      type: "Transfer",
      quantity: asNumber(transfer.quantity),
      reference: `${asText(transfer.from_warehouse)} → ${asText(transfer.to_warehouse)}`,
      notes: transfer.notes || null,
      movement_date: asText(transfer.transfer_date) || currentDate(),
    };
    try {
      await persist(
        { kind: "transfer.complete", id: rowId(transfer) },
        [
          { table: "stock_transfers", record: { ...transfer, status: "Completed" } },
          { table: "stock_movements", record: movement },
        ],
        [],
        "Transfer completed.",
      );
    } catch (cause) {
      Alert.alert(
        "Could not complete transfer",
        cause instanceof Error ? cause.message : "Try again.",
      );
    }
  };

  const deleteRecord = (row: Row) => {
    const label = asText(
      row.name || row.purchase_no || row.product_name || row.batch_number || "record",
    );
    if (section === "purchases" && row.status === "Received") {
      Alert.alert(
        "Purchase already received",
        "Received purchases cannot be deleted because they have changed stock.",
      );
      return;
    }
    if (
      section === "purchases" &&
      payments.some((payment) => (payment.reference ?? "").includes(sourcePaymentToken(rowId(row))))
    ) {
      Alert.alert(
        "Purchase has payments",
        "Keep this purchase so its supplier payment history remains linked.",
      );
      return;
    }
    const confirm = () => {
      void (async () => {
        try {
          const changes: InventoryCacheChange[] = [];
          let operation: InventoryOperation;
          if (section === "products") {
            const hasHistory =
              purchaseItems.some((item) => item.product_id === row.id) ||
              movements.some((movement) => movement.product_id === row.id);
            if (hasHistory) {
              const archived = { ...row, active: false };
              changes.push({ table: "products", record: archived });
            } else {
              changes.push({ table: "products", recordId: rowId(row) });
            }
            operation = { kind: "product.delete", id: rowId(row) };
          } else if (section === "categories") {
            changes.push({ table: "product_categories", recordId: rowId(row) });
            for (const product of products.filter((item) => item.category_id === row.id)) {
              changes.push({ table: "products", record: { ...product, category_id: null } });
            }
            operation = { kind: "record.delete", table: "product_categories", id: rowId(row) };
          } else if (section === "suppliers") {
            changes.push({ table: "suppliers", recordId: rowId(row) });
            for (const purchase of purchases.filter((item) => item.supplier_id === row.id)) {
              changes.push({
                table: "inventory_purchases",
                record: { ...purchase, supplier_id: null },
              });
            }
            operation = { kind: "record.delete", table: "suppliers", id: rowId(row) };
          } else if (section === "warehouses") {
            changes.push({ table: "warehouses", recordId: rowId(row) });
            for (const product of products.filter((item) => item.warehouse_id === row.id)) {
              changes.push({ table: "products", record: { ...product, warehouse_id: null } });
            }
            for (const transfer of transfers) {
              if (transfer.from_warehouse_id === row.id || transfer.to_warehouse_id === row.id) {
                changes.push({
                  table: "stock_transfers",
                  record: {
                    ...transfer,
                    from_warehouse_id:
                      transfer.from_warehouse_id === row.id ? null : transfer.from_warehouse_id,
                    to_warehouse_id:
                      transfer.to_warehouse_id === row.id ? null : transfer.to_warehouse_id,
                  },
                });
              }
            }
            operation = { kind: "record.delete", table: "warehouses", id: rowId(row) };
          } else if (section === "transfers") {
            changes.push({ table: "stock_transfers", recordId: rowId(row) });
            operation = { kind: "record.delete", table: "stock_transfers", id: rowId(row) };
          } else if (section === "purchases") {
            changes.push({ table: "inventory_purchases", recordId: rowId(row) });
            for (const item of purchaseItemsFor(rowId(row))) {
              changes.push({ table: "inventory_purchase_items", recordId: rowId(item) });
            }
            operation = { kind: "purchase.delete", id: rowId(row) };
          } else {
            return;
          }
          await persist(operation, changes, [], `${label} removed.`);
          setDetail(null);
        } catch (cause) {
          Alert.alert(
            "Could not delete record",
            cause instanceof Error ? cause.message : "Try again.",
          );
        }
      })();
    };
    Alert.alert(
      section === "products" ? "Delete product" : `Delete ${section.slice(0, -1)}`,
      section === "products"
        ? `${label} will be archived when it has purchase, sales or stock history; otherwise it will be deleted.`
        : `${label} will be removed from your ${section} records.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: confirm },
      ],
    );
  };

  const { detailRows, exportRows } = createInventoryRecordData({
    section,
    purchases,
    purchaseItems,
    movements,
    products,
    visibleRows,
    productCountForCategory,
    purchasesForSupplier,
    purchaseItemsFor,
    purchasePaid,
    isPurchaseReturned,
  });

  const doExport = async (type: "csv" | "excel" | "pdf-print" | "pdf-share") => {
    const { headers, rows } = exportRows();
    try {
      if (type === "csv") {
        await shareInventoryCsv(`${section}.csv`, headers, rows);
      } else if (type === "excel") {
        await shareInventoryExcel(`${section}.xls`, headers, rows);
      } else {
        await printInventoryPdf(
          currentTitle.title,
          headers,
          rows,
          type === "pdf-print" ? "print" : "share",
        );
      }
      setExportOpen(false);
    } catch (cause) {
      Alert.alert(
        "Export failed",
        cause instanceof Error ? cause.message : "Could not export these records.",
      );
    }
  };

  return {
    db,
    session,
    isOnline,
    syncing,
    syncNow,
    barcode,
    width,
    data,
    loading,
    loadError,
    queue,
    search,
    setSearch,
    filter,
    setFilter,
    formOpen,
    setFormOpen,
    detail,
    setDetail,
    editing,
    values,
    lines,
    lineSearch,
    photo,
    setPhoto,
    setLineSearch,
    photoError,
    quickType,
    setQuickType,
    quickValues,
    setQuickValues,
    exportOpen,
    setExportOpen,
    overviewDays,
    setOverviewDays,
    batchPage,
    setBatchPage,
    signedImages,
    products,
    categories,
    suppliers,
    warehouses,
    purchases,
    purchaseItems,
    transfers,
    movements,
    batches,
    accounts,
    payments,
    load,
    stockValue,
    totalStock,
    currentTitle,
    productCountForCategory,
    purchasesForSupplier,
    purchaseItemsFor,
    purchasePaid,
    isPurchaseReturned,
    visibleRows,
    filterOptions,
    summaryItems,
    updateValue,
    openForm,
    openQuickForm,
    saveQuickRecord,
    selectPhoto,
    addPurchaseLine,
    updatePurchaseLine,
    setLines,
    purchaseTotal,
    submitForm,
    completePurchase,
    returnPurchase,
    completeTransfer,
    deleteRecord,
    detailRows,
    exportRows,
    doExport,
  };
}
