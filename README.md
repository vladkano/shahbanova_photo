# FAMILY PHOTO JOURNAL — Система администрирования и клиентских фотогалерей

Полноценная серверная архитектура для сайта Екатерины Шахбановой на **Next.js 15 + Supabase (PostgreSQL, Auth, Private Storage, Edge Functions, TUS Resumable Upload)**.

## Этапы развёртывания
1. Создайте проект в Supabase и отключите публичную регистрацию (`Auth -> Providers -> Email -> Allow new users to sign up = OFF`). Создайте учётную запись Екатерины вручную и добавьте её `id` и `email` в таблицу `admin_users`.
2. Примените SQL-миграции по порядку:
   - `supabase/migrations/001_client_galleries.sql`
   - `supabase/migrations/002_storage_buckets.sql`
3. Разверните Edge Functions:
   - `supabase functions deploy gallery-access`
   - `supabase functions deploy process-photo`
   - `supabase functions deploy create-zip`
   - `supabase functions deploy backup-sync`
4. Заполните `.env.local` из `.env.example` (секретный `SUPABASE_SERVICE_ROLE_KEY` используется только на сервере).
5. Установите зависимости и запустите проект: `npm install && npm run dev`.

## Маршруты
- `/` — публичный сайт `FAMILY PHOTO JOURNAL`
- `/admin` — закрытая админ-панель Екатерины (вход по email/паролю, 2FA, восстановление пароля)
- `/admin/galleries`, `/admin/galleries/new`, `/admin/galleries/[id]` — управление фотосессиями, массовая TUS-загрузка, токены доступа и сроки действия
- `/gallery/[token]` — клиентский цифровой фотоальбом (`noindex, nofollow`, короткоживущие подписанные ссылки на превью/оригиналы, скачивание ZIP)
