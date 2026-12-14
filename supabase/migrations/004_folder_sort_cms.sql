-- Add folder hierarchy & granular download controls for galleries and photos
ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS relative_path text,
  ADD COLUMN IF NOT EXISTS folder_name text,
  ADD COLUMN IF NOT EXISTS folder_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_photos_gallery_folder_sort
  ON public.photos(gallery_id, folder_order, sort_order, created_at);

ALTER TABLE public.galleries
  ADD COLUMN IF NOT EXISTS download_zip_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS download_single_enabled boolean NOT NULL DEFAULT true;
