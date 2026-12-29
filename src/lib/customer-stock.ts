import { z } from "zod";
export const adjustmentSchema = z.object({
  productId: z.uuid(),
  type: z.enum(["Stock In", "Stock Out", "Adjustment"]),
  quantity: z.number().int().min(0),
  notes: z.string().trim().min(1).max(1000),
});
export function expiryStatus(expiry: string, today: string, days = 30) {
  const difference =
    (Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
  return difference < 0 ? "Expired" : difference <= days ? "Expiring soon" : "Fresh";
}
export function invoiceBalance(total: number, paid: number) {
  return { receivable: Math.max(0, total - paid), credit: Math.max(0, paid - total) };
}
export function reminderText(name: string, amount: number, due: string | null) {
  return `${name} owes your business TZS ${amount.toLocaleString("en-TZ")}${due ? `, due ${due}` : ""}. Review the invoice and record any payment received before following up.`;
}
