import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import Svg, { Line, Polyline, Text as SvgText } from "react-native-svg";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  BarChart3,
  Boxes,
  CalendarClock,
  Check,
  ChevronRight,
  Download,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Trash2,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useConnection } from "../ctx/connection-context";
import { useSession } from "../ctx/session-context";
import {
  ChoiceRow,
  ErrorNotice,
  Field,
  FilterChips,
  LoadingInline,
  PrimaryAction,
  SalesEmptyState,
  SalesPage,
  SalesSheet,
  SearchField,
  SectionTitle,
  SummaryStrip,
} from "./sales-workspace";
import { Card } from "./ui";
import {
  enqueueInventoryOperations,
  readInventoryCache,
  readInventoryOperations,
  type InventoryCacheChange,
  type InventoryOperation,
  type LocalMediaUpload,
} from "../lib/offline-db";
import {
  asNumber,
  asText,
  expiryStatus,
  formatMoney,
  generateProductSku,
  linkedPurchasePayments,
  retailPriceOf,
  stockStatus,
  type ProductRow,
} from "../lib/inventory-model";
import { shareInventoryCsv, shareInventoryExcel, printInventoryPdf } from "../lib/inventory-export";
import { theme } from "../constants/theme";
import { InventoryBadge, MiniButton, SelectChips } from "./inventory/inventory-ui";
import { styles } from "./inventory/inventory-styles";
import { InventoryOverview } from "./inventory/inventory-overview";
import { InventoryFormContent } from "./inventory/inventory-form";
import { InventoryRecordCard } from "./inventory/inventory-record-card";
import { InventoryWorkspaceSheets } from "./inventory/inventory-workspace-sheets";
import { currentDate, rowId } from "./inventory/utils";
import { useInventoryWorkspace } from "./inventory/use-inventory-workspace";
import type { InventoryRow as Row, InventorySection } from "./inventory/types";

export type { InventorySection } from "./inventory/types";

