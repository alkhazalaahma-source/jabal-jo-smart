DROP POLICY IF EXISTS "Public read suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Public read contractors" ON public.contractors;
DROP POLICY IF EXISTS "Public read providers" ON public.service_providers;
CREATE POLICY "Signed-in read suppliers" ON public.suppliers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in read contractors" ON public.contractors FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in read providers" ON public.service_providers FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.public_suppliers()
RETURNS TABLE (id uuid, name text, name_ar text, type text, category text, city text, logo_url text, description text, description_ar text, rating numeric, verified boolean, featured boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, name, name_ar, type, category, city, logo_url, description, description_ar, rating, verified, featured, created_at FROM public.suppliers
$$;
CREATE OR REPLACE FUNCTION public.public_contractors()
RETURNS TABLE (id uuid, name text, name_ar text, logo_url text, bio text, bio_ar text, specialties text[], regions text[], experience_years integer, completed_projects integer, rating numeric, rating_count integer, portfolio jsonb, verified boolean, featured boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, name, name_ar, logo_url, bio, bio_ar, specialties, regions, experience_years, completed_projects, rating, rating_count, portfolio, verified, featured, created_at FROM public.contractors
$$;
CREATE OR REPLACE FUNCTION public.public_service_providers()
RETURNS TABLE (id uuid, name text, name_ar text, specialty text, specialty_ar text, bio text, bio_ar text, city text, avatar_url text, rating numeric, rating_count integer, experience_years integer, verified boolean, featured boolean, hourly_rate numeric, service_slug text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, name, name_ar, specialty, specialty_ar, bio, bio_ar, city, avatar_url, rating, rating_count, experience_years, verified, featured, hourly_rate, service_slug, created_at FROM public.service_providers
$$;
GRANT EXECUTE ON FUNCTION public.public_suppliers(), public.public_contractors(), public.public_service_providers() TO anon, authenticated;