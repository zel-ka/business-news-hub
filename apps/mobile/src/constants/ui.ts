import { StyleSheet } from "react-native";
import { theme } from "./theme";

export const ui = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  muted: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  value: { color: theme.text, fontSize: 20, fontWeight: "700" },
  pressable: { minHeight: 44, justifyContent: "center" },
});
