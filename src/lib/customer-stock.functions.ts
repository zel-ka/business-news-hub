import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adjustmentSchema } from "./customer-stock";
export const recordAdjustment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(adjustmentSchema)
  .handler(async ({ data, context }) => {
    const { data: quantity, error } = await context.supabase.rpc("record_stock_adjustment", {
      _product_id: data.productId,
      _type: data.type,
      _quantity: data.quantity,
      _notes: data.notes,
    });
    if (error) throw new Error(error.message);
    return quantity;
  });
const balanceResult = z.object({
  rows: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
      receivable: z.number(),
      credit: z.number(),
      due_date: z.string().nullable(),
    }),
  ),
  count: z.number(),
  receivable: z.number(),
  credit: z.number(),
});
export const getCustomerBalances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(1) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("customer_balances", {
      _offset: (data.page - 1) * 20,
    });
    if (error) throw new Error("Could not load customer balances");
    return balanceResult.parse(result);
  });
export const getStockBatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(1) }))
  .handler(async ({ data, context }) => {
    const {
      data: rows,
      error,
      count,
    } = await context.supabase
      .from("stock_batches")
      .select("id,batch_number,expiry_date,quantity,products(name,expiry_warning_days)", {
        count: "exact",
      })
      .eq("user_id", context.userId)
      .order("expiry_date")
      .order("id")
      .range((data.page - 1) * 20, data.page * 20 - 1);
    if (error) throw new Error("Could not load stock batches");
    return { rows: rows ?? [], count: count ?? 0 };
  });
export const saveStockBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      productId: z.uuid(),
      batchNumber: z.string().trim().min(1).max(100),
      expiryDate: z.iso.date(),
      quantity: z.number().int().min(0),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("stock_batches")
      .insert({
        user_id: context.userId,
        product_id: data.productId,
        batch_number: data.batchNumber,
        expiry_date: data.expiryDate,
        quantity: data.quantity,
      });
    if (error) throw new Error("Could not save batch. Choose a product from your business.");
    return { saved: true };
  });
