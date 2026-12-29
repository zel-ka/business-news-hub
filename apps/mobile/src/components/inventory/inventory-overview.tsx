import { Pressable, Text, View } from "react-native";
import Svg, { Line, Polyline, Text as SvgText } from "react-native-svg";
import { router } from "expo-router";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Boxes,
  ChevronRight,
  Package,
  Wallet,
  XCircle,
} from "lucide-react-native";
import { Card } from "../ui";
import {
  asNumber,
  asText,
  formatMoney,
  stockStatus,
  type ProductRow,
} from "../../lib/inventory-model";
import { theme } from "../../constants/theme";
import { styles } from "./inventory-styles";

type Row = Record<string, unknown>;

const currentDate = () => new Date().toISOString().slice(0, 10);

export function InventoryOverview({
  products,
  movements,
  totalStock,
  stockValue,
  width,
  overviewDays,
  setOverviewDays,
  setDetail,
}: {
  products: ProductRow[];
  movements: Row[];
  totalStock: number;
  stockValue: number;
  width: number;
  overviewDays: number;
  setOverviewDays: (days: number) => void;
  setDetail: (row: Row) => void;
}) {
  const lowStock = products.filter((product) => stockStatus(product) !== "In Stock");
  const metricRows = [
    { label: "Total Products", value: String(products.length), icon: Package },
    { label: "Total Stock", value: String(totalStock), icon: Boxes },
    {
      label: "Low Stock",
      value: String(products.filter((product) => stockStatus(product) === "Low Stock").length),
      icon: AlertTriangle,
    },
    {
      label: "Out of Stock",
      value: String(products.filter((product) => stockStatus(product) === "Out of Stock").length),
      icon: XCircle,
    },
    { label: "Stock Value", value: formatMoney(stockValue), icon: Wallet },
    {
      label: "Stock In",
      value: String(
        movements
          .filter((movement) => movement.type === "Stock In" || movement.type === "Purchase")
          .reduce((sum, movement) => sum + asNumber(movement.quantity), 0),
      ),
      icon: ArrowDownToLine,
    },
    {
      label: "Stock Out",
      value: String(
        Math.abs(
          movements
            .filter((movement) => movement.type === "Stock Out")
            .reduce((sum, movement) => sum + asNumber(movement.quantity), 0),
        ),
      ),
      icon: ArrowUpFromLine,
    },
    {
      label: "Transfers",
      value: String(movements.filter((movement) => movement.type === "Transfer").length),
      icon: ArrowLeftRight,
    },
  ];

  const renderOverview = () => {
    const now = Date.now();
    const from = now - overviewDays * 86_400_000;
    const priorFrom = now - overviewDays * 2 * 86_400_000;
    const current = movements.filter(
      (movement) => new Date(asText(movement.movement_date)).getTime() >= from,
    );
    const previous = movements.filter((movement) => {
      const at = new Date(asText(movement.movement_date)).getTime();
      return at >= priorFrom && at < from;
    });
    const sumType = (rows: Row[], types: string[]) =>
      rows
        .filter((row) => types.includes(asText(row.type)))
        .reduce((sum, row) => sum + asNumber(row.quantity), 0);
    const stockIn = sumType(current, ["Stock In", "Purchase"]);
    const stockOut = Math.abs(sumType(current, ["Stock Out"]));
    const movementCount = current.length;
    const chartWidth = Math.max(240, width - 76);
    const chartHeight = 158;
    const bucketCount = 12;
    const buckets = Array.from({ length: bucketCount }, (_, index) => {
      const start = from + ((now - from) / bucketCount) * index;
      const end = from + ((now - from) / bucketCount) * (index + 1);
      const rows = current.filter((row) => {
        const time = new Date(asText(row.movement_date)).getTime();
        return time >= start && time < end;
      });
      return {
        stockIn: sumType(rows, ["Stock In", "Purchase"]),
        stockOut: Math.abs(sumType(rows, ["Stock Out"])),
      };
    });
    const maxValue = Math.max(1, ...buckets.flatMap((bucket) => [bucket.stockIn, bucket.stockOut]));
    const makePoints = (key: "stockIn" | "stockOut") =>
      buckets
        .map((bucket, index) => {
          const x = 20 + (index / Math.max(1, bucketCount - 1)) * (chartWidth - 35);
          const y = chartHeight - 22 - (bucket[key] / maxValue) * (chartHeight - 45);
          return `${x},${y}`;
        })
        .join(" ");
    const pct = (value: number, prior: number) =>
      prior === 0 ? (value > 0 ? 100 : null) : ((value - prior) / prior) * 100;
    const deltaText = (value: number | null) =>
      value === null ? "— 0%" : `${value >= 0 ? "▲" : "▼"} ${Math.abs(value).toFixed(1)}%`;
    const pastIn = Math.abs(sumType(previous, ["Stock In", "Purchase"]));
    const pastOut = Math.abs(sumType(previous, ["Stock Out"]));
    const pastMovements = previous.length;

    return (
      <>
        <View style={styles.rangeRow}>
          {[30, 90, 365].map((days) => (
            <Pressable
              key={days}
              onPress={() => setOverviewDays(days)}
              style={[styles.rangeButton, overviewDays === days && styles.rangeButtonActive]}
            >
              <Text style={[styles.rangeText, overviewDays === days && styles.rangeTextActive]}>
                {days} days
              </Text>
            </Pressable>
          ))}
        </View>
        <Card style={styles.overviewPanel}>
          <View style={styles.metricsGrid}>
            {metricRows.map(({ label, value, icon: Icon }) => (
              <View key={label} style={styles.metricItem}>
                <Icon size={17} color={theme.accent} />
                <View style={styles.metricText}>
                  <Text style={styles.metricLabel}>{label}</Text>
                  <Text numberOfLines={2} style={styles.metricValue}>
                    {value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Card>
        <Card style={styles.chartCard}>
          <View style={styles.chartHeading}>
            <Text style={styles.chartTitle}>Performance Trend</Text>
            <Text style={styles.chartUnit}>
              {overviewDays > 90 ? "Monthly" : overviewDays > 30 ? "Weekly" : "Daily"}
            </Text>
          </View>
          <View style={styles.legend}>
            <Text style={styles.legendGreen}>● Stock In</Text>
            <Text style={styles.legendAmber}>● Stock Out</Text>
          </View>
          <Svg width={chartWidth} height={chartHeight}>
            {[0, 1, 2, 3].map((line) => (
              <Line
                key={line}
                x1={18}
                x2={chartWidth - 10}
                y1={20 + line * 35}
                y2={20 + line * 35}
                stroke="rgba(255,255,255,0.1)"
                strokeDasharray="4 4"
              />
            ))}
            <Polyline
              points={makePoints("stockIn")}
              fill="none"
              stroke="#34d399"
              strokeWidth={2.5}
            />
            <Polyline
              points={makePoints("stockOut")}
              fill="none"
              stroke="#fbbf24"
              strokeWidth={2.5}
            />
            <SvgText x={18} y={chartHeight - 3} fill="rgba(255,255,255,0.4)" fontSize="9">
              −{overviewDays} days
            </SvgText>
            <SvgText
              x={chartWidth - 26}
              y={chartHeight - 3}
              fill="rgba(255,255,255,0.4)"
              fontSize="9"
            >
              Today
            </SvgText>
          </Svg>
          {!current.length ? (
            <Text style={styles.emptyChart}>
              No activity recorded in the last {overviewDays} days.
            </Text>
          ) : null}
        </Card>
        <Card style={styles.chartCard}>
          <Text style={styles.chartTitle}>Summary</Text>
          {[
            ["Movements", movementCount, pastMovements],
            ["Units In", stockIn, pastIn],
            ["Units Out", stockOut, pastOut],
          ].map(([label, value, prior]) => {
            const delta = pct(Number(value), Number(prior));
            return (
              <View key={String(label)} style={styles.summaryRow}>
                <View style={styles.summaryDot} />
                <Text style={styles.summaryName}>{String(label)}</Text>
                <Text style={styles.summaryCount}>{String(value)}</Text>
                <Text
                  style={[
                    styles.delta,
                    delta !== null && delta < 0 ? styles.dangerText : styles.successText,
                  ]}
                >
                  {deltaText(delta)}
                </Text>
              </View>
            );
          })}
        </Card>
        <Card style={styles.chartCard}>
          <Text style={styles.chartTitle}>Low Stock Alerts</Text>
          {lowStock.slice(0, 12).map((product) => (
            <Pressable key={product.id} onPress={() => setDetail(product)} style={styles.alertRow}>
              <Text numberOfLines={1} style={styles.alertName}>
                {product.name}
              </Text>
              <Text style={styles.alertQuantity}>
                {asNumber(product.stock_quantity)} / {asNumber(product.reorder_level)}
              </Text>
              <Text
                style={[
                  styles.alertStatus,
                  stockStatus(product) === "Out of Stock" ? styles.dangerText : styles.warningText,
                ]}
              >
                {stockStatus(product)}
              </Text>
            </Pressable>
          ))}
          {!lowStock.length ? (
            <Text style={styles.mutedSmall}>Stock levels are healthy.</Text>
          ) : null}
        </Card>
        <Pressable
          onPress={() => router.push("/(tabs)/inventory-stock")}
          style={styles.manageStock}
        >
          <View style={styles.manageIcon}>
            <Package size={23} color={theme.accent} />
          </View>
          <View style={styles.manageText}>
            <Text style={styles.manageTitle}>Manage Stock</Text>
            <Text style={styles.manageSubtitle}>
              Record stock in, stock out and adjustments · {formatMoney(stockValue)} on hand
            </Text>
          </View>
          <ChevronRight size={20} color="rgba(255,255,255,0.65)" />
        </Pressable>
      </>
    );
  };

  return renderOverview();
}
