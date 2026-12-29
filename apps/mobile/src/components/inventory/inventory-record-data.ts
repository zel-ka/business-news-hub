import {
  asNumber,
  asText,
  expiryStatus,
  formatMoney,
  retailPriceOf,
  stockStatus,
  type ProductRow,
} from "../../lib/inventory-model";
import type { InventoryRow, InventorySection } from "./types";

type Row = InventoryRow;

const rowId = (row: Row) => asText(row.id);
const currentDate = () => new Date().toISOString().slice(0, 10);
const productPrice = (product: Row, key: string) => {
  const retail =
    asNumber(product.retail_price) > 0
      ? asNumber(product.retail_price)
      : asNumber(product.selling_price);
  const price = asNumber(product[key]);
  return price > 0 ? price : retail;
};

export function createInventoryRecordData({
  section,
  purchases,
  purchaseItems,
  movements,
  products,
  visibleRows,
  productCountForCategory,
  purchasesForSupplier,
  purchaseItemsFor,
  purchasePaid,
  isPurchaseReturned,
}: {
  section: InventorySection;
  purchases: Row[];
  purchaseItems: Row[];
  movements: Row[];
  products: ProductRow[];
  visibleRows: Row[];
  productCountForCategory: (category: Row) => number;
  purchasesForSupplier: (supplierId: string) => Row[];
  purchaseItemsFor: (purchaseId: string) => Row[];
  purchasePaid: (purchaseId: string) => number;
  isPurchaseReturned: (purchase: Row) => boolean;
}) {
  const detailRows = (row: Row): [string, string][] => {
    if (section === "products" || section === "stock") {
      const product = row as ProductRow;
      const relatedItems = purchaseItems
        .filter((item) => item.product_id === row.id)
        .sort((a, b) =>
          asText(
            purchases.find((purchase) => purchase.id === a.purchase_id)?.purchase_date,
          ).localeCompare(
            asText(purchases.find((purchase) => purchase.id === b.purchase_id)?.purchase_date),
          ),
        )
        .slice(-6)
        .reverse();
      const recentMovements = movements
        .filter((movement) => movement.product_id === row.id)
        .slice(0, 8);
      const suppliersBoughtFrom = [
        ...new Set(
          relatedItems
            .map((item) =>
              asText(purchases.find((purchase) => purchase.id === item.purchase_id)?.supplier_name),
            )
            .filter(Boolean),
        ),
      ];
      return [
        ["SKU", asText(row.sku) || "—"],
        ["Barcode", asText(row.barcode) || "—"],
        ["Category", asText(row.category) || "—"],
        ["Bought from", suppliersBoughtFrom.join(", ") || "—"],
        ["Retail price", formatMoney(retailPriceOf(product))],
        ["Wholesale price", formatMoney(productPrice(row, "wholesale_price"))],
        ["VIP price", formatMoney(productPrice(row, "vip_price"))],
        ["Corporate price", formatMoney(productPrice(row, "corporate_price"))],
        ["Inventory cost / unit", formatMoney(asNumber(row.cost_price))],
        ["Stock on hand", String(asNumber(row.stock_quantity))],
        ["Stock value", formatMoney(asNumber(row.stock_quantity) * asNumber(row.cost_price))],
        ["Reorder level", String(asNumber(row.reorder_level))],
        ["Status", asText(row.active) === "false" ? "Archived" : stockStatus(product)],
        [
          "Purchase history",
          relatedItems
            .map((item) => {
              const purchase = purchases.find((entry) => entry.id === item.purchase_id);
              return `${asText(purchase?.purchase_date) || "—"} · ${asText(purchase?.supplier_name) || "—"} · ${asNumber(item.quantity)} × ${formatMoney(asNumber(item.unit_cost))}`;
            })
            .join("\n") || "Not purchased yet",
        ],
        [
          "Recent movements",
          recentMovements
            .map(
              (movement) =>
                `${asText(movement.movement_date)} · ${asText(movement.type)} · ${asNumber(movement.quantity) > 0 ? "+" : ""}${asNumber(movement.quantity)}${movement.reference ? ` · ${asText(movement.reference)}` : ""}`,
            )
            .join("\n") || "No movements yet",
        ],
        ["Description", asText(row.description) || "—"],
      ];
    }
    if (section === "categories") {
      return [
        ["Products", String(productCountForCategory(row))],
        ["Description", asText(row.description) || "—"],
      ];
    }
    if (section === "suppliers") {
      const related = purchasesForSupplier(rowId(row));
      return [
        ["Phone", asText(row.phone) || "—"],
        ["Address", asText(row.address) || "—"],
        [
          "Products supplied",
          String(
            new Set(
              related.flatMap((purchase) =>
                purchaseItemsFor(rowId(purchase)).map((item) => item.product_id),
              ),
            ).size,
          ),
        ],
        ["Purchases", String(related.length)],
        [
          "Total spend",
          formatMoney(related.reduce((sum, purchase) => sum + asNumber(purchase.total), 0)),
        ],
        [
          "Last purchase",
          related
            .map((purchase) => asText(purchase.purchase_date))
            .sort()
            .at(-1) || "—",
        ],
        ["Status", asText(row.status)],
        ["Notes", asText(row.notes) || "—"],
      ];
    }
    if (section === "warehouses") {
      return [
        ["Location", asText(row.location) || "—"],
        ["Manager", asText(row.manager) || "—"],
        ["Capacity", asNumber(row.capacity) ? String(row.capacity) : "—"],
        ["Products", String(products.filter((product) => product.warehouse_id === row.id).length)],
        ["Status", asText(row.status)],
      ];
    }
    if (section === "purchases") {
      const items = purchaseItemsFor(rowId(row));
      const paid = purchasePaid(rowId(row));
      return [
        ["Supplier", asText(row.supplier_name) || "—"],
        ["Date", asText(row.purchase_date)],
        ["Stock status", asText(row.status)],
        [
          "Items",
          items
            .map(
              (item) =>
                `${asText(item.product_name)} — ${asNumber(item.quantity)} × ${formatMoney(asNumber(item.unit_cost))} = ${formatMoney(asNumber(item.line_total))}`,
            )
            .join("\n") || "No items",
        ],
        ["Total", formatMoney(asNumber(row.total))],
        ["Paid", formatMoney(paid)],
        ["Outstanding (payable)", formatMoney(Math.max(0, asNumber(row.total) - paid))],
        [
          "Payment",
          paid <= 0 ? "Unpaid" : paid + 0.005 >= asNumber(row.total) ? "Paid" : "Partially Paid",
        ],
        ["Returned to supplier", isPurchaseReturned(row) ? "Yes" : "No"],
        ["Notes", asText(row.notes) || "—"],
      ];
    }
    if (section === "transfers") {
      return [
        ["From", asText(row.from_warehouse) || "—"],
        ["To", asText(row.to_warehouse) || "—"],
        ["Quantity", String(row.quantity)],
        ["Transfer date", asText(row.transfer_date)],
        ["Status", asText(row.status)],
        ["Notes", asText(row.notes) || "—"],
      ];
    }
    if (section === "movements") {
      return [
        ["Date", asText(row.movement_date)],
        ["Type", asText(row.type)],
        ["Quantity", `${asNumber(row.quantity) > 0 ? "+" : ""}${asNumber(row.quantity)}`],
        ["Reference", asText(row.reference) || "—"],
        ["Notes", asText(row.notes) || "—"],
      ];
    }
    const product = products.find((item) => item.id === row.product_id);
    return [
      ["Product", asText(product?.name) || "—"],
      ["Batch", asText(row.batch_number)],
      ["Expiry date", asText(row.expiry_date)],
      ["Batch quantity", String(row.quantity)],
      [
        "Status",
        expiryStatus(
          asText(row.expiry_date),
          currentDate(),
          asNumber(product?.expiry_warning_days ?? 30),
        ),
      ],
    ];
  };

  const exportRows = () => {
    const headerSets: Record<InventorySection, string[]> = {
      products: [
        "Product",
        "SKU",
        "Barcode",
        "Category",
        "Selling price",
        "Inventory cost",
        "Stock",
        "Status",
      ],
      categories: ["Category", "Products", "Description"],
      suppliers: [
        "Supplier",
        "Phone",
        "Products supplied",
        "Purchases",
        "Total spend",
        "Last purchase",
        "Status",
      ],
      warehouses: ["Warehouse", "Location", "Manager", "Capacity", "Products", "Status"],
      purchases: [
        "Purchase",
        "Supplier",
        "Date",
        "Units",
        "Total",
        "Paid",
        "Outstanding",
        "Stock",
        "Payment",
      ],
      stock: ["Product", "Available stock", "Reorder level", "Status"],
      transfers: ["Product", "From", "To", "Quantity", "Date", "Status"],
      movements: ["Date", "Product", "Type", "Quantity", "Reference"],
      expiring: ["Product", "Batch", "Expiry date", "Batch quantity", "Status"],
      overview: ["Product", "Category", "Stock", "Reorder", "Status"],
    };
    const rows = visibleRows.map((row) => {
      if (section === "products")
        return [
          asText(row.name),
          asText(row.sku),
          asText(row.barcode),
          asText(row.category),
          retailPriceOf(row as ProductRow),
          asNumber(row.cost_price),
          asNumber(row.stock_quantity),
          asText(row.active) === "false" ? "Archived" : stockStatus(row as ProductRow),
        ];
      if (section === "categories")
        return [asText(row.name), productCountForCategory(row), asText(row.description)];
      if (section === "suppliers") {
        const related = purchasesForSupplier(rowId(row));
        return [
          asText(row.name),
          asText(row.phone),
          new Set(
            related.flatMap((purchase) =>
              purchaseItemsFor(rowId(purchase)).map((item) => item.product_id),
            ),
          ).size,
          related.length,
          related.reduce((sum, purchase) => sum + asNumber(purchase.total), 0),
          related
            .map((purchase) => asText(purchase.purchase_date))
            .sort()
            .at(-1) || "—",
          asText(row.status),
        ];
      }
      if (section === "warehouses")
        return [
          asText(row.name),
          asText(row.location),
          asText(row.manager),
          asNumber(row.capacity),
          products.filter((product) => product.warehouse_id === row.id).length,
          asText(row.status),
        ];
      if (section === "purchases") {
        const items = purchaseItemsFor(rowId(row));
        const paid = purchasePaid(rowId(row));
        return [
          asText(row.purchase_no),
          asText(row.supplier_name),
          asText(row.purchase_date),
          items.reduce((sum, item) => sum + asNumber(item.quantity), 0),
          asNumber(row.total),
          paid,
          Math.max(0, asNumber(row.total) - paid),
          asText(row.status),
          paid <= 0 ? "Unpaid" : paid + 0.005 >= asNumber(row.total) ? "Paid" : "Partially Paid",
        ];
      }
      if (section === "stock")
        return [
          asText(row.name),
          asNumber(row.stock_quantity),
          asNumber(row.reorder_level),
          stockStatus(row as ProductRow),
        ];
      if (section === "transfers")
        return [
          asText(row.product_name),
          asText(row.from_warehouse),
          asText(row.to_warehouse),
          asNumber(row.quantity),
          asText(row.transfer_date),
          asText(row.status),
        ];
      if (section === "movements")
        return [
          asText(row.movement_date),
          asText(row.product_name),
          asText(row.type),
          asNumber(row.quantity),
          asText(row.reference),
        ];
      if (section === "expiring") {
        const product = products.find((item) => item.id === row.product_id);
        return [
          asText(product?.name) || "—",
          asText(row.batch_number),
          asText(row.expiry_date),
          asNumber(row.quantity),
          expiryStatus(
            asText(row.expiry_date),
            currentDate(),
            asNumber(product?.expiry_warning_days ?? 30),
          ),
        ];
      }
      return [];
    });
    if (section === "overview") {
      return {
        headers: headerSets.overview,
        rows: products
          .filter((product) => stockStatus(product) !== "In Stock")
          .map((product) => [
            product.name,
            product.category || "—",
            asNumber(product.stock_quantity),
            asNumber(product.reorder_level),
            stockStatus(product),
          ]),
      };
    }
    return { headers: headerSets[section], rows };
  };

  return { detailRows, exportRows };
}
