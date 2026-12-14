import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set(['https://shahbanova.ru', 'https://www.shahbanova.ru', 'http://localhost:3000']);

function getCors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://shahbanova.ru';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Cache-Control': 'no-store',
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
  const jobId = typeof body.job_id === 'string' ? body.job_id : null;
  const pepper = Deno.env.get('TOKEN_PEPPER');
  if (!pepper || token.length < 24) {
    return new Response(JSON.stringify({ error: 'Доступ запрещён' }), { status: 403, headers: cors });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const tokenHash = await sha256Hex(`${pepper}:${token}`);

  const { data: access } = await supabase
    .from('gallery_access')
    .select('gallery_id, status, expires_at')
    .eq('token_hash', tokenHash)
    .eq('status', 'active')
    .maybeSingle();

  if (!access || (access.expires_at && new Date(access.expires_at) <= new Date())) {
    return new Response(JSON.stringify({ error: 'Доступ запрещён' }), { status: 403, headers: cors });
  }

  const { data: gallery } = await supabase
    .from('galleries')
    .select('id, status, allow_download')
    .eq('id', access.gallery_id)
    .single();

  if (!gallery || gallery.status !== 'published' || !gallery.allow_download) {
    return new Response(JSON.stringify({ error: 'Скачивание отключено' }), { status: 403, headers: cors });
  }

  if (jobId) {
    // Always verify job belongs to this verified gallery_id
    const { data: job } = await supabase
      .from('download_jobs')
      .select('*')
      .eq('id', jobId)
      .eq('gallery_id', gallery.id)
      .single();
    if (!job) return new Response(JSON.stringify({ error: 'Задача не найдена' }), { status: 404, headers: cors });

    let downloadUrl: string | null = null;
    if (job.status === 'ready' && job.archive_path) {
      const { data: sig } = await supabase.storage.from('archives').createSignedUrl(job.archive_path, 900);
      downloadUrl = sig?.signedUrl || null;
    }
    return new Response(JSON.stringify({ job, downloadUrl }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const { data: active } = await supabase
    .from('download_jobs')
    .select('*')
    .eq('gallery_id', gallery.id)
    .in('status', ['queued', 'building'])
    .maybeSingle();

  if (active) {
    return new Response(JSON.stringify({ job: active }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const { data: created } = await supabase
    .from('download_jobs')
    .insert({
      gallery_id: gallery.id,
      status: 'queued',
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    })
    .select()
    .single();

  return new Response(JSON.stringify({ job: created }), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
