// Cart context — database sync for signed-in users and safe local persistence for guests.
import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { availableStock } from "./commerce-rules";
import { useAuth } from "./use-auth";

export type CartItem = {
  product_id: string;
  quantity: number;
  product?: {
    id: string;
    name_ar: string;
    name_en: string;
    price: number;
    image_url: string | null;
    unit_ar: string | null;
    unit_en: string | null;
    stock_quantity: number | null;
    reserved_quantity: number;
    in_stock: boolean | null;
  };
};

type Ctx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  busy: boolean;
  add: (productId: string, qty?: number) => Promise<void>;
  remove: (productId: string) => Promise<void>;
  update: (productId: string, qty: number) => Promise<void>;
  clear: () => Promise<void>;
  reload: () => Promise<void>;
};

const CartContext = createContext<Ctx | null>(null);
const LS_KEY = "jabal_cart";
const PRODUCT_SELECT = "id,name_ar,name_en,price,image_url,unit_ar,unit_en,stock_quantity,reserved_quantity,in_stock";

function validGuestRows(value: unknown): { product_id: string; quantity: number }[] {
  if (!Array.isArray(value)) return [];
  const quantities = new Map<string, number>();
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    if (typeof item.product_id !== "string" || typeof item.quantity !== "number") continue;
    if (!Number.isInteger(item.quantity) || item.quantity < 1) continue;
    quantities.set(item.product_id, Math.min(9999, (quantities.get(item.product_id) ?? 0) + item.quantity));
  }
  return Array.from(quantities, ([product_id, quantity]) => ({ product_id, quantity }));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [busy, setBusy] = useState(false);
  const operationPending = useRef(false);

  const loadGuest = useCallback(async () => {
    if (typeof window === "undefined") return;
    let guest: { product_id: string; quantity: number }[] = [];
    try {
      guest = validGuestRows(JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"));
    } catch {
      localStorage.removeItem(LS_KEY);
    }
    if (!guest.length) { setItems([]); return; }

    const { data, error } = await supabase.from("products").select(PRODUCT_SELECT).in("id", guest.map((item) => item.product_id));
    if (error) throw error;
    const next = guest.flatMap((item) => {
      const product = data?.find((row) => row.id === item.product_id);
      return product ? [{ ...item, product: product as CartItem["product"] }] : [];
    });
    setItems(next);
    localStorage.setItem(LS_KEY, JSON.stringify(next.map(({ product_id, quantity }) => ({ product_id, quantity }))));
  }, []);

  const loadUser = useCallback(async (uid: string) => {
    const { data, error } = await supabase
      .from("cart_items")
      .select(`product_id,quantity,product:products(${PRODUCT_SELECT})`)
      .eq("user_id", uid);
    if (error) throw error;
    setItems((data ?? []) as unknown as CartItem[]);
  }, []);

  const reload = useCallback(async () => {
    if (user) await loadUser(user.id);
    else await loadGuest();
  }, [user, loadUser, loadGuest]);

  useEffect(() => {
    reload().catch(() => setItems([]));
  }, [reload]);

  const saveGuest = (next: CartItem[]) => {
    localStorage.setItem(LS_KEY, JSON.stringify(next.map(({ product_id, quantity }) => ({ product_id, quantity }))));
  };

  const perform = async <T,>(operation: () => Promise<T>): Promise<T> => {
    if (operationPending.current) throw new Error("operation_pending");
    operationPending.current = true;
    setBusy(true);
    try { return await operation(); }
    finally { operationPending.current = false; setBusy(false); }
  };

  const assertQuantity = async (productId: string, quantity: number) => {
    const { data: product, error } = await supabase.from("products").select(PRODUCT_SELECT).eq("id", productId).maybeSingle();
    if (error) throw error;
    if (!product || product.in_stock === false) throw new Error("product_missing");
    if (quantity > availableStock(product.stock_quantity, product.reserved_quantity)) throw new Error("insufficient_stock");
    return product;
  };

  const removeProduct = async (productId: string) => {
    if (user) {
      const { error } = await supabase.from("cart_items").delete().eq("user_id", user.id).eq("product_id", productId);
      if (error) throw error;
      await loadUser(user.id);
    } else {
      const next = items.filter((item) => item.product_id !== productId);
      setItems(next);
      saveGuest(next);
    }
  };

  const add = async (productId: string, qty = 1) => perform(async () => {
    if (!Number.isInteger(qty) || qty < 1) throw new Error("invalid_quantity");
    const existing = items.find((item) => item.product_id === productId);
    const product = await assertQuantity(productId, (existing?.quantity ?? 0) + qty);

    if (user) {
      const result = existing
        ? await supabase.from("cart_items").update({ quantity: existing.quantity + qty }).eq("user_id", user.id).eq("product_id", productId)
        : await supabase.from("cart_items").insert({ user_id: user.id, product_id: productId, quantity: qty });
      if (result.error) throw result.error;
      await loadUser(user.id);
    } else {
      const next = existing
        ? items.map((item) => item.product_id === productId ? { ...item, quantity: item.quantity + qty, product: product as CartItem["product"] } : item)
        : [...items, { product_id: productId, quantity: qty, product: product as CartItem["product"] }];
      setItems(next);
      saveGuest(next);
    }
  });

  const remove = async (productId: string) => perform(() => removeProduct(productId));

  const update = async (productId: string, qty: number) => perform(async () => {
    if (qty <= 0) { await removeProduct(productId); return; }
    if (!Number.isInteger(qty)) throw new Error("invalid_quantity");
    await assertQuantity(productId, qty);
    if (user) {
      const { error } = await supabase.from("cart_items").update({ quantity: qty }).eq("user_id", user.id).eq("product_id", productId);
      if (error) throw error;
      await loadUser(user.id);
    } else {
      const next = items.map((item) => item.product_id === productId ? { ...item, quantity: qty } : item);
      setItems(next);
      saveGuest(next);
    }
  });

  const clear = async () => perform(async () => {
    if (user) {
      const { error } = await supabase.from("cart_items").delete().eq("user_id", user.id);
      if (error) throw error;
    }
    setItems([]);
    localStorage.removeItem(LS_KEY);
  });

  const count = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.quantity * Number(item.product?.price ?? 0), 0);

  return <CartContext.Provider value={{ items, count, subtotal, busy, add, remove, update, clear, reload }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be inside CartProvider");
  return context;
}
