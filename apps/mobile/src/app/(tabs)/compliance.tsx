import { Pressable, StyleSheet, Text, View } from "react-native";
import { Building2, CalendarDays, FileText, Landmark, ShieldCheck } from "lucide-react-native";
import { OfflineBanner, Screen, Subtitle, Title } from "../../components/ui";
import { ui } from "../../constants/ui";
import { theme } from "../../constants/theme";
import { openWebRoute } from "../../lib/web-workspace";

const OPTIONS = [
  { label: "Business profile", route: "/m/compliance/profile", icon: Building2 },
  { label: "Licences & permits", route: "/m/compliance/licences", icon: ShieldCheck },
  { label: "Compliance calendar", route: "/m/compliance/calendar", icon: CalendarDays },
  { label: "Tax management", route: "/m/tax", icon: Landmark },
  { label: "Document center", route: "/m/tax/documents", icon: FileText },
];

export default function ComplianceScreen() {
  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View style={styles.icon}>
          <ShieldCheck size={22} color={theme.accent} />
        </View>
        <View style={styles.headingText}>
          <Title>Compliance</Title>
          <Subtitle>Tax, licences, permits and regulatory obligations.</Subtitle>
        </View>
      </View>
      <Text style={styles.notice}>
        These workflows currently open the existing mobile web app and require an internet
        connection. Their native offline port is not complete yet.
      </Text>
      {OPTIONS.map(({ label, route, icon: Icon }) => (
        <Pressable
          key={route}
          accessibilityRole="button"
          onPress={() => void openWebRoute(route)}
          style={styles.option}
        >
          <View style={styles.optionIcon}>
            <Icon size={18} color={theme.accent} />
          </View>
          <Text style={styles.optionLabel}>{label}</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
      <Text style={ui.muted}>
        Sign in to the web workspace if prompted. Your mobile app session may not be shared with the
        browser.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  headingText: { flex: 1, gap: 4 },
  notice: {
    color: theme.muted,
    fontSize: 12,
    lineHeight: 18,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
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
});
