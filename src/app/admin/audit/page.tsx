'use client';

import { useEffect, useState } from 'react';
import AdminShell from '@/components/AdminShell';

interface AuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export default function AdminAuditPage() {
  const [items, setItems] = useState<AuditItem[]>([]);

  useEffect(() => {
    fetch('/api/admin/cms?section=audit', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .catch(() => {});
  }, []);

  return (
    <AdminShell title="Журнал действий" subtitle="Аудит операций администратора в системе">
      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl divide-y divide-[#EAE0D2]">
        {items.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#81766C]">Записей аудита пока нет.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-medium text-[#302722]">{item.action}</span>
                <span className="text-[#81766C] ml-2">
                  [{item.entity_type}
                  {item.entity_id ? ` · ${item.entity_id.slice(0, 8)}…` : ''}]
                </span>
              </div>
              <span className="text-[#81766C]">{new Date(item.created_at).toLocaleString('ru-RU')}</span>
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
