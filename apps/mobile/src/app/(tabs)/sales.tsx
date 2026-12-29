import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import { useSQLiteContext } from "expo-sqlite";
import {
  Calculator,
  BarChart3,
  FileText,
  History,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  UserPlus,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSession } from "../../ctx/session-context";
import { useConnection } from "../../ctx/connection-context";
import {
  addSaleDraft,
  enqueueSalesOperation,
  readCachedRecords,
  readSaleDrafts,
  readSalesCache,
  type CachedCustomer,
  type CachedProduct,
  type LocalSaleDraft,
  type QueuedDraft,
} from "../../lib/offline-db";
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
import { ChoiceRow, Field, PrimaryAction, SalesSheet } from "../../components/sales-workspace";
import { documentNumber, today } from "../../lib/sales-model";

type PriceGroup = CachedCustomer["customerType"];
const GROUPS: PriceGroup[] = ["retail", "wholesale", "vip", "corporate"];
const PAYMENT_METHODS = ["cash", "mobile money", "bank", "card", "credit"];

function priceForGroup(product: CachedProduct, group: PriceGroup) {
  const retailPrice = product.retailPrice || product.sellingPrice;
  const groupPrice =
    group === "wholesale"
      ? product.wholesalePrice
      : group === "vip"
        ? product.vipPrice
        : group === "corporate"
          ? product.corporatePrice
          : retailPrice;
  return groupPrice > 0 ? groupPrice : retailPrice;
}

function money(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value);
}

