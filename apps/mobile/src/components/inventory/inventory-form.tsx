import type { Dispatch, SetStateAction } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Package, Plus, Trash2 } from "lucide-react-native";
import { ChoiceRow, ErrorNotice, Field, SearchField, SectionTitle } from "../sales-workspace";
import { Card } from "../ui";
import {
  asNumber,
  asText,
  formatMoney,
  retailPriceOf,
  type ProductRow,
} from "../../lib/inventory-model";
import { theme } from "../../constants/theme";
import { SelectChips } from "./inventory-ui";
import { styles } from "./inventory-styles";
import type { InventorySection, InventoryRow, ProductPhoto, PurchaseLine } from "./types";

type Row = InventoryRow;
const rowId = (row: InventoryRow) => asText(row.id);

type Props = {
  section: InventorySection;
  photo: ProductPhoto | null;
  photoError: string;
  editing: InventoryRow | null;
  signedImages: Record<string, string>;
  values: Record<string, string>;
  categories: InventoryRow[];
  suppliers: InventoryRow[];
  products: ProductRow[];
  warehouses: InventoryRow[];
  lines: PurchaseLine[];
  lineSearch: string;
  setPhoto: Dispatch<SetStateAction<ProductPhoto | null>>;
  setLineSearch: (value: string) => void;
  updateValue: (key: string, value: string) => void;
  openQuickForm: (kind: "category" | "supplier") => void;
  selectPhoto: (source: "camera" | "library") => Promise<void>;
  addPurchaseLine: (product: ProductRow) => void;
  setLines: Dispatch<SetStateAction<PurchaseLine[]>>;
  updatePurchaseLine: (id: string, patch: Partial<PurchaseLine>) => void;
  purchaseTotal: number;
  currentDate: () => string;
};

