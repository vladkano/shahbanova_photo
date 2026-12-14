import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { createServiceClient } from '@/lib/supabase/server';
import { generateGalleryToken } from '@/lib/tokens';
import { logAdminAudit } from '@/lib/audit';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const q = (searchParams.get('q') || '').trim();
  const sort = searchParams.get('sort') || 'updated_desc';

  const supabase = createServiceClient();
  let query = supabase
    .from('galleries')
    .select('*, photos!photos_gallery_id_fkey(count)')
    .neq('status', 'deleted');

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }
  if (q) {
    query = query.or(`title.ilike.%${q}%,client_name.ilike.%${q}%`);
  }
  if (sort === 'created_desc') {
    query = query.order('created_at', { ascending: false });
  } else if (sort === 'shoot_desc') {
    query = query.order('shoot_date', { ascending: false, nullsFirst: false });
  } else {
    query = query.order('updated_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ galleries: data || [] });
}

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) return NextResponse.json({ error: 'Укажите название галереи' }, { status: 400 });

  const supabase = createServiceClient();
  const { data: gallery, error } = await supabase
    .from('galleries')
    .insert({
      title,
      client_name: typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim() : null,
      description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
      shoot_date: body.shoot_date || null,
      status: 'draft',
      allow_download: body.allow_download !== false,
      download_zip_enabled: body.download_zip_enabled !== false,
      download_single_enabled: body.download_single_enabled !== false,
      rights_confirmed: Boolean(body.rights_confirmed),
    })
    .select()
    .single();

  if (error || !gallery) {
    return NextResponse.json({ error: error?.message || 'Ошибка создания галереи' }, { status: 500 });
  }

  const { token, tokenHash } = generateGalleryToken();
  await supabase.from('gallery_access').insert({
    gallery_id: gallery.id,
    token_hash: tokenHash,
    status: 'active',
    expires_at: body.expires_at || null,
  });

  await logAdminAudit(admin.id, 'gallery.create', 'gallery', gallery.id, { title });

  return NextResponse.json({ gallery, shareUrl: `/gallery/${token}` });
}
