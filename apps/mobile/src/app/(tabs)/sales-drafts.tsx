import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { FileText, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import {
  ErrorNotice,
  FilterChips,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
  SalesSheet,
  SearchField,
  StatusBadge,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import {
  deleteSaleDraft,
  enqueueSalesOperation,
  readSaleDrafts,
  readSalesCache,
  updateSaleDraft,
  type LocalSaleDraft,
  type QueuedDraft,
} from "../../lib/offline-db";
import { formatMoney, mapSale, mapSaleLine, type Sale } from "../../lib/sales-model";
import { shareSalesCsv } from "../../lib/sales-pdf";

type DraftEntry = {
  sale: Sale;
  localDraft?: LocalSaleDraft;
  queueStatus: QueuedDraft["status"];
  itemCount: number;
  queueError?: string;
};

export default function SalesDraftsScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [drafts, setDrafts] = useState<DraftEntry[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<DraftEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [saleRows, itemRows, queued] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sale_items"),
        readSaleDrafts(db, session.user.id),
      ]);
      const cached = saleRows
        .filter((row) => String(row.status).toLowerCase() === "draft")
        .map(mapSale);
      const entries = new Map<string, DraftEntry>(
        cached.map(
          (sale) => [sale.id, { sale, queueStatus: "synced" as const, itemCount: 0 }] as const,
        ),
      );
      const itemCounts = new Map<string, number>();
      for (const item of itemRows) {
        const saleId = String(item.sale_id ?? "");
        itemCounts.set(saleId, (itemCounts.get(saleId) ?? 0) + 1);
      }
      for (const [id, entry] of entries) {
        entries.set(id, { ...entry, itemCount: itemCounts.get(id) ?? 0 });
      }
      for (const item of queued) {
        if (item.draft.isCompleted) continue;
        const draft = item.draft;
        const sale = mapSale({
          id: draft.id,
          invoice_number: draft.invoiceNumber,
          customer_id: draft.customerId,
          customer_name: draft.customerName,
          sale_date: draft.saleDate,
          subtotal: draft.subtotal,
          tax_amount: draft.taxAmount,
          discount_amount: draft.discountAmount ?? 0,
          total: draft.total,
          amount_paid: 0,
          payment_method: draft.paymentMethod ?? "cash",
          status: "draft",
          notes: draft.notes,
        });
        entries.set(draft.id, {
          sale,
          localDraft: draft,
          queueStatus: item.status,
          itemCount: draft.items.length,
          queueError: item.error,
        });
      }
      setDrafts(
        [...entries.values()].sort((a, b) => b.sale.saleDate.localeCompare(a.sale.saleDate)),
      );
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load draft orders.");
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
    return drafts
      .filter((entry) => filter === "all" || entry.queueStatus === filter)
      .filter(
        (entry) =>
          !term ||
          `${entry.sale.invoiceNumber} ${entry.sale.customerName} ${entry.sale.saleDate}`
            .toLowerCase()
            .includes(term),
      );
  }, [drafts, filter, query]);

  const complete = async (entry: DraftEntry) => {
    if (!session) return;
    setBusyId(entry.sale.id);
    setError("");
    try {
      if (entry.localDraft) {
        await updateSaleDraft(db, session.user.id, entry.sale.id, {
          isCompleted: true,
          amountPaid: entry.sale.total,
        });
      } else {
        const itemRows = await readSalesCache<Record<string, unknown>>(
          db,
          session.user.id,
          "sale_items",
        );
        const items = itemRows.filter((item) => item.sale_id === entry.sale.id).map(mapSaleLine);
        if (!items.length) throw new Error("This draft has no saved sale items.");
        const shifts = await readSalesCache<Record<string, unknown>>(
          db,
          session.user.id,
          "cash_register_shifts",
        );
        const shiftId = String(shifts.find((shift) => shift.status === "open")?.id ?? "");
        const completeSale = {
          id: entry.sale.id,
          invoiceNumber: entry.sale.invoiceNumber,
          customerId: entry.sale.customerId,
          customerName: entry.sale.customerName,
          saleDate: entry.sale.saleDate,
          subtotal: entry.sale.subtotal,
          taxAmount: entry.sale.taxAmount,
          discountAmount: entry.sale.discountAmount,
          total: entry.sale.total,
          amountPaid: entry.sale.total,
          paymentMethod: entry.sale.paymentMethod,
          shiftId: shiftId || undefined,
          notes: entry.sale.notes,
          items,
        };
        await enqueueSalesOperation(
          db,
          session.user.id,
          Crypto.randomUUID(),
          { kind: "draft.complete", sale: completeSale },
          [
            {
              table: "sales",
              record: {
                id: entry.sale.id,
                invoice_number: entry.sale.invoiceNumber,
                customer_id: entry.sale.customerId || null,
                customer_name: entry.sale.customerName,
                sale_date: entry.sale.saleDate,
                subtotal: entry.sale.subtotal,
                tax_amount: entry.sale.taxAmount,
                discount_amount: entry.sale.discountAmount,
                total: entry.sale.total,
                amount_paid: entry.sale.total,
                payment_method: entry.sale.paymentMethod,
                status: "completed",
                notes: entry.sale.notes,
                shift_id: shiftId || null,
              },
            },
          ],
        );
      }
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete this draft.");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (entry: DraftEntry) => {
    if (!session) return;
    setBusyId(entry.sale.id);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "invoice.delete", id: entry.sale.id },
        [
          { table: "sales", recordId: entry.sale.id },
          { table: "sale_items", parentColumn: "sale_id", parentId: entry.sale.id },
        ],
      );
      if (entry.localDraft) await deleteSaleDraft(db, session.user.id, entry.sale.id);
      setDeleteTarget(null);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this draft.");
    } finally {
      setBusyId("");
    }
  };

  const exportCsv = async () => {
    try {
      await shareSalesCsv(
        "draft-orders",
        ["Draft", "Customer", "Date", "Total", "Sync status"],
        visible.map((entry) => [
          entry.sale.invoiceNumber,
          entry.sale.customerName,
          entry.sale.saleDate,
          entry.sale.total,
          entry.queueStatus,
        ]),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export draft orders.");
    }
  };

  return (
    <SalesPage
      title="Draft Orders"
      subtitle="Unfinished sales — stock is not affected until completion"
      icon={FileText}
      action={<PrimaryAction label="Export CSV" secondary onPress={() => void exportCsv()} />}
    >
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Search draft or customer..."
      />
      <FilterChips
        label="SYNC"
        value={filter}
        options={["pending", "failed", "synced"]}
        onChange={setFilter}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {loading ? <LoadingInline label="Loading draft orders..." /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState title="No drafts" description="Save a sale as a draft to park it here." />
      ) : null}
      {visible.map((entry) => (
        <View key={entry.sale.id} style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.copy}>
              <Text style={styles.title}>{entry.sale.invoiceNumber}</Text>
              <Text style={styles.meta}>
                {entry.sale.customerName} · {entry.sale.saleDate}
              </Text>
              <Text style={styles.amount}>{formatMoney(entry.sale.total)}</Text>
              {entry.queueError ? <Text style={styles.error}>{entry.queueError}</Text> : null}
            </View>
            <StatusBadge value={entry.queueStatus} />
          </View>
          <Text style={styles.meta}>
            {entry.itemCount} item{entry.itemCount === 1 ? "" : "s"}
          </Text>
          <View style={styles.actions}>
            <PrimaryAction
              label={busyId === entry.sale.id ? "Working..." : "Complete sale"}
              onPress={() => void complete(entry)}
              disabled={Boolean(busyId)}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setDeleteTarget(entry)}
              disabled={Boolean(busyId)}
              style={styles.delete}
            >
              <Trash2 size={15} color="#fda4af" />
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
      <SalesSheet
        open={Boolean(deleteTarget)}
        title="Delete draft?"
        description="This unfinished sale and its saved items will be removed."
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <PrimaryAction label="Cancel" secondary onPress={() => setDeleteTarget(null)} />
            <PrimaryAction
              label={busyId ? "Deleting..." : "Delete draft"}
              disabled={Boolean(busyId)}
              onPress={() => {
                if (deleteTarget) void remove(deleteTarget);
              }}
            />
          </>
        }
      >
        {deleteTarget ? (
          <Text style={styles.meta}>
            {deleteTarget.sale.invoiceNumber} · {formatMoney(deleteTarget.sale.total)}
          </Text>
        ) : null}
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
    gap: 13,
  },
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  copy: { flex: 1, minWidth: 0, gap: 5 },
  title: { color: theme.text, fontSize: 14, fontWeight: "800" },
  meta: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  amount: { marginTop: 3, color: theme.accent, fontSize: 14, fontWeight: "800" },
  error: { color: "#fda4af", fontSize: 11, lineHeight: 16 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  delete: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(251,113,133,0.25)",
  },
  deleteText: { color: "#fda4af", fontSize: 11, fontWeight: "700" },
});
