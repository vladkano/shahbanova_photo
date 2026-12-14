'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/AdminShell';
import { Plus, Search, FolderOpen } from 'lucide-react';

interface GalleryRow {
  id: string;
  title: string;
  client_name: string | null;
  shoot_date: string | null;
  status: string;
  views_count: number;
  downloads_count: number;
  updated_at: string;
  photos?: Array<{ count: number }>;
}

const STATUS_TABS = [
  { key: 'all', label: 'Все' },
  { key: 'draft', label: 'Черновики' },
  { key: 'published', label: 'Опубликованные' },
  { key: 'closed', label: 'Закрытые' },
  { key: 'archived', label: 'Архив' },
];

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-[#EAE0D2] text-[#302722]',
  uploading: 'bg-[#D8C8B6] text-[#302722]',
  published: 'bg-[#302722] text-[#F4EFE7]',
  closed: 'bg-[#81766C]/20 text-[#302722]',
  archived: 'bg-[#EAE0D2]/60 text-[#81766C]',
};

const STATUS_LABEL: Record<string, string> = {
  draft: 'Черновик',
  uploading: 'Загрузка',
  published: 'Опубликована',
  closed: 'Доступ закрыт',
  archived: 'Архив',
};

export default function AdminGalleriesPage() {
  const [galleries, setGalleries] = useState<GalleryRow[]>([]);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('updated_desc');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ status, q: query, sort });
    fetch(`/api/admin/galleries?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setGalleries(d.galleries || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, query, sort]);

  return (
    <AdminShell
      title="Клиентские галереи"
      subtitle="Создание фотосессий, загрузка оригиналов и управление доступом"
      actions={
        <Link
          href="/admin/galleries/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#302722] text-[#F4EFE7] text-xs uppercase tracking-[0.14em] hover:bg-[#302722]/90 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Создать галерею</span>
        </Link>
      }
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatus(t.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs border transition ${
                status === t.key
                  ? 'bg-[#302722] text-[#F4EFE7] border-[#302722]'
                  : 'bg-[#FFFFFF] text-[#302722] border-[#D8C8B6] hover:bg-[#EAE0D2]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#81766C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по названию или клиенту…"
              className="pl-9 pr-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#D8C8B6] text-xs w-60 focus:outline-none focus:border-[#302722]"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#D8C8B6] text-xs focus:outline-none focus:border-[#302722]"
          >
            <option value="updated_desc">По обновлению</option>
            <option value="created_desc">Сначала новые</option>
            <option value="shoot_desc">По дате съёмки</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-10 text-center text-sm text-[#81766C]">
          Загрузка списка галерей…
        </div>
      ) : galleries.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-12 text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-[#A58B70] mx-auto" />
          <p className="text-sm text-[#81766C]">Подходящих галерей не найдено.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {galleries.map((g) => {
            const count = g.photos?.[0]?.count ?? 0;
            return (
              <Link
                key={g.id}
                href={`/admin/galleries/${g.id}`}
                className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-5 hover:border-[#302722] transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] ${STATUS_BADGE[g.status] || 'bg-[#EAE0D2]'}`}>
                      {STATUS_LABEL[g.status] || g.status}
                    </span>
                    <span className="text-xs text-[#81766C]">{count} фото</span>
                  </div>
                  <h3 className="font-serif text-xl mt-3 text-[#302722]">{g.title}</h3>
                  {g.client_name ? <p className="text-xs text-[#81766C] mt-1">{g.client_name}</p> : null}
                </div>

                <div className="pt-3 border-t border-[#EAE0D2] flex items-center justify-between text-[11px] text-[#81766C]">
                  <span>{g.shoot_date || 'Дата не указана'}</span>
                  <span>Просм.: {g.views_count} · Ск.: {g.downloads_count}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
