import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { CreditCard, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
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
  StatusBadge,
  SummaryStrip,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import { enqueueSalesOperations, readSalesCache, type SalesOperation } from "../../lib/offline-db";
import {
  formatMoney,
  mapSale,
  mapSalePayment,
  type Sale,
  type SalePayment,
} from "../../lib/sales-model";
import { shareSalesCsv } from "../../lib/sales-pdf";

const METHODS = ["cash", "mobile money", "bank", "card"];
const STATUSES = ["Received", "Pending"];
const today = () => new Date().toISOString().slice(0, 10);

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
    amount_paid: Math.max(0, Math.min(sale.total, amountPaid)),
    payment_method: sale.paymentMethod,
    shift_id: sale.shiftId || null,
    status: sale.status.toLowerCase(),
    notes: sale.notes,
  };
}

export default function SalesPaymentsScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [shiftId, setShiftId] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SalePayment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalePayment | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [status, setStatus] = useState("Received");
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [paymentRows, saleRows, shiftRows] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_payments"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "cash_register_shifts"),
      ]);
      setPayments(paymentRows.map(mapSalePayment));
      setSales(saleRows.map(mapSale).filter((sale) => sale.status === "Completed"));
      setShiftId(String(shiftRows.find((row) => row.status === "open")?.id ?? ""));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load payments.");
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
    return payments
      .filter((payment) => filter === "all" || payment.status === filter)
      .filter(
        (payment) =>
          !term ||
          `${payment.invoiceNumber} ${payment.customerName} ${payment.paymentDate} ${payment.method}`
            .toLowerCase()
            .includes(term),
      )
      .sort((left, right) => right.paymentDate.localeCompare(left.paymentDate));
  }, [filter, payments, query]);
  const invoices = sales.filter((sale) => sale.status === "Completed");
  const received = payments
    .filter((payment) => payment.status === "Received")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const outstanding = invoices.reduce(
    (sum, sale) => sum + Math.max(0, sale.total - sale.amountPaid),
    0,
  );
  const openEditor = (payment: SalePayment | null) => {
    setEditing(payment);
    setInvoiceNumber(payment?.invoiceNumber ?? "");
    setPaymentDate(payment?.paymentDate ?? today());
    setAmount(payment ? String(payment.amount) : "");
    setMethod(payment?.method ?? "cash");
    setStatus(payment?.status ?? "Received");
    setReference(payment?.reference ?? "");
    setError("");
    setEditorOpen(true);
  };

  const savePayment = async () => {
    if (!session) return;
    const sale = invoices.find((row) => row.invoiceNumber === invoiceNumber);
    const value = Number(amount);
    if (!sale) {
      setError("Choose an invoice for this payment.");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    const oldSale = editing ? invoices.find((row) => row.id === editing.saleId) : undefined;
    const oldReceived = editing?.status === "Received" ? editing.amount : 0;
    const remaining = Math.max(
      0,
      sale.total - sale.amountPaid + (oldSale?.id === sale.id ? oldReceived : 0),
    );
    if (status === "Received" && value > remaining + 0.005) {
      setError("Payment exceeds the outstanding invoice balance.");
      return;
    }

    const paymentId = Crypto.randomUUID();
    const record = {
      id: paymentId,
      sale_id: sale.id,
      invoice_number: sale.invoiceNumber,
      customer_name: sale.customerName,
      payment_date: paymentDate,
      amount: value,
      method,
      reference: reference.trim() || null,
      notes: null,
      status,
      shift_id: status === "Received" ? shiftId || null : null,
    };
    const entries: Parameters<typeof enqueueSalesOperations>[2] = [];
    if (editing) {
      entries.push({
        id: Crypto.randomUUID(),
        operation: { kind: "payment.delete", id: editing.id },
        cacheChanges: [
          { table: "sales_payments", recordId: editing.id },
          ...(oldSale
            ? [
                {
                  table: "sales" as const,
                  record: saleCacheRecord(oldSale, oldSale.amountPaid - oldReceived),
                },
              ]
            : []),
        ],
      });
    }
    const newPaid = sale.amountPaid - (oldSale?.id === sale.id ? oldReceived : 0);
    entries.push({
      id: Crypto.randomUUID(),
      operation: {
        kind: status === "Received" ? "payment.create" : "payment.pending",
        record,
      },
      cacheChanges: [
        { table: "sales_payments", record },
        {
          table: "sales",
          record: saleCacheRecord(sale, newPaid + (status === "Received" ? value : 0)),
        },
      ],
    });

    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperations(db, session.user.id, entries);
      setEditorOpen(false);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the payment.");
    } finally {
      setBusy(false);
    }
  };

  const deletePayment = async () => {
    if (!session || !deleteTarget) return;
    const payment = deleteTarget;
    const sale = invoices.find((row) => row.id === payment.saleId);
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperations(db, session.user.id, [
        {
          id: Crypto.randomUUID(),
          operation: { kind: "payment.delete", id: payment.id },
          cacheChanges: [
            { table: "sales_payments", recordId: payment.id },
            ...(sale
              ? [
                  {
                    table: "sales" as const,
                    record: saleCacheRecord(
                      sale,
                      sale.amountPaid - (payment.status === "Received" ? payment.amount : 0),
                    ),
                  },
                ]
              : []),
          ],
        },
      ]);
      setDeleteTarget(null);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the payment.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      await shareSalesCsv(
        "payments",
        ["Invoice", "Customer", "Date", "Amount", "Method", "Reference", "Status"],
        visible.map((payment) => [
          payment.invoiceNumber,
          payment.customerName,
          payment.paymentDate,
          payment.amount,
          payment.method,
          payment.reference,
          payment.status,
        ]),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export payments.");
    }
  };

  return (
    <SalesPage
      title="Payments"
      subtitle="Money received against completed invoices"
      icon={CreditCard}
      action={
        <View style={styles.headerActions}>
          <PrimaryAction label="Export CSV" secondary onPress={() => void exportCsv()} />
          <PrimaryAction label="Record payment" onPress={() => openEditor(null)} />
        </View>
      }
    >
      <SummaryStrip
        items={[
          { label: "Received", value: formatMoney(received), hint: `${payments.length} payments` },
          { label: "Outstanding", value: formatMoney(outstanding), tone: "warning" },
        ]}
      />
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Search invoice, customer..."
      />
      <FilterChips label="STATUS" value={filter} options={STATUSES} onChange={setFilter} />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {loading ? <LoadingInline label="Loading payment records..." /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState
          title="No payments recorded"
          description="Record a payment against a completed invoice."
          action={<PrimaryAction label="Record payment" onPress={() => openEditor(null)} />}
        />
      ) : null}
      {visible.map((payment) => (
        <View key={payment.id} style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => openEditor(payment)}
            style={styles.row}
          >
            <View style={styles.copy}>
              <Text style={styles.title}>{payment.invoiceNumber || "Unlinked payment"}</Text>
              <Text style={styles.meta}>
                {payment.customerName} · {payment.paymentDate}
              </Text>
              <Text style={styles.meta}>
                {payment.method}
                {payment.reference ? ` · ${payment.reference}` : ""}
              </Text>
            </View>
            <View style={styles.amount}>
              <Text style={styles.money}>{formatMoney(payment.amount)}</Text>
              <StatusBadge value={payment.status} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete payment for ${payment.invoiceNumber}`}
            onPress={() => setDeleteTarget(payment)}
            style={styles.delete}
          >
            <Trash2 size={15} color="#fda4af" />
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        </View>
      ))}

      <SalesSheet
        open={editorOpen}
        title={editing ? "Edit payment" : "Record payment"}
        description="Received payments update the invoice balance. Pending payments do not affect cash or balances until collected."
        onClose={() => setEditorOpen(false)}
        footer={
          <>
            <PrimaryAction label="Cancel" secondary onPress={() => setEditorOpen(false)} />
            <PrimaryAction
              label={busy ? "Saving..." : editing ? "Update payment" : "Save payment"}
              onPress={() => void savePayment()}
              disabled={busy}
            />
          </>
        }
      >
        {error ? <ErrorNotice>{error}</ErrorNotice> : null}
        <ChoiceRow
          label="Invoice"
          options={invoices.map((sale) => sale.invoiceNumber)}
          value={invoiceNumber}
          onChange={setInvoiceNumber}
        />
        {invoiceNumber ? (
          <Text style={styles.helper}>
            {invoices.find((sale) => sale.invoiceNumber === invoiceNumber)?.customerName ?? ""}
          </Text>
        ) : null}
        <Field
          label="Payment date"
          value={paymentDate}
          onChangeText={setPaymentDate}
          placeholder="YYYY-MM-DD"
        />
        <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <ChoiceRow label="Payment account" options={METHODS} value={method} onChange={setMethod} />
        <ChoiceRow label="Status" options={STATUSES} value={status} onChange={setStatus} />
        <Field label="Reference" value={reference} onChangeText={setReference} />
      </SalesSheet>

      <SalesSheet
        open={Boolean(deleteTarget)}
        title="Delete payment?"
        description="Deleting a received payment reverses its invoice balance and payment ledger entry."
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <PrimaryAction label="Cancel" secondary onPress={() => setDeleteTarget(null)} />
            <PrimaryAction
              label={busy ? "Deleting..." : "Delete payment"}
              onPress={() => void deletePayment()}
              disabled={busy}
            />
          </>
        }
      >
        {deleteTarget ? (
          <Text style={styles.helper}>
            {deleteTarget.invoiceNumber} · {formatMoney(deleteTarget.amount)}
          </Text>
        ) : null}
      </SalesSheet>
    </SalesPage>
  );
}

const styles = StyleSheet.create({
  headerActions: { width: "100%", flexDirection: "row", gap: 8 },
  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  copy: { flex: 1, minWidth: 0, gap: 5 },
  title: { color: theme.text, fontSize: 14, fontWeight: "800" },
  meta: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  amount: { alignItems: "flex-end", gap: 7 },
  money: { color: theme.accent, fontSize: 14, fontWeight: "800" },
  delete: { alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 6, padding: 5 },
  deleteText: { color: "#fda4af", fontSize: 11, fontWeight: "700" },
  helper: { color: theme.muted, fontSize: 12, lineHeight: 18 },
});
