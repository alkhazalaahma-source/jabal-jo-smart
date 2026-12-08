import { ORDER_STAGES, ORDER_STATUS_LABEL } from "@/lib/order-status";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Package, CheckCircle2, Truck, Home, Clock, Printer, XCircle, LoaderCircle } from "lucide-react";
import { Layout } from "@/components/Layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { cancelOrder } from "@/lib/orders.functions";
import { commerceError } from "@/lib/commerce-rules";
import { toast } from "sonner";

export const Route = createFileRoute("/orders/$id")({
  head: () => ({
    meta: [
      { title: "تفاصيل وتتبع الطلب | JABAL" },
      { name: "description", content: "تابع حالة طلب مواد البناء، راجع منتجاته وفاتورته، وأدر إلغاءه عندما يكون ذلك متاحاً." },
      { property: "og:title", content: "تفاصيل وتتبع الطلب | JABAL" },
      { property: "og:description", content: "حالة الطلب والفاتورة وسجل التوصيل في مكان واحد." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrderDetail,
});

type Order = { id: string; order_number: string; created_at: string; total: number; status: string; payment_method: string; city: string; address: string; full_name: string; phone: string; subtotal: number; delivery_fee: number; discount_amount: number };
type Item = { id: string; product_name: string; quantity: number; unit_price: number; subtotal: number };
type Track = { id: string; status: string; note: string | null; created_at: string };

const STAGES = ORDER_STAGES;
const STAGE_LABEL: Record<string, { ar: string; en: string; icon: typeof Package }> = {
  pending: { ar: "بانتظار التأكيد", en: "Pending", icon: Clock },
  confirmed: { ar: "تم التأكيد", en: "Confirmed", icon: CheckCircle2 },
  processing: { ar: ORDER_STATUS_LABEL.processing.ar, en: ORDER_STATUS_LABEL.processing.en, icon: Package },
  shipped: { ar: "تم الشحن", en: "Shipped", icon: Truck },
  out_for_delivery: { ar: "خرج للتوصيل", en: "Out for Delivery", icon: Truck },
  delivered: { ar: "تم التسليم", en: "Delivered", icon: Home },
  cancelled: { ar: "ملغي", en: "Cancelled", icon: XCircle },
};

function OrderDetail() {
  const { id } = useParams({ from: "/orders/$id" });
  const { lang } = useI18n();
  const cancel = useServerFn(cancelOrder);
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [tracking, setTracking] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [orderResult, itemsResult, trackingResult] = await Promise.all([
      supabase.from("orders").select("id,order_number,created_at,total,status,payment_method,city,address,full_name,phone,subtotal,delivery_fee,discount_amount").eq("id", id).maybeSingle(),
      supabase.from("order_items").select("id,product_name,quantity,unit_price,subtotal").eq("order_id", id),
      supabase.from("order_tracking").select("id,status,note,created_at").eq("order_id", id).order("created_at", { ascending: true }),
    ]);
    setOrder(orderResult.data as Order | null);
    setItems((itemsResult.data ?? []) as Item[]);
    setTracking((trackingResult.data ?? []) as Track[]);
    setFailed(Boolean(orderResult.error) || !orderResult.data);
    setLoading(false);
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      await cancel({ data: { order_id: id } });
      toast.success(lang === "ar" ? "أُلغي الطلب وأُعيدت الكمية المحجوزة" : "Order cancelled and reserved stock released");
      await load();
    } catch (error) {
      toast.error(commerceError(error, lang === "ar"));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <Layout><div className="container mx-auto px-4 py-20 text-center text-muted-foreground">{lang === "ar" ? "جارٍ تحميل الطلب..." : "Loading order..."}</div></Layout>;
  if (failed || !order) return <Layout><div className="container mx-auto max-w-md px-4 py-20 text-center"><h1 className="text-xl font-bold">{lang === "ar" ? "تعذّر عرض الطلب" : "Order unavailable"}</h1><p className="mt-2 text-sm text-muted-foreground">{lang === "ar" ? "تحقق من الرابط أو سجّل الدخول بالحساب صاحب الطلب." : "Check the link or sign in with the order owner's account."}</p><Button asChild className="mt-5"><Link to="/orders">{lang === "ar" ? "العودة لطلباتي" : "Back to orders"}</Link></Button></div></Layout>;

  const currentIdx = STAGES.indexOf(order.status as (typeof STAGES)[number]);
  const currency = lang === "ar" ? "د.أ" : "JOD";
  const cancellable = order.status === "pending" || order.status === "confirmed";

  return (
    <Layout>
      <div className="container mx-auto max-w-4xl px-4 py-6 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link to="/orders" className="text-sm text-accent hover:underline">← {lang === "ar" ? "كل الطلبات" : "All orders"}</Link>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" />{lang === "ar" ? "طباعة الفاتورة" : "Print invoice"}</Button>
        </div>
        <div className="mb-6 mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black" dir="ltr">{order.order_number}</h1>
            <p className="text-sm text-muted-foreground">{new Date(order.created_at).toLocaleString(lang === "ar" ? "ar-JO" : "en-US")}</p>
          </div>
          <Badge className="px-3 py-1 text-base">{STAGE_LABEL[order.status]?.[lang] || order.status}</Badge>
        </div>

        {order.status !== "cancelled" && (
          <section className="mb-6 rounded-2xl border bg-card p-4 shadow-card md:p-6">
            <h2 className="mb-5 font-bold">{lang === "ar" ? "مراحل التوصيل" : "Delivery timeline"}</h2>
            <div className="relative flex items-start justify-between">
              <div className="absolute inset-x-5 top-5 h-0.5 bg-muted" />
              <div className="absolute start-5 top-5 h-0.5 bg-accent transition-all" style={{ width: `${(Math.max(currentIdx, 0) / (STAGES.length - 1)) * 90}%` }} />
              {STAGES.map((stage, index) => {
                const Icon = STAGE_LABEL[stage].icon;
                const complete = index <= currentIdx;
                return (
                  <div key={stage} className="relative z-10 flex min-w-0 flex-1 flex-col items-center text-center">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-full ${complete ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}><Icon className="h-5 w-5" /></div>
                    <span className={`mt-2 text-[10px] sm:text-xs ${complete ? "font-semibold" : "text-muted-foreground"}`}>{STAGE_LABEL[stage][lang]}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-center text-xs text-muted-foreground">{lang === "ar" ? "يظهر أي تحديث فعلي في السجل أدناه؛ لا نعرض وقتاً تقديرياً غير مؤكد." : "Confirmed updates appear below; no unconfirmed arrival estimate is shown."}</p>
          </section>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-bold">{lang === "ar" ? "تفاصيل الشحن" : "Shipping"}</h2>
            <div className="space-y-1 text-sm"><div>{order.full_name}</div><div dir="ltr">{order.phone}</div><div className="text-muted-foreground">{order.city} — {order.address}</div><div className="text-muted-foreground">{lang === "ar" ? "الدفع:" : "Payment:"} {order.payment_method}</div></div>
          </section>
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-bold">{lang === "ar" ? "الفاتورة" : "Invoice"}</h2>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>{lang === "ar" ? "المجموع" : "Subtotal"}</span><span>{Number(order.subtotal).toFixed(2)} {currency}</span></div>
              {order.discount_amount > 0 && <div className="flex justify-between text-success"><span>{lang === "ar" ? "خصم" : "Discount"}</span><span>-{Number(order.discount_amount).toFixed(2)} {currency}</span></div>}
              <div className="flex justify-between"><span>{lang === "ar" ? "توصيل" : "Delivery"}</span><span>{Number(order.delivery_fee).toFixed(2)} {currency}</span></div>
              <div className="mt-2 flex justify-between border-t pt-2 text-base font-black"><span>{lang === "ar" ? "الإجمالي" : "Total"}</span><span className="text-accent">{Number(order.total).toFixed(2)} {currency}</span></div>
            </div>
          </section>
        </div>

        <section className="mt-4 rounded-2xl border bg-card p-5">
          <h2 className="mb-3 font-bold">{lang === "ar" ? "المنتجات" : "Items"}</h2>
          <div className="space-y-2 text-sm">{items.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b py-2 last:border-0"><span>{item.product_name} × {item.quantity}</span><span className="shrink-0 font-semibold">{Number(item.subtotal).toFixed(2)} {currency}</span></div>)}</div>
        </section>

        {tracking.length > 0 && (
          <section className="mt-4 rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-bold">{lang === "ar" ? "سجل الحالة" : "Status history"}</h2>
            <div className="space-y-3 text-sm">{tracking.map((track) => <div key={track.id} className="flex gap-3"><div className="mt-2 h-2 w-2 rounded-full bg-accent" /><div><div className="font-medium">{STAGE_LABEL[track.status]?.[lang] || track.status}</div>{track.note && <div className="text-xs text-muted-foreground">{track.note}</div>}<div className="text-xs text-muted-foreground">{new Date(track.created_at).toLocaleString(lang === "ar" ? "ar-JO" : "en-US")}</div></div></div>)}</div>
          </section>
        )}

        {cancellable && (
          <div className="mt-6 flex justify-end print:hidden">
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive"><XCircle className="h-4 w-4" />{lang === "ar" ? "إلغاء الطلب" : "Cancel order"}</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>{lang === "ar" ? "تأكيد إلغاء الطلب؟" : "Cancel this order?"}</AlertDialogTitle><AlertDialogDescription>{lang === "ar" ? "سيُلغى الطلب وتُعاد الكميات المحجوزة إلى المخزون. لا يمكن التراجع عن هذا الإجراء." : "The order will be cancelled and reserved quantities released. This cannot be undone."}</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>{lang === "ar" ? "الاحتفاظ بالطلب" : "Keep order"}</AlertDialogCancel><AlertDialogAction onClick={() => void confirmCancel()} disabled={cancelling} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{cancelling ? <LoaderCircle className="animate-spin" /> : null}{lang === "ar" ? "نعم، إلغاء الطلب" : "Yes, cancel order"}</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </Layout>
  );
}
