-- FAMILY PHOTO JOURNAL: PostgreSQL Schema & Strict RLS Policies
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 7.1 admin_users
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- Helper: verify authenticated user is an active admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE id = auth.uid()
  );
$$;

-- 7.2 galleries
CREATE TABLE IF NOT EXISTS public.galleries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  client_name text,
  description text,
  shoot_date date,
  cover_photo_id uuid,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'uploading', 'published', 'closed', 'archived', 'deleted')),
  allow_download boolean NOT NULL DEFAULT true,
  rights_confirmed boolean NOT NULL DEFAULT false,
  views_count integer NOT NULL DEFAULT 0,
  downloads_count integer NOT NULL DEFAULT 0,
  last_accessed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz
);

-- 7.3 photos
CREATE TABLE IF NOT EXISTS public.photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  original_path text NOT NULL,
  preview_path text,
  filename text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  width integer,
  height integer,
  sha256_checksum text,
  backup_status text NOT NULL DEFAULT 'pending' CHECK (backup_status IN ('pending', 'synced', 'failed')),
  sort_order integer NOT NULL DEFAULT 0,
  upload_status text NOT NULL DEFAULT 'pending'
    CHECK (upload_status IN ('pending', 'uploading', 'ready', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gallery_id, original_path)
);

ALTER TABLE public.galleries
  ADD CONSTRAINT fk_galleries_cover_photo
  FOREIGN KEY (cover_photo_id) REFERENCES public.photos(id) ON DELETE SET NULL;

-- 7.4 gallery_access (stores SHA-256 token hash only, never plaintext token)
CREATE TABLE IF NOT EXISTS public.gallery_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

-- 7.5 upload_jobs
CREATE TABLE IF NOT EXISTS public.upload_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  filename text NOT NULL,
  file_size bigint NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'uploading', 'processing', 'completed', 'failed')),
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

-- 7.6 download_jobs
CREATE TABLE IF NOT EXISTS public.download_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES public.galleries(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'building', 'ready', 'failed', 'expired')),
  archive_path text,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_galleries_status_updated ON public.galleries(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_gallery_order ON public.photos(gallery_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_gallery_access_hash ON public.gallery_access(token_hash) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_upload_jobs_gallery ON public.upload_jobs(gallery_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_download_jobs_gallery ON public.download_jobs(gallery_id, created_at DESC);

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_galleries_updated ON public.galleries;
CREATE TRIGGER trg_galleries_updated
  BEFORE UPDATE ON public.galleries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Enable RLS on all tables (deny-by-default for anon/public)
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.galleries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.download_jobs ENABLE ROW LEVEL SECURITY;

-- Admin-only policies (clients access galleries strictly via Edge Functions / server-side token verification)
CREATE POLICY admin_users_self ON public.admin_users FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY galleries_admin ON public.galleries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY photos_admin ON public.photos FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY gallery_access_admin ON public.gallery_access FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY upload_jobs_admin ON public.upload_jobs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY download_jobs_admin ON public.download_jobs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
