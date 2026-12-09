import { Check, X } from "lucide-react";
import { checkPassword } from "@/lib/password-strength";
import { useI18n } from "@/lib/i18n";

const LABELS = {
  length: { ar: "8 أحرف على الأقل", en: "At least 8 characters" },
  upper: { ar: "حرف كبير (A-Z)", en: "An uppercase letter" },
  lower: { ar: "حرف صغير (a-z)", en: "A lowercase letter" },
  digit: { ar: "رقم", en: "A number" },
  symbol: { ar: "رمز مثل ! @ #", en: "A symbol such as ! @ #" },
} as const;

export function PasswordStrength({ value }: { value: string }) {
  const { lang } = useI18n();
  const { checks, score } = checkPassword(value);
  const l = lang === "ar" ? "ar" : "en";
  const color = score <= 2 ? "bg-destructive" : score <= 4 ? "bg-accent" : "bg-primary";
  return (
    <div className="space-y-2">
      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div className={`h-full ${color} transition-all`} style={{ width: `${(score / 5) * 100}%` }} />
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
        {checks.map((c) => (
          <li key={c.key} className={`flex items-center gap-1 ${c.ok ? "text-foreground" : "text-muted-foreground"}`}>
            {c.ok ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0" />}
            {LABELS[c.key][l]}
          </li>
        ))}
      </ul>
    </div>
  );
}
