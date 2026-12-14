import { NextResponse } from 'next/server';
import { createSsrClient } from '@/lib/supabase/server-ssr';

export async function POST() {
  const ssr = await createSsrClient();
  await ssr.auth.signOut();
  return NextResponse.json({ ok: true });
}
