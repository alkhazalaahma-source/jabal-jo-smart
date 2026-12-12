import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Layout } from "@/components/Layout";
import { ProductCard, type Product } from "@/components/ProductCard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/marketplace")({
  validateSearch: (s: Record<string, unknown>): { q?: string; category?: string } => ({
    q: typeof s.q === "string" ? s.q : undefined,
    category: typeof s.category === "string" ? s.category : undefined,
  }),
  head: () => ({ meta: [{ title: "السوق — JABAL Marketplace" }, { name: "description", content: "تصفح مواد البناء وقارن المنتجات والأسعار المعروضة في سوق جبل الأردني." }, { property: "og:title", content: "السوق — JABAL Marketplace" }, { property: "og:description", content: "تصفح مواد البناء وقارن المنتجات والأسعار المعروضة في سوق جبل الأردني." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Marketplace,
});

type Cat = { id: string; slug: string; name_ar: string; name_en: string; icon: string | null };

function Marketplace() {
  const { lang, t } = useI18n();
  const { q: initQ = "", category: initCat = "" } = Route.useSearch();
  const [q, setQ] = useState(initQ);
  const [cat, setCat] = useState(initCat);
  const [sort, setSort] = useState("newest");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Cat[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { setQ(initQ); setCat(initCat); }, [initQ, initCat]);

  useEffect(() => {
    let active = true;
    supabase.from("categories").select("*").order("sort_order").then(({ data }) => { if (active) setCategories((data ?? []) as Cat[]); });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    let active = true;
    let query = supabase.from("products").select("*, category:categories!inner(slug)").order("created_at", { ascending: false });
    if (cat) query = query.eq("category.slug", cat);
    query.then(({ data, error }) => {
      if (!active) return;
      setLoadError(Boolean(error));
      setProducts((data ?? []) as unknown as Product[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [cat, attempt]);

  const filtered = useMemo(() => {
    let r = products;
    if (q) {
      const ql = q.toLowerCase();
      r = r.filter((p) => p.name_ar.toLowerCase().includes(ql) || p.name_en.toLowerCase().includes(ql));
    }
    if (sort === "newest") r = [...r].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    if (sort === "price_low") r = [...r].sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === "price_high") r = [...r].sort((a, b) => Number(b.price) - Number(a.price));
    return r;
  }, [products, q, sort]);

  return (
    <Layout>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl md:text-4xl font-black mb-6">{t("nav_market")}</h1>

        <div className="flex flex-col md:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input aria-label={lang === "ar" ? "البحث في المنتجات" : "Search products"} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search_placeholder")} className="ps-9" />
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger aria-label={lang === "ar" ? "ترتيب المنتجات" : "Sort products"} className="md:w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t("sort_newest")}</SelectItem>
              <SelectItem value="price_low">{t("sort_price_low")}</SelectItem>
              <SelectItem value="price_high">{t("sort_price_high")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap gap-2 mb-8">
          <Button type="button" variant="ghost" aria-pressed={cat === ""} className={cn(badgeVariants({ variant: cat === "" ? "default" : "outline" }), "h-auto gap-0 justify-start text-sm px-3 py-1", cat !== "" && "hover:bg-transparent hover:text-foreground")} onClick={() => setCat("")}>
            {t("filter_all")}
          </Button>
          {categories.map((c) => (
            <Button
              key={c.id}
              type="button"
              variant="ghost"
              aria-pressed={cat === c.slug}
              className={cn(badgeVariants({ variant: cat === c.slug ? "default" : "outline" }), "h-auto gap-0 justify-start text-sm px-3 py-1", cat !== c.slug && "hover:bg-transparent hover:text-foreground")}
              onClick={() => setCat(c.slug)}
            >
              {c.icon} {lang === "ar" ? c.name_ar : c.name_en}
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-20 text-muted-foreground">{t("loading")}</div>
        ) : loadError ? (
          <div role="alert" className="py-20 text-center">
            <p className="mb-4 text-muted-foreground">{lang === "ar" ? "تعذّر تحميل المنتجات. تحقق من الاتصال وحاول مجدداً." : "Products could not be loaded. Check your connection and try again."}</p>
            <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">{t("no_results")}</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </Layout>
  );
}
