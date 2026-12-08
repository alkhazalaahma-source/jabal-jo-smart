export const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Customer-facing progress stages, in order (cancelled is not a stage). */
export const ORDER_STAGES = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered"] as const;

export const ORDER_STATUS_LABEL: Record<OrderStatus, { ar: string; en: string }> = {
  pending: { ar: "بانتظار التأكيد", en: "Pending" },
  confirmed: { ar: "تم التأكيد", en: "Confirmed" },
  processing: { ar: "قيد التجهيز", en: "Processing" },
  shipped: { ar: "تم الشحن", en: "Shipped" },
  out_for_delivery: { ar: "خرج للتوصيل", en: "Out for Delivery" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
};

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "out_for_delivery", "delivered", "cancelled"],
  processing: ["shipped", "out_for_delivery", "delivered", "cancelled"],
  shipped: ["out_for_delivery", "delivered", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export function isOrderStatus(s: string): s is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(s);
}

export function orderStatusLabel(s: string, lang: "ar" | "en"): string {
  return isOrderStatus(s) ? ORDER_STATUS_LABEL[s][lang] : s;
}

export function canTransition(from: string, to: string): boolean {
  return isOrderStatus(from) && isOrderStatus(to) && ORDER_TRANSITIONS[from].includes(to);
}