export function InventoryFormContent({
  section,
  photo,
  photoError,
  editing,
  signedImages,
  values,
  categories,
  suppliers,
  products,
  warehouses,
  lines,
  lineSearch,
  setPhoto,
  setLineSearch,
  updateValue,
  openQuickForm,
  selectPhoto,
  addPurchaseLine,
  setLines,
  updatePurchaseLine,
  purchaseTotal,
  currentDate,
}: Props) {
  const renderForm = () => {
    const field = (
      name: string,
      label: string,
      options: { keyboardType?: "default" | "numeric" | "decimal-pad"; multiline?: boolean } = {},
    ) => (
      <Field
        key={name}
        label={label}
        value={values[name] ?? ""}
        onChangeText={(value) => updateValue(name, value)}
        keyboardType={options.keyboardType}
        multiline={options.multiline}
      />
    );
    const choices = (name: string, label: string, options: string[], labels?: string[]) => (
      <ChoiceRow
        label={label}
        value={values[name] ?? ""}
        options={labels ?? options}
        onChange={(value) =>
          updateValue(name, labels ? (options[labels.indexOf(value)] ?? value) : value)
        }
      />
    );
    const selectById = (
      name: string,
      label: string,
      options: Row[],
      emptyLabel = "No options available",
    ) => (
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {options.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {options.map((option) => {
              const value = rowId(option);
              const selected = values[name] === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => updateValue(name, value)}
                  style={[styles.selectChip, selected && styles.selectChipSelected]}
                >
                  <Text style={[styles.selectChipText, selected && styles.selectChipTextSelected]}>
                    {asText(option.name || option.product_name || option.purchase_no)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <Text style={styles.noChoices}>{emptyLabel}</Text>
        )}
      </View>
    );

    if (section === "products") {
      const currentPath =
        photo?.uri ??
        (asText(editing?.image_path).startsWith("data:")
          ? asText(editing?.image_path)
          : signedImages[asText(editing?.image_path)]);
      return (
        <>
          {field("name", "Product name")}
          <SelectChips
            label="Category"
            options={[
              { label: "Uncategorised", value: "" },
              ...categories.map((category) => ({
                label: asText(category.name),
                value: asText(category.name),
              })),
            ]}
            value={values.category ?? ""}
            onChange={(value) => updateValue("category", value)}
          />
          <Pressable onPress={() => openQuickForm("category")} style={styles.quickLink}>
            <Plus size={14} color={theme.accent} />
            <Text style={styles.quickLinkText}>New category</Text>
          </Pressable>
          {field("retail_price", "Retail price", { keyboardType: "decimal-pad" })}
          {field("wholesale_price", "Wholesale price", { keyboardType: "decimal-pad" })}
          {field("vip_price", "VIP price", { keyboardType: "decimal-pad" })}
          {field("corporate_price", "Corporate price", { keyboardType: "decimal-pad" })}
          {field("reorder_level", "Reorder level", { keyboardType: "numeric" })}
          {!editing ? (
            <>
              {field("stock_quantity", "Opening stock (optional)", { keyboardType: "numeric" })}
              {field("cost_price", "Opening cost per unit", { keyboardType: "decimal-pad" })}
            </>
          ) : (
            <Text style={styles.helperText}>
              Inventory cost is maintained automatically from received purchases. Changing the
              selling price never changes past sales.
            </Text>
          )}
          {field("barcode", "Barcode")}
          {field("description", "Description", { multiline: true })}
          <View style={styles.photoSection}>
            <Text style={styles.photoLabel}>Product photo {editing ? "" : "(required)"}</Text>
            <View style={styles.photoPreview}>
              {currentPath ? (
                <Image
                  source={{ uri: currentPath }}
                  resizeMode="contain"
                  style={styles.photoImage}
                />
              ) : (
                <Package size={30} color="rgba(251,191,36,0.65)" />
              )}
            </View>
            <View style={styles.photoActions}>
              <Pressable onPress={() => void selectPhoto("camera")} style={styles.photoButton}>
                <Text style={styles.photoButtonText}>Take photo</Text>
              </Pressable>
              <Pressable
                onPress={() => void selectPhoto("library")}
                style={styles.photoButtonSecondary}
              >
                <Text style={styles.photoButtonText}>Choose photo</Text>
              </Pressable>
              {photo ? (
                <Pressable onPress={() => setPhoto(null)} style={styles.photoButtonSecondary}>
                  <Text style={styles.removePhoto}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
            {photoError ? <ErrorNotice>{photoError}</ErrorNotice> : null}
            {!editing ? (
              <Text style={styles.helperText}>
                A new product needs a photo. Its SKU is created automatically when saved.
              </Text>
            ) : null}
            {photo ? (
              <Text style={styles.helperText}>
                Photo is saved securely on this device and queued for upload.
              </Text>
            ) : null}
          </View>
        </>
      );
    }
    if (section === "categories") {
      return (
        <>
          {field("name", "Category name")}
          {field("description", "Description")}
        </>
      );
    }
    if (section === "suppliers") {
      return (
        <>
          {field("name", "Supplier name")}
          {field("phone", "Phone")}
          {choices("status", "Status", ["Active", "Inactive"])}
          {field("address", "Address")}
          {field("notes", "Notes", { multiline: true })}
        </>
      );
    }
    if (section === "warehouses") {
      return (
        <>
          {field("name", "Warehouse name")}
          {field("location", "Location")}
          {field("manager", "Manager")}
          {field("capacity", "Capacity", { keyboardType: "numeric" })}
          {choices("status", "Status", ["Active", "Inactive"])}
        </>
      );
    }
    if (section === "purchases") {
      const supplierOptions = suppliers.filter((supplier) => supplier.status !== "Inactive");
      const resultTerm = lineSearch.trim().toLowerCase();
      const productResults = products
        .filter((product) => product.active !== false)
        .filter(
          (product) =>
            !resultTerm ||
            `${product.name} ${product.sku} ${product.barcode} ${product.category}`
              .toLowerCase()
              .includes(resultTerm),
        )
        .slice(0, resultTerm ? 8 : 6);
      return (
        <>
          <SelectChips
            label="Supplier"
            options={supplierOptions.map((supplier) => ({
              label: asText(supplier.name),
              value: rowId(supplier),
            }))}
            value={values.supplier_id ?? ""}
            onChange={(value) => updateValue("supplier_id", value)}
          />
          <Pressable onPress={() => openQuickForm("supplier")} style={styles.quickLink}>
            <Plus size={14} color={theme.accent} />
            <Text style={styles.quickLinkText}>New supplier</Text>
          </Pressable>
          {field("purchase_date", "Purchase date")}
          {choices("status", "Status", ["Pending", "Cancelled"])}
          {field("notes", "Notes / reference", { multiline: true })}
          <SectionTitle>Purchase items</SectionTitle>
          <SearchField
            value={lineSearch}
            onChangeText={setLineSearch}
            placeholder="Search product by name, SKU or barcode"
          />
          <View style={styles.productChoices}>
            {productResults.map((product) => (
              <Pressable
                key={product.id}
                onPress={() => addPurchaseLine(product)}
                style={styles.productChoice}
              >
                <Text numberOfLines={1} style={styles.productChoiceName}>
                  {product.name}
                </Text>
                <Text style={styles.productChoiceMeta}>
                  stock {asNumber(product.stock_quantity)} · cost{" "}
                  {formatMoney(asNumber(product.cost_price))}
                </Text>
              </Pressable>
            ))}
            {!productResults.length ? (
              <Text style={styles.helperText}>No products found — create the product first.</Text>
            ) : null}
          </View>
          <Card style={styles.linesPanel}>
            {!lines.length ? (
              <Text style={styles.helperText}>
                No purchase items yet — tap a product above, then set quantity and unit cost.
              </Text>
            ) : (
              lines.map((line) => (
                <View key={line.id} style={styles.lineRow}>
                  <View style={styles.lineHeading}>
                    <Text numberOfLines={1} style={styles.lineName}>
                      {line.productName}
                    </Text>
                    <Pressable
                      onPress={() =>
                        setLines((current) => current.filter((item) => item.id !== line.id))
                      }
                      accessibilityLabel="Remove purchase item"
                    >
                      <Trash2 size={16} color="#fda4af" />
                    </Pressable>
                  </View>
                  <View style={styles.lineInputs}>
                    <View style={styles.lineQuantity}>
                      <Pressable
                        onPress={() =>
                          updatePurchaseLine(line.id, { quantity: Math.max(1, line.quantity - 1) })
                        }
                        style={styles.quantityButton}
                      >
                        <Text style={styles.quantityButtonText}>−</Text>
                      </Pressable>
                      <Text style={styles.quantityValue}>{line.quantity}</Text>
                      <Pressable
                        onPress={() => updatePurchaseLine(line.id, { quantity: line.quantity + 1 })}
                        style={styles.quantityButton}
                      >
                        <Text style={styles.quantityButtonText}>+</Text>
                      </Pressable>
                    </View>
                    <Field
                      label="Unit cost"
                      value={String(line.unitCost)}
                      onChangeText={(value) =>
                        updatePurchaseLine(line.id, { unitCost: Math.max(0, Number(value || 0)) })
                      }
                      keyboardType="decimal-pad"
                    />
                    <Text style={styles.lineTotal}>
                      {formatMoney(line.quantity * line.unitCost)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </Card>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Purchase total (from items)</Text>
            <Text style={styles.totalValue}>{formatMoney(purchaseTotal)}</Text>
          </View>
          <Text style={styles.helperText}>
            Saving as Pending records the purchase without touching stock. Use “Receive into stock”
            when the goods physically arrive.
          </Text>
        </>
      );
    }
    if (section === "transfers") {
      return (
        <>
          {selectById(
            "product_id",
            "Product",
            products.filter((product) => product.active !== false) as unknown as Row[],
            "Add products before creating a transfer.",
          )}
          {field("quantity", "Quantity", { keyboardType: "numeric" })}
          {selectById("from_warehouse_id", "From warehouse", warehouses)}
          {selectById("to_warehouse_id", "To warehouse", warehouses)}
          {field("transfer_date", "Transfer date")}
          {choices("status", "Status", ["Pending", "Completed", "Cancelled"])}
          {field("notes", "Notes", { multiline: true })}
        </>
      );
    }
    if (section === "stock") {
      return (
        <>
          {selectById(
            "product_id",
            "Product",
            products.filter((product) => product.active !== false) as unknown as Row[],
          )}
          <Text style={styles.helperText}>
            Current stock:{" "}
            {asNumber(products.find((product) => product.id === values.product_id)?.stock_quantity)}
            . Adjustment sets counted stock; Stock In/Out adds or removes units.
          </Text>
          {choices("type", "Movement type", ["Stock In", "Stock Out", "Adjustment"])}
          {field("quantity", "Quantity", { keyboardType: "numeric" })}
          {choices("reason", "Reason", [
            "Counting Error",
            "Damaged",
            "Lost",
            "Expired",
            "Internal Use",
            "Opening Stock",
            "Other",
          ])}
          {field("notes", "Notes", { multiline: true })}
          <Text style={styles.helperText}>
            Damaged, lost or expired goods are stock movements only — they never create a sale,
            customer or revenue. Supplier deliveries should be recorded as a purchase.
          </Text>
        </>
      );
    }
    if (section === "expiring") {
      return (
        <>
          {selectById(
            "product_id",
            "Product",
            products.filter((product) => product.active !== false) as unknown as Row[],
          )}
          {field("batch_number", "Batch number")}
          {field("expiry_date", "Expiry date")}
          {field("quantity", "Batch quantity", { keyboardType: "numeric" })}
          <Text style={styles.helperText}>
            Record batches already included in your stock. Tracking does not add or remove stock.
          </Text>
        </>
      );
    }
    return null;
  };

  return renderForm();
}
