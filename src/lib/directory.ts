import { supabase } from "@/integrations/supabase/client";

type Dir = "suppliers" | "contractors" | "service_providers";
const RPC = { suppliers: "public_suppliers", contractors: "public_contractors", service_providers: "public_service_providers" } as const;

/** Signed-in users get full rows (with contact details); visitors get listings without phone/email. */
export async function loadDirectory<T>(table: Dir): Promise<T[]> {
  const { data: s } = await supabase.auth.getSession();
  const res = s.session
    ? await supabase.from(table).select("*")
    : await supabase.rpc(RPC[table]);
  const rows = ((res.data ?? []) as unknown as Array<T & { featured?: boolean | null; rating?: number | null }>);
  return [...rows].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || Number(b.rating ?? 0) - Number(a.rating ?? 0)) as T[];
}
