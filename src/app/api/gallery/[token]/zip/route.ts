import JSZip from 'jszip';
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
    .select('gallery_id, status, expires_at')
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
    .select('id, title, status, allow_download, download_zip_enabled, downloads_count')
    .eq('id', access.gallery_id)
    .maybeSingle();

  if (!gallery || gallery.status !== 'published') {
    return NextResponse.json({ error: CLOSED_MESSAGE }, { status: 403 });
  }
  if (!gallery.allow_download || !gallery.download_zip_enabled) {
    return NextResponse.json({ error: 'Скачивание архива отключено для этой галереи' }, { status: 403 });
  }

  const { data: photos } = await supabase
    .from('photos')
    .select('filename, folder_name, original_path')
    .eq('gallery_id', gallery.id)
    .eq('upload_status', 'ready')
    .order('folder_order', { ascending: true })
    .order('sort_order', { ascending: true });

  if (!photos || photos.length === 0) {
    return NextResponse.json({ error: 'Нет готовых фотографий для архива' }, { status: 404 });
  }

  const zip = new JSZip();
  for (const photo of photos) {
    const { data: blob } = await supabase.storage.from('originals').download(photo.original_path);
    if (!blob) continue;
    const buf = Buffer.from(await blob.arrayBuffer());
    const entryName = photo.folder_name ? `${photo.folder_name}/${photo.filename}` : photo.filename;
    zip.file(entryName, buf);
  }

  const archiveBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' });

  await supabase
    .from('galleries')
    .update({ downloads_count: (gallery.downloads_count || 0) + 1 })
    .eq('id', gallery.id);

  const safeTitle = (gallery.title || 'gallery').replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, '_');

  return new NextResponse(new Uint8Array(archiveBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(safeTitle)}.zip`,
      'Cache-Control': 'no-store',
    },
  });
}
