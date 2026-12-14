import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { createServiceClient } from '@/lib/supabase/server';
import { generateGalleryToken } from '@/lib/tokens';
import { logAdminAudit } from '@/lib/audit';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id: galleryId } = await params;
  const body = await req.json().catch(() => ({}));
  const supabase = createServiceClient();

  if (body.revokePrevious) {
    await supabase
      .from('gallery_access')
      .update({ status: 'revoked', revoked_at: new Date().toISOString() })
      .eq('gallery_id', galleryId)
      .eq('status', 'active');
  }

  let expiresAt: string | null = null;
  const days = Number(body.expiresInDays || 0);
  if (days > 0) {
    expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
  }

  const { token, tokenHash } = generateGalleryToken();
  const { data: access, error } = await supabase
    .from('gallery_access')
    .insert({
      gallery_id: galleryId,
      token_hash: tokenHash,
      status: 'active',
      expires_at: expiresAt,
    })
    .select('id, status, expires_at, created_at, revoked_at')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit(admin.id, 'gallery.token_create', 'gallery', galleryId, {
    expires_at: expiresAt,
    revoke_previous: Boolean(body.revokePrevious),
  });

  return NextResponse.json({ shareUrl: `/gallery/${token}`, access });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id: galleryId } = await params;
  const { searchParams } = new URL(req.url);
  const accessId = searchParams.get('accessId');
  const supabase = createServiceClient();

  let query = supabase
    .from('gallery_access')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('gallery_id', galleryId)
    .eq('status', 'active');

  if (accessId) {
    query = query.eq('id', accessId);
  }

  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAdminAudit(admin.id, 'gallery.token_revoke', 'gallery', galleryId, { accessId });
  return NextResponse.json({ ok: true });
}
