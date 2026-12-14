'use client';

import { useEffect, useState } from 'react';
import AdminShell from '@/components/AdminShell';
import { Trash2 } from 'lucide-react';

interface LeadItem {
  id: string;
  name: string;
  phone: string;
  message: string | null;
  created_at: string;
}

export default function AdminLeadsPage() {
  const [items, setItems] = useState<LeadItem[]>([]);

  async function load() {
    const res = await fetch('/api/admin/cms?section=leads', { cache: 'no-store' });
    const data = await res.json();
    setItems(data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    await fetch(`/api/admin/cms?section=leads&id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <AdminShell title="Заявки с сайта" subtitle="Обращения клиентов через форму обратной связи">
      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl divide-y divide-[#EAE0D2]">
        {items.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#81766C]">Заявок пока нет.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-5 flex items-start justify-between gap-4">
              <div>
                <div className="font-serif text-lg">{item.name}</div>
                <div className="text-xs text-[#A58B70] mt-0.5">{item.phone}</div>
                {item.message ? <p className="text-sm text-[#302722]/85 mt-2">{item.message}</p> : null}
                <div className="text-[11px] text-[#81766C] mt-2">
                  {new Date(item.created_at).toLocaleString('ru-RU')}
                </div>
              </div>
              <button type="button" onClick={() => remove(item.id)} className="p-2 text-red-700">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
