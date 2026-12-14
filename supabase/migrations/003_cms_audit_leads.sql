-- Harden owner vs admin roles and add CMS, Contact Leads, Audit Logs & Backup Queue
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE id = auth.uid() AND role = 'owner'
  );
$$;

REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;

-- Prevent non-owners from elevating their own role or modifying admin_users
DROP POLICY IF EXISTS admin_users_self ON public.admin_users;
CREATE POLICY admin_users_read ON public.admin_users
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY admin_users_owner_manage ON public.admin_users
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  meta jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contact_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  message text,
  consent_accepted boolean NOT NULL DEFAULT false,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cms_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  category text NOT NULL DEFAULT 'О СЪЁМКЕ',
  title text NOT NULL,
  excerpt text,
  body text,
  cover_url text,
  published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cms_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL,
  shoot_type text,
  quote text NOT NULL,
  photo_url text,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.backup_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id uuid NOT NULL REFERENCES public.photos(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_admin_read ON public.admin_audit_logs FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY leads_admin_read ON public.contact_leads FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY settings_public_read ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY settings_admin_write ON public.site_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY articles_public_read ON public.cms_articles FOR SELECT TO anon, authenticated USING (published = true OR public.is_admin());
CREATE POLICY articles_admin_write ON public.cms_articles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY reviews_public_read ON public.cms_reviews FOR SELECT TO anon, authenticated USING (published = true OR public.is_admin());
CREATE POLICY reviews_admin_write ON public.cms_reviews FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY backup_queue_admin ON public.backup_queue FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
