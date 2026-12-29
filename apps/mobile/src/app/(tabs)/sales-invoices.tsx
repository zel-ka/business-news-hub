import { useCallback, useMemo, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import * as Crypto from "expo-crypto";
import { CreditCard, Download, Printer, Receipt, Share2, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
  type CachedProduct,
  type QueuedSalesOperation,
} from "../../lib/offline-db";
import {
  formatMoney,
  invoiceDocument,
  mapSale,
  mapSaleLine,
  mapSalePayment,
  type Sale,
  type SaleLine,
  type SalePayment,
} from "../../lib/sales-model";
import { exportSalesPdf, shareSalesCsv } from "../../lib/sales-pdf";

const PAYMENT_METHODS = ["cash", "mobile money", "card", "bank", "credit"];

function paymentState(sale: Sale) {
  if (sale.status === "Cancelled") return "Cancelled";
  return sale.amountPaid >= sale.total ? "Paid" : sale.amountPaid > 0 ? "Partial" : "Unpaid";
}

export default function SalesInvoicesScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleLine[]>([]);
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [shiftId, setShiftId] = useState("");
  const [business, setBusiness] = useState({ name: "Business", address: "", phone: "" });
  const [queue, setQueue] = useState<QueuedSalesOperation[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [detail, setDetail] = useState<Sale | null>(null);
  const [payTarget, setPayTarget] = useState<Sale | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Sale | null>(null);
  const [paymentDeleteTarget, setPaymentDeleteTarget] = useState<SalePayment | null>(null);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [salesRows, itemRows, paymentRows, productRows, profileRows, queueRows, shiftRows] =
        await Promise.all([
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sale_items"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_payments"),
          readCachedRecords<CachedProduct>(db, session.user.id, "products"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "profiles"),
          readSalesOperations(db, session.user.id),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "cash_register_shifts"),
        ]);
      setSales(salesRows.map(mapSale).filter((row) => row.status !== "Draft"));
      setSaleItems(itemRows.map(mapSaleLine));
      setPayments(paymentRows.map(mapSalePayment));
      setProducts(productRows);
      setShiftId(String(shiftRows.find((row) => row.status === "open")?.id ?? ""));
      const profile = profileRows[0];
      if (profile) {
        setBusiness({
          name: String(profile.business_name || profile.full_name || "Business"),
          address: String(profile.business_address ?? ""),
          phone: String(profile.phone ?? ""),
        });
      }
      setQueue(queueRows.filter((row) => row.status === "failed"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load invoices.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing) void load();
    }, [load, syncing]),
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    if (dateFilter !== "all") {
      cutoff.setDate(
        cutoff.getDate() - (dateFilter === "Today" ? 0 : Number.parseInt(dateFilter, 10)),
      );
    }
    return sales
      .filter((sale) => filter === "all" || paymentState(sale) === filter)
      .filter((sale) => methodFilter === "all" || sale.paymentMethod.toLowerCase() === methodFilter)
      .filter(
        (sale) =>
          dateFilter === "all" ||
          new Date(`${sale.saleDate}T00:00:00`).getTime() >= cutoff.getTime(),
      )
      .filter(
        (sale) =>
          !term ||
          `${sale.invoiceNumber} ${sale.customerName} ${sale.saleDate}`
            .toLowerCase()
            .includes(term),
      )
      .sort((left, right) => right.saleDate.localeCompare(left.saleDate));
  }, [dateFilter, filter, methodFilter, query, sales]);

  const linesFor = (id: string) => saleItems.filter((item) => item.sale_id === id);
  const paymentsFor = (id: string) => payments.filter((payment) => payment.saleId === id);
  const outstanding = (sale: Sale) => Math.max(0, sale.total - sale.amountPaid);
  const unpaidTotal = sales.reduce((sum, sale) => sum + outstanding(sale), 0);
  const collected = sales.reduce((sum, sale) => sum + sale.amountPaid, 0);

  const runPdf = async (sale: Sale, action: "print" | "share") => {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const profile = await readSalesCache<Record<string, unknown>>(
        db,
        session.user.id,
        "profiles",
      );
      const profileRow = profile[0];
      const document = invoiceDocument(sale, linesFor(sale.id), products, {
        name: String(profileRow?.business_name || profileRow?.full_name || business.name),
        address: String(profileRow?.business_address ?? business.address),
        phone: String(profileRow?.phone ?? business.phone),
        logoPath: String(profileRow?.logo_path ?? ""),
      });
      await exportSalesPdf(document, sale.invoiceNumber, action);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export this invoice.");
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = async () => {
    if (!session || !payTarget) return;
    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (paymentAmount > outstanding(payTarget) + 0.005) {
      setError("Payment exceeds the outstanding invoice balance.");
      return;
    }

    const paymentId = Crypto.randomUUID();
    const payment = {
      id: paymentId,
      sale_id: payTarget.id,
      invoice_number: payTarget.invoiceNumber,
      customer_name: payTarget.customerName,
      payment_date: paymentDate,
      amount: paymentAmount,
      method,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
      status: "Received",
      shift_id: shiftId || null,
    };
    const sale = sales.find((row) => row.id === payTarget.id);
    if (!sale) {
      setError("This invoice is no longer available.");
      return;
    }
    const updatedSale = saleCacheRecord(
      sale,
      Math.min(payTarget.total, payTarget.amountPaid + paymentAmount),
    );
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "payment.create", record: payment },
        [
          { table: "sales_payments", record: payment },
          { table: "sales", record: updatedSale },
        ],
      );
      setPayTarget(null);
      setDetail(null);
      setAmount("");
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setReference("");
      setNotes("");
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the payment.");
    } finally {
      setBusy(false);
    }
  };

  const deletePayment = async () => {
    if (!session || !paymentDeleteTarget) return;
    const target = paymentDeleteTarget;
    const sale = sales.find((row) => row.id === target.saleId);
    if (!sale) {
      setError("The invoice for this payment is no longer available.");
      setPaymentDeleteTarget(null);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "payment.delete", id: target.id },
        [
          { table: "sales_payments", recordId: target.id },
          {
            table: "sales",
            record: saleCacheRecord(sale, Math.max(0, sale.amountPaid - target.amount)),
          },
        ],
      );
      setPaymentDeleteTarget(null);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the payment.");
    } finally {
      setBusy(false);
    }
  };

  const deleteInvoice = async () => {
    if (!session || !deleteTarget) return;
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "invoice.delete", id: deleteTarget.id },
        [
          { table: "sales", recordId: deleteTarget.id },
          { table: "sale_items", parentColumn: "sale_id", parentId: deleteTarget.id },
        ],
      );
      setDeleteTarget(null);
      setDetail(null);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the invoice.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      await shareSalesCsv(
        "invoices",
        ["Invoice", "Customer", "Date", "Total", "Paid", "Outstanding", "Payment"],
        visible.map((sale) => [
          sale.invoiceNumber,
          sale.customerName,
          sale.saleDate,
          sale.total,
          sale.amountPaid,
          outstanding(sale),
          paymentState(sale),
        ]),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export invoices.");
    }
  };

  return (
    <SalesPage
      title="Invoices"
      subtitle="Every completed sale and its payment position"
      icon={Receipt}
      action={
        <PrimaryAction
          label="Export CSV"
          secondary
          onPress={() => void exportCsv()}
          disabled={busy}
        />
      }
    >
      <SummaryStrip
        items={[
          {
            label: "Invoiced",
            value: formatMoney(sales.reduce((sum, sale) => sum + sale.total, 0)),
            hint: `${sales.length} invoices`,
            tone: "accent",
          },
          { label: "Collected", value: formatMoney(collected), tone: "success" },
          {
            label: "Outstanding",
            value: formatMoney(unpaidTotal),
            tone: unpaidTotal > 0 ? "warning" : "success",
          },
        ]}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {queue.length > 0 ? (
        <ErrorNotice>
          {`${queue.length} sales update${queue.length === 1 ? "" : "s"} need retry. Open a record to check its sync status.`}
        </ErrorNotice>
      ) : null}
      <SearchField value={query} onChangeText={setQuery} placeholder="Search invoices" />
      <FilterChips
        label="Payment"
        value={filter}
        options={["Paid", "Partial", "Unpaid", "Cancelled"]}
        onChange={setFilter}
      />
      <FilterChips
        label="Date range"
        value={dateFilter}
        options={["Today", "7 days", "30 days", "90 days"]}
        onChange={setDateFilter}
      />
      <FilterChips
        label="Method"
        value={methodFilter}
        options={[...new Set(sales.map((sale) => sale.paymentMethod.toLowerCase()))]}
        onChange={setMethodFilter}
      />
      {loading ? <LoadingInline label="Loading invoices..." /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState
          title={sales.length === 0 ? "No invoices yet" : "No matching records"}
          description={
            sales.length === 0
              ? "Complete a sale to raise your first invoice."
              : "Adjust your search or payment filter to see more results."
          }
          action={
            sales.length === 0 ? (
              <PrimaryAction label="New sale" onPress={() => router.push("/(tabs)/sales")} />
            ) : undefined
          }
        />
      ) : null}
      {visible.map((sale) => (
        <Card key={sale.id} style={styles.invoiceCard}>
          <Pressable onPress={() => setDetail(sale)} accessibilityRole="button">
            <View style={styles.cardTop}>
              <View style={styles.invoiceHeading}>
                <Text numberOfLines={1} style={styles.invoiceNo}>
                  {sale.invoiceNumber}
                </Text>
                <Text numberOfLines={1} style={styles.customer}>
                  {sale.customerName}
                </Text>
              </View>
              <StatusBadge value={paymentState(sale)} />
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.date}>{sale.saleDate}</Text>
              <Text style={styles.total}>{formatMoney(sale.total)}</Text>
            </View>
          </Pressable>
          <View style={styles.actionRow}>
            <IconAction label="Print" icon={Printer} onPress={() => void runPdf(sale, "print")} />
            <IconAction
              label="Share PDF"
              icon={Share2}
              onPress={() => void runPdf(sale, "share")}
            />
            {outstanding(sale) > 0 ? (
              <IconAction label="Payment" icon={CreditCard} onPress={() => setPayTarget(sale)} />
            ) : null}
            <IconAction label="Delete" icon={Trash2} danger onPress={() => setDeleteTarget(sale)} />
          </View>
        </Card>
      ))}

      <SalesSheet
        open={Boolean(detail)}
        title={detail?.invoiceNumber ?? "Invoice"}
        description="Invoice details"
        onClose={() => setDetail(null)}
        footer={
          detail ? (
            <>
              {outstanding(detail) > 0 ? (
                <PrimaryAction label="Record payment" onPress={() => setPayTarget(detail)} />
              ) : null}
              <PrimaryAction
                label="Share PDF"
                secondary
                onPress={() => void runPdf(detail, "share")}
              />
            </>
          ) : null
        }
      >
        {detail ? (
          <>
            <DetailRow label="Customer" value={detail.customerName} />
            <DetailRow label="Date" value={detail.saleDate} />
            {linesFor(detail.id).map((item) => (
              <DetailRow
                key={item.id}
                label={`${item.product_name} × ${item.quantity}`}
                value={formatMoney(item.line_total)}
              />
            ))}
            <DetailRow label="Subtotal" value={formatMoney(detail.subtotal)} />
            <DetailRow label="Discount" value={formatMoney(detail.discountAmount)} />
            <DetailRow label="Total" value={formatMoney(detail.total)} accent />
            <DetailRow label="Paid" value={formatMoney(detail.amountPaid)} />
            <DetailRow label="Outstanding" value={formatMoney(outstanding(detail))} />
            <DetailRow label="Payment" value={paymentState(detail)} />
            <SectionTitle>PAYMENTS</SectionTitle>
            {paymentsFor(detail.id).length ? (
              paymentsFor(detail.id).map((payment) => (
                <View key={payment.id} style={styles.paymentRow}>
                  <View style={styles.paymentCopy}>
                    <Text style={styles.paymentAmount}>{formatMoney(payment.amount)}</Text>
                    <Text style={styles.paymentMeta}>
                      {payment.paymentDate} · {payment.method}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setDetail(null);
                      setPaymentDeleteTarget(payment);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete payment of ${formatMoney(payment.amount)}`}
                    style={styles.paymentDelete}
                  >
                    <Trash2 size={15} color={theme.danger} />
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={styles.noPayments}>No additional payments recorded.</Text>
            )}
            {detail.notes ? <DetailRow label="Notes" value={detail.notes} /> : null}
          </>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={Boolean(payTarget)}
        title="Record payment"
        description={payTarget ? `Outstanding: ${formatMoney(outstanding(payTarget))}` : ""}
        onClose={() => setPayTarget(null)}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Saving..." : isOnline ? "Record payment" : "Save offline"}
              disabled={busy}
              onPress={() => void recordPayment()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setPayTarget(null)} />
          </>
        }
      >
        <Field
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder={payTarget ? String(Math.round(outstanding(payTarget))) : "0"}
        />
        <Field label="Payment date" value={paymentDate} onChangeText={setPaymentDate} />
        <ChoiceRow
          label="Payment method"
          options={PAYMENT_METHODS}
          value={method}
          onChange={setMethod}
        />
        <Field label="Reference" value={reference} onChangeText={setReference} />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      </SalesSheet>

      <SalesSheet
        open={Boolean(deleteTarget)}
        title="Delete invoice"
        description={`${deleteTarget?.invoiceNumber ?? ""} will be removed.`}
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Deleting..." : "Delete invoice"}
              disabled={busy}
              onPress={() => void deleteInvoice()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setDeleteTarget(null)} />
          </>
        }
      >
        <Text style={styles.confirmText}>
          This removes the invoice and its items. Completed stock movements are not reversed.
        </Text>
      </SalesSheet>

      <SalesSheet
        open={Boolean(paymentDeleteTarget)}
        title="Delete payment"
        description="This payment will be removed from the invoice and finance ledger."
        onClose={() => setPaymentDeleteTarget(null)}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Deleting..." : "Delete payment"}
              disabled={busy}
              onPress={() => void deletePayment()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setPaymentDeleteTarget(null)} />
          </>
        }
      >
        <Text style={styles.confirmText}>
          {paymentDeleteTarget
            ? `${formatMoney(paymentDeleteTarget.amount)} · ${paymentDeleteTarget.paymentDate}`
            : ""}
        </Text>
      </SalesSheet>
    </SalesPage>
  );
}

function saleCacheRecord(sale: Sale, amountPaid: number) {
  return {
    id: sale.id,
    invoice_number: sale.invoiceNumber,
    customer_id: sale.customerId || null,
    customer_name: sale.customerName,
    sale_date: sale.saleDate,
    subtotal: sale.subtotal,
    tax_amount: sale.taxAmount,
    discount_amount: sale.discountAmount,
    total: sale.total,
    amount_paid: amountPaid,
    payment_method: sale.paymentMethod,
    shift_id: sale.shiftId || null,
    status: sale.status.toLowerCase(),
    notes: sale.notes || null,
  };
}

function DetailRow({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, accent && styles.detailAccent]}>{value}</Text>
    </View>
  );
}

function IconAction({
  label,
  icon: Icon,
  onPress,
  danger = false,
}: {
  label: string;
  icon: typeof Download;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.iconAction} accessibilityLabel={label}>
      <Icon size={14} color={danger ? theme.danger : theme.accent} />
      <Text style={[styles.iconLabel, danger && styles.dangerLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  invoiceCard: {
    padding: 14,
    gap: 11,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderColor: "rgba(255,255,255,0.15)",
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  invoiceHeading: { flex: 1, gap: 3 },
  invoiceNo: { color: theme.text, fontSize: 14, fontWeight: "700" },
  customer: { color: theme.muted, fontSize: 11 },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 11,
  },
  date: { color: "rgba(255,255,255,0.45)", fontSize: 10 },
  total: { color: theme.text, fontSize: 15, fontWeight: "800" },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  iconAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  iconLabel: { color: "rgba(255,255,255,0.75)", fontSize: 9, fontWeight: "600" },
  dangerLabel: { color: "#fda4af" },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.12)",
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
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.12)",
  },
  paymentCopy: { flex: 1, gap: 3 },
  paymentAmount: { color: theme.text, fontSize: 12, fontWeight: "700" },
  paymentMeta: { color: theme.muted, fontSize: 10 },
  paymentDelete: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(251,113,133,0.1)",
  },
  noPayments: { color: theme.muted, fontSize: 11 },
});
