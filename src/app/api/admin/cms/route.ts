import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { createServiceClient } from '@/lib/supabase/server';
import { logAdminAudit } from '@/lib/audit';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const section = searchParams.get('section') || 'overview';
  const supabase = createServiceClient();

  if (section === 'overview') {
    const [
      { data: galleries },
      { count: photosCount },
      { count: leadsCount },
      { count: articlesCount },
      { count: reviewsCount },
      { data: recentAudit },
    ] = await Promise.all([
      supabase.from('galleries').select('id, status, views_count, downloads_count').neq('status', 'deleted'),
      supabase.from('photos').select('id', { count: 'exact', head: true }).eq('upload_status', 'ready'),
      supabase.from('contact_leads').select('id', { count: 'exact', head: true }),
      supabase.from('cms_articles').select('id', { count: 'exact', head: true }),
      supabase.from('cms_reviews').select('id', { count: 'exact', head: true }),
      supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(8),
    ]);

    const list = galleries || [];
    const stats = {
      totalGalleries: list.length,
      publishedGalleries: list.filter((g) => g.status === 'published').length,
      draftGalleries: list.filter((g) => g.status === 'draft').length,
      closedGalleries: list.filter((g) => g.status === 'closed').length,
      archivedGalleries: list.filter((g) => g.status === 'archived').length,
      totalPhotos: photosCount || 0,
      totalViews: list.reduce((acc, g) => acc + (g.views_count || 0), 0),
      totalDownloads: list.reduce((acc, g) => acc + (g.downloads_count || 0), 0),
      totalLeads: leadsCount || 0,
      totalArticles: articlesCount || 0,
      totalReviews: reviewsCount || 0,
      recentAudit: recentAudit || [],
    };
    return NextResponse.json({ stats });
  }

  if (section === 'articles') {
    const { data, error } = await supabase.from('cms_articles').select('*').order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  }

  if (section === 'reviews') {
    const { data, error } = await supabase.from('cms_reviews').select('*').order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  }

  if (section === 'leads') {
    const { data, error } = await supabase.from('contact_leads').select('*').order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  }

  if (section === 'settings') {
    const { data, error } = await supabase.from('site_settings').select('*').order('key', { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  }

  if (section === 'audit') {
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data || [] });
  }

  return NextResponse.json({ error: 'Неизвестный раздел' }, { status: 400 });
}

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const section = body.section;
  const supabase = createServiceClient();

  if (section === 'articles') {
    const { data, error } = await supabase
      .from('cms_articles')
      .insert({
        slug: body.slug,
        category: body.category || 'О СЪЁМКЕ',
        title: body.title,
        excerpt: body.excerpt || null,
        body: body.body || null,
        cover_url: body.cover_url || null,
        published: Boolean(body.published),
        published_at: body.published ? new Date().toISOString() : null,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAdminAudit(admin.id, 'article.create', 'cms_article', data.id, { title: data.title });
    return NextResponse.json({ item: data });
  }

  if (section === 'reviews') {
    const { data, error } = await supabase
      .from('cms_reviews')
      .insert({
        client_name: body.client_name,
        shoot_type: body.shoot_type || null,
        quote: body.quote,
        photo_url: body.photo_url || null,
        published: Boolean(body.published),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAdminAudit(admin.id, 'review.create', 'cms_review', data.id, { client_name: data.client_name });
    return NextResponse.json({ item: data });
  }

  if (section === 'settings') {
    const key = typeof body.key === 'string' ? body.key.trim() : '';
    if (!key) return NextResponse.json({ error: 'Укажите ключ настройки' }, { status: 400 });
    const { data, error } = await supabase
      .from('site_settings')
      .upsert({ key, value: body.value ?? {}, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAdminAudit(admin.id, 'settings.upsert', 'site_settings', key, {});
    return NextResponse.json({ item: data });
  }

  return NextResponse.json({ error: 'Создание не поддерживается' }, { status: 400 });
}

export async function PATCH(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const section = body.section;
  const id = body.id;
  if (!id) return NextResponse.json({ error: 'Не указан id' }, { status: 400 });

  const supabase = createServiceClient();
  if (section === 'articles') {
    const { data, error } = await supabase
      .from('cms_articles')
      .update({
        published: Boolean(body.published),
        published_at: body.published ? new Date().toISOString() : null,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAdminAudit(admin.id, 'article.toggle_publish', 'cms_article', id, { published: body.published });
    return NextResponse.json({ item: data });
  }

  if (section === 'reviews') {
    const { data, error } = await supabase
      .from('cms_reviews')
      .update({ published: Boolean(body.published) })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAdminAudit(admin.id, 'review.toggle_publish', 'cms_review', id, { published: body.published });
    return NextResponse.json({ item: data });
  }

  return NextResponse.json({ error: 'Обновление не поддерживается' }, { status: 400 });
}

export async function DELETE(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const section = searchParams.get('section');
  const id = searchParams.get('id');
  if (!section || !id) return NextResponse.json({ error: 'Не указаны параметры' }, { status: 400 });

  const supabase = createServiceClient();
  const tableMap: Record<string, string> = {
    articles: 'cms_articles',
    reviews: 'cms_reviews',
    leads: 'contact_leads',
  };
  const table = tableMap[section];
  if (!table) return NextResponse.json({ error: 'Удаление не поддерживается' }, { status: 400 });

  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit(admin.id, `${section}.delete`, table, id, {});
  return NextResponse.json({ ok: true });
}
