import { Pressable, ScrollView, Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { theme } from "../../constants/theme";
import { styles } from "./inventory-styles";

function badgeTone(value: string) {
  const normalized = value.toLowerCase();
  if (["in stock", "active", "received", "completed", "valid", "paid"].includes(normalized)) {
    return styles.badgeSuccess;
  }
  return remainingBadgeTone(normalized);
}

function remainingBadgeTone(normalized: string) {
  if (["low stock", "pending", "draft", "partially paid", "expiring soon"].includes(normalized)) {
    return styles.badgeWarning;
  }
  if (["out of stock", "inactive", "cancelled", "expired", "unpaid"].includes(normalized)) {
    return styles.badgeDanger;
  }
  return styles.badgeDefault;
}

export function InventoryBadge({ value }: { value: string }) {
  return (
    <View style={[styles.badge, badgeTone(value)]}>
      <Text style={styles.badgeText}>{value}</Text>
    </View>
  );
}

export function MiniButton({
  label,
  onPress,
  icon: Icon,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  icon: LucideIcon;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.miniButton, danger && styles.miniDanger]}>
      <Icon size={14} color={danger ? "#fda4af" : "rgba(255,255,255,0.78)"} />
      <Text style={[styles.miniButtonText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

export function SelectChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[styles.selectChip, selected && styles.selectChipSelected]}
            >
              <Text
                numberOfLines={1}
                style={[styles.selectChipText, selected && styles.selectChipTextSelected]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
