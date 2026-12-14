'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdminShell from '@/components/AdminShell';

export default function NewGalleryPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [shootDate, setShootDate] = useState('');
  const [description, setDescription] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Укажите название галереи');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/galleries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          client_name: clientName,
          shoot_date: shootDate || null,
          description,
          allow_download: allowDownload,
          rights_confirmed: rightsConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Ошибка создания');
        return;
      }
      router.push(`/admin/galleries/${data.gallery.id}`);
    } catch {
      setError('Сетевая ошибка');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminShell
      title="Новая галерея"
      subtitle="Создайте фотосессию, чтобы перейти к загрузке фотографий и настройке доступа"
      actions={
        <Link
          href="/admin/galleries"
          className="px-4 py-2 rounded-full border border-[#D8C8B6] text-xs hover:bg-[#EAE0D2] transition"
        >
          Назад к списку
        </Link>
      }
    >
      <form
        onSubmit={handleSubmit}
        className="max-w-2xl bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 lg:p-8 space-y-5"
      >
        {error ? (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        ) : null}

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#81766C] mb-1.5">
            Название фотосессии *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Например: Семья Ивановых — осенняя прогулка"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm focus:outline-none focus:border-[#302722]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#81766C] mb-1.5">
              Имя клиента
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Анна и Михаил"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm focus:outline-none focus:border-[#302722]"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#81766C] mb-1.5">
              Дата съёмки
            </label>
            <input
              type="date"
              value={shootDate}
              onChange={(e) => setShootDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm focus:outline-none focus:border-[#302722]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#81766C] mb-1.5">
            Приветствие для клиента
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Тёплое сопроводительное письмо для страницы галереи…"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm focus:outline-none focus:border-[#302722]"
          />
        </div>

        <div className="space-y-2.5 pt-2">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="rounded border-[#D8C8B6]"
            />
            <span>Разрешить клиенту скачивание оригиналов</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={rightsConfirmed}
              onChange={(e) => setRightsConfirmed(e.target.checked)}
              className="rounded border-[#D8C8B6]"
            />
            <span>Подтверждаю согласие на хранение и передачу фотографий клиенту</span>
          </label>
        </div>

        <div className="pt-3">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[#302722] text-[#F4EFE7] text-xs uppercase tracking-[0.14em] hover:bg-[#302722]/90 disabled:opacity-60 transition"
          >
            {saving ? 'Создаём…' : 'Создать и перейти к загрузке'}
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
