'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Images,
  FileText,
  MessageSquareHeart,
  Inbox,
  Settings,
  ScrollText,
  LogOut,
  ExternalLink,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/admin', label: 'Обзор', icon: LayoutDashboard, exact: true },
  { href: '/admin/galleries', label: 'Галереи', icon: Images },
  { href: '/admin/articles', label: 'Статьи', icon: FileText },
  { href: '/admin/reviews', label: 'Отзывы', icon: MessageSquareHeart },
  { href: '/admin/leads', label: 'Заявки', icon: Inbox },
  { href: '/admin/settings', label: 'Настройки', icon: Settings },
  { href: '/admin/audit', label: 'Журнал', icon: ScrollText },
];

export default function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F4EFE7] text-[#302722] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-64 shrink-0 bg-[#EAE0D2]/70 border-b lg:border-b-0 lg:border-r border-[#D8C8B6] flex flex-col justify-between">
        <div>
          <div className="px-6 py-6 border-b border-[#D8C8B6]">
            <Link href="/admin" className="block">
              <div className="font-serif tracking-[0.28em] text-lg text-[#302722]">SHAHBANOVA</div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#81766C] mt-1">
                CMS · Family Photo Journal
              </div>
            </Link>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(item.href + '/');
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition whitespace-nowrap ${
                    active
                      ? 'bg-[#302722] text-[#F4EFE7] font-medium'
                      : 'text-[#302722]/80 hover:bg-[#D8C8B6]/45'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#D8C8B6] hidden lg:flex flex-col gap-2">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-[#81766C] hover:text-[#302722] hover:bg-[#D8C8B6]/35 transition"
          >
            <span>Открыть сайт</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#81766C] hover:text-[#302722] hover:bg-[#D8C8B6]/35 transition text-left"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти из системы</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="bg-[#FFFFFF]/70 backdrop-blur border-b border-[#D8C8B6] px-6 lg:px-10 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl lg:text-3xl text-[#302722] font-normal">{title}</h1>
            {subtitle ? <p className="text-sm text-[#81766C] mt-1">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
        </header>

        <div className="p-6 lg:p-10 max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
