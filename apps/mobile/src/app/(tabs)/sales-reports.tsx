import { useCallback, useMemo, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Activity,
  ClipboardList,
  Coins,
  Download,
  FileText,
  RefreshCw,
  Receipt,
  RotateCcw,
  Share2,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../../ctx/connection-context";
import { useSession } from "../../ctx/session-context";
import { Card } from "../../components/ui";
import {
  ErrorNotice,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
} from "../../components/sales-workspace";
import { theme } from "../../constants/theme";
import { readSalesCache } from "../../lib/offline-db";
import {
  formatMoney,
  mapSale,
  mapSaleLine,
  mapSalePayment,
  mapSalesReturn,
  type BusinessProfile,
  type Sale,
  type SaleLine,
  type SalePayment,
  type SalesReturn,
} from "../../lib/sales-model";
import { exportSalesPdf, shareSalesCsv } from "../../lib/sales-pdf";

const PERIODS = [30, 90, 365] as const;
const SERIES = [
  { key: "invoices", label: "Invoices", color: "#fbbf24" },
  { key: "revenue", label: "Revenue (TZS)", color: "#34d399" },
  { key: "collected", label: "Collected (TZS)", color: "#38bdf8" },
] as const;

type TrendPoint = { label: string; invoices: number; revenue: number; collected: number };
type ProductTotal = { name: string; quantity: number; orders: number; revenue: number };

export default function SalesReportsScreen() {
  const db = useSQLiteContext();
  const { session } = useSession();
  const { syncing, syncNow } = useConnection();
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleLine[]>([]);
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [business, setBusiness] = useState<BusinessProfile>({
    name: "Business",
    address: "",
    phone: "",
    logoPath: "",
  });
  const [days, setDays] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chartWidth, setChartWidth] = useState(320);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [saleRows, itemRows, paymentRows, returnRows, profileRows] = await Promise.all([
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sale_items"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_payments"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "sales_returns"),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "profiles"),
      ]);
      setSales(saleRows.map(mapSale));
      setSaleItems(itemRows.map(mapSaleLine));
      setPayments(paymentRows.map(mapSalePayment));
      setReturns(returnRows.map(mapSalesReturn));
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
      setError(cause instanceof Error ? cause.message : "Could not load sales reports.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing) void load();
    }, [load, syncing]),
  );

  const stats = useMemo(() => {
    const now = Date.now();
    const from = now - days * 86_400_000;
    const priorFrom = now - days * 2 * 86_400_000;
    const inRange = (date: string) => new Date(date).getTime() >= from;
    const inPrior = (date: string) => {
      const time = new Date(date).getTime();
      return time >= priorFrom && time < from;
    };
    const completed = sales.filter((sale) => sale.status === "Completed");
    const current = completed.filter((sale) => inRange(sale.saleDate));
    const prior = completed.filter((sale) => inPrior(sale.saleDate));
    const currentCollectionSales = sales.filter(
      (sale) => sale.status !== "Draft" && inRange(sale.saleDate),
    );
    const priorCollectionSales = sales.filter(
      (sale) => sale.status !== "Draft" && inPrior(sale.saleDate),
    );
    const revenue = current.reduce((sum, sale) => sum + sale.total, 0);
    const priorRevenue = prior.reduce((sum, sale) => sum + sale.total, 0);
    const receivedBySale = new Map<string, number>();
    for (const payment of payments) {
      if (payment.status !== "Received") continue;
      receivedBySale.set(
        payment.saleId,
        (receivedBySale.get(payment.saleId) ?? 0) + payment.amount,
      );
    }
    const refundedBySale = new Map<string, number>();
    for (const item of returns) {
      if (!item.refundId) continue;
      refundedBySale.set(item.saleId, (refundedBySale.get(item.saleId) ?? 0) + item.refundedAmount);
    }
    const initialCollection = (rows: Sale[]) =>
      rows.reduce(
        (sum, sale) =>
          sum +
          Math.max(
            0,
            sale.amountPaid -
              (receivedBySale.get(sale.id) ?? 0) +
              (refundedBySale.get(sale.id) ?? 0),
          ),
        0,
      );
    const receivedInRange = (matches: (date: string) => boolean) =>
      payments
        .filter((payment) => payment.status === "Received" && matches(payment.paymentDate))
        .reduce((sum, payment) => sum + payment.amount, 0);
    const refundsInRange = (matches: (date: string) => boolean) =>
      returns
        .filter((item) => item.refundId && matches(item.returnDate))
        .reduce((sum, item) => sum + item.refundedAmount, 0);
    const collected =
      initialCollection(currentCollectionSales) +
      receivedInRange(inRange) -
      refundsInRange(inRange);
    const priorCollected =
      initialCollection(priorCollectionSales) + receivedInRange(inPrior) - refundsInRange(inPrior);
    const outstanding = current.reduce(
      (sum, sale) => sum + Math.max(0, sale.total - sale.amountPaid),
      0,
    );
    const returnTotal = returns
      .filter((item) => inRange(item.returnDate))
      .reduce((sum, item) => sum + item.total, 0);
    const priorReturns = returns
      .filter((item) => inPrior(item.returnDate))
      .reduce((sum, item) => sum + item.total, 0);
    const tax = current.reduce((sum, sale) => sum + sale.taxAmount, 0);
    const buyers = new Set(current.map((sale) => sale.customerId).filter(Boolean)).size;
    const avg = current.length ? revenue / current.length : 0;
    const priorAvg = prior.length ? priorRevenue / prior.length : 0;
    const currentIds = new Set(current.map((sale) => sale.id));
    const qty = saleItems
      .filter((item) => currentIds.has(item.sale_id))
      .reduce((sum, item) => sum + item.quantity, 0);
    return {
      current,
      revenue,
      priorRevenue,
      collected,
      priorCollected,
      outstanding,
      returnTotal,
      priorReturns,
      tax,
      buyers,
      avg,
      priorAvg,
      qty,
      count: current.length,
      priorCount: prior.length,
      currentIds,
    };
  }, [days, payments, returns, saleItems, sales]);

  const trend = useMemo(() => {
    const count = days > 90 ? 12 : days > 30 ? 13 : 15;
    const span = days * 86_400_000;
    const now = Date.now();
    const start = now - span;
    const step = span / count;
    const points: TrendPoint[] = Array.from({ length: count }, (_, index) => {
      const at = new Date(start + step * (index + 1));
      return {
        label:
          days > 90
            ? at.toLocaleDateString("en-GB", { month: "short" })
            : at.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
        invoices: 0,
        revenue: 0,
        collected: 0,
      };
    });
    const add = (date: string, key: "invoices" | "revenue" | "collected", amount: number) => {
      const time = new Date(date).getTime();
      if (!Number.isFinite(time) || time < start || time > now) return;
      const index = Math.min(count - 1, Math.max(0, Math.floor((time - start) / step)));
      points[index][key] += amount;
    };
    const receivedBySale = new Map<string, number>();
    payments.forEach((payment) => {
      if (payment.status !== "Received") return;
      receivedBySale.set(
        payment.saleId,
        (receivedBySale.get(payment.saleId) ?? 0) + payment.amount,
      );
    });
    const refundedBySale = new Map<string, number>();
    returns.forEach((item) => {
      if (!item.refundId) return;
      refundedBySale.set(item.saleId, (refundedBySale.get(item.saleId) ?? 0) + item.refundedAmount);
    });
    stats.current.forEach((sale) => {
      add(sale.saleDate, "invoices", 1);
      add(sale.saleDate, "revenue", sale.total);
    });
    sales
      .filter((sale) => sale.status !== "Draft")
      .forEach((sale) => {
        if (new Date(sale.saleDate).getTime() < start || new Date(sale.saleDate).getTime() > now) {
          return;
        }
        add(
          sale.saleDate,
          "collected",
          Math.max(
            0,
            sale.amountPaid -
              (receivedBySale.get(sale.id) ?? 0) +
              (refundedBySale.get(sale.id) ?? 0),
          ),
        );
      });
    payments.forEach((payment) => {
      if (payment.status === "Received") add(payment.paymentDate, "collected", payment.amount);
    });
    returns.forEach((item) => {
      if (item.refundId) add(item.returnDate, "collected", -item.refundedAmount);
    });
    return points;
  }, [days, payments, returns, sales, stats]);

  const topProducts = useMemo(() => {
    const map = new Map<string, ProductTotal>();
    saleItems
      .filter((item) => stats.currentIds.has(item.sale_id))
      .forEach((item) => {
        const key = item.product_id || item.product_name;
        const product = map.get(key) ?? {
          name: item.product_name,
          quantity: 0,
          orders: 0,
          revenue: 0,
        };
        product.quantity += item.quantity;
        product.revenue += item.line_total;
        product.orders += 1;
        map.set(key, product);
      });
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [saleItems, stats]);

  const change = (current: number, prior: number): number | null =>
    prior === 0 ? (current > 0 ? 100 : null) : ((current - prior) / prior) * 100;
  const metrics = [
    {
      label: "Revenue",
      value: formatMoney(stats.revenue),
      icon: Wallet,
      delta: change(stats.revenue, stats.priorRevenue),
    },
    {
      label: "Invoices",
      value: String(stats.count),
      icon: Receipt,
      delta: change(stats.count, stats.priorCount),
    },
    {
      label: "Collected",
      value: formatMoney(stats.collected),
      icon: Coins,
      delta: change(stats.collected, stats.priorCollected),
    },
    {
      label: "Outstanding",
      value: formatMoney(stats.outstanding),
      icon: ClipboardList,
      delta: null,
    },
    {
      label: "Average Sale",
      value: formatMoney(stats.avg),
      icon: TrendingUp,
      delta: change(stats.avg, stats.priorAvg),
    },
    { label: "Units Sold", value: String(stats.qty), icon: ShoppingBag, delta: null },
    {
      label: "Returns",
      value: formatMoney(stats.returnTotal),
      icon: RotateCcw,
      delta: change(stats.returnTotal, stats.priorReturns),
    },
    { label: "Buying Customers", value: String(stats.buyers), icon: Users, delta: null },
  ];

  const hasTrend = trend.some((point) => point.invoices || point.revenue || point.collected);
  const maxInvoices = Math.max(1, ...trend.map((point) => point.invoices));
  const maxMoney = Math.max(1, ...trend.map((point) => Math.max(point.revenue, point.collected)));
  const chartHeight = 196;
  const chartInsetX = 11;
  const chartInsetY = 12;
  const plotWidth = Math.max(1, chartWidth - chartInsetX * 2);
  const plotHeight = chartHeight - chartInsetY * 2;
  const pathFor = (key: keyof Pick<TrendPoint, "invoices" | "revenue" | "collected">) =>
    trend
      .map((point, index) => {
        const x =
          chartInsetX +
          (trend.length > 1 ? (index / (trend.length - 1)) * plotWidth : plotWidth / 2);
        const max = key === "invoices" ? maxInvoices : maxMoney;
        const y = chartInsetY + plotHeight - (point[key] / max) * plotHeight;
        return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const refresh = async () => {
    try {
      await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh sales data.");
    }
  };

  const exportReport = async (kind: "pdf" | "csv") => {
    try {
      if (kind === "csv") {
        await shareSalesCsv(
          `sales-report-${days}d`,
          ["Metric", "Value", "Product", "Qty sold", "Sales", "Revenue"],
          [
            ...metrics.map((metric) => [metric.label, metric.value, "", "", "", ""]),
            ...topProducts.map((product) => [
              "",
              "",
              product.name,
              product.quantity,
              product.orders,
              Math.round(product.revenue),
            ]),
          ],
        );
        return;
      }
      const document = {
        kind: "SALES REPORT",
        caption: `Last ${days} days`,
        number: `SALES-${days}D`,
        date: new Date().toISOString().slice(0, 10),
        business: {
          name: business.name,
          address: business.address,
          phone: business.phone,
          logoDataUrl: null,
        },
        customer: { name: "Business performance summary" },
        lines: topProducts.slice(0, 10).map((product) => ({
          name: product.name,
          quantity: product.quantity,
          unitPrice: product.quantity ? product.revenue / product.quantity : 0,
          lineTotal: product.revenue,
        })),
        subtotal: stats.revenue,
        taxAmount: stats.tax,
        showTax: true,
        discountAmount: 0,
        total: stats.revenue,
        notes: metrics.map((metric) => `${metric.label}: ${metric.value}`).join("\n"),
      };
      await exportSalesPdf(document, `sales-report-${days}d`, "share");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Could not export the ${kind.toUpperCase()} report.`,
      );
    }
  };

  return (
    <SalesPage
      title="Sales Reports"
      subtitle={`${days}-day sales performance`}
      icon={Activity}
      action={
        <View style={styles.headerActions}>
          <ActionButton
            label={syncing ? "Refreshing..." : "Refresh"}
            icon={RefreshCw}
            onPress={() => void refresh()}
            disabled={syncing}
          />
          <ActionButton label="PDF" icon={Share2} onPress={() => void exportReport("pdf")} />
          <ActionButton label="CSV" icon={Download} onPress={() => void exportReport("csv")} />
        </View>
      }
    >
      <View style={styles.periods}>
        {PERIODS.map((period) => (
          <Pressable
            key={period}
            onPress={() => setDays(period)}
            style={[styles.period, days === period && styles.periodActive]}
          >
            <Text style={[styles.periodText, days === period && styles.periodTextActive]}>
              {period} days
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {loading ? <LoadingInline label="Loading sales reports..." /> : null}

      {!loading && sales.length === 0 ? (
        <SalesEmptyState
          title="No sales data yet"
          description="Complete sales will appear in your reports."
          action={<PrimaryAction label="New sale" onPress={() => router.push("/(tabs)/sales")} />}
        />
      ) : null}

      {!loading && sales.length > 0 ? (
        <>
          <Card style={styles.metrics}>
            {metrics.map(({ label, value, icon: Icon, delta }) => (
              <View key={label} style={styles.metric}>
                <Icon size={17} color="rgba(251,191,36,0.9)" />
                <View style={styles.metricCopy}>
                  <Text style={styles.metricLabel}>{label}</Text>
                  <Text style={styles.metricValue}>{value}</Text>
                  <Text
                    style={[
                      styles.delta,
                      delta !== null && (delta >= 0 ? styles.positive : styles.negative),
                    ]}
                  >
                    {delta === null
                      ? "— 0%"
                      : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)}%`}
                  </Text>
                </View>
              </View>
            ))}
          </Card>

          <Card style={styles.panel}>
            <View style={styles.panelHeading}>
              <View style={styles.flex}>
                <Text style={styles.panelTitle}>Performance Trend</Text>
                <Text style={styles.panelSubtitle}>
                  {days > 90 ? "Monthly" : days > 30 ? "Weekly" : "Daily"}
                </Text>
              </View>
              <Pressable
                onPress={() => void exportReport("pdf")}
                style={styles.iconButton}
                accessibilityLabel="Export PDF report"
              >
                <FileText size={16} color={theme.accent} />
              </Pressable>
            </View>
            <View style={styles.legend}>
              {SERIES.map((series) => (
                <View key={series.key} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: series.color }]} />
                  <Text style={styles.legendText}>{series.label}</Text>
                </View>
              ))}
            </View>
            <View
              style={styles.chart}
              onLayout={(event) => setChartWidth(Math.max(280, event.nativeEvent.layout.width))}
            >
              {hasTrend ? (
                <>
                  <Svg
                    width="100%"
                    height={chartHeight}
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  >
                    {[0, 1, 2, 3].map((index) => {
                      const y = chartInsetY + (plotHeight / 3) * index;
                      return (
                        <Line
                          key={index}
                          x1={chartInsetX}
                          x2={chartWidth - chartInsetX}
                          y1={y}
                          y2={y}
                          stroke="rgba(255,255,255,0.09)"
                          strokeDasharray="4 4"
                        />
                      );
                    })}
                    <Path
                      d={pathFor("invoices")}
                      fill="none"
                      stroke={SERIES[0].color}
                      strokeWidth={2.4}
                    />
                    <Path
                      d={pathFor("revenue")}
                      fill="none"
                      stroke={SERIES[1].color}
                      strokeWidth={2.4}
                    />
                    <Path
                      d={pathFor("collected")}
                      fill="none"
                      stroke={SERIES[2].color}
                      strokeWidth={2.4}
                    />
                    {trend.map((point, index) => {
                      const x =
                        chartInsetX +
                        (trend.length > 1
                          ? (index / (trend.length - 1)) * plotWidth
                          : plotWidth / 2);
                      return (
                        <Circle
                          key={`invoice-${point.label}-${index}`}
                          cx={x}
                          cy={
                            chartInsetY + plotHeight - (point.invoices / maxInvoices) * plotHeight
                          }
                          r={2.3}
                          fill={SERIES[0].color}
                        />
                      );
                    })}
                  </Svg>
                  <View style={styles.chartLabels}>
                    {trend
                      .filter(
                        (_, index) =>
                          index === 0 ||
                          index === trend.length - 1 ||
                          index % Math.ceil(trend.length / 4) === 0,
                      )
                      .map((point, index) => (
                        <Text key={`${point.label}-${index}`} style={styles.chartLabel}>
                          {point.label}
                        </Text>
                      ))}
                  </View>
                </>
              ) : (
                <View style={styles.chartEmpty}>
                  <Text style={styles.chartEmptyText}>
                    No activity recorded in the last {days} days.
                  </Text>
                </View>
              )}
            </View>
          </Card>

          <Card style={styles.panel}>
            <Text style={styles.panelTitle}>Summary</Text>
            <View style={styles.summaryList}>
              {[
                {
                  label: "Invoices",
                  value: String(stats.count),
                  icon: Receipt,
                  delta: change(stats.count, stats.priorCount),
                },
                {
                  label: "Revenue (TZS)",
                  value: formatMoney(stats.revenue),
                  icon: Wallet,
                  delta: change(stats.revenue, stats.priorRevenue),
                },
                {
                  label: "Collected (TZS)",
                  value: formatMoney(stats.collected),
                  icon: Coins,
                  delta: change(stats.collected, stats.priorCollected),
                },
              ].map(({ label, value, icon: Icon, delta }) => (
                <View key={label} style={styles.summaryRow}>
                  <View style={styles.summaryIcon}>
                    <Icon size={16} color={theme.accent} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.summaryLabel}>{label}</Text>
                    <Text style={styles.summaryValue}>{value}</Text>
                  </View>
                  <Text
                    style={[
                      styles.delta,
                      delta !== null && (delta >= 0 ? styles.positive : styles.negative),
                    ]}
                  >
                    {delta === null
                      ? "— 0%"
                      : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)}%`}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={styles.panel}>
            <View style={styles.panelHeading}>
              <Text style={styles.panelTitle}>Top Products</Text>
              <Pressable
                onPress={() => void exportReport("csv")}
                style={styles.iconButton}
                accessibilityLabel="Export CSV report"
              >
                <Download size={16} color={theme.accent} />
              </Pressable>
            </View>
            {topProducts.slice(0, 10).map((product, index) => (
              <View key={`${product.name}-${index}`} style={styles.productRow}>
                <Text numberOfLines={2} style={styles.productName}>
                  {product.name}
                </Text>
                <Text style={styles.productUnits}>{product.quantity} units</Text>
                <Text style={styles.productRevenue}>{formatMoney(product.revenue)}</Text>
              </View>
            ))}
            {topProducts.length === 0 ? (
              <Text style={styles.emptyProducts}>No completed sales in this period.</Text>
            ) : null}
          </Card>
        </>
      ) : null}
    </SalesPage>
  );
}

function ActionButton({
  label,
  icon: Icon,
  onPress,
  disabled = false,
}: {
  label: string;
  icon: typeof Download;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.disabled]}
    >
      <Icon size={13} color={theme.accent} />
      <Text numberOfLines={1} style={styles.actionText}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 6 },
  actionButton: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  actionText: { color: "rgba(255,255,255,0.78)", fontSize: 10, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  periods: {
    flexDirection: "row",
    gap: 5,
    padding: 4,
    borderRadius: 30,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  period: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 22 },
  periodActive: { backgroundColor: theme.accent },
  periodText: { color: "rgba(255,255,255,0.68)", fontSize: 11, fontWeight: "700" },
  periodTextActive: { color: "#111" },
  metrics: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 19,
    padding: 16,
    borderRadius: 20,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  metric: { width: "46%", minHeight: 56, flexDirection: "row", alignItems: "flex-start", gap: 9 },
  metricCopy: { flex: 1, minWidth: 0, gap: 3 },
  metricLabel: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  metricValue: { color: theme.text, fontSize: 15, lineHeight: 19, fontWeight: "800" },
  delta: { color: "rgba(255,255,255,0.35)", fontSize: 10, marginTop: 1 },
  positive: { color: "#34d399" },
  negative: { color: "#fb7185" },
  panel: {
    padding: 16,
    gap: 12,
    borderRadius: 20,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  panelHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  flex: { flex: 1, minWidth: 0 },
  panelTitle: { color: theme.text, fontSize: 15, fontWeight: "800" },
  panelSubtitle: { marginTop: 3, color: "rgba(255,255,255,0.45)", fontSize: 10 },
  iconButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 5 },
  legendText: { color: "rgba(255,255,255,0.65)", fontSize: 9 },
  chart: { minHeight: 220 },
  chartLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  chartLabel: { color: "rgba(255,255,255,0.4)", fontSize: 9 },
  chartEmpty: { height: 216, alignItems: "center", justifyContent: "center" },
  chartEmptyText: { color: "rgba(255,255,255,0.4)", fontSize: 11, textAlign: "center" },
  summaryList: { gap: 9, marginTop: 4 },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 11,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  summaryIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "rgba(251,191,36,0.1)",
  },
  summaryLabel: { color: "rgba(255,255,255,0.6)", fontSize: 10 },
  summaryValue: { marginTop: 2, color: theme.text, fontSize: 14, fontWeight: "800" },
  productRow: {
    minHeight: 39,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.09)",
  },
  productName: { flex: 1, color: "rgba(255,255,255,0.8)", fontSize: 11 },
  productUnits: { color: "rgba(255,255,255,0.45)", fontSize: 10 },
  productRevenue: { color: theme.text, fontSize: 11, fontWeight: "700" },
  emptyProducts: { paddingVertical: 10, color: "rgba(255,255,255,0.4)", fontSize: 11 },
});
