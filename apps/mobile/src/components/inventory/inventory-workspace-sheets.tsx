import type { Dispatch, ReactNode, SetStateAction } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { ChevronRight, Download } from "lucide-react-native";
import { PrimaryAction, SalesSheet } from "../sales-workspace";
import { asNumber, asText, formatMoney, type ProductRow } from "../../lib/inventory-model";
import { theme } from "../../constants/theme";
import { InventoryFormContent } from "./inventory-form";
import { styles } from "./inventory-styles";
import type { InventoryRow, InventorySection, ProductPhoto, PurchaseLine } from "./types";

type Row = InventoryRow;
type QuickType = "category" | "supplier" | "payment" | null;
type QuickValues = Record<string, string>;
type ExportType = "csv" | "excel" | "pdf-print" | "pdf-share";
const rowId = (row: Row) => asText(row.id);

type Props = {
  section: InventorySection;
  formOpen: boolean;
  setFormOpen: (open: boolean) => void;
  editing: Row | null;
  products: ProductRow[];
  values: Record<string, string>;
  photo: ProductPhoto | null;
  photoError: string;
  signedImages: Record<string, string>;
  categories: Row[];
  suppliers: Row[];
  warehouses: Row[];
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
  submitForm: () => Promise<void>;
  quickType: QuickType;
  quickFormTitle: string;
  quickFormDescription: string;
  setQuickType: (type: QuickType) => void;
  saveQuickRecord: () => Promise<void>;
  quickForm: ReactNode;
  detail: Row | null;
  setDetail: (row: Row | null) => void;
  detailRows: (row: Row) => [string, string][];
  openForm: (row?: Row) => void;
  completePurchase: (row: Row) => Promise<void>;
  returnPurchase: (row: Row) => Promise<void>;
  isPurchaseReturned: (row: Row) => boolean;
  purchasePaid: (id: string) => number;
  setQuickValues: Dispatch<SetStateAction<QuickValues>>;
  completeTransfer: (row: Row) => Promise<void>;
  deleteRecord: (row: Row) => void;
  exportOpen: boolean;
  setExportOpen: (open: boolean) => void;
  currentTitle: { title: string; subtitle: string };
  visibleRows: Row[];
  doExport: (type: ExportType) => Promise<void>;
};