export function InventoryWorkspace({ section }: { section: InventorySection }) {
  const {
    width,
    loading,
    loadError,
    queue,
    search,
    setSearch,
    filter,
    setFilter,
    formOpen,
    setFormOpen,
    detail,
    setDetail,
    editing,
    values,
    lines,
    lineSearch,
    setLineSearch,
    photo,
    setPhoto,
    photoError,
    quickType,
    setQuickType,
    quickValues,
    setQuickValues,
    exportOpen,
    setExportOpen,
    overviewDays,
    setOverviewDays,
    batchPage,
    setBatchPage,
    signedImages,
    products,
    categories,
    suppliers,
    warehouses,
    purchases,
    purchaseItems,
    movements,
    accounts,
    stockValue,
    totalStock,
    currentTitle,
    productCountForCategory,
    purchasesForSupplier,
    purchaseItemsFor,
    purchasePaid,
    isPurchaseReturned,
    visibleRows,
    filterOptions,
    summaryItems,
    load,
    syncNow,
    updateValue,
    openForm,
    openQuickForm,
    saveQuickRecord,
    selectPhoto,
    addPurchaseLine,
    updatePurchaseLine,
    setLines,
    purchaseTotal,
    submitForm,
    completePurchase,
    returnPurchase,
    completeTransfer,
    deleteRecord,
    detailRows,
    doExport,
  } = useInventoryWorkspace(section);

  const quickFormTitle =
    quickType === "category"
      ? "New category"
      : quickType === "supplier"
        ? "New supplier"
        : "Record payment";
  const quickFormDescription =
    quickType === "category"
      ? "Add the category now and continue with this product."
      : quickType === "supplier"
        ? "Add the supplier now and continue with this purchase."
        : `Outstanding balance: ${formatMoney(Math.max(0, asNumber(detail?.total) - purchasePaid(rowId(detail ?? {}))))}`;

  const setQuickValue = (name: string, value: string) =>
    setQuickValues((current) => ({ ...current, [name]: value }));

  const paymentMethods = [
    "Cash",
    "Mobile money",
    "Bank transfer",
    "Cheque",
    "Card",
    "Credit / on account",
  ];

  const renderQuickForm = () => {
    if (quickType === "category") {
      return (
        <>
          <Field
            label="Category name"
            value={quickValues.name ?? ""}
            onChangeText={(value) => setQuickValue("name", value)}
          />
          <Field
            label="Description"
            value={quickValues.description ?? ""}
            onChangeText={(value) => setQuickValue("description", value)}
          />
        </>
      );
    }
    if (quickType === "supplier") {
      return (
        <>
          <Field
            label="Supplier name"
            value={quickValues.name ?? ""}
            onChangeText={(value) => setQuickValue("name", value)}
          />
          <Field
            label="Phone"
            value={quickValues.phone ?? ""}
            onChangeText={(value) => setQuickValue("phone", value)}
          />
          <SelectChips
            label="Status"
            options={["Active", "Inactive"].map((value) => ({ label: value, value }))}
            value={quickValues.status ?? "Active"}
            onChange={(value) => setQuickValue("status", value)}
          />
          <Field
            label="Address"
            value={quickValues.address ?? ""}
            onChangeText={(value) => setQuickValue("address", value)}
          />
        </>
      );
    }
    if (quickType === "payment") {
      const due = Math.max(0, asNumber(detail?.total) - purchasePaid(rowId(detail ?? {})));
      return (
        <>
          <Field
            label="Amount"
            value={quickValues.amount ?? String(Math.round(due))}
            onChangeText={(value) => setQuickValue("amount", value)}
            keyboardType="decimal-pad"
          />
          <Field
            label="Date"
            value={quickValues.payment_date ?? currentDate()}
            onChangeText={(value) => setQuickValue("payment_date", value)}
          />
          <SelectChips
            label="Payment method"
            options={paymentMethods.map((value) => ({ label: value, value }))}
            value={quickValues.payment_method ?? "Cash"}
            onChange={(value) => setQuickValue("payment_method", value)}
          />
          <SelectChips
            label="Cash / bank account"
            options={[
              { label: "No account", value: "" },
              ...accounts.map((account) => ({
                label: account.account_number
                  ? `${account.account_number} · ${account.name}`
                  : asText(account.name),
                value: rowId(account),
              })),
            ]}
            value={quickValues.account_id ?? ""}
            onChange={(value) => setQuickValue("account_id", value)}
          />
          <Field
            label="Reference"
            value={quickValues.reference ?? ""}
            onChangeText={(value) => setQuickValue("reference", value)}
          />
          <Field
            label="Notes"
            value={quickValues.notes ?? ""}
            onChangeText={(value) => setQuickValue("notes", value)}
            multiline
          />
        </>
      );
    }
    return null;
  };

  const sectionEmpty: Record<InventorySection, { title: string; description: string }> = {
    products: {
      title: "No products yet",
      description:
        "A product is what you buy and sell. Adding one does not create stock — stock comes from purchases.",
    },
    categories: {
      title: "No categories yet",
      description: "Create categories to organise your products.",
    },
    suppliers: {
      title: "No suppliers yet",
      description: "Suppliers are who you buy from. Link them on purchases to build history.",
    },
    warehouses: {
      title: "No warehouses yet",
      description: "Add storage locations to organise stock and transfers.",
    },
    purchases: {
      title: "No purchases recorded",
      description:
        "Record what you bought, from whom and at what cost — then receive it into stock.",
    },
    stock: { title: "No stock records", description: "Add products first to manage stock levels." },
    transfers: {
      title: "No transfers yet",
      description: "Create a transfer to move stock between warehouses.",
    },
    movements: {
      title: "No stock movements",
      description: "Movements appear automatically as you record stock, purchases and transfers.",
    },
    expiring: {
      title: "No dated stock batches",
      description: "Add a batch to track its expiry date.",
    },
    overview: {
      title: "No stock data",
      description: "Sync your inventory workspace to see stock performance.",
    },
  };

  const title = section === "overview" ? "Stock Overview" : currentTitle.title;
  const Icon = currentTitle.icon;
  const headerAction =
    section === "overview" ? (
      <View style={styles.headerActions}>
        <Pressable
          accessibilityLabel="Refresh inventory"
          onPress={() => void syncNow().then(load)}
          style={styles.iconButton}
        >
          <RefreshCw size={17} color={theme.accent} />
        </Pressable>
        <Pressable
          accessibilityLabel="Export stock overview"
          onPress={() => setExportOpen(true)}
          style={styles.iconButton}
        >
          <Download size={17} color={theme.accent} />
        </Pressable>
      </View>
    ) : section === "movements" || section === "stock" ? (
      <Pressable
        accessibilityLabel={`Export ${section}`}
        onPress={() => setExportOpen(true)}
        style={styles.iconButton}
      >
        <Download size={17} color={theme.accent} />
      </Pressable>
    ) : (
      <View style={styles.headerActions}>
        {section === "products" ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/(tabs)/scan", params: { for: "inventory" } })}
            style={styles.iconButton}
          >
            <ScanLine size={17} color={theme.accent} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel="Export inventory"
          onPress={() => setExportOpen(true)}
          style={styles.iconButton}
        >
          <Download size={17} color={theme.accent} />
        </Pressable>
        <PrimaryAction
          label={
            section === "products"
              ? "New product"
              : section === "categories"
                ? "New category"
                : section === "suppliers"
                  ? "New supplier"
                  : section === "warehouses"
                    ? "New warehouse"
                    : section === "purchases"
                      ? "New purchase"
                      : section === "transfers"
                        ? "New transfer"
                        : "Add batch"
          }
          onPress={() => openForm()}
        />
      </View>
    );

  return (
    <>
      <SalesPage title={title} subtitle={currentTitle.subtitle} icon={Icon} action={headerAction}>
        {queue.pending || queue.failed ? (
          <View style={styles.queueNotice}>
            <Text style={styles.queueText}>
              {queue.failed
                ? `${queue.failed} Inventory change${queue.failed === 1 ? "" : "s"} need attention`
                : `${queue.pending} Inventory change${queue.pending === 1 ? "" : "s"} queued`}
            </Text>
            {queue.failed ? (
              <Text style={styles.queueError}>{queue.failed} failed · retry with Sync</Text>
            ) : null}
          </View>
        ) : null}
        {loadError ? <ErrorNotice>{loadError}</ErrorNotice> : null}
        {loading && !products.length && !categories.length && !purchases.length ? (
          <Card>
            <LoadingInline label="Loading saved inventory..." />
          </Card>
        ) : null}
        {!loading && loadError ? (
          <PrimaryAction label="Retry loading inventory" onPress={() => void load()} secondary />
        ) : null}
        {section !== "overview" && summaryItems.length ? (
          <SummaryStrip items={summaryItems} />
        ) : null}
        {section === "purchases" ? (
          <View style={styles.purchaseNotice}>
            <Text style={styles.noticeIcon}>◉</Text>
            <Text style={styles.purchaseNoticeText}>
              This page is for inventory purchases: supplier → products → quantity → unit cost →
              stock. Electricity, internet, rent and other running costs are not stock.
            </Text>
          </View>
        ) : null}
        {section === "overview" ? (
          <InventoryOverview
            products={products}
            movements={movements}
            totalStock={totalStock}
            stockValue={stockValue}
            width={width}
            overviewDays={overviewDays}
            setOverviewDays={setOverviewDays}
            setDetail={setDetail}
          />
        ) : (
          <>
            {section === "expiring" ? (
              <>
                <Card style={styles.illustration}>
                  <CalendarClock size={25} color={theme.accent} />
                  <Text style={styles.recordTitle}>Keep an eye on every expiry date</Text>
                  <Text style={styles.recordSubtitle}>
                    Organise dated batches and review upcoming expiry warnings alongside your stock
                    records.
                  </Text>
                </Card>
                <Text style={styles.helperText}>
                  Record batches already included in your stock. Remove expired goods through Stock
                  → Stock Out, with reason Expired. Dates within the warning period include today.
                </Text>
              </>
            ) : null}
            <SearchField
              value={search}
              onChangeText={setSearch}
              placeholder={
                section === "products"
                  ? "Search products"
                  : section === "stock"
                    ? "Search stock"
                    : "Search records"
              }
            />
            {filterOptions.length ? (
              <FilterChips
                label={
                  section === "movements"
                    ? "Type"
                    : section === "purchases"
                      ? "Stock status"
                      : "Status"
                }
                value={filter}
                options={filterOptions}
                onChange={(value) => {
                  setFilter(value);
                  setBatchPage(1);
                }}
              />
            ) : null}
            {loading && !visibleRows.length ? (
              <Card>
                <LoadingInline label="Loading inventory..." />
              </Card>
            ) : null}
            {!loading && visibleRows.length
              ? section === "expiring"
                ? visibleRows
                    .slice((batchPage - 1) * 20, batchPage * 20)
                    .map((row) => (
                      <InventoryRecordCard
                        key={rowId(row)}
                        section={section}
                        row={row}
                        products={products}
                        signedImages={signedImages}
                        productCountForCategory={productCountForCategory}
                        purchasesForSupplier={purchasesForSupplier}
                        purchaseItemsFor={purchaseItemsFor}
                        purchasePaid={purchasePaid}
                        isPurchaseReturned={isPurchaseReturned}
                        setDetail={setDetail}
                        openForm={openForm}
                        completePurchase={completePurchase}
                        returnPurchase={returnPurchase}
                        completeTransfer={completeTransfer}
                        deleteRecord={deleteRecord}
                      />
                    ))
                : visibleRows.map((row) => (
                    <InventoryRecordCard
                      key={rowId(row)}
                      section={section}
                      row={row}
                      products={products}
                      signedImages={signedImages}
                      productCountForCategory={productCountForCategory}
                      purchasesForSupplier={purchasesForSupplier}
                      purchaseItemsFor={purchaseItemsFor}
                      purchasePaid={purchasePaid}
                      isPurchaseReturned={isPurchaseReturned}
                      setDetail={setDetail}
                      openForm={openForm}
                      completePurchase={completePurchase}
                      returnPurchase={returnPurchase}
                      completeTransfer={completeTransfer}
                      deleteRecord={deleteRecord}
                    />
                  ))
              : null}
            {!loading && !visibleRows.length ? (
              <SalesEmptyState
                title={
                  search || filter !== "all" ? "No matching records" : sectionEmpty[section].title
                }
                description={
                  search || filter !== "all"
                    ? "Adjust your search or filter to see more results."
                    : sectionEmpty[section].description
                }
                action={
                  !search && filter === "all" && section !== "movements" ? (
                    <PrimaryAction
                      label={
                        section === "expiring"
                          ? "Add batch"
                          : `New ${section === "products" ? "product" : section === "purchases" ? "purchase" : section === "transfers" ? "transfer" : section === "stock" ? "movement" : section.slice(0, -1)}`
                      }
                      onPress={() => openForm()}
                    />
                  ) : undefined
                }
              />
            ) : null}
            {section === "expiring" && visibleRows.length ? (
              <View style={styles.pagination}>
                <Pressable
                  disabled={batchPage <= 1}
                  onPress={() => setBatchPage((page) => Math.max(1, page - 1))}
                  style={[styles.paginationButton, batchPage <= 1 && styles.disabled]}
                >
                  <Text style={styles.paginationText}>Previous</Text>
                </Pressable>
                <Text style={styles.pageCount}>
                  Page {batchPage} · {visibleRows.length} batches
                </Text>
                <Pressable
                  disabled={batchPage * 20 >= visibleRows.length}
                  onPress={() => setBatchPage((page) => page + 1)}
                  style={[
                    styles.paginationButton,
                    batchPage * 20 >= visibleRows.length && styles.disabled,
                  ]}
                >
                  <Text style={styles.paginationText}>Next</Text>
                </Pressable>
              </View>
            ) : null}
            {visibleRows.length ? (
              <Text style={styles.showingText}>
                Showing{" "}
                {section === "expiring"
                  ? Math.min(20, visibleRows.length - (batchPage - 1) * 20)
                  : visibleRows.length}{" "}
                of {visibleRows.length} records
              </Text>
            ) : null}
          </>
        )}
      </SalesPage>

      <InventoryWorkspaceSheets
        section={section}
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        editing={editing}
        products={products}
        values={values}
        photo={photo}
        photoError={photoError}
        signedImages={signedImages}
        categories={categories}
        suppliers={suppliers}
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
        submitForm={submitForm}
        quickType={quickType}
        quickFormTitle={quickFormTitle}
        quickFormDescription={quickFormDescription}
        setQuickType={setQuickType}
        saveQuickRecord={saveQuickRecord}
        quickForm={renderQuickForm()}
        detail={detail}
        setDetail={setDetail}
        detailRows={detailRows}
        openForm={openForm}
        completePurchase={completePurchase}
        returnPurchase={returnPurchase}
        isPurchaseReturned={isPurchaseReturned}
        purchasePaid={purchasePaid}
        setQuickValues={setQuickValues}
        completeTransfer={completeTransfer}
        deleteRecord={deleteRecord}
        exportOpen={exportOpen}
        setExportOpen={setExportOpen}
        currentTitle={currentTitle}
        visibleRows={visibleRows}
        doExport={doExport}
      />
    </>
  );
}
