'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/AdminShell';
import { Plus, Images, Eye, Download, Inbox, ArrowRight } from 'lucide-react';

interface OverviewStats {
  totalGalleries: number;
  publishedGalleries: number;
  draftGalleries: number;
  closedGalleries: number;
  archivedGalleries: number;
  totalPhotos: number;
  totalViews: number;
  totalDownloads: number;
  totalLeads: number;
  totalArticles: number;
  totalReviews: number;
  recentAudit: Array<{ id: string; action: string; entity_type: string; created_at: string }>;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);

  useEffect(() => {
    fetch('/api/admin/cms?section=overview', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setStats(d.stats || null))
      .catch(() => {});
  }, []);

  return (
    <AdminShell
      title="Студия SHAHBANOVA"
      subtitle="Управление клиентскими фотогалереями, публикациями и заявками"
      actions={
        <Link
          href="/admin/galleries/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#302722] text-[#F4EFE7] text-xs uppercase tracking-[0.14em] hover:bg-[#302722]/90 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Новая галерея</span>
        </Link>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#81766C] text-xs uppercase tracking-wider">
            <span>Галереи</span>
            <Images className="w-4 h-4 text-[#A58B70]" />
          </div>
          <div className="font-serif text-3xl mt-2">{stats?.totalGalleries ?? '—'}</div>
          <div className="text-xs text-[#81766C] mt-1">
            Опубликовано: {stats?.publishedGalleries ?? 0} · Черновики: {stats?.draftGalleries ?? 0}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#81766C] text-xs uppercase tracking-wider">
            <span>Фотографии</span>
            <Eye className="w-4 h-4 text-[#A58B70]" />
          </div>
          <div className="font-serif text-3xl mt-2">{stats?.totalPhotos ?? '—'}</div>
          <div className="text-xs text-[#81766C] mt-1">Просмотров галерей: {stats?.totalViews ?? 0}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#81766C] text-xs uppercase tracking-wider">
            <span>Скачивания</span>
            <Download className="w-4 h-4 text-[#A58B70]" />
          </div>
          <div className="font-serif text-3xl mt-2">{stats?.totalDownloads ?? '—'}</div>
          <div className="text-xs text-[#81766C] mt-1">ZIP-архивы клиентов</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#81766C] text-xs uppercase tracking-wider">
            <span>Заявки</span>
            <Inbox className="w-4 h-4 text-[#A58B70]" />
          </div>
          <div className="font-serif text-3xl mt-2">{stats?.totalLeads ?? '—'}</div>
          <div className="text-xs text-[#81766C] mt-1">
            Статьи: {stats?.totalArticles ?? 0} · Отзывы: {stats?.totalReviews ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6">
          <h2 className="font-serif text-xl mb-4">Быстрый переход</h2>
          <div className="space-y-2.5">
            <Link
              href="/admin/galleries"
              className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4EFE7] hover:bg-[#EAE0D2] transition text-sm"
            >
              <span>Все клиентские галереи</span>
              <ArrowRight className="w-4 h-4 text-[#81766C]" />
            </Link>
            <Link
              href="/admin/galleries/new"
              className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4EFE7] hover:bg-[#EAE0D2] transition text-sm"
            >
              <span>Создать новую съёмку и загрузить папку</span>
              <ArrowRight className="w-4 h-4 text-[#81766C]" />
            </Link>
            <Link
              href="/admin/leads"
              className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4EFE7] hover:bg-[#EAE0D2] transition text-sm"
            >
              <span>Просмотреть заявки с сайта</span>
              <ArrowRight className="w-4 h-4 text-[#81766C]" />
            </Link>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-xl">Последние действия</h2>
            <Link href="/admin/audit" className="text-xs text-[#A58B70] hover:underline">
              Весь журнал
            </Link>
          </div>
          {!stats?.recentAudit?.length ? (
            <p className="text-sm text-[#81766C]">Событий пока нет.</p>
          ) : (
            <ul className="divide-y divide-[#EAE0D2]">
              {stats.recentAudit.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#302722]">{item.action}</span>
                  <span className="text-[#81766C]">
                    {new Date(item.created_at).toLocaleString('ru-RU')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
