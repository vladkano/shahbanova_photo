import { createSsrClient } from './supabase/server-ssr';
import { createServiceClient } from './supabase/server';

export async function requireAdmin(requiredRole: 'admin' | 'owner' = 'admin') {
  const ssr = await createSsrClient();
  const { data: { user } } = await ssr.auth.getUser();
  if (!user) return null;

  const service = createServiceClient();
  const { data: admin } = await service
    .from('admin_users')
    .select('id, email, role')
    .eq('id', user.id)
    .maybeSingle();

  if (!admin) return null;
  if (requiredRole === 'owner' && admin.role !== 'owner') return null;
  return admin;
}
