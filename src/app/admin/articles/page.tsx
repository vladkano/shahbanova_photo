'use client';

import { useEffect, useState } from 'react';
import AdminShell from '@/components/AdminShell';
import { Trash2 } from 'lucide-react';

interface ArticleItem {
  id: string;
  slug: string;
  category: string;
  title: string;
  excerpt: string | null;
  published: boolean;
  created_at: string;
}

export default function AdminArticlesPage() {
  const [items, setItems] = useState<ArticleItem[]>([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('О СЪЁМКЕ');
  const [excerpt, setExcerpt] = useState('');

  async function load() {
    const res = await fetch('/api/admin/cms?section=articles', { cache: 'no-store' });
    const data = await res.json();
    setItems(data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function createArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !slug.trim()) return;
    await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'articles', title, slug, category, excerpt, published: true }),
    });
    setTitle('');
    setSlug('');
    setExcerpt('');
    load();
  }

  async function togglePublish(item: ArticleItem) {
    await fetch('/api/admin/cms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'articles', id: item.id, published: !item.published }),
    });
    load();
  }

  async function remove(id: string) {
    await fetch(`/api/admin/cms?section=articles&id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <AdminShell title="Статьи и журнал" subtitle="Материалы для раздела «Блог»">
      <form onSubmit={createArticle} className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 mb-6 space-y-3">
        <h2 className="font-serif text-lg">Добавить статью</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Заголовок"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
          <input
            type="text"
            placeholder="Slug (например: kak-prohodit-syomka)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
          <input
            type="text"
            placeholder="Категория"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
        </div>
        <textarea
          rows={2}
          placeholder="Краткое описание"
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
        />
        <button type="submit" className="px-5 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs">
          Опубликовать статью
        </button>
      </form>

      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl divide-y divide-[#EAE0D2]">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#81766C]">Статей пока нет.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#A58B70]">{item.category}</div>
                <div className="font-serif text-lg">{item.title}</div>
                <div className="text-xs text-[#81766C]">/{item.slug}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => togglePublish(item)}
                  className="px-3 py-1 rounded-full border border-[#D8C8B6] text-xs"
                >
                  {item.published ? 'Снять с публикации' : 'Опубликовать'}
                </button>
                <button type="button" onClick={() => remove(item.id)} className="p-2 text-red-700">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
