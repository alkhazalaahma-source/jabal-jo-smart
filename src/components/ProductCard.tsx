import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShoppingCart, ShieldCheck, LoaderCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { availableStock, commerceError } from "@/lib/commerce-rules";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export type Product = {
  id: string;
  name_ar: string;
  name_en: string;
  price: number;
  image_url: string | null;
  unit_ar: string | null;
  unit_en: string | null;
  verified: boolean | null;
  in_stock: boolean | null;
  stock_quantity?: number | null;
  reserved_quantity?: number | null;
  featured?: boolean | null;
  rating?: number | null;
  rating_count?: number | null;
  order_count?: number | null;
  created_at?: string | null;
};

export function ProductCard({ product }: { product: Product }) {
  const { t, lang } = useI18n();
  const { add, busy } = useCart();
  const [adding, setAdding] = useState(false);
  const name = lang === "ar" ? product.name_ar : product.name_en;
  const unit = lang === "ar" ? product.unit_ar : product.unit_en;
  const available = availableStock(product.stock_quantity, product.reserved_quantity ?? 0);
  const unavailable = product.in_stock === false || (product.stock_quantity !== undefined && available < 1);

  const optimize = (url: string, width: number) => {
    if (!url.includes("unsplash.com")) return url;
    return `${url.split("?")[0]}?auto=format&fit=crop&q=70&w=${width}`;
  };
  const imgSrc = product.image_url ? optimize(product.image_url, 400) : null;
  const imgSrcSet = product.image_url
    ? `${optimize(product.image_url, 300)} 300w, ${optimize(product.image_url, 500)} 500w, ${optimize(product.image_url, 800)} 800w`
    : undefined;

  const addToCart = async () => {
    if (adding || unavailable) return;
    setAdding(true);
    try {
      await add(product.id, 1);
      toast.success(lang === "ar" ? "تمت الإضافة للسلة" : "Added to cart");
    } catch (error) {
      toast.error(commerceError(error, lang === "ar"));
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="group overflow-hidden rounded-xl border bg-card shadow-card transition-all hover:-translate-y-1 hover:shadow-elegant">
      <Link to="/product/$id" params={{ id: product.id }} className="relative block aspect-square overflow-hidden bg-muted">
        {imgSrc ? (
          <img src={imgSrc} srcSet={imgSrcSet} sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw" alt={name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : <div className="h-full w-full bg-steel" aria-label={name} />}
        {product.featured && <span className="absolute start-2 top-2 rounded-md bg-accent px-2 py-1 text-xs font-bold text-accent-foreground">{t("featured")}</span>}
        {product.verified && <span className="absolute end-2 top-2 flex items-center gap-1 rounded-md bg-success px-2 py-1 text-xs text-success-foreground"><ShieldCheck className="h-3 w-3" /><span className="sr-only">{t("verified")}</span></span>}
      </Link>
      <div className="space-y-2 p-3">
        <Link to="/product/$id" params={{ id: product.id }}><h3 className="line-clamp-2 min-h-10 text-sm font-semibold transition-colors hover:text-accent">{name}</h3></Link>
        <div className="flex items-baseline justify-between gap-1">
          <div><span className="text-xl font-bold text-accent">{Number(product.price).toFixed(2)}</span><span className="ms-1 text-xs text-muted-foreground">{lang === "ar" ? "د.أ" : "JOD"}</span></div>
          <span className="text-xs text-muted-foreground">/ {unit}</span>
        </div>
        <Button className="w-full bg-primary hover:bg-primary/90" size="sm" disabled={adding || busy || unavailable} onClick={(event) => { event.preventDefault(); void addToCart(); }}>
          {adding ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
          {unavailable ? t("out_of_stock") : t("add_to_cart")}
        </Button>
      </div>
    </article>
  );
}
