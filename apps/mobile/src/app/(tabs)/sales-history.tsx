import { useCallback, useMemo, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { Download, History, Printer, Share2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import { Card } from "../../components/ui";
import {
  ErrorNotice,
  FilterChips,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
  SalesSheet,
  SearchField,
  SummaryStrip,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import { readCachedRecords, readSalesCache, type CachedProduct } from "../../lib/offline-db";
import {
  formatMoney,
  invoiceDocument,
  mapSale,
  mapSaleLine,
  type BusinessProfile,
  type Sale,
  type SaleLine,
} from "../../lib/sales-model";
import { exportSalesPdf, shareSalesCsv } from "../../lib/sales-pdf";

export default function SalesHistoryScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { syncing } = useConnection();
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleLine[]>([]);
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [business, setBusiness] = useState<BusinessProfile>({
    name: "Business",
    address: "",
    phone: "",
    logoPath: "",
  });
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [detail, setDetail] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [salesRows, itemRows, productRows, profileRows] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sale_items"),
        readCachedRecords<CachedProduct>(db, session.user.id, "products"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "profiles"),
      ]);
      setSales(
        salesRows
          .map(mapSale)
          .filter((sale) => sale.status === "Completed")
          .sort((a, b) => b.saleDate.localeCompare(a.saleDate)),
      );
      setSaleItems(itemRows.map(mapSaleLine));
      setProducts(productRows);
      const profile = profileRows[0];
      if (profile) {
        setBusiness({
          name: String(profile.business_name || profile.full_name || "Business"),
          address: String(profile.business_address ?? ""),
          phone: String(profile.phone ?? ""),
          logoPath: String(profile.logo_path ?? ""),
        });
      }
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load sales history.");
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
    return sales.filter(
      (sale) =>
        (methodFilter === "all" || sale.paymentMethod.toLowerCase() === methodFilter) &&
        (dateFilter === "all" ||
          new Date(`${sale.saleDate}T00:00:00`).getTime() >= cutoff.getTime()) &&
        (!term ||
          `${sale.invoiceNumber} ${sale.customerName} ${sale.saleDate} ${sale.paymentMethod}`
            .toLowerCase()
            .includes(term)),
    );
  }, [dateFilter, methodFilter, query, sales]);
  const total = visible.reduce((sum, sale) => sum + sale.total, 0);
  const tax = visible.reduce((sum, sale) => sum + sale.taxAmount, 0);
  const itemsFor = (saleId: string) => saleItems.filter((item) => item.sale_id === saleId);

  const runPdf = async (sale: Sale, action: "print" | "share") => {
    setError("");
    try {
      await exportSalesPdf(
        invoiceDocument(sale, itemsFor(sale.id), products, business),
        sale.invoiceNumber,
        action,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export the invoice.");
    }
  };

  const exportCsv = async () => {
    try {
      await shareSalesCsv(
        "sales-history",
        ["Invoice", "Customer", "Date", "Method", "Total"],
        visible.map((sale) => [
          sale.invoiceNumber,
          sale.customerName,
          sale.saleDate,
          sale.paymentMethod,
          sale.total,
        ]),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export sales history.");
    }
  };

  return (
    <SalesPage
      title="Sales History"
      subtitle="Every completed sale, newest first"
      icon={History}
      action={<PrimaryAction label="Export CSV" secondary onPress={() => void exportCsv()} />}
    >
      <SummaryStrip
        items={[
          {
            label: "Total sales",
            value: formatMoney(total),
            hint: `${visible.length} sales`,
            tone: "accent",
          },
          { label: "Tax collected", value: formatMoney(tax) },
        ]}
      />
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      <SearchField value={query} onChangeText={setQuery} placeholder="Search sales" />
      <FilterChips
        label="DATE RANGE"
        value={dateFilter}
        options={["Today", "7 days", "30 days", "90 days"]}
        onChange={setDateFilter}
      />
      <FilterChips
        label="PAYMENT METHOD"
        value={methodFilter}
        options={[...new Set(sales.map((sale) => sale.paymentMethod.toLowerCase()))]}
        onChange={setMethodFilter}
      />
      {loading ? <LoadingInline label="Loading sales history..." /> : null}
      {!loading && visible.length === 0 ? (
        <SalesEmptyState
          title={sales.length === 0 ? "No sales yet" : "No matching records"}
          description={
            sales.length === 0
              ? "Completed sales will appear here."
              : "Adjust your search to see more results."
          }
          action={
            sales.length === 0 ? (
              <PrimaryAction label="New sale" onPress={() => router.push("/(tabs)/sales")} />
            ) : undefined
          }
        />
      ) : null}
      {visible.map((sale) => (
        <Card key={sale.id} style={styles.card}>
          <Pressable onPress={() => setDetail(sale)} accessibilityRole="button">
            <View style={styles.rowTop}>
              <View style={styles.primary}>
                <Text style={styles.invoice}>{sale.invoiceNumber}</Text>
                <Text style={styles.customer}>{sale.customerName}</Text>
              </View>
              <Text style={styles.total}>{formatMoney(sale.total)}</Text>
            </View>
            <View style={styles.rowBottom}>
              <Text style={styles.meta}>{sale.saleDate}</Text>
              <Text style={styles.meta}>
                {itemsFor(sale.id).length} items · {sale.paymentMethod}
              </Text>
            </View>
          </Pressable>
          <View style={styles.actions}>
            <Action label="Print" icon={Printer} onPress={() => void runPdf(sale, "print")} />
            <Action label="Share PDF" icon={Share2} onPress={() => void runPdf(sale, "share")} />
          </View>
        </Card>
      ))}

      <SalesSheet
        open={Boolean(detail)}
        title={detail?.invoiceNumber ?? "Sale"}
        description="Completed sale"
        onClose={() => setDetail(null)}
        footer={
          detail ? (
            <>
              <PrimaryAction label="Print" secondary onPress={() => void runPdf(detail, "print")} />
              <PrimaryAction label="Share PDF" onPress={() => void runPdf(detail, "share")} />
            </>
          ) : null
        }
      >
        {detail ? (
          <>
            <Detail label="Customer" value={detail.customerName} />
            <Detail label="Date" value={detail.saleDate} />
            {itemsFor(detail.id).map((item) => (
              <Detail
                key={item.id}
                label={`${item.product_name} × ${item.quantity}`}
                value={formatMoney(item.line_total)}
              />
            ))}
            <Detail label="Subtotal" value={formatMoney(detail.subtotal)} />
            <Detail label="Tax" value={formatMoney(detail.taxAmount)} />
            <Detail label="Discount" value={formatMoney(detail.discountAmount)} />
            <Detail label="Total" value={formatMoney(detail.total)} accent />
            <Detail label="Payment method" value={detail.paymentMethod} />
          </>
        ) : null}
      </SalesSheet>
    </SalesPage>
  );
}

function Action({
  label,
  icon: Icon,
  onPress,
}: {
  label: string;
  icon: typeof Download;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.action}>
      <Icon size={14} color={theme.accent} />
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

function Detail({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, accent && styles.accent]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
    borderRadius: 19,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  primary: { flex: 1, gap: 3 },
  invoice: { color: theme.text, fontSize: 14, fontWeight: "700" },
  customer: { color: theme.muted, fontSize: 11 },
  total: { color: theme.text, fontSize: 14, fontWeight: "800" },
  rowBottom: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  meta: { color: "rgba(255,255,255,0.45)", fontSize: 10 },
  actions: {
    flexDirection: "row",
    gap: 7,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  action: {
    minHeight: 31,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  actionLabel: { color: "rgba(255,255,255,0.75)", fontSize: 10, fontWeight: "600" },
  detail: {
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
  accent: { color: theme.accent, fontWeight: "800" },
});
