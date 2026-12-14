'use client';

import React, { useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter } from 'next/navigation';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMsg('Неверный email или пароль.');
      return;
    }
    router.push('/admin');
    router.refresh();
  }

  async function resetPassword() {
    if (!email) {
      setMsg('Введите email для сброса пароля.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin/login`,
    });
    setMsg(error ? 'Не удалось отправить письмо.' : 'Инструкция по сбросу пароля отправлена на email.');
  }

  return (
    <main className="min-h-screen bg-[#F4EFE7] text-[#302722] flex items-center justify-center px-6">
      <div className="w-full max-w-md border border-[#D8C8B6] bg-[#EAE0D2] p-8 space-y-5">
        <p className="text-xs tracking-[0.32em] uppercase text-[#77745F]">SHAHBANOVA · ADMIN</p>
        <h1 className="font-serif text-3xl">Вход для владельца</h1>
        <form onSubmit={signIn} className="space-y-4">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full border border-[#D8C8B6] bg-white px-4 py-3 text-sm" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль" className="w-full border border-[#D8C8B6] bg-white px-4 py-3 text-sm" />
          <button type="submit" className="w-full bg-[#302722] text-[#F4EFE7] py-3 text-xs uppercase tracking-[0.18em]">Войти</button>
        </form>
        <button type="button" onClick={resetPassword} className="text-xs underline text-[#77745F]">Восстановить пароль</button>
        {msg && <p className="text-xs text-[#9A6B54]">{msg}</p>}
      </div>
    </main>
  );
}