function makeInvoiceNumber(id: string) {
  return `INV-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

export default function SalesScreen() {
  const db = useSQLiteContext();
  const { barcode } = useLocalSearchParams<{ barcode?: string }>();
  const { session } = useSession();
  const { isOnline, syncing, syncNow } = useConnection();
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [customers, setCustomers] = useState<CachedCustomer[]>([]);
  const [drafts, setDrafts] = useState<QueuedDraft[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerId, setCustomerId] = useState("");
  const [priceGroup, setPriceGroup] = useState<PriceGroup>("retail");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [discountInput, setDiscountInput] = useState("");
  const [paymentInput, setPaymentInput] = useState("");
  const [saleDate, setSaleDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState("");
  const [customerPhoneInput, setCustomerPhoneInput] = useState("");
  const [newCustomerGroup, setNewCustomerGroup] = useState<PriceGroup>("retail");
  const [activeShiftId, setActiveShiftId] = useState("");
  const [expandedReceiptId, setExpandedReceiptId] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [productRows, customerRows, draftRows, shiftRows] = await Promise.all([
        readCachedRecords<CachedProduct>(db, session.user.id, "products"),
        readCachedRecords<CachedCustomer>(db, session.user.id, "customers"),
        readSaleDrafts(db, session.user.id),
        readSalesCache<Record<string, unknown>>(db, session.user.id, "cash_register_shifts"),
      ]);
      setProducts(productRows);
      setCustomers(customerRows);
      setDrafts(draftRows);
      setActiveShiftId(
        String(
          shiftRows
            .filter((row) => row.status === "open")
            .sort((left, right) =>
              String(right.opened_at ?? "").localeCompare(String(left.opened_at ?? "")),
            )[0]?.id ?? "",
        ),
      );
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load saved sales data.");
    } finally {
      setLoading(false);
    }
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing) void load();
    }, [load, syncing]),
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products
      .filter(
        (product) =>
          !term ||
          `${product.name} ${product.sku} ${product.barcode} ${product.category}`
            .toLowerCase()
            .includes(term),
      )
      .slice(0, 30);
  }, [products, search]);

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, quantity]) => {
          const product = products.find((row) => row.id === productId);
          if (!product) return null;
          const unitPrice = priceForGroup(product, priceGroup);
          const lineTotal = unitPrice * quantity;
          return {
            product,
            quantity,
            unitPrice,
            lineTotal,
            taxAmount: lineTotal * (product.taxRate / 100),
          };
        })
        .filter((line): line is NonNullable<typeof line> => line !== null),
    [cart, priceGroup, products],
  );
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const taxAmount = lines.reduce((sum, line) => sum + line.taxAmount, 0);
  const grossTotal = subtotal + taxAmount;
  const parsedDiscount = discountInput.trim() ? Number(discountInput) : 0;
  const discountAmount = Number.isFinite(parsedDiscount) ? parsedDiscount : 0;
  const total = grossTotal - discountAmount;
  const parsedPayment = paymentInput.trim() ? Number(paymentInput) : total;
  const amountPaid = Number.isFinite(parsedPayment) ? parsedPayment : 0;
  const pendingReserved = useMemo(() => {
    const quantities = new Map<string, number>();
    for (const queued of drafts) {
      if (queued.status === "synced" || !queued.draft.isCompleted) continue;
      for (const item of queued.draft.items) {
        if (!item.productId) continue;
        quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      }
    }
    return quantities;
  }, [drafts]);
  const availableQuantity = useCallback(
    (product: CachedProduct) =>
      Math.max(0, product.stockQuantity - (pendingReserved.get(product.id) ?? 0)),
    [pendingReserved],
  );
  const selectedCustomer = customers.find((row) => row.id === customerId);

  const changeCustomer = (customer: CachedCustomer | null) => {
    setCustomerId(customer?.id ?? "");
    if (customer) setPriceGroup(customer.customerType);
  };

  const changeQuantity = (productId: string, offset: number) => {
    setCart((current) => {
      const next = (current[productId] ?? 0) + offset;
      if (next <= 0) {
        const { [productId]: _removed, ...remaining } = current;
        return remaining;
      }
      const product = products.find((row) => row.id === productId);
      if (product && next > availableQuantity(product)) return current;
      return { ...current, [productId]: next };
    });
  };

  useEffect(() => {
    if (typeof barcode !== "string" || products.length === 0) return;
    const product = products.find((row) => row.barcode === barcode || row.sku === barcode);
    if (product) {
      setCart((current) => {
        const next = (current[product.id] ?? 0) + 1;
        return next <= availableQuantity(product) ? { ...current, [product.id]: next } : current;
      });
      setSearch("");
      setError("");
    } else {
      setSearch(barcode);
      setError(`No saved product matches scanned code ${barcode}.`);
    }
    router.setParams({ barcode: undefined });
  }, [availableQuantity, barcode, products]);

  const saveCustomer = async () => {
    if (!session) return;
    const name = customerNameInput.trim();
    if (!name) {
      setError("Enter a customer name.");
      return;
    }
    const id = Crypto.randomUUID();
    const cachedCustomer: CachedCustomer = {
      id,
      name,
      phone: customerPhoneInput.trim(),
      customerType: newCustomerGroup,
    };
    setSaving(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        {
          kind: "customer.create",
          record: {
            id,
            name,
            phone: customerPhoneInput.trim() || null,
            address: null,
            customer_type: newCustomerGroup,
          },
        },
        [{ catalogTable: "customers", record: cachedCustomer }],
      );
      setCustomers((rows) => [cachedCustomer, ...rows]);
      setCustomerId(id);
      setPriceGroup(newCustomerGroup);
      setCustomerNameInput("");
      setCustomerPhoneInput("");
      setCustomerFormOpen(false);
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the customer.");
    } finally {
      setSaving(false);
    }
  };

  const saveQuotation = async () => {
    if (!session) return;
    if (!lines.length) {
      setError("Add at least one product to the quotation.");
      return;
    }
    if (!Number.isFinite(parsedDiscount) || discountAmount < 0 || discountAmount > grossTotal) {
      setError("Check the discount amount before creating the quotation.");
      return;
    }
    const id = Crypto.randomUUID();
    const quoteNo = documentNumber("QTN");
    const record = {
      id,
      quote_no: quoteNo,
      customer_id: selectedCustomer?.id ?? null,
      customer_name: selectedCustomer?.name ?? "Walk-in customer",
      quote_date: saleDate,
      valid_until: null,
      subtotal,
      tax_amount: taxAmount,
      discount_amount: discountAmount,
      total,
      notes: notes.trim() || null,
      status: "Draft",
    };
    const items = lines.map((line) => ({
      id: Crypto.randomUUID(),
      product_id: line.product.id,
      product_name: line.product.name,
      quantity: line.quantity,
      unit_price: line.unitPrice,
      tax_amount: line.taxAmount,
      line_total: line.lineTotal,
    }));
    setSaving(true);
    setError("");
    try {
      await enqueueSalesOperation(
        db,
        session.user.id,
        Crypto.randomUUID(),
        { kind: "quotation.upsert", record, items },
        [
          { table: "quotations", record },
          ...items.map((item) => ({
            table: "quotation_items" as const,
            record: { ...item, quotation_id: id },
          })),
        ],
      );
      setCart({});
      setDiscountInput("");
      setPaymentInput("");
      setNotes("");
      if (isOnline) await syncNow();
      router.push("/(tabs)/sales-documents");
      router.setParams({ section: "quotations" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the quotation.");
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = async (complete = false) => {
    if (!session) return;
    if (!lines.length) {
      setError("Add at least one product to the sale.");
      return;
    }
    if (
      !Number.isFinite(parsedDiscount) ||
      discountAmount < 0 ||
      discountAmount > grossTotal ||
      (complete && (!Number.isFinite(parsedPayment) || amountPaid < 0 || amountPaid > total))
    ) {
      setError("Check the discount and payment amounts before completing this sale.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const id = Crypto.randomUUID();
      const draft: LocalSaleDraft = {
        id,
        invoiceNumber: makeInvoiceNumber(id),
        isCompleted: complete,
        customerId: selectedCustomer?.id ?? "",
        customerName: selectedCustomer?.name ?? "Walk-in customer",
        saleDate,
        notes: notes.trim(),
        priceGroup,
        subtotal,
        taxAmount,
        discountAmount,
        total,
        amountPaid: complete ? amountPaid : 0,
        paymentMethod,
        shiftId: activeShiftId || undefined,
        items: lines.map((line) => ({
          id: Crypto.randomUUID(),
          productId: line.product.id,
          productName: line.product.name,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
        })),
      };
      await addSaleDraft(db, session.user.id, draft);
      setCart({});
      setDiscountInput("");
      setPaymentInput("");
      setNotes("");
      if (isOnline) await syncNow();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this draft.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && products.length === 0)
    return (
      <Screen>
        <LoadingState label="Loading products and customers..." />
      </Screen>
    );

  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Title>New sale</Title>
          <Subtitle>Drafts are saved locally first and sync when online.</Subtitle>
        </View>
        <ShoppingCart size={22} color={theme.accent} />
      </View>

      <View style={styles.workspace}>
        <Text style={styles.section}>SALES WORKSPACE</Text>
        <View style={styles.workspaceGrid}>
          <WorkspaceLink label="Invoices" icon={Receipt} route="/(tabs)/sales-invoices" />
          <WorkspaceLink label="Quotes & orders" icon={FileText} route="/(tabs)/sales-documents" />
          <WorkspaceLink label="Returns" icon={RotateCcw} route="/(tabs)/sales-returns" />
          <WorkspaceLink label="Payments" icon={Receipt} route="/(tabs)/sales-payments" />
          <WorkspaceLink label="Cash register" icon={Calculator} route="/(tabs)/sales-register" />
          <WorkspaceLink label="Draft orders" icon={FileText} route="/(tabs)/sales-drafts" />
          <WorkspaceLink label="History" icon={History} route="/(tabs)/sales-history" />
          <WorkspaceLink label="Reports" icon={BarChart3} route="/(tabs)/sales-reports" />
        </View>
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Card>
        <View style={styles.customerHeading}>
          <Text style={styles.section}>CUSTOMER</Text>
          <Pressable
            onPress={() => setCustomerFormOpen(true)}
            style={styles.newCustomer}
            accessibilityRole="button"
          >
            <UserPlus size={13} color={theme.accent} />
            <Text style={styles.workspaceLabel}>New customer</Text>
          </Pressable>
        </View>
        <View style={styles.choiceRow}>
          <Choice label="Walk-in" selected={!customerId} onPress={() => changeCustomer(null)} />
          {customers.map((customer) => (
            <Choice
              key={customer.id}
              label={customer.name}
              selected={customer.id === customerId}
              onPress={() => changeCustomer(customer)}
            />
          ))}
        </View>
        <Field label="Sale date" value={saleDate} onChangeText={setSaleDate} />
        <Text style={styles.section}>PRICE GROUP · {priceGroup.toUpperCase()}</Text>
        <View style={styles.choiceRow}>
          {GROUPS.map((group) => (
            <Choice
              key={group}
              label={group}
              selected={group === priceGroup}
              onPress={() => setPriceGroup(group)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.section}>PRODUCTS</Text>
        <View style={styles.search}>
          <Search size={16} color={theme.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search saved products"
            placeholderTextColor="rgba(255,255,255,0.38)"
            style={styles.searchInput}
          />
        </View>
        {filteredProducts.length === 0 ? (
          <Text style={ui.muted}>
            {products.length
              ? "No products match your search."
              : "No products are saved yet. Connect to the internet and sync first."}
          </Text>
        ) : null}
        {filteredProducts.map((product) => (
          <View key={product.id} style={styles.productRow}>
            <View style={styles.productInfo}>
              <Text numberOfLines={1} style={styles.productName}>
                {product.name}
              </Text>
              <Text style={styles.productMeta}>
                {money(priceForGroup(product, priceGroup))} · available {availableQuantity(product)}
              </Text>
            </View>
            <Pressable
              disabled={availableQuantity(product) <= (cart[product.id] ?? 0)}
              onPress={() => changeQuantity(product.id, 1)}
              accessibilityLabel={`Add ${product.name}`}
              style={[
                styles.addButton,
                availableQuantity(product) <= (cart[product.id] ?? 0) && styles.disabledButton,
              ]}
            >
              <Plus size={18} color={theme.background} />
            </Pressable>
          </View>
        ))}
      </Card>

      <Card>
        <Text style={styles.section}>SALE ITEMS</Text>
        {lines.length === 0 ? <Text style={ui.muted}>No items added yet.</Text> : null}
        {lines.map((line) => (
          <View key={line.product.id} style={styles.cartRow}>
            <View style={styles.productInfo}>
              <Text numberOfLines={1} style={styles.productName}>
                {line.product.name}
              </Text>
              <Text style={styles.productMeta}>
                {line.quantity} × {money(line.unitPrice)}
              </Text>
            </View>
            <View style={styles.quantityControls}>
              <Pressable
                onPress={() => changeQuantity(line.product.id, -1)}
                accessibilityLabel="Decrease quantity"
                style={styles.quantityButton}
              >
                <Minus size={14} color={theme.text} />
              </Pressable>
              <Text style={styles.quantity}>{line.quantity}</Text>
              <Pressable
                disabled={(cart[line.product.id] ?? 0) >= availableQuantity(line.product)}
                onPress={() => changeQuantity(line.product.id, 1)}
                accessibilityLabel="Increase quantity"
                style={[
                  styles.quantityButton,
                  (cart[line.product.id] ?? 0) >= availableQuantity(line.product) &&
                    styles.disabledButton,
                ]}
              >
                <Plus size={14} color={theme.text} />
              </Pressable>
            </View>
            <Text style={styles.lineTotal}>{money(line.lineTotal)}</Text>
          </View>
        ))}
        <View style={styles.totalLine}>
          <Text style={ui.muted}>Subtotal</Text>
          <Text style={styles.totalValue}>{money(subtotal)}</Text>
        </View>
        <View style={styles.totalLine}>
          <Text style={ui.muted}>Tax</Text>
          <Text style={styles.totalValue}>{money(taxAmount)}</Text>
        </View>
        <Text style={styles.section}>DISCOUNT</Text>
        <TextInput
          value={discountInput}
          onChangeText={setDiscountInput}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor="rgba(255,255,255,0.38)"
          style={styles.amountInput}
        />
        <View style={[styles.totalLine, styles.grandTotal]}>
          <Text style={styles.grandLabel}>Total after discount</Text>
          <Text style={styles.grandValue}>{money(total)}</Text>
        </View>
        <Text style={styles.section}>PAYMENT METHOD</Text>
        <View style={styles.choiceRow}>
          {PAYMENT_METHODS.map((method) => (
            <Choice
              key={method}
              label={method}
              selected={paymentMethod === method}
              onPress={() => setPaymentMethod(method)}
            />
          ))}
        </View>
        <Text style={styles.section}>AMOUNT PAID · DEFAULTS TO FULL PAYMENT</Text>
        <TextInput
          value={paymentInput}
          onChangeText={setPaymentInput}
          keyboardType="decimal-pad"
          placeholder={money(total)}
          placeholderTextColor="rgba(255,255,255,0.38)"
          style={styles.amountInput}
        />
        <Text style={ui.muted}>
          Completed sales and stock movements sync as one transaction. Offline sales stay queued
          until confirmed by the server.
        </Text>
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
        <ActionButton disabled={saving || lines.length === 0} onPress={() => void saveDraft()}>
          <ButtonText>
            {saving ? "Saving..." : isOnline ? "Save draft" : "Save draft offline"}
          </ButtonText>
        </ActionButton>
        <ActionButton
          disabled={saving || lines.length === 0 || total < 0}
          onPress={() => void saveDraft(true)}
        >
          <ButtonText>
            {saving ? "Saving..." : isOnline ? "Complete sale" : "Record sale offline"}
          </ButtonText>
        </ActionButton>
        <ActionButton
          variant="secondary"
          disabled={saving || lines.length === 0}
          onPress={() => void saveQuotation()}
        >
          <ButtonText>Save as quotation</ButtonText>
        </ActionButton>
      </Card>

      <View style={styles.draftsHeading}>
        <Title style={styles.draftsTitle}>Recent sales</Title>
        <Text style={ui.muted}>{drafts.length}</Text>
      </View>
      {drafts.slice(0, 8).map((row) => (
        <Pressable
          key={row.id}
          onPress={() => setExpandedReceiptId((current) => (current === row.id ? "" : row.id))}
          accessibilityRole="button"
          accessibilityLabel={`View receipt ${row.draft.invoiceNumber}`}
        >
          <Card style={styles.draftCard}>
            <View style={ui.row}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{row.draft.invoiceNumber}</Text>
                <Text style={styles.productMeta}>
                  {row.draft.customerName} · {money(row.draft.total)}
                </Text>
              </View>
              <Text style={[styles.status, row.status === "synced" ? styles.synced : null]}>
                {row.status === "synced"
                  ? row.draft.isCompleted
                    ? "Completed"
                    : "Synced draft"
                  : row.status === "failed"
                    ? "Retry needed"
                    : row.draft.isCompleted
                      ? "Sync pending"
                      : "Draft queued"}
              </Text>
            </View>
            {expandedReceiptId === row.id ? (
              <View style={styles.receiptDetails}>
                {row.draft.items.map((item) => (
                  <View key={item.id} style={styles.totalLine}>
                    <Text style={ui.muted}>
                      {item.quantity} × {item.productName}
                    </Text>
                    <Text style={styles.totalValue}>{money(item.lineTotal)}</Text>
                  </View>
                ))}
                <View style={styles.totalLine}>
                  <Text style={ui.muted}>Subtotal</Text>
                  <Text style={styles.totalValue}>{money(row.draft.subtotal)}</Text>
                </View>
                <View style={styles.totalLine}>
                  <Text style={ui.muted}>Tax</Text>
                  <Text style={styles.totalValue}>{money(row.draft.taxAmount)}</Text>
                </View>
                <View style={styles.totalLine}>
                  <Text style={ui.muted}>Discount</Text>
                  <Text style={styles.totalValue}>{money(row.draft.discountAmount ?? 0)}</Text>
                </View>
                <View style={styles.totalLine}>
                  <Text style={styles.grandLabel}>Total</Text>
                  <Text style={styles.grandValue}>{money(row.draft.total)}</Text>
                </View>
                <View style={styles.totalLine}>
                  <Text style={ui.muted}>Paid · {row.draft.paymentMethod ?? "cash"}</Text>
                  <Text style={styles.totalValue}>{money(row.draft.amountPaid ?? 0)}</Text>
                </View>
                <View style={styles.totalLine}>
                  <Text style={ui.muted}>Balance due</Text>
                  <Text style={styles.totalValue}>
                    {money(Math.max(0, row.draft.total - (row.draft.amountPaid ?? 0)))}
                  </Text>
                </View>
                <Text style={ui.muted}>
                  {row.status === "synced"
                    ? "Server confirmed"
                    : "Receipt is pending server confirmation"}
                </Text>
              </View>
            ) : null}
            {row.error ? <Text style={styles.error}>{row.error}</Text> : null}
          </Card>
        </Pressable>
      ))}
      <SalesSheet
        open={customerFormOpen}
        title="New customer"
        description="Create a customer offline and select them for this sale."
        onClose={() => setCustomerFormOpen(false)}
        footer={
          <>
            <PrimaryAction
              label={saving ? "Saving..." : "Add customer"}
              disabled={saving}
              onPress={() => void saveCustomer()}
            />
            <PrimaryAction label="Cancel" secondary onPress={() => setCustomerFormOpen(false)} />
          </>
        }
      >
        <Field
          label="Customer name"
          value={customerNameInput}
          onChangeText={setCustomerNameInput}
        />
        <Field
          label="Phone"
          value={customerPhoneInput}
          onChangeText={setCustomerPhoneInput}
          keyboardType="phone-pad"
        />
        <ChoiceRow
          label="Customer price group"
          options={GROUPS}
          value={newCustomerGroup}
          onChange={(value) => setNewCustomerGroup(value as PriceGroup)}
        />
      </SalesSheet>
    </Screen>
  );
}

function WorkspaceLink({
  label,
  icon: Icon,
  route,
}: {
  label: string;
  icon: typeof Receipt;
  route:
    | "/(tabs)/sales-invoices"
    | "/(tabs)/sales-documents"
    | "/(tabs)/sales-returns"
    | "/(tabs)/sales-payments"
    | "/(tabs)/sales-register"
    | "/(tabs)/sales-drafts"
    | "/(tabs)/sales-history"
    | "/(tabs)/sales-reports";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(route)}
      style={styles.workspaceLink}
    >
      <Icon size={15} color={theme.accent} />
      <Text numberOfLines={1} style={styles.workspaceLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}>
      <Text numberOfLines={1} style={[styles.choiceText, selected && styles.choiceTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  headingText: { flex: 1, gap: 5 },
  customerHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  newCustomer: {
    minHeight: 29,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(251,191,36,0.3)",
    backgroundColor: "rgba(251,191,36,0.08)",
  },
  workspace: {
    gap: 10,
    padding: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  workspaceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  workspaceLink: {
    minHeight: 35,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  workspaceLabel: { color: "rgba(255,255,255,0.76)", fontSize: 10, fontWeight: "700" },
  section: { color: theme.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    maxWidth: "100%",
    paddingHorizontal: 11,
    minHeight: 34,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: theme.border,
    justifyContent: "center",
    backgroundColor: "#0d0c0e",
  },
  choiceSelected: {
    borderColor: "rgba(251,191,36,0.55)",
    backgroundColor: "rgba(251,191,36,0.14)",
  },
  choiceText: { color: theme.muted, fontSize: 11, fontWeight: "600" },
  choiceTextSelected: { color: theme.accent },
  search: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    backgroundColor: "#0d0c0e",
  },
  searchInput: { flex: 1, paddingVertical: 8, color: theme.text, fontSize: 13 },
  amountInput: {
    minHeight: 42,
    paddingHorizontal: 11,
    color: theme.text,
    fontSize: 13,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    backgroundColor: "#0d0c0e",
  },
  productRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5 },
  productInfo: { flex: 1, minWidth: 0, gap: 4 },
  productName: { color: theme.text, fontSize: 13, fontWeight: "700" },
  productMeta: { color: theme.muted, fontSize: 11 },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.accent,
  },
  disabledButton: { opacity: 0.35 },
  cartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.border,
  },
  quantityControls: { flexDirection: "row", alignItems: "center", gap: 5 },
  quantityButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 9,
  },
  quantity: {
    color: theme.text,
    minWidth: 18,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
  },
  lineTotal: { color: theme.accent, fontSize: 11, fontWeight: "700" },
  totalLine: { flexDirection: "row", justifyContent: "space-between", paddingTop: 3 },
  totalValue: { color: theme.text, fontSize: 12, fontWeight: "600" },
  grandTotal: { paddingTop: 10, marginTop: 2, borderTopWidth: 1, borderTopColor: theme.border },
  grandLabel: { color: theme.text, fontSize: 15, fontWeight: "800" },
  grandValue: { color: theme.accent, fontSize: 16, fontWeight: "800" },
  draftsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  draftsTitle: { fontSize: 18 },
  draftCard: { padding: 13, gap: 6 },
  receiptDetails: { gap: 5, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.border },
  status: { color: theme.accent, fontSize: 11, fontWeight: "700" },
  synced: { color: theme.success },
  error: { color: theme.danger, fontSize: 12, lineHeight: 17 },
});
