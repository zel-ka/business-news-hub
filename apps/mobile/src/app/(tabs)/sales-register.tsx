import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { Calculator } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import {
  ChoiceRow,
  ErrorNotice,
  Field,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
  SalesSheet,
  StatusBadge,
  SummaryStrip,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import { enqueueSalesOperation, readSalesCache } from "../../lib/offline-db";
import {
  formatMoney,
  mapCashShift,
  mapSale,
  mapSalePayment,
  mapSalesReturn,
  type CashShift,
  type Sale,
  type SalePayment,
  type SalesReturn,
} from "../../lib/sales-model";

function expectedCash(
  shift: CashShift | undefined,
  sales: Sale[],
  payments: SalePayment[],
  returns: SalesReturn[],
) {
  if (!shift) return 0;
  const receivedBySale = new Map<string, number>();
  for (const payment of payments) {
    if (payment.status !== "Received") continue;
    receivedBySale.set(payment.saleId, (receivedBySale.get(payment.saleId) ?? 0) + payment.amount);
  }
  const cashSales = sales
    .filter(
      (sale) =>
        (sale.status === "Completed" || sale.status === "Cancelled") &&
        sale.shiftId === shift.id &&
        sale.paymentMethod.toLowerCase() === "cash",
    )
    .reduce(
      (sum, sale) =>
        sum +
        Math.max(
          0,
          sale.amountPaid -
            (receivedBySale.get(sale.id) ?? 0) +
            returns
              .filter((row) => row.saleId === sale.id && row.refundId)
              .reduce((amount, row) => amount + row.refundedAmount, 0),
        ),
      0,
    );
  const cashPayments = payments
    .filter(
      (payment) =>
        payment.status === "Received" &&
        payment.shiftId === shift.id &&
        payment.method.toLowerCase().includes("cash"),
    )
    .reduce((sum, payment) => sum + payment.amount, 0);
  const cashRefunds = returns
    .filter(
      (row) =>
        row.refundShiftId === shift.id &&
        row.refundId &&
        row.refundMethod.toLowerCase().includes("cash"),
    )
    .reduce((sum, row) => sum + row.refundedAmount, 0);
  return shift.openedAmount + cashSales + cashPayments - cashRefunds;
}

export default function SalesRegisterScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [shifts, setShifts] = useState<CashShift[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [openingAmount, setOpeningAmount] = useState("0");
  const [closingAmount, setClosingAmount] = useState("0");
  const [notes, setNotes] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [shiftRows, saleRows, paymentRows, returnRows] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "cash_register_shifts"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_payments"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_returns"),
      ]);
      setShifts(shiftRows.map(mapCashShift).sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
      setSales(saleRows.map(mapSale));
      setPayments(paymentRows.map(mapSalePayment));
      setReturns(returnRows.map(mapSalesReturn));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load cash register shifts.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing) void load();
    }, [load, syncing]),
  );

  const activeShift = shifts.find((shift) => shift.status === "open");
  const expected = useMemo(
    () => expectedCash(activeShift, sales, payments, returns),
    [activeShift, payments, returns, sales],
  );
  const difference = Number(closingAmount) - expected;

  const saveShift = async () => {
    if (!session) return;
    const opening = Number(openingAmount);
    const closing = Number(closingAmount);
    if (
      activeShift
        ? !Number.isFinite(closing) || closing < 0
        : !Number.isFinite(opening) || opening < 0
    ) {
      setError("Enter a valid non-negative cash amount.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!activeShift) {
        const id = Crypto.randomUUID();
        const record = {
          id,
          opened_at: new Date().toISOString(),
          closed_at: null,
          opened_amount: opening,
          closing_amount: 0,
          expected_amount: 0,
          difference_amount: 0,
          status: "open",
          notes: notes.trim() || null,
        };
        await enqueueSalesOperation(
          db,
          session.user.id,
          Crypto.randomUUID(),
          { kind: "cashShift.open", record },
          [{ table: "cash_register_shifts", record }],
        );
      } else {
        const closed = {
          id: activeShift.id,
          opened_at: activeShift.openedAt,
          closed_at: new Date().toISOString(),
          opened_amount: activeShift.openedAmount,
          closing_amount: closing,
          expected_amount: expected,
          difference_amount: closing - expected,
          status: "closed",
          notes: notes.trim() || null,
        };
        await enqueueSalesOperation(
          db,
          session.user.id,
          Crypto.randomUUID(),
          { kind: "cashShift.close", record: closed },
          [{ table: "cash_register_shifts", record: closed }],
        );
      }
      setEditorOpen(false);
      setOpeningAmount("0");
      setClosingAmount("0");
      setNotes("");
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the register shift.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SalesPage
      title="Cash Register"
      subtitle="Track opening and closing cash and reconcile each shift"
      icon={Calculator}
      action={
        <PrimaryAction
          label={activeShift ? "Close shift" : "Open shift"}
          onPress={() => {
            setError("");
            setEditorOpen(true);
          }}
        />
      }
    >
      <SummaryStrip
        items={[
          {
            label: "Shift status",
            value: activeShift ? "Open" : "Closed",
            tone: activeShift ? "success" : undefined,
          },
          { label: "Opening cash", value: formatMoney(activeShift?.openedAmount ?? 0) },
          { label: "Expected cash", value: formatMoney(expected), tone: "accent" },
        ]}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {loading ? <LoadingInline label="Loading cash register..." /> : null}
      {!loading && shifts.length === 0 ? (
        <SalesEmptyState
          title="No shifts yet"
          description="Open a cash register shift to begin tracking cash."
        />
      ) : null}
      {shifts.map((shift) => (
        <View key={shift.id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.title}>
                {shift.openedAt ? new Date(shift.openedAt).toLocaleString() : "Cash shift"}
              </Text>
              <Text style={styles.meta}>Opening · {formatMoney(shift.openedAmount)}</Text>
              {shift.status === "closed" ? (
                <>
                  <Text style={styles.meta}>Counted · {formatMoney(shift.closingAmount)}</Text>
                  <Text style={styles.meta}>Expected · {formatMoney(shift.expectedAmount)}</Text>
                  <Text style={styles.difference}>
                    Difference · {formatMoney(shift.differenceAmount)}
                  </Text>
                </>
              ) : (
                <Text style={styles.meta}>Expected · {formatMoney(expected)}</Text>
              )}
              {shift.notes ? <Text style={styles.meta}>{shift.notes}</Text> : null}
            </View>
            <StatusBadge value={shift.status} />
          </View>
        </View>
      ))}

      <SalesSheet
        open={editorOpen}
        title={activeShift ? "Close cash shift" : "Open cash shift"}
        description={
          activeShift
            ? "Count the drawer and compare it with expected cash."
            : "Enter the opening cash before starting sales."
        }
        onClose={() => setEditorOpen(false)}
        footer={
          <>
            <PrimaryAction label="Cancel" secondary onPress={() => setEditorOpen(false)} />
            <PrimaryAction
              label={busy ? "Saving..." : activeShift ? "Close shift" : "Open shift"}
              disabled={busy}
              onPress={() => void saveShift()}
            />
          </>
        }
      >
        {error ? <ErrorNotice>{error}</ErrorNotice> : null}
        {activeShift ? (
          <>
            <Field
              label="Counted closing cash"
              value={closingAmount}
              onChangeText={setClosingAmount}
              keyboardType="decimal-pad"
            />
            <View style={styles.differenceBox}>
              <Text style={styles.meta}>Difference</Text>
              <Text style={styles.difference}>{formatMoney(difference)}</Text>
            </View>
            <Field label="Closing notes" value={notes} onChangeText={setNotes} multiline />
          </>
        ) : (
          <>
            <Field
              label="Opening cash"
              value={openingAmount}
              onChangeText={setOpeningAmount}
              keyboardType="decimal-pad"
            />
            <Field label="Opening notes" value={notes} onChangeText={setNotes} multiline />
          </>
        )}
      </SalesSheet>
    </SalesPage>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  copy: { flex: 1, minWidth: 0, gap: 5 },
  title: { color: theme.text, fontSize: 13, fontWeight: "800" },
  meta: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  difference: { color: theme.accent, fontSize: 12, fontWeight: "800" },
  differenceBox: {
    padding: 12,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.2)",
    gap: 5,
  },
});
