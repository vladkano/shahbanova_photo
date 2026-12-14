'use client';

import { useEffect, useState } from 'react';
import AdminShell from '@/components/AdminShell';
import { Trash2 } from 'lucide-react';

interface ReviewItem {
  id: string;
  client_name: string;
  shoot_type: string | null;
  quote: string;
  published: boolean;
}

export default function AdminReviewsPage() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [clientName, setClientName] = useState('');
  const [shootType, setShootType] = useState('');
  const [quote, setQuote] = useState('');

  async function load() {
    const res = await fetch('/api/admin/cms?section=reviews', { cache: 'no-store' });
    const data = await res.json();
    setItems(data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function createReview(e: React.FormEvent) {
    e.preventDefault();
    if (!clientName.trim() || !quote.trim()) return;
    await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'reviews', client_name: clientName, shoot_type: shootType, quote, published: true }),
    });
    setClientName('');
    setShootType('');
    setQuote('');
    load();
  }

  async function togglePublish(item: ReviewItem) {
    await fetch('/api/admin/cms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'reviews', id: item.id, published: !item.published }),
    });
    load();
  }

  async function remove(id: string) {
    await fetch(`/api/admin/cms?section=reviews&id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <AdminShell title="Отзывы клиентов" subtitle="Публикация отзывов о проведённых съёмках">
      <form onSubmit={createReview} className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 mb-6 space-y-3">
        <h2 className="font-serif text-lg">Добавить отзыв</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Имя клиента"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
          <input
            type="text"
            placeholder="Вид съёмки (например: Семейная съёмка)"
            value={shootType}
            onChange={(e) => setShootType(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
        </div>
        <textarea
          rows={2}
          placeholder="Текст отзыва"
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
        />
        <button type="submit" className="px-5 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs">
          Добавить отзыв
        </button>
      </form>

      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl divide-y divide-[#EAE0D2]">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#81766C]">Отзывов пока нет.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="font-serif text-lg">{item.client_name}</div>
                {item.shoot_type ? <div className="text-xs text-[#A58B70]">{item.shoot_type}</div> : null}
                <p className="text-xs text-[#81766C] mt-1">{item.quote}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => togglePublish(item)}
                  className="px-3 py-1 rounded-full border border-[#D8C8B6] text-xs"
                >
                  {item.published ? 'Скрыть' : 'Показать'}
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
