import { createServiceClient } from '@/lib/supabase/server';

export async function logAdminAudit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null = null,
  meta: Record<string, unknown> = {}
) {
  try {
    const supabase = createServiceClient();
    await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      meta,
    });
  } catch {
    // Non-blocking audit logging
  }
}
