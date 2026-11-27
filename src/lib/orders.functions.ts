// Server-side order lifecycle. The database transaction is authoritative for
// prices, stock reservations, discounts, idempotency and cancellation.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { orderInputSchema } from "./commerce-rules";

function safeOrderError(message: string) {
  const known = [
    "too_many_orders",
    "product_missing",
    "price_changed",
    "insufficient_stock",
    "invalid_code",
    "duplicate_product",
    "invalid_quantity",
    "invalid_phone",
    "invalid_address",
    "not_cancellable",
    "not_found",
  ];
  return known.find((key) => message.includes(key)) ?? "order_failed";
}

export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => orderInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("place_order_atomic", {
      p_request_id: data.request_id,
      p_full_name: data.full_name,
      p_phone: data.phone,
      p_city: data.city,
      p_address: data.address,
      p_notes: data.notes ?? "",
      p_payment_method: data.payment_method,
      p_discount_code: data.discount_code ?? "",
      p_items: data.items,
    });
    if (error) throw new Error(safeOrderError(error.message));
    if (!result) throw new Error("order_failed");

    const order = result as {
      id: string;
      order_number: string;
      total: number | string;
      discount: number | string;
      duplicate: boolean;
    };
    return {
      id: order.id,
      order_number: order.order_number,
      total: Number(order.total),
      discount: Number(order.discount),
      duplicate: order.duplicate,
    };
  });

export const cancelOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ order_id: z.string().uuid(), reason: z.string().trim().max(300).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("cancel_order_atomic", {
      p_order_id: data.order_id,
      p_reason: data.reason,
    });
    if (error) throw new Error(safeOrderError(error.message));
    return { ok: result !== null };
  });
