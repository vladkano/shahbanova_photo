import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { data: pending } = await supabase
    .from('photos')
    .select('id, gallery_id, original_path, sha256_checksum')
    .eq('backup_status', 'pending')
    .limit(50);

  return new Response(JSON.stringify({ queued: pending?.length || 0 }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
