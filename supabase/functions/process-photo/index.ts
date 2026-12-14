import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const { photo_id, gallery_id, original_path } = await req.json();
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Mark photo ready & enqueue backup replication without altering original binary
  const previewPath = `${gallery_id}/${photo_id}.webp`;
  await supabase
    .from('photos')
    .update({ upload_status: 'ready', preview_path: previewPath })
    .eq('id', photo_id);

  // Trigger independent backup worker (non-blocking)
  const backupEndpoint = Deno.env.get('BACKUP_ALERT_WEBHOOK_URL');
  if (backupEndpoint) {
    fetch(backupEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'replicate_original', gallery_id, photo_id, original_path }),
    }).catch(() => {});
  }

  return new Response(JSON.stringify({ ok: true, preview_path: previewPath }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
