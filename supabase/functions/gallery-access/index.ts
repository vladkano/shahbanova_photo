import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set(['https://shahbanova.ru', 'https://www.shahbanova.ru', 'http://localhost:3000']);

function getCors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://shahbanova.ru';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  };
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const cors = getCors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method Not Allowed' }), { status: 405, headers: cors });

  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const page = Math.max(0, Number(body.page || 0));
  const limit = Math.min(60, Math.max(12, Number(body.limit || 36)));

  if (token.length < 24) {
    return new Response(JSON.stringify({ error: 'Недействительная ссылка' }), {
      status: 404,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const pepper = Deno.env.get('TOKEN_PEPPER');
  if (!pepper) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), { status: 500, headers: cors });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const tokenHash = await sha256Hex(`${pepper}:${token}`);

  const { data: access } = await supabase
    .from('gallery_access')
    .select('id, gallery_id, status, expires_at')
    .eq('token_hash', tokenHash)
    .eq('status', 'active')
    .maybeSingle();

  if (!access || (access.expires_at && new Date(access.expires_at) <= new Date())) {
    return new Response(JSON.stringify({ error: 'Срок действия ссылки истёк или доступ закрыт' }), {
      status: 403,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const { data: gallery } = await supabase
    .from('galleries')
    .select('id, title, description, shoot_date, cover_photo_id, status, allow_download, views_count')
    .eq('id', access.gallery_id)
    .single();

  if (!gallery || gallery.status !== 'published') {
    return new Response(JSON.stringify({ error: 'Галерея временно недоступна' }), {
      status: 403,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  await supabase
    .from('galleries')
    .update({ views_count: (gallery.views_count || 0) + 1, last_accessed_at: new Date().toISOString() })
    .eq('id', gallery.id);

  const { data: photos, count } = await supabase
    .from('photos')
    .select('id, original_path, preview_path, filename, width, height, file_size, sort_order', { count: 'exact' })
    .eq('gallery_id', gallery.id)
    .eq('upload_status', 'ready')
    .order('sort_order', { ascending: true })
    .range(page * limit, page * limit + limit - 1);

  const signedPhotos = await Promise.all(
    (photos || []).map(async (p) => {
      if (!p.preview_path) return null;
      const { data: prevSig } = await supabase.storage.from('previews').createSignedUrl(p.preview_path, 600);
      let origUrl: string | null = null;
      if (gallery.allow_download) {
        const { data: origSig } = await supabase.storage
          .from('originals')
          .createSignedUrl(p.original_path, 300, { download: p.filename });
        origUrl = origSig?.signedUrl || null;
      }
      return {
        id: p.id,
        filename: p.filename,
        width: p.width,
        height: p.height,
        file_size: p.file_size,
        preview_url: prevSig?.signedUrl || null,
        download_url: origUrl,
      };
    }),
  );

  return new Response(
    JSON.stringify({
      gallery: {
        id: gallery.id,
        title: gallery.title,
        description: gallery.description,
        shoot_date: gallery.shoot_date,
        cover_photo_id: gallery.cover_photo_id,
        allow_download: gallery.allow_download,
      },
      total: count || 0,
      page,
      limit,
      photos: signedPhotos.filter(Boolean),
    }),
    { headers: { ...cors, 'Content-Type': 'application/json' } },
  );
});
