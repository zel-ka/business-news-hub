import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { LogOut, Package, ReceiptText, RefreshCw, ShoppingCart } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSession } from "../../ctx/session-context";
import { useConnection } from "../../ctx/connection-context";
import {
  readCachedRecords,
  readSaleDrafts,
  type CachedProduct,
  type QueuedDraft,
} from "../../lib/offline-db";
import { supabase } from "../../lib/supabase";
import { theme } from "../../constants/theme";
import {
  ActionButton,
  ButtonText,
  Card,
  LoadingState,
  OfflineBanner,
  Screen,
  Subtitle,
  Title,
} from "../../components/ui";
import { ui } from "../../constants/ui";

function money(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function DashboardScreen() {
  const db = useSQLiteContext();
  const { session, signOut } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [drafts, setDrafts] = useState<QueuedDraft[]>([]);
  const [todaySales, setTodaySales] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const [cachedProducts, localDrafts] = await Promise.all([
        readCachedRecords<CachedProduct>(db, session.user.id, "products"),
        readSaleDrafts(db, session.user.id),
      ]);
      setProducts(cachedProducts);
      setDrafts(localDrafts);
      if (isOnline && supabase) {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const result = await supabase
          .from("sales")
          .select("total")
          .gte("created_at", start.toISOString())
          .eq("status", "completed");
        if (result.error) throw result.error;
        setTodaySales((result.data ?? []).reduce((sum, row) => sum + Number(row.total ?? 0), 0));
      } else {
        setTodaySales(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, [db, isOnline, session]);

  useEffect(() => {
    void load();
  }, [load, syncing]);

  const lowStock = products.filter(
    (product) => product.stockQuantity > 0 && product.stockQuantity <= 5,
  ).length;
  const pendingDrafts = drafts.filter((row) => row.status !== "synced").length;

  if (loading && products.length === 0)
    return (
      <Screen>
        <LoadingState label="Loading your workspace..." />
      </Screen>
    );

  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View style={styles.greeting}>
          <Text style={styles.eyebrow}>BIZZ AUTOMATORS</Text>
          <Title>Dashboard</Title>
          <Subtitle>Good to see you back.</Subtitle>
        </View>
        <Pressable
          accessibilityLabel="Sign out"
          onPress={() =>
            void signOut().catch((cause) =>
              setError(cause instanceof Error ? cause.message : "Could not sign out."),
            )
          }
          style={styles.iconButton}
        >
          <LogOut size={18} color={theme.text} />
        </Pressable>
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Card style={styles.salesCard}>
        <View style={ui.row}>
          <View>
            <Text style={styles.metricLabel}>TODAY'S SALES</Text>
            <Text style={styles.salesValue}>{todaySales === null ? "—" : money(todaySales)}</Text>
          </View>
          <ReceiptText size={23} color={theme.accent} />
        </View>
        {todaySales === null ? (
          <Text style={ui.muted}>Sales totals need an internet connection.</Text>
        ) : null}
      </Card>

      <View style={styles.metrics}>
        <Card style={styles.metricCard}>
          <Package size={19} color={theme.accent} />
          <Text style={styles.metricLabel}>LOW STOCK</Text>
          <Text style={ui.value}>{isOnline || products.length ? lowStock : "—"}</Text>
        </Card>
        <Card style={styles.metricCard}>
          <ShoppingCart size={19} color={theme.accent} />
          <Text style={styles.metricLabel}>PENDING DRAFTS</Text>
          <Text style={ui.value}>{pendingDrafts}</Text>
        </Card>
      </View>

      <View style={ui.row}>
        <Title style={styles.sectionTitle}>Quick actions</Title>
        <Pressable
          onPress={() => void syncNow().then(load)}
          disabled={!isOnline || syncing}
          style={styles.syncButton}
        >
          <RefreshCw size={15} color={theme.accent} />
          <Text style={styles.syncText}>{syncing ? "Syncing" : "Sync"}</Text>
        </Pressable>
      </View>
      <ActionButton onPress={() => router.push("/(tabs)/sales")}>
        <ButtonText>New sale / save draft offline</ButtonText>
      </ActionButton>
      <ActionButton variant="secondary" onPress={() => router.push("/(tabs)/inventory")}>
        <ButtonText>View saved inventory</ButtonText>
      </ActionButton>
      <Text style={styles.footnote}>Your web workspace stays available at its usual address.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 8,
  },
  greeting: { gap: 5 },
  eyebrow: { color: theme.accent, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  iconButton: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.surface,
  },
  salesCard: {
    backgroundColor: "#1b1711",
    borderColor: "rgba(251,191,36,0.25)",
    paddingVertical: 20,
  },
  metricLabel: { color: theme.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  salesValue: { marginTop: 6, color: theme.accent, fontSize: 25, fontWeight: "800" },
  metrics: { flexDirection: "row", gap: 12 },
  metricCard: { flex: 1, minHeight: 118, justifyContent: "space-between" },
  sectionTitle: { fontSize: 18 },
  syncButton: { flexDirection: "row", gap: 6, alignItems: "center", padding: 8 },
  syncText: { color: theme.accent, fontWeight: "700", fontSize: 12 },
  error: { color: theme.danger, fontSize: 13 },
  footnote: { color: theme.muted, fontSize: 11, textAlign: "center", marginTop: 8 },
});
