import { Tabs } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { Boxes, Home, LayoutGrid, ScanLine, ShieldCheck, ShoppingCart } from "lucide-react-native";
import { theme } from "../../constants/theme";

const icons = {
  index: Home,
  inventory: Boxes,
  scan: ScanLine,
  compliance: ShieldCheck,
  more: LayoutGrid,
  sales: ShoppingCart,
};

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={({ route }) => {
        const Icon = icons[route.name as keyof typeof icons] ?? Home;
        return {
          headerShown: false,
          tabBarActiveTintColor: theme.text,
          tabBarInactiveTintColor: "rgba(255,255,255,0.5)",
          tabBarStyle: {
            height: 60 + insets.bottom,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 8),
            backgroundColor: "transparent",
            borderTopColor: theme.border,
            borderTopWidth: 1,
          },
          tabBarBackground: () => (
            <BlurView
              intensity={70}
              tint="dark"
              
              style={StyleSheet.absoluteFill}
            />
          ),
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarIcon: ({ color, size }) =>
            route.name === "scan" ? (
              <View style={styles.scanButton}>
                <Icon color={theme.accent} size={20} />
              </View>
            ) : (
              <Icon color={color} size={size} />
            ),
        };
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="inventory" options={{ title: "Stock" }} />
      <Tabs.Screen name="scan" options={{ title: "Scan" }} />
      <Tabs.Screen name="compliance" options={{ title: "Comply" }} />
      <Tabs.Screen name="more" options={{ title: "Menu" }} />
      <Tabs.Screen name="customers" options={{ href: null }} />
      <Tabs.Screen name="customer-balances" options={{ href: null }} />
      <Tabs.Screen name="help" options={{ href: null }} />
      <Tabs.Screen name="privacy" options={{ href: null }} />
      <Tabs.Screen name="sales" options={{ href: null }} />
      <Tabs.Screen name="sales-invoices" options={{ href: null }} />
      <Tabs.Screen name="sales-documents" options={{ href: null }} />
      <Tabs.Screen name="sales-returns" options={{ href: null }} />
      <Tabs.Screen name="sales-history" options={{ href: null }} />
      <Tabs.Screen name="sales-reports" options={{ href: null }} />
      <Tabs.Screen name="sales-payments" options={{ href: null }} />
      <Tabs.Screen name="sales-register" options={{ href: null }} />
      <Tabs.Screen name="sales-drafts" options={{ href: null }} />
      <Tabs.Screen name="inventory-products" options={{ href: null }} />
      <Tabs.Screen name="inventory-categories" options={{ href: null }} />
      <Tabs.Screen name="inventory-suppliers" options={{ href: null }} />
      <Tabs.Screen name="inventory-warehouses" options={{ href: null }} />
      <Tabs.Screen name="inventory-purchases" options={{ href: null }} />
      <Tabs.Screen name="inventory-stock" options={{ href: null }} />
      <Tabs.Screen name="inventory-transfers" options={{ href: null }} />
      <Tabs.Screen name="inventory-movements" options={{ href: null }} />
      <Tabs.Screen name="inventory-expiring" options={{ href: null }} />
      <Tabs.Screen name="inventory-overview" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scanButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "rgba(251,191,36,0.15)",
    borderWidth: 1,
    borderColor: "rgba(252,211,77,0.4)",
  },
});
