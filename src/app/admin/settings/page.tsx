'use client';

import { useEffect, useState } from 'react';
import AdminShell from '@/components/AdminShell';

interface SettingItem {
  key: string;
  value: unknown;
  updated_at: string;
}

export default function AdminSettingsPage() {
  const [items, setItems] = useState<SettingItem[]>([]);
  const [keyInput, setKeyInput] = useState('');
  const [valInput, setValInput] = useState('');

  async function load() {
    const res = await fetch('/api/admin/cms?section=settings', { cache: 'no-store' });
    const data = await res.json();
    setItems(data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function saveSetting(e: React.FormEvent) {
    e.preventDefault();
    if (!keyInput.trim()) return;
    let parsed: unknown = valInput;
    try {
      parsed = JSON.parse(valInput);
    } catch {
      parsed = { text: valInput };
    }
    await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'settings', key: keyInput, value: parsed }),
    });
    setKeyInput('');
    setValInput('');
    load();
  }

  return (
    <AdminShell title="Настройки сайта" subtitle="Глобальные параметры студии и контактов">
      <form onSubmit={saveSetting} className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 mb-6 space-y-3">
        <h2 className="font-serif text-lg">Добавить или обновить параметр</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Ключ (например: contacts)"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
          <input
            type="text"
            placeholder="JSON или текстовое значение"
            value={valInput}
            onChange={(e) => setValInput(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
          />
        </div>
        <button type="submit" className="px-5 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs">
          Сохранить параметр
        </button>
      </form>

      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl divide-y divide-[#EAE0D2]">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#81766C]">Настроек пока нет.</p>
        ) : (
          items.map((item) => (
            <div key={item.key} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-medium text-[#302722]">{item.key}</div>
                <pre className="text-[#81766C] mt-1 font-mono">{JSON.stringify(item.value)}</pre>
              </div>
              <span className="text-[#81766C]">{new Date(item.updated_at).toLocaleString('ru-RU')}</span>
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
