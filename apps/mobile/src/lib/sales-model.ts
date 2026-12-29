import type { CachedProduct, SalesLinePayload } from "./offline-db";
import type { PdfDocument } from "./sales-pdf";

export type Sale = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  amountPaid: number;
  paymentMethod: string;
  shiftId: string;
  status: "Completed" | "Draft" | "Cancelled";
  notes: string;
};

export type SaleLine = SalesLinePayload & {
  sale_id: string;
};

export type Quotation = {
  id: string;
  quoteNo: string;
  customerId: string;
  customerName: string;
  quoteDate: string;
  validUntil: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  notes: string;
  status: "Draft" | "Sent" | "Accepted" | "Rejected" | "Expired";
};

export type Order = {
  id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  orderDate: string;
  deliveryDate: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  notes: string;
  status: "Pending" | "Confirmed" | "Fulfilled" | "Cancelled";
};

export type SalesReturn = {
  id: string;
  returnNo: string;
  saleId: string;
  invoiceNumber: string;
  customerName: string;
  returnDate: string;
  reason: string;
  total: number;
  status: "Pending" | "Approved" | "Rejected";
  refundId: string;
  refundedAmount: number;
  refundMethod: string;
  refundShiftId: string;
};

export type ReturnLine = SalesLinePayload & { return_id: string };

export type SalePayment = {
  id: string;
  saleId: string;
  invoiceNumber: string;
  customerName: string;
  paymentDate: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  status: "Received" | "Pending";
  shiftId: string;
};

export type CashShift = {
  id: string;
  openedAt: string;
  closedAt: string;
  openedAmount: number;
  closingAmount: number;
  expectedAmount: number;
  differenceAmount: number;
  status: "open" | "closed";
  notes: string;
};

export type BusinessProfile = {
  name: string;
  address: string;
  phone: string;
  logoPath: string;
};

const number = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const text = (value: unknown) => (value == null ? "" : String(value));

export const today = () => new Date().toISOString().slice(0, 10);

export function documentNumber(prefix: string) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-8);
  return `${prefix}-${suffix}`;
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(number(value));
}

export function mapSale(row: Record<string, unknown>): Sale {
  const status = text(row.status).toLowerCase();
  return {
    id: text(row.id),
    invoiceNumber: text(row.invoice_number),
    customerId: text(row.customer_id),
    customerName: text(row.customer_name) || "Walk-in customer",
    saleDate: text(row.sale_date),
    subtotal: number(row.subtotal),
    taxAmount: number(row.tax_amount),
    discountAmount: number(row.discount_amount),
    total: number(row.total),
    amountPaid: number(row.amount_paid),
    paymentMethod: text(row.payment_method) || "cash",
    shiftId: text(row.shift_id),
    status: status === "draft" ? "Draft" : status === "cancelled" ? "Cancelled" : "Completed",
    notes: text(row.notes),
  };
}

export function mapSaleLine(row: Record<string, unknown>): SaleLine {
  return {
    id: text(row.id),
    sale_id: text(row.sale_id),
    product_id: text(row.product_id) || null,
    product_name: text(row.product_name),
    quantity: number(row.quantity),
    unit_price: number(row.unit_price),
    tax_amount: number(row.tax_amount),
    line_total: number(row.line_total),
  };
}

export function mapQuotation(row: Record<string, unknown>): Quotation {
  return {
    id: text(row.id),
    quoteNo: text(row.quote_no),
    customerId: text(row.customer_id),
    customerName: text(row.customer_name),
    quoteDate: text(row.quote_date),
    validUntil: text(row.valid_until),
    subtotal: number(row.subtotal),
    taxAmount: number(row.tax_amount),
    discountAmount: number(row.discount_amount),
    total: number(row.total),
    notes: text(row.notes),
    status: (text(row.status) || "Draft") as Quotation["status"],
  };
}

export function mapOrder(row: Record<string, unknown>): Order {
  return {
    id: text(row.id),
    orderNo: text(row.order_no),
    customerId: text(row.customer_id),
    customerName: text(row.customer_name),
    orderDate: text(row.order_date),
    deliveryDate: text(row.delivery_date),
    subtotal: number(row.subtotal),
    taxAmount: number(row.tax_amount),
    discountAmount: number(row.discount_amount),
    total: number(row.total),
    notes: text(row.notes),
    status: (text(row.status) || "Pending") as Order["status"],
  };
}

