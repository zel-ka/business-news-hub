import { useCallback, useMemo, useState } from "react";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { ClipboardList, FileText, Plus, Share2, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import { Card } from "../../components/ui";
import {
  ChoiceRow,
  ErrorNotice,
  Field,
  FilterChips,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
  SalesSheet,
  SearchField,
  SectionTitle,
  StatusBadge,
  SummaryStrip,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import {
  enqueueSalesOperation,
  readCachedRecords,
  readSalesCache,
  readSalesOperations,
  type CachedCustomer,
  type CachedProduct,
  type SalesCacheChange,
  type SalesLinePayload,
  type SalesOperation,
  type QueuedSalesOperation,
} from "../../lib/offline-db";
import {
  documentNumber,
  formatMoney,
  lineTotals,
  mapOrder,
  mapQuotation,
  productSpecification,
  quotationDocument,
  type Order,
  type Quotation,
} from "../../lib/sales-model";
import { exportSalesPdf, shareSalesCsv } from "../../lib/sales-pdf";

type Section = "quotations" | "orders";
type DraftLine = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxAmount: number;
  lineTotal: number;
};

const QUOTE_STATUSES = ["Draft", "Sent", "Accepted", "Rejected", "Expired"];
const ORDER_STATUSES = ["Pending", "Confirmed", "Fulfilled", "Cancelled"];

function priceForDocument(product: CachedProduct) {
  return product.retailPrice > 0 ? product.retailPrice : product.sellingPrice;
}

export default function SalesDocumentsScreen() {
  const { section: sectionParam } = useLocalSearchParams<{ section?: string }>();
  const section: Section = sectionParam === "orders" ? "orders" : "quotations";
  const isQuote = section === "quotations";
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [quotes, setQuotes] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quoteItems, setQuoteItems] = useState<Record<string, SalesLinePayload[]>>({});
  const [orderItems, setOrderItems] = useState<Record<string, SalesLinePayload[]>>({});
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [customers, setCustomers] = useState<CachedCustomer[]>([]);
  const [queue, setQueue] = useState<QueuedSalesOperation[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [detailId, setDetailId] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("Walk-in customer");
  const [status, setStatus] = useState("Draft");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [secondDate, setSecondDate] = useState("");
  const [discountText, setDiscountText] = useState("0");
  const [notes, setNotes] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [items, setItems] = useState<DraftLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [
        quoteRows,
        quoteLineRows,
        orderRows,
        orderLineRows,
        productRows,
        customerRows,
        queueRows,
      ] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "quotations"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "quotation_items"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_orders"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_order_items"),
        readCachedRecords<CachedProduct>(db, session.user.id, "products"),
        readCachedRecords<CachedCustomer>(db, session.user.id, "customers"),
        readSalesOperations(db, session.user.id),
      ]);
      setQuotes(quoteRows.map(mapQuotation).sort((a, b) => b.quoteDate.localeCompare(a.quoteDate)));
      setOrders(orderRows.map(mapOrder).sort((a, b) => b.orderDate.localeCompare(a.orderDate)));
      setQuoteItems(groupItems(quoteLineRows, "quotation_id"));
      setOrderItems(groupItems(orderLineRows, "order_id"));
      setProducts(productRows);
      setCustomers(customerRows);
      setQueue(queueRows.filter((row) => row.status === "failed"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load sales documents.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing) void load();
    }, [load, syncing]),
  );

  const rows = isQuote ? quotes : orders;
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      const number = isQuote ? (row as Quotation).quoteNo : (row as Order).orderNo;
      const name = row.customerName;
      const dateValue = isQuote ? (row as Quotation).quoteDate : (row as Order).orderDate;
      return (
        (filter === "all" || row.status === filter) &&
        (!term || `${number} ${name} ${dateValue}`.toLowerCase().includes(term))
      );
    });
  }, [filter, isQuote, query, rows]);

  const quoteTotal = quotes.reduce((sum, row) => sum + row.total, 0);
  const orderTotal = orders.reduce((sum, row) => sum + row.total, 0);
  const activeRecord = isQuote
    ? quotes.find((row) => row.id === detailId)
    : orders.find((row) => row.id === detailId);
  const activeItems = isQuote ? (quoteItems[detailId] ?? []) : (orderItems[detailId] ?? []);

  const startNew = () => {
    setEditingId("");
    setCustomerId("");
    setCustomerName("Walk-in customer");
    setStatus(isQuote ? "Draft" : "Pending");
    setDate(new Date().toISOString().slice(0, 10));
    setSecondDate("");
    setDiscountText("0");
    setNotes("");
    setItems([]);
    setItemSearch("");
    setFormOpen(true);
  };

  const startEdit = (id: string) => {
    setEditingId(id);
    if (isQuote) {
      const row = quotes.find((item) => item.id === id);
      if (!row) return;
      setCustomerId(row.customerId);
      setCustomerName(row.customerName);
      setStatus(row.status);
      setDate(row.quoteDate);
      setSecondDate(row.validUntil);
      setDiscountText(String(row.discountAmount));
      setNotes(row.notes);
      setItems(
        (quoteItems[id] ?? []).map((item) => ({
          id: item.id,
          productId: item.product_id ?? "",
          productName: item.product_name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          taxAmount: item.tax_amount ?? 0,
          lineTotal: item.line_total,
        })),
      );
    } else {
      const row = orders.find((item) => item.id === id);
      if (!row) return;
      setCustomerId(row.customerId);
      setCustomerName(row.customerName);
      setStatus(row.status);
      setDate(row.orderDate);
      setSecondDate(row.deliveryDate);
      setDiscountText(String(row.discountAmount));
      setNotes(row.notes);
      setItems(
        (orderItems[id] ?? []).map((item) => ({
          id: item.id,
          productId: item.product_id ?? "",
          productName: item.product_name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          taxAmount: item.tax_amount ?? 0,
          lineTotal: item.line_total,
        })),
      );
    }
    setFormOpen(true);
  };

  const toggleProduct = (product: CachedProduct) => {
    setItems((current) => {
      const found = current.find((item) => item.productId === product.id);
      if (found) {
        return current.filter((item) => item.productId !== product.id);
      }
      const unitPrice = priceForDocument(product);
      const quantity = 1;
      const lineTotal = unitPrice * quantity;
      return [
        ...current,
        {
          id: Crypto.randomUUID(),
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice,
          taxAmount: lineTotal * (product.taxRate / 100),
          lineTotal,
        },
      ];
    });
  };

  const patchLine = (productId: string, patch: Partial<DraftLine>) => {
    setItems((current) =>
      current.map((item) => {
        if (item.productId !== productId) return item;
        const next = { ...item, ...patch };
        next.quantity = Math.max(0, Number(next.quantity) || 0);
        next.unitPrice = Math.max(0, Number(next.unitPrice) || 0);
        next.lineTotal = next.quantity * next.unitPrice;
        const product = products.find((candidate) => candidate.id === productId);
        next.taxAmount = next.lineTotal * ((product?.taxRate ?? 0) / 100);
        return next;
      }),
    );
  };

  const totals = lineTotals(
    items.map((item) => ({
      id: item.id,
      product_id: item.productId || null,
      product_name: item.productName,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      tax_amount: item.taxAmount,
      line_total: item.lineTotal,
    })),
    Number(discountText) || 0,
  );

  const submitDocument = async () => {
    if (!session) return;
    if (!items.length) {
      setError("Add at least one product.");
      return;
    }
    if (!Number.isFinite(Number(discountText)) || Number(discountText) < 0) {
      setError("Enter a valid discount amount.");
      return;
    }
    if (isQuote && status === "Accepted") {
      setError("Convert an accepted quotation to an invoice instead of editing its status.");
      return;
    }
    if (!isQuote && status === "Fulfilled") {
      setError("Fulfil this order using the Fulfil & invoice action.");
      return;
    }
    const id = editingId || Crypto.randomUUID();
    const rowItems: SalesLinePayload[] = items.map((item) => ({
      id: item.id || Crypto.randomUUID(),
      product_id: item.productId || null,
      product_name: item.productName,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      tax_amount: item.taxAmount,
      line_total: item.lineTotal,
    }));
    const base = {
      id,
      customer_id: customerId || null,
      customer_name: customerName || "Walk-in customer",
      subtotal: totals.subtotal,
      tax_amount: totals.taxAmount,
      discount_amount: Number(discountText) || 0,
      total: totals.total,
      notes: notes.trim() || null,
      status,
    };
    const record = isQuote
      ? {
          ...base,
          quote_no: quotes.find((row) => row.id === id)?.quoteNo ?? documentNumber("QTN"),
          quote_date: date,
          valid_until: secondDate || null,
        }
      : {
          ...base,
          order_no: orders.find((row) => row.id === id)?.orderNo ?? documentNumber("SO"),
          order_date: date,
          delivery_date: secondDate || null,
        };
    const operation: SalesOperation = isQuote
      ? { kind: "quotation.upsert", record, items: rowItems }
      : { kind: "order.upsert", record, items: rowItems };
    const cacheChanges: SalesCacheChange[] = [
      { table: isQuote ? "quotations" : "sales_orders", record },
      {
        table: isQuote ? "quotation_items" : "sales_order_items",
        parentColumn: isQuote ? "quotation_id" : "order_id",
        parentId: id,
      },
      ...rowItems.map((item) => ({
        table: isQuote ? ("quotation_items" as const) : ("sales_order_items" as const),
        record: { ...item, [isQuote ? "quotation_id" : "order_id"]: id },
      })),
    ];
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        operation,
        cacheChanges,
      );
      setFormOpen(false);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the sales document.");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (row: Quotation | Order, nextStatus: string) => {
    if (!session) return;
    const isQuotation = "quoteNo" in row;
    const operation: SalesOperation = isQuotation
      ? { kind: "quotation.status", id: row.id, status: nextStatus }
      : { kind: "order.status", id: row.id, status: nextStatus };
    const record = {
      ...(isQuotation
        ? quotes.find((item) => item.id === row.id)
        : orders.find((item) => item.id === row.id)),
      status: nextStatus,
    };
    const cacheTable = isQuotation ? "quotations" : "sales_orders";
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(db, session.user.id, Crypto.randomUUID(), operation, [
        { table: cacheTable, record: toDbDocumentRecord(record, isQuotation) },
      ]);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this status.");
    } finally {
      setBusy(false);
    }
  };

  const deleteDocument = async () => {
    if (!session || !deleteId) return;
    const id = deleteId;
    const operation: SalesOperation = isQuote
      ? { kind: "quotation.delete", id }
      : { kind: "order.delete", id };
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(db, session.user.id, Crypto.randomUUID(), operation, [
        { table: isQuote ? "quotations" : "sales_orders", recordId: id },
        {
          table: isQuote ? "quotation_items" : "sales_order_items",
          parentColumn: isQuote ? "quotation_id" : "order_id",
          parentId: id,
        },
      ]);
      setDeleteId("");
      setDetailId("");
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the document.");
    } finally {
      setBusy(false);
    }
  };

  const convertOrFulfill = async (row: Quotation | Order) => {
    if (!session) return;
    const isQuotation = "quoteNo" in row;
    if (isQuotation && row.status === "Accepted") {
      setError("This quotation has already been converted.");
      return;
    }
    if (!isQuotation && row.status === "Fulfilled") {
      setError("This order has already been fulfilled.");
      return;
    }
    const sourceItems = isQuotation ? (quoteItems[row.id] ?? []) : (orderItems[row.id] ?? []);
    const saleId = Crypto.randomUUID();
    const invoiceNumber = documentNumber("INV");
    const saleItems: SalesLinePayload[] = sourceItems.map((item) => ({
      id: Crypto.randomUUID(),
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      tax_amount: item.tax_amount ?? 0,
      line_total: item.line_total,
    }));
    const sale = {
      id: saleId,
      invoiceNumber,
      customerId: row.customerId,
      customerName: row.customerName,
      saleDate: new Date().toISOString().slice(0, 10),
      subtotal: row.subtotal,
      taxAmount: row.taxAmount,
      discountAmount: row.discountAmount,
      total: row.total,
      amountPaid: 0,
      paymentMethod: "credit",
      notes: isQuotation
        ? `Converted from quotation ${(row as Quotation).quoteNo}`
        : `Fulfilled from order ${(row as Order).orderNo}`,
      items: saleItems,
    };
    const operation: SalesOperation = isQuotation
      ? { kind: "quotation.convert", quotationId: row.id, sale }
      : { kind: "order.fulfill", orderId: row.id, sale };
    const updatedSource = toDbDocumentRecord(
      { ...row, status: isQuotation ? "Accepted" : "Fulfilled" },
      isQuotation,
    );
    const saleRecord = {
      id: saleId,
      invoice_number: invoiceNumber,
      customer_id: row.customerId || null,
      customer_name: row.customerName,
      sale_date: sale.saleDate,
      due_date: null,
      subtotal: sale.subtotal,
      tax_amount: sale.taxAmount,
      discount_amount: sale.discountAmount,
      total: sale.total,
      amount_paid: 0,
      payment_method: "credit",
      status: "draft",
      notes: sale.notes,
    };
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(db, session.user.id, Crypto.randomUUID(), operation, [
        { table: isQuotation ? "quotations" : "sales_orders", record: updatedSource },
        { table: "sales", record: saleRecord },
        ...saleItems.map((item) => ({
          table: "sale_items" as const,
          record: { ...item, sale_id: saleId },
        })),
      ]);
      setDetailId("");
      if (isOnline) await syncNow();
      await load();
      router.push("/(tabs)/sales-invoices");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not convert this document.");
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = async (row: Quotation) => {
    const recordItems = (quoteItems[row.id] ?? []).map((item) => ({
      ...item,
      sale_id: row.id,
    }));
    const profiles = session
      ? await readSalesCache<Record<string, unknown>>(db, session.user.id, "profiles")
      : [];
    const profile = profiles[0];
    const business = {
      name: String(profile?.business_name || profile?.full_name || "Business"),
      address: String(profile?.business_address ?? ""),
      phone: String(profile?.phone ?? ""),
      logoPath: String(profile?.logo_path ?? ""),
    };
    const document = quotationDocument(row, recordItems, products, business);
    try {
      await exportSalesPdf(document, row.quoteNo, "share");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export quotation PDF.");
    }
  };

  const exportCsv = async () => {
    try {
      const list = visible.map((row) => {
        const code = "quoteNo" in row ? row.quoteNo : row.orderNo;
        const documentDate = "quoteDate" in row ? row.quoteDate : row.orderDate;
        return [code, row.customerName, documentDate, row.total, row.status];
      });
      await shareSalesCsv(
        isQuote ? "quotations" : "sales-orders",
        [isQuote ? "Quote" : "Order", "Customer", "Date", "Total", "Status"],
        list,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export records.");
    }
  };

  const productsFound = products
    .filter(
      (product) =>
        !itemSearch.trim() ||
        `${product.name} ${product.sku} ${product.category}`
          .toLowerCase()
          .includes(itemSearch.trim().toLowerCase()),
    )
    .slice(0, 24);
  const statuses = isQuote ? QUOTE_STATUSES : ORDER_STATUSES;

  return (
    <SalesPage
      title={isQuote ? "Quotations" : "Sales Orders"}
      subtitle={
        isQuote
          ? "Price offers for customers — stock stays untouched"
          : "Confirmed customer orders waiting to be fulfilled"
      }
      icon={isQuote ? FileText : ClipboardList}
      action={
        <View style={styles.headerActions}>
          <PrimaryAction label="Export CSV" secondary onPress={() => void exportCsv()} />
          <PrimaryAction label={isQuote ? "New quotation" : "New order"} onPress={startNew} />
        </View>
      }
    >
      <View style={styles.segmentRow}>
        <Segment
          label="Quotations"
          selected={isQuote}
          onPress={() =>
            router.replace({
              pathname: "/(tabs)/sales-documents",
              params: { section: "quotations" },
            })
          }
        />
        <Segment
          label="Sales Orders"
          selected={!isQuote}
          onPress={() =>
            router.replace({ pathname: "/(tabs)/sales-documents", params: { section: "orders" } })
          }
        />
      </View>
      <SummaryStrip
        items={[
          {
            label: isQuote ? "Quoted value" : "Order value",
            value: formatMoney(isQuote ? quoteTotal : orderTotal),
            hint: `${rows.length} ${isQuote ? "quotations" : "orders"}`,
            tone: "accent",
          },
        ]}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {queue.length > 0 ? (
        <ErrorNotice>{`${queue.length} document change${queue.length === 1 ? "" : "s"} need retry.`}</ErrorNotice>
      ) : null}
      <SearchField value={query} onChangeText={setQuery} />
      <FilterChips label="Status" value={filter} options={statuses} onChange={setFilter} />
      {loading ? <LoadingInline label={`Loading ${isQuote ? "quotations" : "orders"}...`} /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState
          title={
            rows.length === 0
              ? isQuote
                ? "No quotations yet"
                : "No sales orders"
              : "No matching records"
          }
          description={
            rows.length === 0
              ? isQuote
                ? "Create a quotation to send prices to a customer."
                : "Create an order to plan a future delivery."
              : "Adjust your search or status filter to see more results."
          }
          action={
            rows.length === 0 ? (
              <PrimaryAction label={isQuote ? "New quotation" : "New order"} onPress={startNew} />
            ) : undefined
          }
        />
      ) : null}
      {visible.map((row) => {
        const code = "quoteNo" in row ? row.quoteNo : row.orderNo;
        const dueDate = "quoteDate" in row ? row.validUntil : row.deliveryDate;
        return (
          <Card key={row.id} style={styles.documentCard}>
            <Pressable onPress={() => setDetailId(row.id)} accessibilityRole="button">
              <View style={styles.cardHeader}>
                <View style={styles.cardMain}>
                  <Text style={styles.recordNumber}>{code}</Text>
                  <Text numberOfLines={1} style={styles.customerName}>
                    {row.customerName}
                  </Text>
                </View>
                <StatusBadge value={row.status} />
              </View>
              <View style={styles.cardFooter}>
                <Text style={styles.recordDate}>{dueDate ? `Due ${dueDate}` : "No due date"}</Text>
                <Text style={styles.recordTotal}>{formatMoney(row.total)}</Text>
              </View>
            </Pressable>
            <View style={styles.actionsRow}>
              <ActionChip label="Edit" onPress={() => startEdit(row.id)} />
              {isQuote ? (
                <>
                  <ActionChip label="Mark sent" onPress={() => void changeStatus(row, "Sent")} />
                  {row.status !== "Accepted" ? (
                    <ActionChip label="Convert" onPress={() => void convertOrFulfill(row)} />
                  ) : null}
                  <ActionChip
                    label="PDF"
                    icon={Share2}
                    onPress={() => void exportPdf(row as Quotation)}
                  />
                </>
              ) : (
                <>
                  <ActionChip label="Confirm" onPress={() => void changeStatus(row, "Confirmed")} />
                  {row.status !== "Fulfilled" ? (
                    <ActionChip
                      label="Fulfil & invoice"
                      onPress={() => void convertOrFulfill(row)}
                    />
                  ) : null}
                  <ActionChip label="Cancel" onPress={() => void changeStatus(row, "Cancelled")} />
                </>
              )}
              <ActionChip label="Delete" icon={Trash2} onPress={() => setDeleteId(row.id)} danger />
            </View>
          </Card>
        );
      })}

      <SalesSheet
        open={formOpen}
        title={`${editingId ? "Edit" : "New"} ${isQuote ? "quotation" : "sales order"}`}
        description={
          isQuote
            ? "Quotations never change stock levels."
            : "Stock is reduced only when the order is fulfilled."
        }
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Saving..." : editingId ? "Update" : "Create"}
              disabled={busy || items.length === 0}
              onPress={() => void submitDocument()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setFormOpen(false)} />
          </>
        }
      >
        <ChoiceRow
          label="Customer"
          options={["Walk-in", ...customers.slice(0, 16).map((customer) => customer.name)]}
          value={customers.find((customer) => customer.id === customerId)?.name ?? "Walk-in"}
          onChange={(name) => {
            const customer = customers.find((row) => row.name === name);
            setCustomerId(customer?.id ?? "");
            setCustomerName(customer?.name ?? "Walk-in customer");
          }}
        />
        <ChoiceRow label="Status" options={statuses} value={status} onChange={setStatus} />
        <View style={styles.dateGrid}>
          <View style={styles.dateField}>
            <Field
              label={isQuote ? "Quote date" : "Order date"}
              value={date}
              onChangeText={setDate}
            />
          </View>
          <View style={styles.dateField}>
            <Field
              label={isQuote ? "Valid until" : "Delivery date"}
              value={secondDate}
              onChangeText={setSecondDate}
            />
          </View>
        </View>
        <SectionTitle>Items from Inventory</SectionTitle>
        <TextInput
          value={itemSearch}
          onChangeText={setItemSearch}
          placeholder="Search product by name"
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={styles.productSearch}
        />
        <View style={styles.productGrid}>
          {productsFound.map((product) => {
            const selected = items.find((item) => item.productId === product.id);
            return (
              <Pressable
                key={product.id}
                onPress={() => toggleProduct(product)}
                style={[styles.productTile, selected && styles.productTileSelected]}
              >
                <Text numberOfLines={1} style={styles.productName}>
                  {product.name}
                </Text>
                <Text style={styles.productMeta}>{formatMoney(priceForDocument(product))}</Text>
                <Text numberOfLines={2} style={styles.productSpec}>
                  {productSpecification(product)}
                </Text>
                <Text style={styles.productStock}>Stock {product.stockQuantity}</Text>
              </Pressable>
            );
          })}
          {productsFound.length === 0 ? (
            <Text style={styles.noProducts}>No products found in Inventory.</Text>
          ) : null}
        </View>
        <SectionTitle>Selected items</SectionTitle>
        {items.length === 0 ? (
          <Text style={styles.emptyItems}>
            No items yet — search above and tap a product to add it.
          </Text>
        ) : null}
        {items.map((item) => (
          <View key={item.productId} style={styles.selectedItem}>
            <View style={styles.selectedItemTop}>
              <Text numberOfLines={1} style={styles.productName}>
                {item.productName}
              </Text>
              <Pressable
                onPress={() =>
                  setItems((current) => current.filter((line) => line.productId !== item.productId))
                }
                accessibilityLabel={`Remove ${item.productName}`}
              >
                <Trash2 size={16} color={theme.danger} />
              </Pressable>
            </View>
            <View style={styles.lineFields}>
              <TextInput
                value={String(item.quantity)}
                onChangeText={(value) => patchLine(item.productId, { quantity: Number(value) })}
                keyboardType="decimal-pad"
                style={styles.quantityInput}
                accessibilityLabel={`${item.productName} quantity`}
              />
              <TextInput
                value={String(item.unitPrice)}
                onChangeText={(value) => patchLine(item.productId, { unitPrice: Number(value) })}
                keyboardType="decimal-pad"
                style={styles.priceInput}
                accessibilityLabel={`${item.productName} unit price`}
              />
              <Text style={styles.lineTotal}>{formatMoney(item.lineTotal)}</Text>
            </View>
          </View>
        ))}
        <View style={styles.dateGrid}>
          <View style={styles.dateField}>
            <Field
              label="Discount"
              value={discountText}
              onChangeText={setDiscountText}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={styles.dateField}>
            <Field label="Notes" value={notes} onChangeText={setNotes} />
          </View>
        </View>
        <View style={styles.summaryBox}>
          <DetailLine label="Subtotal" value={formatMoney(totals.subtotal)} />
          <DetailLine label="Tax" value={formatMoney(totals.taxAmount)} />
          <DetailLine label="Discount" value={`- ${formatMoney(Number(discountText) || 0)}`} />
          <DetailLine label="Total" value={formatMoney(totals.total)} accent />
        </View>
      </SalesSheet>

      <SalesSheet
        open={Boolean(activeRecord) && !formOpen}
        title={
          activeRecord
            ? "quoteNo" in activeRecord
              ? activeRecord.quoteNo
              : activeRecord.orderNo
            : isQuote
              ? "Quotation"
              : "Order"
        }
        description={isQuote ? "Quotation details" : "Sales order details"}
        onClose={() => setDetailId("")}
        footer={
          activeRecord ? (
            <>
              <PrimaryAction
                label={isQuote ? "Convert to invoice" : "Fulfil & invoice"}
                onPress={() => void convertOrFulfill(activeRecord)}
              />
              {isQuote ? (
                <PrimaryAction
                  label="Share PDF"
                  secondary
                  onPress={() => void exportPdf(activeRecord as Quotation)}
                />
              ) : null}
            </>
          ) : null
        }
      >
        {activeRecord ? (
          <>
            <DetailLine label="Customer" value={activeRecord.customerName} />
            <DetailLine
              label={isQuote ? "Date" : "Order date"}
              value={
                isQuote ? (activeRecord as Quotation).quoteDate : (activeRecord as Order).orderDate
              }
            />
            <DetailLine
              label={isQuote ? "Valid until" : "Delivery"}
              value={
                (isQuote
                  ? (activeRecord as Quotation).validUntil
                  : (activeRecord as Order).deliveryDate) || "—"
              }
            />
            {activeItems.map((item) => (
              <DetailLine
                key={item.id}
                label={`${item.product_name} × ${item.quantity}`}
                value={formatMoney(item.line_total)}
              />
            ))}
            <DetailLine label="Total" value={formatMoney(activeRecord.total)} accent />
            <DetailLine label="Status" value={activeRecord.status} />
            {activeRecord.notes ? <DetailLine label="Notes" value={activeRecord.notes} /> : null}
          </>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={Boolean(deleteId)}
        title={`Delete ${isQuote ? "quotation" : "order"}`}
        description="This document will be removed."
        onClose={() => setDeleteId("")}
        footer={
          <>
            <PrimaryAction label="Delete" disabled={busy} onPress={() => void deleteDocument()} />
            <PrimaryAction label="Cancel" secondary onPress={() => setDeleteId("")} />
          </>
        }
      >
        <Text style={styles.confirmText}>
          This action is queued offline if there is no connection.
        </Text>
      </SalesSheet>
    </SalesPage>
  );
}

function groupItems(rows: Record<string, unknown>[], parentColumn: string) {
  const groups: Record<string, SalesLinePayload[]> = {};
  for (const row of rows) {
    const parentId = String(row[parentColumn] ?? "");
    if (!parentId) continue;
    (groups[parentId] ??= []).push({
      id: String(row.id ?? ""),
      product_id: String(row.product_id ?? "") || null,
      product_name: String(row.product_name ?? ""),
      quantity: Number(row.quantity ?? 0),
      unit_price: Number(row.unit_price ?? 0),
      tax_amount: Number(row.tax_amount ?? 0),
      line_total: Number(row.line_total ?? 0),
    });
  }
  return groups;
}

function toDbDocumentRecord(row: unknown, isQuote: boolean) {
  const record = row as Record<string, unknown>;
  return {
    id: String(record.id),
    ...(isQuote
      ? {
          quote_no: record.quoteNo,
          quote_date: record.quoteDate,
          valid_until: record.validUntil || null,
        }
      : {
          order_no: record.orderNo,
          order_date: record.orderDate,
          delivery_date: record.deliveryDate || null,
        }),
    customer_id: record.customerId || null,
    customer_name: record.customerName,
    subtotal: record.subtotal,
    tax_amount: record.taxAmount,
    discount_amount: record.discountAmount,
    total: record.total,
    notes: record.notes || null,
    status: record.status,
  };
}

function Segment({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.segment, selected && styles.segmentSelected]}>
      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ActionChip({
  label,
  icon: Icon,
  onPress,
  danger = false,
}: {
  label: string;
  icon?: typeof Share2;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionChip}>
      {Icon ? <Icon size={13} color={danger ? theme.danger : theme.accent} /> : null}
      <Text style={[styles.actionChipText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

function DetailLine({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, accent && styles.detailAccent]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerActions: { width: "100%", flexDirection: "row", gap: 8 },
  segmentRow: {
    flexDirection: "row",
    gap: 8,
    padding: 4,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  segmentSelected: { backgroundColor: theme.accent },
  segmentText: { color: "rgba(255,255,255,0.65)", fontSize: 12, fontWeight: "700" },
  segmentTextSelected: { color: "#111" },
  documentCard: {
    padding: 14,
    gap: 10,
    borderRadius: 20,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cardMain: { flex: 1, gap: 3 },
  recordNumber: { color: theme.text, fontSize: 14, fontWeight: "700" },
  customerName: { color: theme.muted, fontSize: 11 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  recordDate: { color: "rgba(255,255,255,0.45)", fontSize: 10 },
  recordTotal: { color: theme.text, fontSize: 15, fontWeight: "800" },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  actionChip: {
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  actionChipText: { color: "rgba(255,255,255,0.75)", fontSize: 9, fontWeight: "600" },
  dangerText: { color: "#fda4af" },
  dateGrid: { flexDirection: "row", gap: 9 },
  dateField: { flex: 1, minWidth: 0 },
  productSearch: {
    minHeight: 40,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "rgba(0,0,0,0.25)",
    color: theme.text,
    fontSize: 12,
  },
  productGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  productTile: {
    width: "48%",
    minHeight: 105,
    justifyContent: "center",
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  productTileSelected: {
    borderColor: "rgba(251,191,36,0.7)",
    backgroundColor: "rgba(251,191,36,0.12)",
  },
  productName: { color: theme.text, fontSize: 11, fontWeight: "700" },
  productMeta: { marginTop: 4, color: "#fcd34d", fontSize: 11, fontWeight: "600" },
  productSpec: { marginTop: 3, color: "rgba(255,255,255,0.45)", fontSize: 9 },
  productStock: { marginTop: 4, color: "rgba(255,255,255,0.45)", fontSize: 9 },
  noProducts: { color: theme.muted, fontSize: 11 },
  emptyItems: {
    padding: 13,
    color: theme.muted,
    fontSize: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  selectedItem: {
    padding: 11,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(0,0,0,0.2)",
    gap: 9,
  },
  selectedItemTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  lineFields: { flexDirection: "row", alignItems: "center", gap: 8 },
  quantityInput: {
    width: 55,
    height: 34,
    textAlign: "center",
    color: theme.text,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "rgba(0,0,0,0.3)",
    fontSize: 12,
  },
  priceInput: {
    width: 88,
    height: 34,
    paddingHorizontal: 8,
    color: theme.text,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "rgba(0,0,0,0.3)",
    fontSize: 12,
  },
  lineTotal: { marginLeft: "auto", color: theme.accent, fontSize: 11, fontWeight: "800" },
  summaryBox: {
    padding: 12,
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  detailLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  detailLabel: { flex: 1, color: theme.muted, fontSize: 12 },
  detailValue: {
    maxWidth: "60%",
    color: theme.text,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "right",
  },
  detailAccent: { color: theme.accent, fontWeight: "800" },
  confirmText: { color: theme.muted, fontSize: 13, lineHeight: 20 },
});
