export type PasswordCheck = { key: "length" | "upper" | "lower" | "digit" | "symbol"; ok: boolean };

/** Rules a new password must meet: 8+ chars, upper, lower, digit, symbol. */
export function checkPassword(pw: string): { checks: PasswordCheck[]; score: number; valid: boolean } {
  const checks: PasswordCheck[] = [
    { key: "length", ok: pw.length >= 8 },
    { key: "upper", ok: /[A-Z]/.test(pw) },
    { key: "lower", ok: /[a-z]/.test(pw) },
    { key: "digit", ok: /\d/.test(pw) },
    { key: "symbol", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
  const score = checks.filter((c) => c.ok).length;
  return { checks, score, valid: score === checks.length };
}
