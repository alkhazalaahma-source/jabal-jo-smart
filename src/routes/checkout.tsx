import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useI18n } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { placeOrder } from "@/lib/orders.functions";
import { commerceError, DELIVERY_FEE } from "@/lib/commerce-rules";
import { toast } from "sonner";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "إتمام الطلب بأمان | JABAL" },
      { name: "description", content: "راجع مواد البناء والتوصيل وطريقة الدفع وأكد طلبك بأمان في منصة جبل الأردنية." },
      { property: "og:title", content: "إتمام الطلب بأمان | JABAL" },
      { property: "og:description", content: "راجع مواد البناء والتوصيل وطريقة الدفع وأكد طلبك بأمان في منصة جبل الأردنية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Checkout,
});

const CITIES = ["عمّان", "إربد", "الزرقاء", "العقبة", "السلط", "الكرك", "معان", "الطفيلة", "جرش", "عجلون", "المفرق", "مادبا"];

type CompletedOrder = { id: string; number: string; total: number };

function Checkout() {
  const { lang, t } = useI18n();
  const { items, subtotal, clear } = useCart();
  const { user } = useAuth();
  const nav = useNavigate();
  const submitOrder = useServerFn(placeOrder);
  const requestId = useRef<string | null>(null);
  const [done, setDone] = useState<CompletedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [f, setF] = useState({ full_name: "", phone: "", city: "عمّان", address: "", notes: "", payment: "cash" });
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{ code: string; amount: number } | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name,phone,city").eq("id", user.id).single().then(({ data }) => {
      if (data) setF((current) => ({
        ...current,
        full_name: current.full_name || data.full_name || "",
        phone: current.phone || data.phone || "",
        city: data.city || current.city,
      }));
    });
  }, [user]);

  const discount = Math.min(applied?.amount ?? 0, subtotal);
  const total = Math.max(0, subtotal + DELIVERY_FEE - discount);

  const applyCode = async () => {
    if (!code.trim()) return;
    setCodeLoading(true);
    const { data, error } = await supabase
      .from("discount_codes")
      .select("*")
      .eq("code", code.trim().toUpperCase())
      .eq("active", true)
      .maybeSingle();
    setCodeLoading(false);
    if (error || !data) { toast.error(lang === "ar" ? "كود غير صالح" : "Invalid code"); return; }
    if (data.expires_at && new Date(data.expires_at) <= new Date()) { toast.error(lang === "ar" ? "انتهت صلاحية الكود" : "Code expired"); return; }
    if (data.max_uses !== null && data.used_count >= data.max_uses) { toast.error(lang === "ar" ? "استُنفد الكود" : "Code limit reached"); return; }
    if (subtotal < Number(data.min_order)) { toast.error(lang === "ar" ? `الحد الأدنى للطلب ${data.min_order} د.أ` : `Min order ${data.min_order} JOD`); return; }
    const amount = data.discount_type === "percent" ? (subtotal * Number(data.discount_value)) / 100 : Number(data.discount_value);
    setApplied({ code: data.code, amount: Math.min(amount, subtotal) });
    toast.success(lang === "ar" ? `تم تطبيق خصم ${Math.min(amount, subtotal).toFixed(2)} د.أ` : `Discount ${Math.min(amount, subtotal).toFixed(2)} JOD applied`);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!user) {
      toast.error(lang === "ar" ? "سجّل الدخول أولاً" : "Sign in first");
      nav({ to: "/auth", search: { redirect: "/checkout" } });
      return;
    }
    if (items.length === 0) return;

    setLoading(true);
    requestId.current ??= crypto.randomUUID();
    try {
      const order = await submitOrder({ data: {
        request_id: requestId.current,
        full_name: f.full_name,
        phone: f.phone,
        city: f.city,
        address: f.address,
        notes: f.notes || null,
        payment_method: f.payment === "bank" ? "bank_transfer" : f.payment as "cash" | "cliq",
        discount_code: applied?.code ?? null,
        items: items.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
          expected_price: Number(item.product?.price ?? 0),
        })),
      } });
      setDone({ id: order.id, number: order.order_number, total: order.total });
      toast.success(lang === "ar" ? "تم تأكيد طلبك وحجز الكميات" : "Your order and stock reservation are confirmed");
      try { await clear(); } catch {
        toast.warning(lang === "ar" ? "طلبك مؤكد، لكن تعذّر تحديث السلة؛ لا تعِد إرسال الطلب." : "Your order is confirmed, but the cart could not be refreshed. Do not submit again.");
      }
    } catch (error) {
      toast.error(commerceError(error, lang === "ar"));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <Layout>
        <div className="container mx-auto max-w-md px-4 py-16 text-center animate-fade-in">
          <CheckCircle2 className="mx-auto mb-4 h-20 w-20 text-success" />
          <h1 className="mb-2 text-3xl font-black">{t("order_success")}</h1>
          <p className="text-muted-foreground">{t("order_number")}</p>
          <p className="mb-2 text-2xl font-bold text-accent" dir="ltr">{done.number}</p>
          <p className="mb-6 text-sm text-muted-foreground">{lang === "ar" ? `الإجمالي المؤكد ${done.total.toFixed(2)} د.أ` : `Confirmed total ${done.total.toFixed(2)} JOD`}</p>
          {f.payment === "cliq" && (
            <div className="mb-6 rounded-xl bg-muted p-4 text-sm">
              {lang === "ar" ? "حوّل المبلغ عبر CliQ إلى: " : "Transfer via CliQ to: "}
              <span className="font-bold" dir="ltr">+962 79 293 1516</span>
              <div className="mt-1 text-xs text-muted-foreground">jabaljo42@gmail.com</div>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild><Link to="/orders/$id" params={{ id: done.id }}>{lang === "ar" ? "تتبع الطلب" : "Track order"}</Link></Button>
            <Button variant="outline" asChild><Link to="/marketplace">{t("cta_browse")}</Link></Button>
          </div>
        </div>
      </Layout>
    );
  }

  if (items.length === 0) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">{t("cart_empty")}</h1>
          <Button className="mt-4" asChild><Link to="/marketplace">{t("cta_browse")}</Link></Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container mx-auto px-4 py-6 md:py-8">
        <h1 className="mb-6 text-2xl font-black md:text-3xl">{t("checkout")}</h1>
        <form onSubmit={submit} className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-card md:p-6">
              <h2 className="text-lg font-bold">{t("shipping_to")}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="checkout-name">{t("full_name")}</Label><Input id="checkout-name" autoComplete="name" required minLength={2} maxLength={120} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="checkout-phone">{t("phone")}</Label><Input id="checkout-phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" required pattern="(?:\+962|00962|0)7[789][0-9]{7}" placeholder="0791234567" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\s/g, "") })} /></div>
                <div className="space-y-2">
                  <Label>{t("city")}</Label>
                  <Select value={f.city} onValueChange={(value) => setF({ ...f, city: value })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{CITIES.map((city) => <SelectItem key={city} value={city}>{city}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="checkout-address">{t("address")}</Label><Input id="checkout-address" autoComplete="street-address" required minLength={3} maxLength={300} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="checkout-notes">{t("notes")}</Label><Textarea id="checkout-notes" maxLength={1000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
              </div>
            </section>

            <section className="rounded-2xl border bg-card p-4 shadow-card md:p-6">
              <h2 className="mb-4 text-lg font-bold">{t("payment_method")}</h2>
              <RadioGroup value={f.payment} onValueChange={(value) => setF({ ...f, payment: value })} className="space-y-2">
                {[
                  { value: "cash", label: t("pay_cash"), description: lang === "ar" ? "ادفع عند استلام الشحنة" : "Pay upon delivery" },
                  { value: "cliq", label: t("pay_cliq"), description: lang === "ar" ? "حوّل عبر CliQ إلى +962 79 293 1516" : "Transfer via CliQ to +962 79 293 1516" },
                  { value: "bank", label: t("pay_bank"), description: lang === "ar" ? "تحويل بنكي مباشر" : "Direct bank transfer" },
                ].map((payment) => (
                  <label key={payment.value} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted">
                    <RadioGroupItem value={payment.value} />
                    <span><span className="block font-semibold">{payment.label}</span><span className="block text-xs text-muted-foreground">{payment.description}</span></span>
                  </label>
                ))}
              </RadioGroup>
            </section>
          </div>

          <aside className="h-fit rounded-2xl border bg-card p-4 shadow-card md:p-6 lg:sticky lg:top-24">
            <h2 className="mb-4 text-lg font-bold">{t("order_summary")}</h2>
            <div className="mb-4 max-h-60 space-y-2 overflow-y-auto">
              {items.map((item) => (
                <div key={item.product_id} className="flex justify-between gap-2 text-sm">
                  <span className="line-clamp-2">{lang === "ar" ? item.product?.name_ar : item.product?.name_en} ×{item.quantity}</span>
                  <span className="shrink-0 font-semibold">{(Number(item.product?.price ?? 0) * item.quantity).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <Separator />
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><span>{t("cart_subtotal")}</span><span>{subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>{t("delivery")}</span><span>{DELIVERY_FEE.toFixed(2)}</span></div>
              {applied && <div className="flex justify-between text-success"><span>{lang === "ar" ? `خصم (${applied.code})` : `Discount (${applied.code})`}</span><span>−{discount.toFixed(2)}</span></div>}
              <Separator className="my-2" />
              <div className="flex gap-2">
                <Input aria-label={lang === "ar" ? "كود الخصم" : "Discount code"} placeholder={lang === "ar" ? "كود الخصم" : "Discount code"} value={code} onChange={(e) => setCode(e.target.value)} disabled={Boolean(applied)} className="h-9" />
                {applied ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => { setApplied(null); setCode(""); }}>{lang === "ar" ? "إزالة" : "Remove"}</Button>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={applyCode} disabled={codeLoading || !code.trim()}>{codeLoading ? t("loading") : (lang === "ar" ? "تطبيق" : "Apply")}</Button>
                )}
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between text-lg font-black"><span>{t("total")}</span><span className="text-accent">{total.toFixed(2)} {lang === "ar" ? "د.أ" : "JOD"}</span></div>
            </div>
            <Button type="submit" disabled={loading} className="mt-4 w-full bg-accent text-accent-foreground hover:bg-accent/90" size="lg">
              {loading ? <><LoaderCircle className="animate-spin" />{lang === "ar" ? "جارٍ تأكيد الطلب..." : "Confirming order..."}</> : t("place_order")}
            </Button>
            <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">{lang === "ar" ? "يُراجع السعر والمخزون والخصم مرة أخيرة عند التأكيد." : "Price, stock and discount are checked again when you confirm."}</p>
          </aside>
        </form>
      </div>
    </Layout>
  );
}
