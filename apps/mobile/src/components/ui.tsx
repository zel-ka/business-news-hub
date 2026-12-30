import { createContext, useContext, type PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type ScrollViewProps,
  type TextProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { WifiOff } from "lucide-react-native";
import { theme } from "../constants/theme";
import { ui } from "../constants/ui";
import { useConnection } from "../ctx/connection-context";

const buttonVariant = createContext<"primary" | "secondary">("primary");

export function Screen({ children, ...props }: PropsWithChildren<ScrollViewProps>) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
        {...props}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children, ...props }: PropsWithChildren<TextProps>) {
  return (
    <Text {...props} style={[styles.title, props.style]}>
      {children}
    </Text>
  );
}

export function Subtitle({ children, ...props }: PropsWithChildren<TextProps>) {
  return (
    <Text {...props} style={[styles.subtitle, props.style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: object }>) {
  return (
    <BlurView
      intensity={24}
      tint="dark"
      style={[styles.card, style]}
    >
      {children}
    </BlurView>
  );
}

export function ActionButton({
  children,
  variant = "primary",
  ...props
}: PropsWithChildren<PressableProps & { variant?: "primary" | "secondary" }>) {
  const disabled = props.disabled;
  return (
    <buttonVariant.Provider value={variant}><Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      {...props}
      style={({ pressed }) => [
        styles.button,
        variant === "secondary" && styles.secondaryButton,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        typeof props.style === "function" ? props.style({ pressed }) : props.style,
      ]}
    >
      {children}
    </Pressable></buttonVariant.Provider>
  );
}

export function ButtonText({ children }: PropsWithChildren) {
  const variant = useContext(buttonVariant);
  return <Text style={[styles.buttonText, variant === "secondary" && { color: theme.text }]}>{children}</Text>;
}

export function Label({ children }: PropsWithChildren) {
  return <Text style={styles.label}>{children}</Text>;
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.accent} />
      <Text style={ui.muted}>{label}</Text>
    </View>
  );
}

export function OfflineBanner() {
  const { isOnline, syncing, syncError } = useConnection();
  if (isOnline && !syncing && !syncError) return null;
  return (
    <View style={[styles.banner, syncError ? styles.errorBanner : null]}>
      <WifiOff size={16} color={syncError ? theme.danger : theme.accent} />
      <Text style={[styles.bannerText, syncError ? styles.errorText : null]}>
        {syncError
          ? `Sync issue: ${syncError}`
          : syncing
            ? "Online · syncing offline changes"
            : "Offline · using saved data"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "transparent" },
  screen: { flexGrow: 1, padding: 20, paddingBottom: 30, gap: 14 },
  title: { color: theme.text, fontSize: 27, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  card: {
    padding: 16,
    gap: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.06)",
    overflow: "hidden",
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.accent,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surfaceRaised,
  },
  buttonText: { color: theme.background, fontSize: 14, fontWeight: "800" },
  label: {
    color: theme.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  loading: { flex: 1, minHeight: 250, alignItems: "center", justifyContent: "center", gap: 12 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 14,
    backgroundColor: "rgba(251,191,36,0.12)",
  },
  errorBanner: { backgroundColor: "rgba(251,113,133,0.12)" },
  bannerText: { flex: 1, color: theme.accent, fontSize: 12, lineHeight: 17 },
  errorText: { color: theme.danger },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
});