export function mapSalesReturn(row: Record<string, unknown>): SalesReturn {
  return {
    id: text(row.id),
    returnNo: text(row.return_no),
    saleId: text(row.sale_id),
    invoiceNumber: text(row.invoice_number),
    customerName: text(row.customer_name),
    returnDate: text(row.return_date),
    reason: text(row.reason),
    total: number(row.total),
    status: (text(row.status) || "Pending") as SalesReturn["status"],
    refundId: text(row.refund_id),
    refundedAmount: number(row.refunded_amount),
    refundMethod: text(row.refund_method),
    refundShiftId: text(row.refund_shift_id),
  };
}

export function mapSalePayment(row: Record<string, unknown>): SalePayment {
  return {
    id: text(row.id),
    saleId: text(row.sale_id),
    invoiceNumber: text(row.invoice_number),
    customerName: text(row.customer_name),
    paymentDate: text(row.payment_date),
    amount: number(row.amount),
    method: text(row.method) || "cash",
    reference: text(row.reference),
    notes: text(row.notes),
    status: (text(row.status) || "Received") as SalePayment["status"],
    shiftId: text(row.shift_id),
  };
}

export function mapCashShift(row: Record<string, unknown>): CashShift {
  return {
    id: text(row.id),
    openedAt: text(row.opened_at),
    closedAt: text(row.closed_at),
    openedAmount: number(row.opened_amount),
    closingAmount: number(row.closing_amount),
    expectedAmount: number(row.expected_amount),
    differenceAmount: number(row.difference_amount),
    status: text(row.status) === "closed" ? "closed" : "open",
    notes: text(row.notes),
  };
}

export function productSpecification(product: CachedProduct | undefined) {
  if (!product) return "";
  return [product.category, product.sku ? `SKU ${product.sku}` : "", product.description]
    .filter(Boolean)
    .join(" · ");
}

export function lineTotals(lines: SalesLinePayload[], discount = 0) {
  const subtotal = lines.reduce((sum, line) => sum + line.line_total, 0);
  const taxAmount = lines.reduce((sum, line) => sum + (line.tax_amount ?? 0), 0);
  return {
    subtotal,
    taxAmount,
    total: Math.max(0, subtotal + taxAmount - discount),
  };
}

export function invoiceDocument(
  sale: Sale,
  items: SaleLine[],
  products: CachedProduct[],
  business: BusinessProfile,
): PdfDocument {
  return {
    kind: "INVOICE",
    number: sale.invoiceNumber,
    date: sale.saleDate,
    business: {
      name: business.name || "Business",
      address: business.address,
      phone: business.phone,
      logoDataUrl: null,
    },
    customer: { name: sale.customerName },
    lines: items.map((item) => {
      const product = products.find((candidate) => candidate.id === item.product_id);
      return {
        name: item.product_name,
        spec: productSpecification(product),
        quantity: item.quantity,
        unitPrice: item.unit_price,
        lineTotal: item.line_total,
      };
    }),
    subtotal: sale.subtotal,
    taxAmount: sale.taxAmount,
    showTax: sale.taxAmount > 0,
    discountAmount: sale.discountAmount,
    total: sale.total,
    amountPaid: sale.amountPaid,
    notes: sale.notes,
    statusLabel:
      sale.status === "Cancelled"
        ? "Refunded"
        : sale.amountPaid >= sale.total
          ? "Paid"
          : sale.amountPaid > 0
            ? "Partial"
            : "Unpaid",
  };
}

export function quotationDocument(
  quote: Quotation,
  items: SaleLine[],
  products: CachedProduct[],
  business: BusinessProfile,
): PdfDocument {
  return {
    kind: quote.status === "Draft" ? "DRAFT QUOTATION" : "QUOTATION",
    number: quote.quoteNo,
    date: quote.quoteDate,
    secondaryLabel: "Valid until",
    secondaryValue: quote.validUntil || "—",
    statusLabel: quote.status,
    business: {
      name: business.name || "Business",
      address: business.address,
      phone: business.phone,
      logoDataUrl: null,
    },
    customer: { name: quote.customerName },
    lines: items.map((item) => {
      const product = products.find((candidate) => candidate.id === item.product_id);
      return {
        name: item.product_name,
        spec: productSpecification(product),
        quantity: item.quantity,
        unitPrice: item.unit_price,
        lineTotal: item.line_total,
      };
    }),
    subtotal: quote.subtotal,
    taxAmount: quote.taxAmount,
    showTax: quote.status !== "Draft" && quote.taxAmount > 0,
    discountAmount: quote.discountAmount,
    total: quote.total,
    notes: quote.notes,
  };
}
