import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

const recentSubmissions = new Map<string, number>();

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true }); // Honeypot anti-spam
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const consent = Boolean(body.consent);

  if (!name || !phone || !consent) {
    return NextResponse.json(
      { error: 'Заполните имя, контакт и подтвердите согласие на обработку персональных данных.' },
      { status: 400 },
    );
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const ipHash = crypto.createHash('sha256').update(ip).digest('hex');
  const lastAt = recentSubmissions.get(ipHash) || 0;
  if (Date.now() - lastAt < 30_000) {
    return NextResponse.json({ error: 'Слишком частые запросы. Попробуйте через 30 секунд.' }, { status: 429 });
  }
  recentSubmissions.set(ipHash, Date.now());

  const supabase = createServiceClient();
  const { error: dbErr } = await supabase.from('contact_leads').insert({
    name,
    phone,
    message: message || null,
    consent_accepted: true,
    ip_hash: ipHash,
  });

  if (dbErr) {
    return NextResponse.json({ error: 'Не удалось сохранить заявку. Попробуйте позже.' }, { status: 500 });
  }

  const webhook = process.env.CONTACT_WEBHOOK_URL;
  if (webhook) {
    await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone, message, source: 'shahbanova.ru' }),
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
