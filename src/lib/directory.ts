import { supabase } from "@/integrations/supabase/client";

type Dir = "suppliers" | "contractors" | "service_providers";
const RPC = { suppliers: "public_suppliers", contractors: "public_contractors", service_providers: "public_service_providers" } as const;

/** Public listings without phone/email/WhatsApp; contact details are owner/admin only. */
export async function loadDirectory<T>(table: Dir): Promise<T[]> {
  const res = await supabase.rpc(RPC[table]);
  const rows = ((res.data ?? []) as unknown as Array<T & { featured?: boolean | null; rating?: number | null }>);
  return [...rows].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || Number(b.rating ?? 0) - Number(a.rating ?? 0)) as T[];
}
