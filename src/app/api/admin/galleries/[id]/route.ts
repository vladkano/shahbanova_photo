import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { createServiceClient } from '@/lib/supabase/server';
import { logAdminAudit } from '@/lib/audit';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id } = await params;
  const supabase = createServiceClient();

  const { data: gallery, error } = await supabase
    .from('galleries')
    .select('*')
    .eq('id', id)
    .neq('status', 'deleted')
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!gallery) return NextResponse.json({ error: 'Галерея не найдена' }, { status: 404 });

  const [{ data: photos }, { data: accessLinks }, { data: uploadJobs }] = await Promise.all([
    supabase
      .from('photos')
      .select('*')
      .eq('gallery_id', id)
      .order('folder_order', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('gallery_access')
      .select('id, status, expires_at, created_at, revoked_at')
      .eq('gallery_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('upload_jobs')
      .select('*')
      .eq('gallery_id', id)
      .order('started_at', { ascending: false })
      .limit(50),
  ]);

  const photosWithUrls = await Promise.all(
    (photos || []).map(async (photo) => {
      let previewUrl: string | null = null;
      if (photo.preview_path) {
        const { data: signed } = await supabase.storage
          .from('previews')
          .createSignedUrl(photo.preview_path, 3600);
        previewUrl = signed?.signedUrl || null;
      }
      return { ...photo, previewUrl };
    })
  );

  return NextResponse.json({
    gallery,
    photos: photosWithUrls,
    accessLinks: accessLinks || [],
    uploadJobs: uploadJobs || [],
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const supabase = createServiceClient();

  const { data: existing } = await supabase
    .from('galleries')
    .select('*')
    .eq('id', id)
    .neq('status', 'deleted')
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: 'Галерея не найдена' }, { status: 404 });

  // Batch reorder photos
  if (Array.isArray(body.photoOrders)) {
    for (const item of body.photoOrders) {
      if (!item || typeof item.id !== 'string') continue;
      const patch: Record<string, number> = {};
      if (typeof item.sort_order === 'number') patch.sort_order = item.sort_order;
      if (typeof item.folder_order === 'number') patch.folder_order = item.folder_order;
      if (Object.keys(patch).length > 0) {
        await supabase.from('photos').update(patch).eq('id', item.id).eq('gallery_id', id);
      }
    }
    await logAdminAudit(admin.id, 'photos.reorder', 'gallery', id, { count: body.photoOrders.length });
    return NextResponse.json({ ok: true });
  }

  // Delete single photo
  if (typeof body.deletePhotoId === 'string') {
    const { data: photo } = await supabase
      .from('photos')
      .select('id, original_path, preview_path')
      .eq('id', body.deletePhotoId)
      .eq('gallery_id', id)
      .maybeSingle();

    if (photo) {
      if (photo.original_path) {
        await supabase.storage.from('originals').remove([photo.original_path]);
      }
      if (photo.preview_path) {
        await supabase.storage.from('previews').remove([photo.preview_path]);
      }
      if (existing.cover_photo_id === photo.id) {
        await supabase.from('galleries').update({ cover_photo_id: null }).eq('id', id);
      }
      await supabase.from('photos').delete().eq('id', photo.id).eq('gallery_id', id);
      await logAdminAudit(admin.id, 'photo.delete', 'photo', photo.id, { gallery_id: id });
    }
    return NextResponse.json({ ok: true });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.title === 'string') {
    const t = body.title.trim();
    if (!t) return NextResponse.json({ error: 'Название не может быть пустым' }, { status: 400 });
    updates.title = t;
  }
  if (body.client_name !== undefined) updates.client_name = body.client_name || null;
  if (body.description !== undefined) updates.description = body.description || null;
  if (body.shoot_date !== undefined) updates.shoot_date = body.shoot_date || null;
  if (body.cover_photo_id !== undefined) updates.cover_photo_id = body.cover_photo_id || null;
  if (typeof body.allow_download === 'boolean') updates.allow_download = body.allow_download;
  if (typeof body.download_zip_enabled === 'boolean') updates.download_zip_enabled = body.download_zip_enabled;
  if (typeof body.download_single_enabled === 'boolean') updates.download_single_enabled = body.download_single_enabled;
  if (typeof body.rights_confirmed === 'boolean') updates.rights_confirmed = body.rights_confirmed;

  if (typeof body.status === 'string') {
    const allowed = ['draft', 'uploading', 'published', 'closed', 'archived'];
    if (!allowed.includes(body.status)) {
      return NextResponse.json({ error: 'Недопустимый статус' }, { status: 400 });
    }

    if (body.status === 'published') {
      const nextTitle = typeof updates.title === 'string' ? updates.title : existing.title;
      const nextRights = typeof updates.rights_confirmed === 'boolean' ? updates.rights_confirmed : existing.rights_confirmed;

      const [{ count: readyPhotosCount }, { data: activeLinks }] = await Promise.all([
        supabase
          .from('photos')
          .select('id', { count: 'exact', head: true })
          .eq('gallery_id', id)
          .eq('upload_status', 'ready'),
        supabase
          .from('gallery_access')
          .select('id, expires_at')
          .eq('gallery_id', id)
          .eq('status', 'active'),
      ]);

      const now = Date.now();
      const hasValidLink = (activeLinks || []).some(
        (l) => !l.expires_at || new Date(l.expires_at).getTime() > now
      );

      const missing: string[] = [];
      if (!nextTitle?.trim()) missing.push('название галереи');
      if (!readyPhotosCount || readyPhotosCount < 1) missing.push('минимум 1 готовая фотография');
      if (!hasValidLink) missing.push('активная клиентская ссылка');
      if (!nextRights) missing.push('подтверждение прав на публикацию');

      if (missing.length > 0) {
        return NextResponse.json(
          { error: `Невозможно опубликовать: отсутствует ${missing.join(', ')}` },
          { status: 400 }
        );
      }

      updates.published_at = new Date().toISOString();
    }

    if (body.status === 'archived') {
      updates.archived_at = new Date().toISOString();
    }
    updates.status = body.status;
  }

  const { data: updated, error } = await supabase
    .from('galleries')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit(admin.id, 'gallery.update', 'gallery', id, { fields: Object.keys(updates) });
  return NextResponse.json({ gallery: updated });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const permanent = searchParams.get('permanent') === 'true';

  const supabase = createServiceClient();
  await supabase
    .from('gallery_access')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('gallery_id', id)
    .eq('status', 'active');

  if (permanent) {
    const { data: photos } = await supabase
      .from('photos')
      .select('original_path, preview_path')
      .eq('gallery_id', id);

    const origPaths = (photos || []).map((p) => p.original_path).filter(Boolean) as string[];
    const prevPaths = (photos || []).map((p) => p.preview_path).filter(Boolean) as string[];
    if (origPaths.length > 0) await supabase.storage.from('originals').remove(origPaths);
    if (prevPaths.length > 0) await supabase.storage.from('previews').remove(prevPaths);

    await supabase.from('galleries').delete().eq('id', id);
    await logAdminAudit(admin.id, 'gallery.delete_permanent', 'gallery', id, {});
  } else {
    await supabase
      .from('galleries')
      .update({ status: 'deleted', deleted_at: new Date().toISOString() })
      .eq('id', id);
    await logAdminAudit(admin.id, 'gallery.delete', 'gallery', id, {});
  }

  return NextResponse.json({ ok: true });
}
