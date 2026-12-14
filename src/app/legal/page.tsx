import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Правовая информация и обработка персональных данных — SHAHBANOVA',
};

export default function LegalPage() {
  return (
    <main className="min-h-screen bg-[#F4EFE7] text-[#302722] px-6 py-16 max-w-3xl mx-auto space-y-8">
      <h1 className="font-serif text-4xl">Правовые документы и защита данных</h1>
      <section className="space-y-2 text-sm text-[#77745F] leading-relaxed">
        <h2 className="font-serif text-2xl text-[#302722]">1. Политика конфиденциальности и файлы cookie</h2>
        <p>Персональные данные (имя, телефон, сообщение), передаваемые через форму обратной связи на shahbanova.ru, используются исключительно для ответа на запрос о фотосъёмке. Технические cookie применяются только для работы закрытой административной сессии.</p>
      </section>
      <section className="space-y-2 text-sm text-[#77745F] leading-relaxed">
        <h2 className="font-serif text-2xl text-[#302722]">2. Хранение и удаление фотографий в клиентских галереях</h2>
        <p>Оригиналы и превью клиентских съёмок размещаются в закрытом облачном хранилище без публичной индексации. Доступ открывается только по уникальному токену и может быть отозван или удалён по запросу клиента.</p>
      </section>
    </main>
  );
}
