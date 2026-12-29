import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  Package,
  PackageCheck,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import {
  asNumber,
  asText,
  expiryStatus,
  formatMoney,
  retailPriceOf,
  stockStatus,
  type ProductRow,
} from "../../lib/inventory-model";
import { theme } from "../../constants/theme";
import { InventoryBadge, MiniButton } from "./inventory-ui";
import { styles } from "./inventory-styles";
import type { InventoryRow, InventorySection } from "./types";

type Row = InventoryRow;

const rowId = (row: Row) => asText(row.id);
const currentDate = () => new Date().toISOString().slice(0, 10);

export function InventoryRecordCard({
  section,
  row,
  products,
  signedImages,
  productCountForCategory,
  purchasesForSupplier,
  purchaseItemsFor,
  purchasePaid,
  isPurchaseReturned,
  setDetail,
  openForm,
  completePurchase,
  returnPurchase,
  completeTransfer,
  deleteRecord,
}: {
  section: InventorySection;
  row: Row;
  products: ProductRow[];
  signedImages: Record<string, string>;
  productCountForCategory: (category: Row) => number;
  purchasesForSupplier: (supplierId: string) => Row[];
  purchaseItemsFor: (purchaseId: string) => Row[];
  purchasePaid: (purchaseId: string) => number;
  isPurchaseReturned: (purchase: Row) => boolean;
  setDetail: (row: Row) => void;
  openForm: (row?: Row) => void;
  completePurchase: (purchase: Row) => Promise<void>;
  returnPurchase: (purchase: Row) => Promise<void>;
  completeTransfer: (transfer: Row) => Promise<void>;
  deleteRecord: (row: Row) => void;
}) {
  const renderRowCard = () => {
    const id = rowId(row);
    const isProduct = section === "products" || section === "stock";
    const product = isProduct ? (row as ProductRow) : null;
    const badgeValue =
      section === "products"
        ? asText(row.active) === "false"
          ? "Archived"
          : stockStatus(row as ProductRow)
        : section === "stock"
          ? stockStatus(row as ProductRow)
          : section === "expiring"
            ? expiryStatus(
                asText(row.expiry_date),
                currentDate(),
                asNumber(
                  products.find((entry) => entry.id === row.product_id)?.expiry_warning_days ?? 30,
                ),
              )
            : asText(row.status || row.type);
    const imagePath = asText(product?.image_path);
    const imageUri = imagePath.startsWith("data:") ? imagePath : signedImages[imagePath];
    let title = asText(row.name || row.purchase_no || row.product_name || row.batch_number);
    let subtitle = "";
    let extra = "";
    if (section === "products") {
      subtitle = [row.sku, row.category].map(asText).filter(Boolean).join(" · ") || "Product";
      extra = `${formatMoney(retailPriceOf(row as ProductRow))} · stock ${asNumber(row.stock_quantity)}`;
    } else if (section === "stock") {
      subtitle = `${asNumber(row.stock_quantity)} available · reorder at ${asNumber(row.reorder_level)}`;
      extra = formatMoney(asNumber(row.stock_quantity) * asNumber(row.cost_price));
    } else if (section === "categories") {
      subtitle = `${productCountForCategory(row)} products`;
      extra = asText(row.description);
    } else if (section === "suppliers") {
      const related = purchasesForSupplier(id);
      subtitle = asText(row.phone) || "No phone number";
      extra = `${related.length} purchases · ${formatMoney(related.reduce((sum, purchase) => sum + asNumber(purchase.total), 0))}`;
    } else if (section === "warehouses") {
      subtitle = asText(row.location) || "No location";
      extra = `${products.filter((entry) => entry.warehouse_id === id).length} products · ${asText(row.manager) || "No manager"}`;
    } else if (section === "purchases") {
      const items = purchaseItemsFor(id);
      const paid = purchasePaid(id);
      title = asText(row.purchase_no);
      subtitle = `${asText(row.supplier_name) || "—"} · ${asText(row.purchase_date)}`;
      extra = `${formatMoney(asNumber(row.total))} · ${items.length} items · ${paid <= 0 ? "Unpaid" : paid + 0.005 >= asNumber(row.total) ? "Paid" : "Partially Paid"}`;
    } else if (section === "transfers") {
      title = asText(row.product_name) || "Transfer";
      subtitle = `${asText(row.from_warehouse) || "—"} → ${asText(row.to_warehouse) || "—"}`;
      extra = `${asNumber(row.quantity)} units · ${asText(row.transfer_date)}`;
    } else if (section === "movements") {
      title = asText(row.product_name) || "Movement";
      subtitle = `${asText(row.movement_date)} · ${asText(row.type)}`;
      extra = `${asNumber(row.quantity) > 0 ? "+" : ""}${asNumber(row.quantity)} units${row.reference ? ` · ${asText(row.reference)}` : ""}`;
    } else if (section === "expiring") {
      const productRow = products.find((entry) => entry.id === row.product_id);
      title = asText(productRow?.name) || "Product";
      subtitle = `${asText(row.batch_number)} · expires ${asText(row.expiry_date)}`;
      extra = `${asNumber(row.quantity)} units`;
    }

    return (
      <Pressable onPress={() => setDetail(row)} style={styles.recordCard}>
        <BlurView
          intensity={24}
          tint="dark"
          experimentalBlurMethod="dimezisBlurView"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.recordTop}>
          {product ? (
            <View style={styles.productThumb}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} resizeMode="cover" style={styles.productImage} />
              ) : (
                <Package size={19} color={theme.accent} />
              )}
            </View>
          ) : null}
          <View style={styles.recordTitleBlock}>
            <Text numberOfLines={2} style={styles.recordTitle}>
              {title}
            </Text>
            <Text numberOfLines={2} style={styles.recordSubtitle}>
              {subtitle}
            </Text>
          </View>
          <InventoryBadge value={badgeValue || "—"} />
        </View>
        {extra ? <Text style={styles.recordExtra}>{extra}</Text> : null}
        {section === "purchases" ? (
          <View style={styles.recordExtraRow}>
            <Text style={styles.mutedSmall}>Payment</Text>
            <InventoryBadge value={badgeValue === "Received" ? "Received" : asText(row.status)} />
          </View>
        ) : null}
        {section === "products" ||
        section === "stock" ||
        section === "categories" ||
        section === "suppliers" ||
        section === "warehouses" ||
        section === "purchases" ||
        section === "transfers" ? (
          <View style={styles.cardActions}>
            <MiniButton label="Details" icon={ChevronRight} onPress={() => setDetail(row)} />
            {section === "stock" ? (
              <MiniButton
                label="New movement"
                icon={ArrowLeftRight}
                onPress={() => openForm(row)}
              />
            ) : section === "purchases" ? (
              row.status !== "Received" ? (
                <MiniButton
                  label="Receive"
                  icon={PackageCheck}
                  onPress={() => void completePurchase(row)}
                />
              ) : isPurchaseReturned(row) ? null : (
                <MiniButton
                  label="Return"
                  icon={RotateCcw}
                  onPress={() =>
                    Alert.alert(
                      "Return goods to supplier",
                      `Stock for ${asText(row.purchase_no)} will be reduced. The original purchase stays on record.`,
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Return",
                          style: "destructive",
                          onPress: () => void returnPurchase(row),
                        },
                      ],
                    )
                  }
                />
              )
            ) : section === "transfers" ? (
              row.status === "Pending" ? (
                <MiniButton
                  label="Complete"
                  icon={Check}
                  onPress={() => void completeTransfer(row)}
                />
              ) : null
            ) : (
              <MiniButton label="Edit" icon={Pencil} onPress={() => openForm(row)} />
            )}
            {section !== "stock" ? (
              <MiniButton label="Delete" icon={Trash2} danger onPress={() => deleteRecord(row)} />
            ) : null}
          </View>
        ) : null}
      </Pressable>
    );
  };

  return renderRowCard();
}
