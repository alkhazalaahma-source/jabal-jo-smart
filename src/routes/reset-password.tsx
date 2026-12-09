import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordStrength } from "@/components/PasswordStrength";
import { checkPassword } from "@/lib/password-strength";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "تعيين كلمة مرور جديدة — JABAL" },
      { name: "description", content: "Set a new password for your JABAL account." },
      { property: "og:title", content: "تعيين كلمة مرور جديدة — JABAL" },
      { property: "og:description", content: "Set a new password for your JABAL account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

type Phase = "checking" | "ready" | "invalid" | "done";

function ResetPassword() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const nav = useNavigate();
  const [phase, setPhase] = useState<Phase>("checking");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (hash.get("error") || query.get("error")) { setPhase("invalid"); return; }
    const isRecovery = hash.get("type") === "recovery" || query.has("code");
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setPhase("ready");
    });
    const timer = window.setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setPhase((p) => (p !== "checking" ? p : data.session && isRecovery ? "ready" : "invalid"));
    }, 1500);
    return () => { sub.subscription.unsubscribe(); window.clearTimeout(timer); };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkPassword(pw).valid) return toast.error(ar ? "كلمة المرور لا تستوفي الشروط" : "Password doesn't meet the requirements");
    if (pw !== confirm) return toast.error(ar ? "كلمتا المرور غير متطابقتين" : "Passwords don't match");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setLoading(false); return toast.error(ar ? "تعذّر تحديث كلمة المرور. اطلب رابطاً جديداً." : "Couldn't update the password. Request a new link."); }
    await supabase.auth.signOut();
    setLoading(false);
    setPhase("done");
    window.setTimeout(() => nav({ to: "/auth" }), 2500);
  };

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12 max-w-md">
        <div className="bg-card border rounded-2xl p-8 shadow-elegant space-y-5">
          {phase === "checking" && <p className="text-center text-sm text-muted-foreground">{ar ? "جارٍ التحقق من الرابط…" : "Checking your link…"}</p>}
          {phase === "invalid" && (
            <div className="text-center space-y-3">
              <AlertTriangle className="h-12 w-12 mx-auto text-destructive" />
              <h1 className="text-xl font-bold">{ar ? "الرابط غير صالح أو منتهي" : "Link invalid or expired"}</h1>
              <p className="text-sm text-muted-foreground">{ar ? "قد يكون الرابط استُخدم مسبقاً أو انتهت صلاحيته. اطلب رابطاً جديداً." : "This link may have been used already or expired. Request a new one."}</p>
              <Button asChild className="bg-orange-grad text-accent-foreground"><Link to="/forgot-password">{ar ? "طلب رابط جديد" : "Request a new link"}</Link></Button>
            </div>
          )}
          {phase === "done" && (
            <div className="text-center space-y-3">
              <CheckCircle2 className="h-12 w-12 mx-auto text-accent" />
              <h1 className="text-xl font-bold">{ar ? "تم تغيير كلمة المرور" : "Password changed"}</h1>
              <p className="text-sm text-muted-foreground">{ar ? "سننقلك لتسجيل الدخول بكلمة المرور الجديدة." : "Taking you to sign in with your new password."}</p>
            </div>
          )}
          {phase === "ready" && (
            <form onSubmit={submit} className="space-y-4">
              <h1 className="text-xl font-bold">{ar ? "تعيين كلمة مرور جديدة" : "Set a new password"}</h1>
              <div><Label htmlFor="rp-new">{ar ? "كلمة المرور الجديدة" : "New password"}</Label><PasswordInput id="rp-new" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></div>
              <PasswordStrength value={pw} />
              <div><Label htmlFor="rp-confirm">{ar ? "تأكيد كلمة المرور" : "Confirm password"}</Label><PasswordInput id="rp-confirm" required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" /></div>
              <Button type="submit" disabled={loading} className="w-full bg-orange-grad text-accent-foreground hover:opacity-90">{loading ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ كلمة المرور" : "Save password")}</Button>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
}
