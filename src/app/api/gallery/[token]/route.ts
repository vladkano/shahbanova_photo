import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { hashGalleryToken } from '@/lib/tokens';

const CLOSED_MESSAGE = 'Доступ к этой галерее закрыт. Пожалуйста, свяжитесь с фотографом';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: CLOSED_MESSAGE }, { status: 403 });
  }

  const tokenHash = hashGalleryToken(token);
  const supabase = createServiceClient();

  const { data: access } = await supabase
    .from('gallery_access')
    .select('id, gallery_id, status, expires_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (
    !access ||
    access.status !== 'active' ||
    (access.expires_at && new Date(access.expires_at).getTime() <= Date.now())
  ) {
    return NextResponse.json({ error: CLOSED_MESSAGE }, { status: 403 });
  }

  const { data: gallery } = await supabase
    .from('galleries')
    .select('id, title, client_name, description, shoot_date, status, allow_download, download_zip_enabled, download_single_enabled, views_count')
    .eq('id', access.gallery_id)
    .maybeSingle();

  if (!gallery || gallery.status !== 'published') {
    return NextResponse.json({ error: CLOSED_MESSAGE }, { status: 403 });
  }

  await supabase
    .from('galleries')
    .update({
      views_count: (gallery.views_count || 0) + 1,
      last_accessed_at: new Date().toISOString(),
    })
    .eq('id', gallery.id);

  const { data: photos } = await supabase
    .from('photos')
    .select('id, filename, folder_name, folder_order, sort_order, width, height, preview_path, original_path')
    .eq('gallery_id', gallery.id)
    .eq('upload_status', 'ready')
    .order('folder_order', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  const allowSingle = gallery.allow_download && gallery.download_single_enabled;

  const items = await Promise.all(
    (photos || []).map(async (p) => {
      let previewUrl: string | null = null;
      let downloadUrl: string | null = null;

      if (p.preview_path) {
        const { data: prev } = await supabase.storage
          .from('previews')
          .createSignedUrl(p.preview_path, 3600);
        previewUrl = prev?.signedUrl || null;
      }

      if (allowSingle && p.original_path) {
        const { data: orig } = await supabase.storage
          .from('originals')
          .createSignedUrl(p.original_path, 3600, { download: p.filename });
        downloadUrl = orig?.signedUrl || null;
      }

      return {
        id: p.id,
        filename: p.filename,
        folder_name: p.folder_name,
        width: p.width,
        height: p.height,
        previewUrl,
        downloadUrl,
      };
    })
  );

  return NextResponse.json({
    gallery: {
      id: gallery.id,
      title: gallery.title,
      client_name: gallery.client_name,
      description: gallery.description,
      shoot_date: gallery.shoot_date,
      allow_download: gallery.allow_download,
      download_zip_enabled: gallery.allow_download && gallery.download_zip_enabled,
      download_single_enabled: allowSingle,
    },
    photos: items,
  });
}
