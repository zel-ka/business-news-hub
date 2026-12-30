import type { ComponentType, PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { ChevronLeft, Search, X } from "lucide-react-native";
import { router } from "expo-router";
import { theme } from "../constants/theme";
import { OfflineBanner, Screen, Subtitle, Title } from "./ui";
import { ContextIllustration, illustrationFor } from "./context-illustration";

export function SalesPage({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle: string;
  icon: ComponentType<{ size?: number; color?: string }>;
  action?: React.ReactNode;
}>) {
  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.pageHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <ChevronLeft size={19} color="rgba(255,255,255,0.8)" />
        </Pressable>
        <View style={styles.headerIcon}>
          <Icon size={20} color={theme.accent} />
        </View>
        <View style={styles.headingText}>
          <Title style={styles.pageTitle}>{title}</Title>
          <Subtitle style={styles.pageSubtitle}>{subtitle}</Subtitle>
        </View>
      </View>
      {action ? <View style={styles.headerAction}>{action}</View> : null}
      {children}
    </Screen>
  );
}

export function SummaryStrip({
  items,
}: {
  items: {
    label: string;
    value: string;
    hint?: string;
    tone?: "accent" | "success" | "warning" | "danger";
  }[];
}) {
  return (
    <View style={styles.summary}>
      {items.map((item) => (
        <View key={item.label} style={styles.summaryItem}>
          <View style={styles.summaryDot} />
          <View style={styles.summaryText}>
            <Text style={styles.summaryLabel}>{item.label}</Text>
            <Text
              numberOfLines={2}
              style={[
                styles.summaryValue,
                item.tone === "danger"
                  ? styles.danger
                  : item.tone === "success"
                    ? styles.success
                    : item.tone === "warning" || item.tone === "accent"
                      ? styles.accent
                      : null,
              ]}
            >
              {item.value}
            </Text>
            {item.hint ? <Text style={styles.summaryHint}>{item.hint}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

export function StatusBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const tone = ["paid", "approved", "completed", "accepted", "fulfilled"].includes(normalized)
    ? styles.badgeSuccess
    : ["unpaid", "rejected", "cancelled"].includes(normalized)
      ? styles.badgeDanger
      : ["partial", "pending", "draft", "sent", "expired"].includes(normalized)
        ? styles.badgeWarning
        : styles.badgeDefault;
  return (
    <View style={[styles.badge, tone]}>
      <Text style={styles.badgeText}>{value}</Text>
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder = "Search records",
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <Search size={16} color="rgba(255,255,255,0.5)" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.4)"
        style={styles.searchInput}
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} accessibilityLabel="Clear search">
          <X size={15} color={theme.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FilterChips({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filterRow}
    >
      <Text style={styles.filterLabel}>{label}</Text>
      {["All", ...options].map((option) => (
        <Pressable
          key={option}
          onPress={() => onChange(option === "All" ? "all" : option)}
          style={[
            styles.filterChip,
            (value === option || (option === "All" && value === "all")) && styles.filterChipActive,
          ]}
        >
          <Text
            style={[
              styles.filterText,
              (value === option || (option === "All" && value === "all")) &&
                styles.filterTextActive,
            ]}
          >
            {option}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function SalesEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <ContextIllustration kind={illustrationFor(title)} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{description}</Text>
      {action}
    </View>
  );
}

export function SalesSheet({
  open,
  title,
  description,
  onClose,
  children,
  footer,
}: PropsWithChildren<{
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  footer?: React.ReactNode;
}>) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close dialog"
        />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeading}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {description ? <Text style={styles.sheetDescription}>{description}</Text> : null}
            </View>
            <Pressable onPress={onClose} style={styles.closeButton} accessibilityLabel="Close">
              <X size={19} color={theme.text} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps["keyboardType"];
  multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? `Enter ${label.toLowerCase()}`}
        placeholderTextColor="rgba(255,255,255,0.35)"
        keyboardType={keyboardType}
        multiline={multiline}
        style={[styles.fieldInput, multiline && styles.multiline]}
      />
    </View>
  );
}

export function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.choiceRow}>
        {options.map((option) => (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            style={[styles.choice, value === option && styles.choiceSelected]}
          >
            <Text style={[styles.choiceText, value === option && styles.choiceTextSelected]}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function SectionTitle({ children }: PropsWithChildren) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function ErrorNotice({ children }: PropsWithChildren) {
  return (
    <View style={styles.errorNotice}>
      {typeof children === "string" ? <Text style={styles.errorText}>{children}</Text> : children}
    </View>
  );
}

export function LoadingInline({ label = "Loading..." }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.accent} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function PrimaryAction({
  label,
  onPress,
  disabled,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        secondary && styles.actionSecondary,
        disabled && styles.actionDisabled,
      ]}
    >
      <Text style={[styles.actionText, secondary && styles.actionTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  headerIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(251,191,36,0.3)",
    backgroundColor: "rgba(251,191,36,0.15)",
  },
  headingText: { flex: 1, minWidth: 0 },
  pageTitle: { fontSize: 19, letterSpacing: -0.3 },
  pageSubtitle: { fontSize: 12, lineHeight: 16 },
  headerAction: { flexDirection: "row", justifyContent: "flex-end" },
  summary: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  summaryItem: { width: "47%", flexDirection: "row", alignItems: "flex-start", gap: 9 },
  summaryDot: {
    width: 6,
    height: 6,
    marginTop: 5,
    borderRadius: 4,
    backgroundColor: "rgba(251,191,36,0.8)",
  },
  summaryText: { flex: 1, minWidth: 0, gap: 2 },
  summaryLabel: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 9,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  summaryValue: { color: theme.text, fontSize: 15, fontWeight: "800" },
  summaryHint: { color: "rgba(255,255,255,0.4)", fontSize: 10 },
  accent: { color: "#fcd34d" },
  success: { color: "#6ee7b7" },
  danger: { color: "#fda4af" },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  badgeText: { fontSize: 10, fontWeight: "700" },
  badgeSuccess: { borderColor: "rgba(52,211,153,0.3)", backgroundColor: "rgba(52,211,153,0.1)" },
  badgeDanger: { borderColor: "rgba(251,113,133,0.3)", backgroundColor: "rgba(251,113,133,0.1)" },
  badgeWarning: { borderColor: "rgba(251,191,36,0.3)", backgroundColor: "rgba(251,191,36,0.1)" },
  badgeDefault: { borderColor: "rgba(255,255,255,0.2)", backgroundColor: "rgba(255,255,255,0.08)" },
  search: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  searchInput: { flex: 1, paddingVertical: 8, color: theme.text, fontSize: 13 },
  filterRow: { alignItems: "center", gap: 7, paddingVertical: 2 },
  filterLabel: { marginRight: 2, color: theme.muted, fontSize: 10, fontWeight: "700" },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 30,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  filterChipActive: { backgroundColor: theme.accent },
  filterText: { color: "rgba(255,255,255,0.68)", fontSize: 10, fontWeight: "600" },
  filterTextActive: { color: "#111" },
  empty: {
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 35,
    borderRadius: 22,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  emptyIcon: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(251,191,36,0.1)",
  },
  emptyTitle: { marginTop: 13, color: theme.text, fontSize: 15, fontWeight: "700" },
  emptyText: {
    marginTop: 6,
    color: theme.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.72)" },
  sheet: {
    maxHeight: "92%",
    paddingTop: 10,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.13)",
    backgroundColor: "#151316",
  },
  sheetHandle: {
    width: 38,
    height: 4,
    alignSelf: "center",
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 13,
  },
  sheetHeading: { flex: 1, gap: 4 },
  sheetTitle: { color: theme.text, fontSize: 18, fontWeight: "800" },
  sheetDescription: { color: theme.muted, fontSize: 12, lineHeight: 17 },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { paddingHorizontal: 20, paddingBottom: 14, gap: 14 },
  sheetFooter: {
    flexDirection: "row",
    gap: 9,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  field: { gap: 6 },
  fieldLabel: {
    color: "rgba(255,255,255,0.56)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  fieldInput: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(0,0,0,0.25)",
    color: theme.text,
    fontSize: 13,
  },
  multiline: { minHeight: 76, textAlignVertical: "top", paddingTop: 10 },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  choiceSelected: {
    borderColor: "rgba(251,191,36,0.55)",
    backgroundColor: "rgba(251,191,36,0.14)",
  },
  choiceText: { color: theme.muted, fontSize: 11, fontWeight: "600" },
  choiceTextSelected: { color: theme.accent },
  sectionTitle: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  errorNotice: {
    padding: 11,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(251,113,133,0.3)",
    backgroundColor: "rgba(251,113,133,0.1)",
  },
  errorText: { color: "#fda4af", fontSize: 12, lineHeight: 17 },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 22,
  },
  loadingText: { color: theme.muted, fontSize: 12 },
  action: {
    minHeight: 42,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: theme.accent,
  },
  actionSecondary: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  actionText: { color: "#111", fontSize: 12, fontWeight: "800" },
  actionTextSecondary: { color: theme.text },
  actionDisabled: { opacity: 0.45 },
});
