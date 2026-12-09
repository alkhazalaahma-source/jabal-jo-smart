import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { MailCheck } from "lucide-react";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "استعادة كلمة المرور — JABAL" },
      { name: "description", content: "Reset your JABAL account password." },
      { property: "og:title", content: "استعادة كلمة المرور — JABAL" },
      { property: "og:description", content: "Reset your JABAL account password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // Neutral result whatever happens, so the page never reveals whether an account exists.
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setLoading(false);
    setSent(true);
  };

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12 max-w-md">
        <div className="bg-card border rounded-2xl p-8 shadow-elegant space-y-5">
          {sent ? (
            <div className="text-center space-y-3">
              <MailCheck className="h-12 w-12 mx-auto text-accent" />
              <h1 className="text-xl font-bold">{ar ? "تفقّد بريدك" : "Check your email"}</h1>
              <p className="text-sm text-muted-foreground">
                {ar ? "إذا كان هذا البريد مسجلاً لدينا، فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة. الرابط يُستخدم مرة واحدة ولمدة محدودة." : "If this email is registered, you'll receive a link to set a new password. The link works once and expires after a short time."}
              </p>
              <Link to="/auth" className="text-sm text-accent font-medium">{ar ? "العودة لتسجيل الدخول" : "Back to sign in"}</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold">{ar ? "نسيت كلمة المرور؟" : "Forgot password?"}</h1>
                <p className="text-sm text-muted-foreground mt-1">{ar ? "أدخل بريدك المسجل وسنرسل لك رابط الاستعادة." : "Enter your registered email and we'll send a recovery link."}</p>
              </div>
              <div><Label htmlFor="fp-email">{ar ? "البريد الإلكتروني" : "Email"}</Label><Input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <Button type="submit" disabled={loading} className="w-full bg-orange-grad text-accent-foreground hover:opacity-90">{loading ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال رابط الاستعادة" : "Send recovery link")}</Button>
              <p className="text-center"><Link to="/auth" className="text-sm text-muted-foreground hover:text-foreground">{ar ? "العودة لتسجيل الدخول" : "Back to sign in"}</Link></p>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
}
