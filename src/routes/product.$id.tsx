import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShieldCheck, Truck, Minus, Plus, ShoppingCart, ArrowLeft, LoaderCircle } from "lucide-react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductReviews } from "@/components/ProductReviews";
import { useI18n } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { availableStock, commerceError } from "@/lib/commerce-rules";
import { toast } from "sonner";

export const Route = createFileRoute("/product/$id")({
  head: () => ({
    meta: [
      { title: "تفاصيل المنتج وطلبه | JABAL" },
      { name: "description", content: "راجع سعر مادة البناء ووحدتها وتوفرها، ثم أضفها إلى السلة أو اطلبها من جبل." },
      { property: "og:title", content: "تفاصيل المنتج وطلبه | JABAL" },
      { property: "og:description", content: "السعر والتوفر والكمية والتقييمات في صفحة منتج واضحة وسريعة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProductDetail,
});

type P = {
  id: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price: number;
  image_url: string | null;
  unit_ar: string | null;
  unit_en: string | null;
  in_stock: boolean | null;
  verified: boolean | null;
  stock_quantity: number | null;
  reserved_quantity: number;
};

function ProductDetail() {
  const { id } = Route.useParams();
  const { lang, t } = useI18n();
  const { add, busy } = useCart();
  const nav = useNavigate();
  const [product, setProduct] = useState<P | null>(null);
  const [failed, setFailed] = useState(false);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setFailed(false);
    setProduct(null);
    supabase.from("products").select("id,name_ar,name_en,description_ar,description_en,price,image_url,unit_ar,unit_en,in_stock,verified,stock_quantity,reserved_quantity").eq("id", id).maybeSingle().then(({ data, error }) => {
      setProduct(data as P | null);
      setFailed(Boolean(error) || !data);
    });
  }, [id]);

  if (failed) return <Layout><div className="container px-4 py-20 text-center"><h1 className="text-xl font-bold">{lang === "ar" ? "المنتج غير متاح" : "Product unavailable"}</h1><Button asChild variant="outline" className="mt-4"><Link to="/marketplace">{t("back")}</Link></Button></div></Layout>;
  if (!product) return <Layout><div className="container py-20 text-center text-muted-foreground">{t("loading")}</div></Layout>;

  const name = lang === "ar" ? product.name_ar : product.name_en;
  const description = lang === "ar" ? product.description_ar : product.description_en;
  const unit = lang === "ar" ? product.unit_ar : product.unit_en;
  const available = availableStock(product.stock_quantity, product.reserved_quantity);
  const unavailable = product.in_stock === false || available < 1;

  const addProduct = async (goToCheckout: boolean) => {
    if (adding || unavailable) return;
    setAdding(true);
    try {
      await add(product.id, qty);
      if (goToCheckout) await nav({ to: "/checkout" });
      else toast.success(lang === "ar" ? "تمت الإضافة للسلة" : "Added to cart");
    } catch (error) {
      toast.error(commerceError(error, lang === "ar"));
    } finally {
      setAdding(false);
    }
  };

  return (
    <Layout>
      <div className="container mx-auto px-4 py-6 md:py-8">
        <Link to="/marketplace" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t("back")}</Link>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="aspect-square overflow-hidden rounded-2xl bg-muted">
            {product.image_url ? <img src={product.image_url.includes("unsplash.com") ? `${product.image_url.split("?")[0]}?auto=format&fit=crop&q=80&w=900` : product.image_url} alt={name} fetchPriority="high" decoding="async" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-steel" />}
          </div>
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {product.verified && <Badge className="bg-success text-success-foreground"><ShieldCheck className="h-3 w-3" />{t("verified")}</Badge>}
              {!unavailable ? <Badge variant="outline" className="border-success text-success">{lang === "ar" ? `متاح: ${available}` : `Available: ${available}`}</Badge> : <Badge variant="destructive">{t("out_of_stock")}</Badge>}
            </div>
            <h1 className="text-3xl font-black md:text-4xl">{name}</h1>
            <div className="flex items-baseline gap-2"><span className="text-4xl font-black text-accent">{Number(product.price).toFixed(2)}</span><span className="text-lg text-muted-foreground">{lang === "ar" ? "د.أ" : "JOD"} / {unit}</span></div>
            {description && <p className="leading-relaxed text-muted-foreground">{description}</p>}
            <div className="flex items-center gap-4">
              <span className="font-semibold">{t("quantity")}:</span>
              <div className="flex items-center rounded-lg border">
                <Button variant="ghost" size="icon" aria-label={lang === "ar" ? "تقليل الكمية" : "Decrease quantity"} onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1}><Minus className="h-4 w-4" /></Button>
                <span className="w-12 text-center font-bold">{qty}</span>
                <Button variant="ghost" size="icon" aria-label={lang === "ar" ? "زيادة الكمية" : "Increase quantity"} onClick={() => setQty(Math.min(available, qty + 1))} disabled={unavailable || qty >= available}><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button size="lg" className="flex-1 bg-primary" disabled={adding || busy || unavailable} onClick={() => void addProduct(false)}>{adding ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ShoppingCart className="h-5 w-5" />} {t("add_to_cart")}</Button>
              <Button size="lg" className="flex-1 bg-accent text-accent-foreground hover:bg-accent/90" disabled={adding || busy || unavailable} onClick={() => void addProduct(true)}>{t("buy_now")}</Button>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-muted p-4"><Truck className="h-5 w-5 text-accent" /><span className="text-sm">{lang === "ar" ? "تُراجع تفاصيل التوصيل والكمية عند تأكيد الطلب." : "Delivery and quantity are checked again at order confirmation."}</span></div>
          </div>
        </div>
        <ProductReviews productId={product.id} />
      </div>
    </Layout>
  );
}
