import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adjustmentSchema,
  expiryStatus,
  invoiceBalance,
  reminderText,
} from "../lib/customer-stock";
test("stock adjustment rejects negative and fractional quantities and requires a reason", () => {
  const base = {
    productId: "00000000-0000-4000-8000-000000000001",
    type: "Adjustment",
    notes: "Counted",
  };
  assert.equal(adjustmentSchema.safeParse({ ...base, quantity: 0 }).success, true);
  for (const quantity of [-1, 1.5])
    assert.equal(adjustmentSchema.safeParse({ ...base, quantity }).success, false);
  assert.equal(adjustmentSchema.safeParse({ ...base, quantity: 2, notes: " " }).success, false);
});
test("expiry warnings include today and the last warning day", () => {
  assert.equal(expiryStatus("2026-12-28", "2026-12-29"), "Expired");
  assert.equal(expiryStatus("2026-12-29", "2026-12-29"), "Expiring soon");
  assert.equal(expiryStatus("2027-01-28", "2026-12-29"), "Expiring soon");
  assert.equal(expiryStatus("2027-01-29", "2026-12-29"), "Fresh");
});
test("customer owes unpaid value and business owes advance credits", () => {
  assert.deepEqual(invoiceBalance(100, 40), { receivable: 60, credit: 0 });
  assert.deepEqual(invoiceBalance(100, 120), { receivable: 0, credit: 20 });
  assert.deepEqual(invoiceBalance(100, 100), { receivable: 0, credit: 0 });
});
test("payment reminder uses the outstanding balance and due date", () => {
  assert.equal(
    reminderText("Asha", 60, "2026-12-29"),
    "Asha owes your business TZS 60, due 2026-12-29. Review the invoice and record any payment received before following up.",
  );
});
test("stock operation locks owner product and rejects overselling before atomic ledger write", () => {
  const sql = readFileSync("drizzle/migrations/0008_inventory_customer_tools.sql", "utf8");
  assert.match(sql, /user_id=auth.uid\(\) FOR UPDATE/);
  assert.match(sql, /IF next_stock < 0 THEN RAISE EXCEPTION/);
  assert.match(sql, /SECURITY INVOKER/);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public.record_stock_adjustment\(uuid,text,integer,text\) FROM PUBLIC, anon/,
  );
});