export function InventoryWorkspaceSheets({
  section,
  formOpen,
  setFormOpen,
  editing,
  products,
  values,
  photo,
  photoError,
  signedImages,
  categories,
  suppliers,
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
  submitForm,
  quickType,
  quickFormTitle,
  quickFormDescription,
  setQuickType,
  saveQuickRecord,
  quickForm,
  detail,
  setDetail,
  detailRows,
  openForm,
  completePurchase,
  returnPurchase,
  isPurchaseReturned,
  purchasePaid,
  setQuickValues,
  completeTransfer,
  deleteRecord,
  exportOpen,
  setExportOpen,
  currentTitle,
  visibleRows,
  doExport,
}: Props) {
  return (
    <>
      <SalesSheet
        open={formOpen}
        title={
          editing
            ? `Edit ${section === "purchases" ? asText(editing.purchase_no) : section.slice(0, -1)}`
            : section === "products"
              ? "New product"
              : section === "purchases"
                ? "New purchase"
                : section === "stock"
                  ? `Stock movement — ${asText(products.find((product) => product.id === values.product_id)?.name)}`
                  : section === "expiring"
                    ? "Add stock batch"
                    : `New ${section.slice(0, -1)}`
        }
        description={
          section === "products"
            ? "The master record of what you buy and sell. Suppliers and purchase costs are recorded on purchases, not here."
            : section === "purchases"
              ? "Header = supplier, date and status. Items = products bought. Total comes from the items."
              : section === "stock"
                ? `Current stock: ${asNumber(products.find((product) => product.id === values.product_id)?.stock_quantity)}. One source of truth: stock changes only through purchases, sales, returns and adjustments.`
                : section === "transfers"
                  ? "Move stock between storage locations."
                  : section === "expiring"
                    ? "Track expiry dates without changing stock quantities."
                    : undefined
        }
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <PrimaryAction label="Cancel" onPress={() => setFormOpen(false)} secondary />
            <PrimaryAction
              label={
                editing
                  ? "Update"
                  : section === "expiring"
                    ? "Save batch"
                    : section === "stock"
                      ? "Save movement"
                      : section === "purchases"
                        ? "Create purchase"
                        : "Create"
              }
              onPress={() => void submitForm()}
            />
          </>
        }
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formContent}>
          <InventoryFormContent
            section={section}
            photo={photo}
            photoError={photoError}
            editing={editing}
            signedImages={signedImages}
            values={values}
            categories={categories}
            suppliers={suppliers}
            products={products}
            warehouses={warehouses}
            lines={lines}
            lineSearch={lineSearch}
            setPhoto={setPhoto}
            setLineSearch={setLineSearch}
            updateValue={updateValue}
            openQuickForm={openQuickForm}
            selectPhoto={selectPhoto}
            addPurchaseLine={addPurchaseLine}
            setLines={setLines}
            updatePurchaseLine={updatePurchaseLine}
            purchaseTotal={purchaseTotal}
            currentDate={currentDate}
          />
        </ScrollView>
      </SalesSheet>

      <SalesSheet
        open={Boolean(quickType)}
        title={quickFormTitle}
        description={quickFormDescription}
        onClose={() => setQuickType(null)}
        footer={
          <>
            <PrimaryAction label="Cancel" onPress={() => setQuickType(null)} secondary />
            <PrimaryAction
              label={
                quickType === "payment"
                  ? "Record payment"
                  : quickType === "supplier"
                    ? "Add supplier"
                    : "Add category"
              }
              onPress={() => void saveQuickRecord()}
            />
          </>
        }
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formContent}>
          {quickForm}
        </ScrollView>
      </SalesSheet>

      <SalesSheet
        open={Boolean(detail)}
        title={
          detail
            ? asText(
                detail.name || detail.purchase_no || detail.product_name || detail.batch_number,
              )
            : ""
        }
        description={
          section === "products" || section === "stock"
            ? "Product details"
            : section === "categories"
              ? "Category details"
              : section === "suppliers"
                ? "Supplier details"
                : section === "warehouses"
                  ? "Warehouse details"
                  : section === "purchases"
                    ? "Purchase details"
                    : section === "transfers"
                      ? "Transfer details"
                      : section === "movements"
                        ? "Movement details"
                        : "Stock batch details"
        }
        onClose={() => setDetail(null)}
        footer={
          detail ? (
            <>
              {section === "products" ||
              section === "categories" ||
              section === "suppliers" ||
              section === "warehouses" ||
              section === "purchases" ||
              section === "transfers" ? (
                <PrimaryAction
                  label="Edit"
                  onPress={() => {
                    setDetail(null);
                    openForm(detail);
                  }}
                  secondary
                />
              ) : null}
              {section === "stock" ? (
                <PrimaryAction
                  label="New movement"
                  onPress={() => {
                    const row = detail;
                    setDetail(null);
                    openForm(row);
                  }}
                />
              ) : null}
              {section === "purchases" && detail.status !== "Received" ? (
                <PrimaryAction
                  label="Receive into stock"
                  onPress={() => {
                    const row = detail;
                    setDetail(null);
                    void completePurchase(row);
                  }}
                />
              ) : null}
              {section === "purchases" &&
              detail.status === "Received" &&
              !isPurchaseReturned(detail) ? (
                <PrimaryAction
                  label="Return to supplier"
                  onPress={() =>
                    Alert.alert(
                      "Return goods to supplier",
                      `Stock for ${asText(detail.purchase_no)} will be reduced. The original purchase stays on record.`,
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Return",
                          style: "destructive",
                          onPress: () => {
                            const row = detail;
                            setDetail(null);
                            void returnPurchase(row);
                          },
                        },
                      ],
                    )
                  }
                  secondary
                />
              ) : null}
              {section === "purchases" &&
              asNumber(detail.total) - purchasePaid(rowId(detail)) > 0 ? (
                <PrimaryAction
                  label="Pay supplier"
                  onPress={() => {
                    setQuickType("payment");
                    setQuickValues({
                      amount: String(
                        Math.round(
                          Math.max(0, asNumber(detail.total) - purchasePaid(rowId(detail))),
                        ),
                      ),
                      payment_date: currentDate(),
                      payment_method: "Cash",
                      account_id: "",
                      reference: "",
                      notes: "",
                    });
                  }}
                />
              ) : null}
              {section === "transfers" && detail.status === "Pending" ? (
                <PrimaryAction
                  label="Complete"
                  onPress={() => {
                    const row = detail;
                    setDetail(null);
                    void completeTransfer(row);
                  }}
                />
              ) : null}
              {section !== "movements" && section !== "expiring" && section !== "stock" ? (
                <PrimaryAction label="Delete" onPress={() => deleteRecord(detail)} secondary />
              ) : null}
            </>
          ) : null
        }
      >
        {detail ? (
          <ScrollView contentContainerStyle={styles.detailsContent}>
            {section === "products" && asText(detail.image_path) ? (
              <View style={styles.detailImage}>
                <Image
                  source={{
                    uri: asText(detail.image_path).startsWith("data:")
                      ? asText(detail.image_path)
                      : signedImages[asText(detail.image_path)],
                  }}
                  resizeMode="contain"
                  style={styles.detailPhoto}
                />
              </View>
            ) : null}
            {detailRows(detail).map(([label, value], index) => (
              <View key={label} style={[styles.detailRow, index % 2 === 0 && styles.detailRowAlt]}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text selectable style={styles.detailValue}>
                  {value}
                </Text>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </SalesSheet>

      <SalesSheet
        open={exportOpen}
        title="Export records"
        description={`${currentTitle.title} · ${visibleRows.length} records`}
        onClose={() => setExportOpen(false)}
      >
        <View style={styles.exportOptions}>
          <Pressable onPress={() => void doExport("csv")} style={styles.exportOption}>
            <Download size={17} color={theme.accent} />
            <View style={styles.exportOptionText}>
              <Text style={styles.exportTitle}>CSV</Text>
              <Text style={styles.exportDescription}>Share a spreadsheet-compatible CSV file.</Text>
            </View>
            <ChevronRight size={17} color={theme.muted} />
          </Pressable>
          <Pressable onPress={() => void doExport("excel")} style={styles.exportOption}>
            <Download size={17} color={theme.accent} />
            <View style={styles.exportOptionText}>
              <Text style={styles.exportTitle}>Excel</Text>
              <Text style={styles.exportDescription}>Share an Excel-compatible workbook.</Text>
            </View>
            <ChevronRight size={17} color={theme.muted} />
          </Pressable>
          <Pressable onPress={() => void doExport("pdf-share")} style={styles.exportOption}>
            <Download size={17} color={theme.accent} />
            <View style={styles.exportOptionText}>
              <Text style={styles.exportTitle}>PDF</Text>
              <Text style={styles.exportDescription}>
                Create a PDF and share it with another app.
              </Text>
            </View>
            <ChevronRight size={17} color={theme.muted} />
          </Pressable>
          <Pressable onPress={() => void doExport("pdf-print")} style={styles.exportOption}>
            <Download size={17} color={theme.accent} />
            <View style={styles.exportOptionText}>
              <Text style={styles.exportTitle}>Print PDF</Text>
              <Text style={styles.exportDescription}>Open the Android print dialog.</Text>
            </View>
            <ChevronRight size={17} color={theme.muted} />
          </Pressable>
        </View>
      </SalesSheet>
    </>
  );
}
