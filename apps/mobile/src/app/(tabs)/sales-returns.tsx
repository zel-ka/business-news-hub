import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { RotateCcw, Trash2 } from "lucide-react-native";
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
  StatusBadge,
  SummaryStrip,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import {
  enqueueSalesOperation,
  readSalesCache,
  readSalesOperations,
  type SalesCacheChange,
  type SalesLinePayload,
  type QueuedSalesOperation,
} from "../../lib/offline-db";
import {
  documentNumber,
  formatMoney,
  mapSale,
  mapSaleLine,
  mapSalesReturn,
  type Sale,
  type SaleLine,
  type SalesReturn,
} from "../../lib/sales-model";
import { shareSalesCsv } from "../../lib/sales-pdf";

const STATUSES = ["Pending", "Approved", "Rejected"];

export default function SalesReturnsScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [returnItems, setReturnItems] = useState<Record<string, SalesLinePayload[]>>({});
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleLine[]>([]);
  const [queue, setQueue] = useState<QueuedSalesOperation[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [refundTarget, setRefundTarget] = useState<SalesReturn | null>(null);
  const [refundMethod, setRefundMethod] = useState("cash");
  const [activeShiftId, setActiveShiftId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("Pending");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [returnRows, itemRows, saleRows, saleItemRows, queueRows, shiftRows] =
        await Promise.all([
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_returns"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_return_items"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "sale_items"),
          readSalesOperations(db, session.user.id),
          readSalesCache<Record<string, unknown>>(db, session.user.id, "cash_register_shifts"),
        ]);
      setReturns(
        returnRows.map(mapSalesReturn).sort((a, b) => b.returnDate.localeCompare(a.returnDate)),
      );
      setReturnItems(groupReturnItems(itemRows));
      setSales(saleRows.map(mapSale).filter((sale) => sale.status === "Completed"));
      setSaleItems(saleItemRows.map(mapSaleLine));
      setQueue(queueRows.filter((row) => row.status === "failed"));
      setActiveShiftId(String(shiftRows.find((row) => row.status === "open")?.id ?? ""));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load returns.");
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
    return returns.filter((row) => {
      const matches = `${row.returnNo} ${row.invoiceNumber} ${row.customerName} ${row.returnDate}`
        .toLowerCase()
        .includes(term);
      return matches && (filter === "all" || row.status === filter);
    });
  }, [filter, query, returns]);
  const activeReturn = returns.find((row) => row.id === detailId);
  const eligibleInvoices = sales.filter((sale) => sale.status === "Completed");
  const totalReturned = returns.reduce((sum, row) => sum + row.total, 0);

  const resetForm = () => {
    setInvoiceNumber("");
    setReturnDate(new Date().toISOString().slice(0, 10));
    setReason("");
    setStatus("Pending");
    setError("");
    setFormOpen(true);
  };

  const createReturn = async () => {
    if (!session) return;
    const sale = eligibleInvoices.find((row) => row.invoiceNumber === invoiceNumber);
    if (!sale) {
      setError("Choose a completed invoice to return.");
      return;
    }
    const sourceItems = saleItems.filter((item) => item.sale_id === sale.id);
    const id = Crypto.randomUUID();
    const returnNo = documentNumber("RET");
    const items: SalesLinePayload[] = sourceItems.map((item) => ({
      id: Crypto.randomUUID(),
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
    }));
    const record = {
      id,
      return_no: returnNo,
      sale_id: sale.id,
      invoice_number: sale.invoiceNumber,
      customer_name: sale.customerName,
      return_date: returnDate,
      reason: reason.trim() || null,
      total: items.reduce((sum, item) => sum + item.line_total, 0),
      status: status === "Approved" ? "Pending" : status,
    };
    const cacheChanges: SalesCacheChange[] = [
      { table: "sales_returns", record },
      ...items.map((item) => ({
        table: "sales_return_items" as const,
        record: { ...item, return_id: id },
      })),
    ];
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "return.upsert", record, items },
        cacheChanges,
      );
      if (status === "Approved") {
        await enqueueSalesOperation(
          db,
          session.user.id,
          Crypto.randomUUID(),
          { kind: "return.approve", id },
          [{ table: "sales_returns", record: { ...record, status: "Approved" } }],
        );
      }
      setFormOpen(false);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the return.");
    } finally {
      setBusy(false);
    }
  };

  const approveReturn = async (row: SalesReturn) => {
    if (!session || row.status === "Approved") return;
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "return.approve", id: row.id },
        [{ table: "sales_returns", record: { ...toDbReturn(row), status: "Approved" } }],
      );
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not approve the return.");
    } finally {
      setBusy(false);
    }
  };

  const refundReturn = async () => {
    if (!session || !refundTarget) return;
    const row = refundTarget;
    const sale = sales.find((candidate) => candidate.id === row.saleId);
    if (!sale) {
      setError("The invoice for this return is no longer available.");
      return;
    }
    const remainingTotal = Math.max(0, sale.total - Math.min(row.total, sale.total));
    const refundAmount = Math.max(0, sale.amountPaid - remainingTotal);
    if (refundAmount <= 0) {
      setError("There is no collected invoice balance available to refund.");
      return;
    }
    const refundId = Crypto.randomUUID();
    const record = {
      ...toDbReturn(row),
      refund_id: refundId,
      refunded_amount: refundAmount,
      refund_method: refundMethod,
      refund_shift_id: activeShiftId || null,
    };
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        {
          kind: "return.refund",
          id: row.id,
          refundId,
          method: refundMethod,
          shiftId: activeShiftId || undefined,
        },
        [
          { table: "sales_returns", record },
          {
            table: "sales",
            record: {
              id: sale.id,
              invoice_number: sale.invoiceNumber,
              customer_id: sale.customerId || null,
              customer_name: sale.customerName,
              sale_date: sale.saleDate,
              subtotal: sale.subtotal,
              tax_amount: sale.taxAmount,
              discount_amount: sale.discountAmount,
              total: remainingTotal,
              amount_paid: Math.max(0, sale.amountPaid - refundAmount),
              payment_method: sale.paymentMethod,
              shift_id: sale.shiftId || null,
              status: remainingTotal === 0 ? "cancelled" : "completed",
              notes: [sale.notes, `Refund issued for return ${row.returnNo}: ${refundAmount}`]
                .filter(Boolean)
                .join("\n"),
            },
          },
        ],
      );
      setRefundTarget(null);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not issue the refund.");
    } finally {
      setBusy(false);
    }
  };

  const deleteReturn = async () => {
    if (!session || !deleteId) return;
    const id = deleteId;
    setBusy(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "return.delete", id },
        [
          { table: "sales_returns", recordId: id },
          { table: "sales_return_items", parentColumn: "return_id", parentId: id },
        ],
      );
      setDeleteId("");
      setDetailId("");
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the return.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      await shareSalesCsv(
        "returns",
        ["Return", "Invoice", "Customer", "Date", "Value", "Status"],
        visible.map((row) => [
          row.returnNo,
          row.invoiceNumber,
          row.customerName,
          row.returnDate,
          row.total,
          row.status,
        ]),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export returns.");
    }
  };

  const detailItems = activeReturn ? (returnItems[activeReturn.id] ?? []) : [];

  return (
    <SalesPage
      title="Returns"
      subtitle="Returned goods — approval puts products back into stock"
      icon={RotateCcw}
      action={
        <View style={styles.headerActions}>
          <PrimaryAction label="Export CSV" secondary onPress={() => void exportCsv()} />
          <PrimaryAction label="New return" onPress={resetForm} />
        </View>
      }
    >
      <SummaryStrip
        items={[
          {
            label: "Returned value",
            value: formatMoney(totalReturned),
            hint: `${returns.length} returns`,
            tone: "accent",
          },
        ]}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {queue.length ? (
        <ErrorNotice>{`${queue.length} return update${queue.length === 1 ? "" : "s"} need retry.`}</ErrorNotice>
      ) : null}
      <SearchField value={query} onChangeText={setQuery} />
      <FilterChips label="Status" value={filter} options={STATUSES} onChange={setFilter} />
      {loading ? <LoadingInline label="Loading returns..." /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState
          title={returns.length === 0 ? "No returns" : "No matching records"}
          description={
            returns.length === 0
              ? "Record a return when a customer brings goods back."
              : "Adjust your search or status filter to see more results."
          }
          action={
            returns.length === 0 ? (
              <PrimaryAction label="New return" onPress={resetForm} />
            ) : undefined
          }
        />
      ) : null}
      {visible.map((row) => (
        <Card key={row.id} style={styles.returnCard}>
          <Pressable onPress={() => setDetailId(row.id)} accessibilityRole="button">
            <View style={styles.cardTop}>
              <View style={styles.cardHeading}>
                <Text style={styles.returnNumber}>{row.returnNo}</Text>
                <Text style={styles.customer}>
                  {row.customerName} · {row.invoiceNumber}
                </Text>
              </View>
              <StatusBadge value={row.status} />
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.date}>{row.returnDate}</Text>
              <Text style={styles.total}>{formatMoney(row.total)}</Text>
            </View>
          </Pressable>
          <View style={styles.actionRow}>
            {row.status === "Pending" ? (
              <ActionChip label="Approve & restock" onPress={() => void approveReturn(row)} />
            ) : null}
            {row.status === "Approved" && !row.refundId ? (
              <ActionChip label="Refund customer" onPress={() => setRefundTarget(row)} />
            ) : row.refundId ? (
              <Text style={styles.refundedLabel}>Refunded {formatMoney(row.refundedAmount)}</Text>
            ) : null}
            {row.status !== "Approved" && !row.refundId ? (
              <ActionChip label="Delete" icon={Trash2} danger onPress={() => setDeleteId(row.id)} />
            ) : null}
          </View>
        </Card>
      ))}

      <SalesSheet
        open={formOpen}
        title="New return"
        description="Choose the original invoice. Stock increases only after approval."
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Saving..." : "Save return"}
              disabled={busy}
              onPress={() => void createReturn()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setFormOpen(false)} />
          </>
        }
      >
        <ChoiceRow
          label="Invoice"
          options={eligibleInvoices.map((sale) => sale.invoiceNumber)}
          value={invoiceNumber}
          onChange={setInvoiceNumber}
        />
        <Field label="Return date" value={returnDate} onChangeText={setReturnDate} />
        <Field label="Reason" value={reason} onChangeText={setReason} />
        <ChoiceRow label="Status" options={STATUSES} value={status} onChange={setStatus} />
        {invoiceNumber ? (
          <Text style={styles.helperText}>
            All invoice items are included, matching the web return workflow. Approving the return
            restocks them.
          </Text>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={Boolean(activeReturn)}
        title={activeReturn?.returnNo ?? "Return"}
        description="Return details"
        onClose={() => setDetailId("")}
        footer={
          activeReturn?.status === "Pending" ? (
            <>
              <PrimaryAction
                label="Approve & restock"
                disabled={busy}
                onPress={() => void approveReturn(activeReturn)}
              />
              <PrimaryAction
                label="Delete"
                secondary
                onPress={() => setDeleteId(activeReturn.id)}
              />
            </>
          ) : null
        }
      >
        {activeReturn ? (
          <>
            <DetailRow label="Invoice" value={activeReturn.invoiceNumber} />
            <DetailRow label="Customer" value={activeReturn.customerName} />
            <DetailRow label="Date" value={activeReturn.returnDate} />
            <DetailRow label="Reason" value={activeReturn.reason || "—"} />
            {detailItems.map((item) => (
              <DetailRow
                key={item.id}
                label={`${item.product_name} × ${item.quantity}`}
                value={formatMoney(item.line_total)}
              />
            ))}
            <DetailRow label="Total" value={formatMoney(activeReturn.total)} accent />
            <DetailRow label="Status" value={activeReturn.status} />
            {activeReturn.refundId ? (
              <>
                <DetailRow label="Refunded" value={formatMoney(activeReturn.refundedAmount)} />
                <DetailRow label="Refund method" value={activeReturn.refundMethod} />
              </>
            ) : activeReturn.status === "Approved" ? (
              <PrimaryAction
                label="Refund customer"
                onPress={() => setRefundTarget(activeReturn)}
              />
            ) : null}
          </>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={Boolean(refundTarget)}
        title="Refund customer"
        description="Issue an idempotent refund for the collected invoice balance."
        onClose={() => setRefundTarget(null)}
        footer={
          <>
            <PrimaryAction label="Cancel" secondary onPress={() => setRefundTarget(null)} />
            <PrimaryAction
              label={busy ? "Processing..." : "Issue refund"}
              disabled={busy}
              onPress={() => void refundReturn()}
            />
          </>
        }
      >
        {refundTarget ? (
          <>
            <DetailRow label="Return" value={refundTarget.returnNo} />
            <DetailRow label="Invoice" value={refundTarget.invoiceNumber} />
            <DetailRow label="Return value" value={formatMoney(refundTarget.total)} />
            <ChoiceRow
              label="Refund method"
              options={["cash", "mobile money", "bank", "card"]}
              value={refundMethod}
              onChange={setRefundMethod}
            />
            {error ? <ErrorNotice>{error}</ErrorNotice> : null}
          </>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={Boolean(deleteId)}
        title="Delete return"
        description="This return will be removed."
        onClose={() => setDeleteId("")}
        footer={
          <>
            <PrimaryAction
              label={busy ? "Deleting..." : "Delete"}
              disabled={busy}
              onPress={() => void deleteReturn()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setDeleteId("")} />
          </>
        }
      >
        <Text style={styles.helperText}>Deleting a return does not change stock.</Text>
      </SalesSheet>
    </SalesPage>
  );
}

function groupReturnItems(rows: Record<string, unknown>[]) {
  const groups: Record<string, SalesLinePayload[]> = {};
  for (const row of rows) {
    const parentId = String(row.return_id ?? "");
    if (!parentId) continue;
    (groups[parentId] ??= []).push({
      id: String(row.id ?? ""),
      product_id: String(row.product_id ?? "") || null,
      product_name: String(row.product_name ?? ""),
      quantity: Number(row.quantity ?? 0),
      unit_price: Number(row.unit_price ?? 0),
      line_total: Number(row.line_total ?? 0),
    });
  }
  return groups;
}

function toDbReturn(row: SalesReturn) {
  return {
    id: row.id,
    return_no: row.returnNo,
    sale_id: row.saleId || null,
    invoice_number: row.invoiceNumber,
    customer_name: row.customerName,
    return_date: row.returnDate,
    reason: row.reason || null,
    total: row.total,
    status: row.status,
  };
}

function ActionChip({
  label,
  icon: Icon,
  onPress,
  danger = false,
}: {
  label: string;
  icon?: typeof Trash2;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionChip}>
      {Icon ? <Icon size={14} color={danger ? theme.danger : theme.accent} /> : null}
      <Text style={[styles.actionText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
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

const styles = StyleSheet.create({
  headerActions: { width: "100%", flexDirection: "row", gap: 8 },
  returnCard: {
    padding: 14,
    gap: 10,
    borderRadius: 20,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cardHeading: { flex: 1, gap: 3 },
  returnNumber: { color: theme.text, fontSize: 14, fontWeight: "700" },
  customer: { color: theme.muted, fontSize: 10 },
  cardBottom: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  date: { color: "rgba(255,255,255,0.45)", fontSize: 10 },
  total: { color: theme.text, fontSize: 15, fontWeight: "800" },
  actionRow: {
    flexDirection: "row",
    gap: 7,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  actionChip: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  actionText: { color: "rgba(255,255,255,0.75)", fontSize: 10, fontWeight: "600" },
  dangerText: { color: "#fda4af" },
  refundedLabel: { color: "#6ee7b7", fontSize: 10, fontWeight: "700", alignSelf: "center" },
  helperText: { color: theme.muted, fontSize: 12, lineHeight: 18 },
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
});
