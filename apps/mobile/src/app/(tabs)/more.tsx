import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  BarChart3,
  BriefcaseBusiness,
  Building2,
  Calculator,
  CircleDollarSign,
  CreditCard,
  FileText,
  History,
  Package,
  Receipt,
  RotateCcw,
  ShoppingCart,
  Users,
} from "lucide-react-native";
import { OfflineBanner, Screen, Subtitle, Title } from "../../components/ui";
import { ui } from "../../constants/ui";
import { theme } from "../../constants/theme";
import { openWebRoute } from "../../lib/web-workspace";

const MODULES = [
  { label: "Customers & CRM", route: "/m/crm", icon: Users },
  { label: "Finance", route: "/m/finance", icon: CircleDollarSign },
  { label: "Tax management", route: "/m/tax", icon: BriefcaseBusiness },
  { label: "Employees & HR", route: "/m/employees", icon: Users },
  { label: "Reports", route: "/m/reports", icon: BarChart3 },
  { label: "Administration", route: "/m/admin", icon: Building2 },
];

export default function MoreScreen() {
  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Title>More</Title>
          <Subtitle>Open a native workflow or continue in the web workspace.</Subtitle>
        </View>
        <Package size={22} color={theme.accent} />
      </View>
      <Text style={styles.section}>NATIVE</Text>
      <ModuleButton
        label="New sale · save draft offline"
        icon={ShoppingCart}
        onPress={() => router.push("/(tabs)/sales")}
      />
      <ModuleButton
        label="Invoices & payments"
        icon={Receipt}
        onPress={() => router.push("/(tabs)/sales-invoices")}
      />
      <ModuleButton
        label="Sales payments"
        icon={CreditCard}
        onPress={() => router.push("/(tabs)/sales-payments")}
      />
      <ModuleButton
        label="Cash register shifts"
        icon={Calculator}
        onPress={() => router.push("/(tabs)/sales-register")}
      />
      <ModuleButton
        label="Draft orders"
        icon={FileText}
        onPress={() => router.push("/(tabs)/sales-drafts")}
      />
      <ModuleButton
        label="Quotations & orders"
        icon={FileText}
        onPress={() => router.push("/(tabs)/sales-documents")}
      />
      <ModuleButton
        label="Returns"
        icon={RotateCcw}
        onPress={() => router.push("/(tabs)/sales-returns")}
      />
      <ModuleButton
        label="Sales history"
        icon={History}
        onPress={() => router.push("/(tabs)/sales-history")}
      />
      <ModuleButton
        label="Sales reports"
        icon={BarChart3}
        onPress={() => router.push("/(tabs)/sales-reports")}
      />
      <ModuleButton
        label="Inventory · saved catalogue"
        icon={Package}
        onPress={() => router.push("/(tabs)/inventory")}
      />
      <Text style={styles.section}>WEB WORKSPACE · ONLINE REQUIRED</Text>
      {MODULES.map(({ label, route, icon }) => (
        <ModuleButton
          key={route}
          label={label}
          icon={icon}
          onPress={() => void openWebRoute(route)}
        />
      ))}
      <Text style={ui.muted}>
        The other linked modules are still web workflows and require an internet connection. Sales
        records and reports are available from the device cache while offline.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => void openWebRoute("/")}
        style={styles.webLink}
      >
        <Text style={styles.webLinkText}>Open web workspace</Text>
      </Pressable>
    </Screen>
  );
}

function ModuleButton({
  label,
  icon: Icon,
  onPress,
}: {
  label: string;
  icon: typeof Package;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.option}>
      <View style={styles.optionIcon}>
        <Icon size={18} color={theme.accent} />
      </View>
      <Text style={styles.optionLabel}>{label}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  headingText: { flex: 1, gap: 4 },
  section: {
    color: theme.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 4,
  },
  option: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(251,191,36,0.12)",
  },
  optionLabel: { flex: 1, color: theme.text, fontSize: 14, fontWeight: "600" },
  chevron: { color: theme.muted, fontSize: 24 },
  webLink: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  webLinkText: { color: theme.accent, fontSize: 13, fontWeight: "700" },
});
