import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  CalendarClock,
  ChevronRight,
  Package,
  ShoppingBag,
  Tags,
  Truck,
  Warehouse,
} from "lucide-react-native";
import { OfflineBanner, Screen, Subtitle, Title } from "../../components/ui";
import { theme } from "../../constants/theme";

const main = [
  { label: "Products", icon: Package, route: "/(tabs)/inventory-products" },
  { label: "Stock", icon: Boxes, route: "/(tabs)/inventory-stock" },
  { label: "Suppliers", icon: Truck, route: "/(tabs)/inventory-suppliers" },
  { label: "Purchases", icon: ShoppingBag, route: "/(tabs)/inventory-purchases" },
] as const;

const operations = [
  { label: "Categories", icon: Tags, route: "/(tabs)/inventory-categories" },
  { label: "Expiring Stock", icon: CalendarClock, route: "/(tabs)/inventory-expiring" },
  { label: "Stock Movement", icon: ArrowLeftRight, route: "/(tabs)/inventory-movements" },
  { label: "Transfers", icon: Truck, route: "/(tabs)/inventory-transfers" },
  { label: "Warehouses", icon: Warehouse, route: "/(tabs)/inventory-warehouses" },
] as const;

export default function InventoryScreen() {
  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View style={styles.headingIcon}>
          <Package size={24} color={theme.accent} />
        </View>
        <View style={styles.headingText}>
          <Title>Inventory</Title>
          <Subtitle>Track products and stock</Subtitle>
        </View>
      </View>
      <View style={styles.mainGrid}>
        {main.map(({ label, icon: Icon, route }) => (
          <Pressable key={label} onPress={() => router.push(route)} style={styles.mainItem}>
            <View style={styles.mainIcon}>
              <Icon size={24} color={theme.accent} />
            </View>
            <Text style={styles.mainLabel}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <View style={styles.panelIcon}>
            <ArrowLeftRight size={19} color={theme.text} />
          </View>
          <Text style={styles.panelTitle}>Operations</Text>
        </View>
        <View style={styles.divider} />
        {operations.map(({ label, icon: Icon, route }) => (
          <Pressable key={label} onPress={() => router.push(route)} style={styles.operation}>
            <View style={styles.operationIcon}>
              <Icon size={17} color={theme.accent} />
            </View>
            <Text style={styles.operationLabel}>{label}</Text>
            <ChevronRight size={17} color="rgba(255,255,255,0.6)" />
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => router.push("/(tabs)/inventory-overview")} style={styles.overview}>
        <View style={styles.overviewIcon}>
          <BarChart3 size={24} color={theme.accent} />
        </View>
        <View style={styles.overviewText}>
          <Text style={styles.overviewTitle}>Stock Overview</Text>
          <Text style={styles.overviewSubtitle}>Live stock levels &amp; low-stock alerts</Text>
        </View>
        <ChevronRight size={20} color="rgba(255,255,255,0.6)" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  headingIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  headingText: { flex: 1, gap: 2 },
  mainGrid: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 12 },
  mainItem: { flex: 1, alignItems: "center", gap: 9 },
  mainIcon: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "rgba(252,211,77,0.3)",
    backgroundColor: "rgba(251,191,36,0.13)",
  },
  mainLabel: { color: theme.text, textAlign: "center", fontSize: 10, fontWeight: "700" },
  panel: {
    padding: 17,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  panelHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  panelIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  panelTitle: { color: theme.text, fontSize: 18, fontWeight: "800" },
  divider: { height: 1, marginTop: 12, backgroundColor: "rgba(255,255,255,0.18)" },
  operation: {
    minHeight: 51,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.16)",
  },
  operationIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(251,191,36,0.13)",
  },
  operationLabel: { flex: 1, color: theme.text, fontSize: 14, fontWeight: "600" },
  overview: {
    minHeight: 86,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  overviewIcon: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(252,211,77,0.3)",
    backgroundColor: "rgba(251,191,36,0.13)",
  },
  overviewText: { flex: 1, gap: 3 },
  overviewTitle: { color: theme.text, fontSize: 16, fontWeight: "800" },
  overviewSubtitle: { color: "rgba(255,255,255,0.68)", fontSize: 11, lineHeight: 16 },
});
