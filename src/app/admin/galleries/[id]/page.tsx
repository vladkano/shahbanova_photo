'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import * as tus from 'tus-js-client';
import { createBrowserClient } from '@supabase/ssr';
import AdminShell from '@/components/AdminShell';
import {
  Upload,
  FolderUp,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Star,
  Copy,
  Link2,
  CheckCircle2,
  AlertCircle,
  Eye,
  Archive,
  Lock,
  Globe,
  X,
} from 'lucide-react';

interface GalleryDetail {
  id: string;
  title: string;
  client_name: string | null;
  description: string | null;
  shoot_date: string | null;
  cover_photo_id: string | null;
  status: string;
  allow_download: boolean;
  download_zip_enabled: boolean;
  download_single_enabled: boolean;
  rights_confirmed: boolean;
  views_count: number;
  downloads_count: number;
}

interface PhotoItem {
  id: string;
  filename: string;
  relative_path: string | null;
  folder_name: string | null;
  folder_order: number;
  sort_order: number;
  width: number | null;
  height: number | null;
  file_size: number;
  upload_status: string;
  previewUrl: string | null;
}

interface AccessLink {
  id: string;
  status: string;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

type QueueStatus = 'queued' | 'uploading' | 'processing' | 'done' | 'error' | 'cancelled';

interface QueueItem {
  uid: string;
  file: File;
  relativePath: string;
  folderName: string | null;
  folderOrder: number;
  sortOrder: number;
  bytesUploaded: number;
  bytesTotal: number;
  status: QueueStatus;
  error?: string;
}

const QUEUE_STATUS_LABEL: Record<QueueStatus, string> = {
  queued: 'Ожидает загрузки',
  uploading: 'Загружается',
  processing: 'Обрабатывается',
  done: 'Загружено',
  error: 'Ошибка',
  cancelled: 'Отменено',
};

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_CONCURRENT_WORKERS = 4;

export default function AdminGalleryWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const galleryId = params.id;

  const [gallery, setGallery] = useState<GalleryDetail | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [accessLinks, setAccessLinks] = useState<AccessLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Editable metadata state
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [shootDate, setShootDate] = useState('');
  const [description, setDescription] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [downloadZip, setDownloadZip] = useState(true);
  const [downloadSingle, setDownloadSingle] = useState(true);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  // Upload queue state
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const activeWorkersRef = useRef(0);
  const tusUploadsRef = useRef<Map<string, tus.Upload>>(new Map());
  const queueRef = useRef<QueueItem[]>([]);
  queueRef.current = queue;

  // Links & preview modal state
  const [latestShareUrl, setLatestShareUrl] = useState<string | null>(null);
  const [expiresInDays, setExpiresInDays] = useState<string>('30');
  const [previewPhoto, setPreviewPhoto] = useState<PhotoItem | null>(null);
  const [dragPhotoId, setDragPhotoId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const loadGallery = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/galleries/${galleryId}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Не удалось загрузить галерею' });
        return;
      }
      const g: GalleryDetail = data.gallery;
      setGallery(g);
      setTitle(g.title);
      setClientName(g.client_name || '');
      setShootDate(g.shoot_date || '');
      setDescription(g.description || '');
      setAllowDownload(g.allow_download);
      setDownloadZip(g.download_zip_enabled);
      setDownloadSingle(g.download_single_enabled);
      setRightsConfirmed(g.rights_confirmed);
      setPhotos(data.photos || []);
      setAccessLinks(data.accessLinks || []);
    } finally {
      setLoading(false);
    }
  }, [galleryId]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  const startTusUpload = useCallback(
    async (item: QueueItem) => {
      try {
        const browserSupabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
        const {
          data: { session },
        } = await browserSupabase.auth.getSession();

        if (!session?.access_token) {
          throw new Error('Сессия истекла. Обновите страницу.');
        }

        const cleanRel = item.relativePath.replace(/^\/+/, '').replace(/[^a-zA-Z0-9а-яА-Я._/-]+/g, '_');
        const objectPath = `${galleryId}/${Date.now()}_${cleanRel}`;

        await new Promise<void>((resolve, reject) => {
          const upload = new tus.Upload(item.file, {
            endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
            retryDelays: [0, 2000, 5000, 10000],
            chunkSize: 6 * 1024 * 1024,
            headers: {
              authorization: `Bearer ${session.access_token}`,
              'x-upsert': 'true',
            },
            uploadDataDuringCreation: true,
            removeFingerprintOnSuccess: true,
            metadata: {
              bucketName: 'originals',
              objectName: objectPath,
              contentType: item.file.type || 'image/jpeg',
              cacheControl: '3600',
            },
            onError: (err) => {
              reject(err);
            },
            onProgress: (bytesUploaded, bytesTotal) => {
              setQueue((prev) =>
                prev.map((q) =>
                  q.uid === item.uid
                    ? { ...q, bytesUploaded, bytesTotal, status: 'uploading' }
                    : q
                )
              );
            },
            onSuccess: async () => {
              tusUploadsRef.current.delete(item.uid);
              setQueue((prev) =>
                prev.map((q) =>
                  q.uid === item.uid
                    ? { ...q, bytesUploaded: q.bytesTotal, status: 'processing' }
                    : q
                )
              );

              try {
                const res = await fetch(`/api/admin/galleries/${galleryId}/photos`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    original_path: objectPath,
                    filename: item.file.name,
                    file_size: item.file.size,
                    mime_type: item.file.type || 'image/jpeg',
                    relative_path: item.relativePath,
                    folder_name: item.folderName,
                    folder_order: item.folderOrder,
                    sort_order: item.sortOrder,
                  }),
                });
                const data = await res.json();

if (!res.ok) {
  throw new Error(data.error || 'Ошибка серверной обработки');
}

if (!data.duplicate && data.photo) {
  setPhotos((prev) =>
    prev.some((photo) => photo.id === data.photo.id)
      ? prev
      : [...prev, data.photo]
  );
} else if (data.duplicate) {
  setNotice({
    type: 'ok',
    text: `Фотография «${item.file.name}» уже есть в галерее. Повтор не добавлен.`,
  });
} else {
  throw new Error('Сервер вернул некорректный ответ');
}

setQueue((prev) =>
  prev.map((q) =>
    q.uid === item.uid ? { ...q, status: 'done' } : q
  )
);

resolve();
              } catch (err) {
                reject(err);
              }
            },
          });

          tusUploadsRef.current.set(item.uid, upload);
          upload.start();
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Ошибка загрузки';
        setQueue((prev) =>
          prev.map((q) =>
            q.uid === item.uid ? { ...q, status: 'error', error: message } : q
          )
        );
      }
    },
    [galleryId, supabaseAnonKey, supabaseUrl]
  );


const pumpQueue = useCallback(() => {
  if (isPausedRef.current) return;

  while (activeWorkersRef.current < MAX_CONCURRENT_WORKERS) {
    const next = queueRef.current.find((q) => q.status === 'queued');
    if (!next) break;

    // Сразу резервируем файл, чтобы следующий вызов
    // pumpQueue не смог запустить его повторно.
    queueRef.current = queueRef.current.map((q) =>
      q.uid === next.uid ? { ...q, status: 'uploading' } : q
    );

    activeWorkersRef.current += 1;

    setQueue(queueRef.current);

    startTusUpload(next).finally(() => {
      activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1);
      pumpQueue();
    });
  }
}, [startTusUpload]);


  const enqueueFiles = useCallback(
  (fileList: FileList | File[]) => {
    const arr = Array.from(fileList).filter((f) =>
      ALLOWED_TYPES.has(f.type)
    );

    if (arr.length === 0) {
      setNotice({
        type: 'err',
        text: 'Выберите изображения в формате JPEG, PNG или WebP',
      });
      return;
    }

    const folderIndexMap = new Map<string, number>();
    let nextFolderIdx = 1;

    const baseSort = photos.length + queueRef.current.length;

    const items: QueueItem[] = arr.map((file, idx) => {
      const rawRel =
        (file as File & { webkitRelativePath?: string })
          .webkitRelativePath || file.name;

      const parts = rawRel.split('/').filter(Boolean);
      const folderName =
        parts.length > 1 ? parts.slice(0, -1).join('/') : null;

      let folderOrder = 0;

      if (folderName) {
        if (!folderIndexMap.has(folderName)) {
          folderIndexMap.set(folderName, nextFolderIdx++);
        }
        folderOrder = folderIndexMap.get(folderName)!;
      }

      return {
        uid: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        relativePath: rawRel,
        folderName,
        folderOrder,
        sortOrder: baseSort + idx,
        bytesUploaded: 0,
        bytesTotal: file.size,
        status: 'queued',
      };
    });

    // Сначала синхронно обновляем ref.
    queueRef.current = [...queueRef.current, ...items];

    // Затем обновляем состояние React.
    setQueue(queueRef.current);

    setTimeout(() => pumpQueue(), 20);
  },
  [photos.length, pumpQueue]
);

  function togglePause() {
    const next = !isPaused;
    setIsPaused(next);
    isPausedRef.current = next;
    if (next) {
      tusUploadsRef.current.forEach((u) => u.abort());
    } else {
      setQueue((prev) =>
        prev.map((q) => (q.status === 'uploading' ? { ...q, status: 'queued' } : q))
      );
      setTimeout(() => pumpQueue(), 20);
    }
  }

  function retryFailed() {
    setQueue((prev) =>
      prev.map((q) => (q.status === 'error' ? { ...q, status: 'queued', error: undefined } : q))
    );
    setTimeout(() => pumpQueue(), 20);
  }

  function clearCompleted() {
    setQueue((prev) => prev.filter((q) => q.status !== 'done' && q.status !== 'cancelled'));
  }

  async function saveMetadata(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch(`/api/admin/galleries/${galleryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        client_name: clientName,
        shoot_date: shootDate || null,
        description,
        allow_download: allowDownload,
        download_zip_enabled: downloadZip,
        download_single_enabled: downloadSingle,
        rights_confirmed: rightsConfirmed,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: 'err', text: data.error || 'Ошибка сохранения' });
      return;
    }
    setGallery(data.gallery);
    setNotice({ type: 'ok', text: 'Настройки фотосессии сохранены' });
  }

  async function updateStatus(nextStatus: string) {
    setNotice(null);
    const res = await fetch(`/api/admin/galleries/${galleryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: 'err', text: data.error || 'Не удалось изменить статус' });
      return;
    }
    setGallery(data.gallery);
    setNotice({ type: 'ok', text: `Статус обновлён: ${nextStatus}` });
  }

  async function setCoverPhoto(photoId: string) {
    const res = await fetch(`/api/admin/galleries/${galleryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cover_photo_id: photoId }),
    });
    const data = await res.json();
    if (res.ok) {
      setGallery(data.gallery);
      setNotice({ type: 'ok', text: 'Обложка галереи обновлена' });
    }
  }

  async function deletePhoto(photoId: string) {
    const res = await fetch(`/api/admin/galleries/${galleryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deletePhotoId: photoId }),
    });
    if (res.ok) {
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    }
  }

  async function handlePhotoDrop(targetId: string) {
    if (!dragPhotoId || dragPhotoId === targetId) return;
    const oldIdx = photos.findIndex((p) => p.id === dragPhotoId);
    const newIdx = photos.findIndex((p) => p.id === targetId);
    if (oldIdx === -1 || newIdx === -1) return;

    const reordered = [...photos];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    const withOrders = reordered.map((p, idx) => ({ ...p, sort_order: idx }));
    setPhotos(withOrders);
    setDragPhotoId(null);

    await fetch(`/api/admin/galleries/${galleryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photoOrders: withOrders.map((p) => ({ id: p.id, sort_order: p.sort_order })),
      }),
    });
  }

  async function createNewLink(revokePrevious: boolean) {
    const res = await fetch(`/api/admin/galleries/${galleryId}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        revokePrevious,
        expiresInDays: Number(expiresInDays || 0),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      const fullUrl = `${window.location.origin}${data.shareUrl}`;
      setLatestShareUrl(fullUrl);
      await loadGallery();
      setNotice({ type: 'ok', text: 'Создана новая клиентская ссылка' });
    }
  }

  async function revokeLink(accessId: string) {
    const res = await fetch(`/api/admin/galleries/${galleryId}/token?accessId=${accessId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadGallery();
      setNotice({ type: 'ok', text: 'Ссылка отозвана' });
    }
  }

  async function deleteGallery() {
    if (!confirm('Удалить галерею в корзину? Активные клиентские ссылки будут отозваны.')) return;
    const res = await fetch(`/api/admin/galleries/${galleryId}`, { method: 'DELETE' });
    if (res.ok) {
      router.push('/admin/galleries');
    }
  }

  const totalBytes = useMemo(() => queue.reduce((a, b) => a + b.bytesTotal, 0), [queue]);
  const uploadedBytes = useMemo(() => queue.reduce((a, b) => a + b.bytesUploaded, 0), [queue]);
  const overallPercent = totalBytes > 0 ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100)) : 0;

  const activeLinkCount = useMemo(
    () =>
      accessLinks.filter(
        (l) => l.status === 'active' && (!l.expires_at || new Date(l.expires_at).getTime() > Date.now())
      ).length,
    [accessLinks]
  );

  const readyPhotosCount = useMemo(
    () => photos.filter((p) => p.upload_status === 'ready').length,
    [photos]
  );

  if (loading || !gallery) {
    return (
      <AdminShell title="Загрузка галереи…">
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-10 text-center text-sm text-[#81766C]">
          Загружаем данные фотосессии…
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      title={gallery.title}
      subtitle={`Статус: ${gallery.status} · Фотографий: ${readyPhotosCount} · Просмотров: ${gallery.views_count} · Скачиваний: ${gallery.downloads_count}`}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/galleries"
            className="px-3.5 py-2 rounded-full border border-[#D8C8B6] text-xs hover:bg-[#EAE0D2]"
          >
            К списку
          </Link>
          {gallery.status !== 'published' ? (
            <button
              type="button"
              onClick={() => updateStatus('published')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs hover:bg-[#302722]/90"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Опубликовать</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateStatus('closed')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#A58B70] text-[#FFFFFF] text-xs"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Закрыть доступ</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => updateStatus('archived')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D8C8B6] text-xs hover:bg-[#EAE0D2]"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>В архив</span>
          </button>
          <button
            type="button"
            onClick={deleteGallery}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-300 text-red-700 text-xs hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Удалить</span>
          </button>
        </div>
      }
    >
      {notice ? (
        <div
          className={`mb-6 px-4 py-3 rounded-xl text-xs flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Block 2: Metadata & Settings */}
        <form
          onSubmit={saveMetadata}
          className="lg:col-span-2 bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-serif text-xl">Информация о фотосессии</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#81766C] mb-1">Название *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#81766C] mb-1">Клиент</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#81766C] mb-1">Дата съёмки</label>
              <input
                type="date"
                value={shootDate}
                onChange={(e) => setShootDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#81766C] mb-1">Описание</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
              <span>Разрешить скачивание</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={downloadZip} onChange={(e) => setDownloadZip(e.target.checked)} />
              <span>Разрешить скачивание ZIP</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={downloadSingle} onChange={(e) => setDownloadSingle(e.target.checked)} />
              <span>Разрешить скачивание по одному</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={rightsConfirmed} onChange={(e) => setRightsConfirmed(e.target.checked)} />
              <span>Права на публикацию подтверждены</span>
            </label>
          </div>

          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs uppercase tracking-wider hover:bg-[#302722]/90"
          >
            Сохранить изменения
          </button>
        </form>

        {/* Block 6 & 7: Publication Checklist & Links */}
        <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-xl mb-3">Готовность к публикации</h2>
            <ul className="space-y-1.5 text-xs">
              <li className={title.trim() ? 'text-emerald-700' : 'text-[#81766C]'}>
                {title.trim() ? '✓' : '○'} Указано название
              </li>
              <li className={readyPhotosCount > 0 ? 'text-emerald-700' : 'text-[#81766C]'}>
                {readyPhotosCount > 0 ? '✓' : '○'} Загружены фотографии ({readyPhotosCount})
              </li>
              <li className={activeLinkCount > 0 ? 'text-emerald-700' : 'text-[#81766C]'}>
                {activeLinkCount > 0 ? '✓' : '○'} Активная клиентская ссылка ({activeLinkCount})
              </li>
              <li className={rightsConfirmed ? 'text-emerald-700' : 'text-[#81766C]'}>
                {rightsConfirmed ? '✓' : '○'} Подтверждены права
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#EAE0D2] space-y-3">
            <h3 className="font-serif text-lg">Доступ для клиента</h3>
            <div className="flex items-center gap-2">
              <select
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#F4EFE7] border border-[#D8C8B6] text-xs"
              >
                <option value="0">Бессрочно</option>
                <option value="14">14 дней</option>
                <option value="30">30 дней</option>
                <option value="90">90 дней</option>
              </select>
              <button
                type="button"
                onClick={() => createNewLink(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#302722] text-[#F4EFE7] text-xs"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Создать ссылку</span>
              </button>
            </div>

            {latestShareUrl ? (
              <div className="p-3 rounded-xl bg-[#F4EFE7] border border-[#D8C8B6] text-xs space-y-2">
                <div className="break-all font-mono text-[11px]">{latestShareUrl}</div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(latestShareUrl)}
                  className="inline-flex items-center gap-1 text-[#A58B70] hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Скопировать ссылку</span>
                </button>
              </div>
            ) : null}

            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {accessLinks.map((l) => (
                <div key={l.id} className="flex items-center justify-between text-[11px] py-1 border-b border-[#EAE0D2]">
                  <span>
                    {l.status === 'active' ? 'Активна' : 'Отозвана'}
                    {l.expires_at ? ` · до ${new Date(l.expires_at).toLocaleDateString('ru-RU')}` : ''}
                  </span>
                  {l.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => revokeLink(l.id)}
                      className="text-red-700 hover:underline"
                    >
                      Отозвать
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Block 3 & 4: TUS Uploader (4 workers + folder support) */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) enqueueFiles(e.dataTransfer.files);
        }}
        className="bg-[#FFFFFF] border-2 border-dashed border-[#D8C8B6] rounded-2xl p-6 lg:p-8 mb-8"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl">Загрузка оригиналов (TUS · 4 потока)</h2>
            <p className="text-xs text-[#81766C] mt-1">
              Перетащите файлы сюда или выберите отдельные фотографии / целую папку с подпапками
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => e.target.files && enqueueFiles(e.target.files)}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
              className="hidden"
              onChange={(e) => e.target.files && enqueueFiles(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#302722] text-[#F4EFE7] text-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Выбрать файлы</span>
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#302722] text-[#302722] text-xs hover:bg-[#EAE0D2]"
            >
              <FolderUp className="w-3.5 h-3.5" />
              <span>Загрузить папку</span>
            </button>
          </div>
        </div>

        {queue.length > 0 ? (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#302722]">
                Общий прогресс: <strong>{overallPercent}%</strong> ({queue.filter((q) => q.status === 'done').length} из{' '}
                {queue.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EAE0D2] text-xs"
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{isPaused ? 'Продолжить' : 'Пауза'}</span>
                </button>
                <button
                  type="button"
                  onClick={retryFailed}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EAE0D2] text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Повторить ошибки</span>
                </button>
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="px-3 py-1 rounded-full border border-[#D8C8B6] text-xs"
                >
                  Очистить завершённые
                </button>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-[#EAE0D2] overflow-hidden">
              <div
                className="h-full bg-[#302722] transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-[#EAE0D2] border border-[#EAE0D2] rounded-xl bg-[#F4EFE7]/60">
              {queue.map((q) => {
                const pct = q.bytesTotal > 0 ? Math.round((q.bytesUploaded / q.bytesTotal) * 100) : 0;
                return (
                  <div key={q.uid} className="px-4 py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{q.relativePath}</div>
                      {q.error ? <div className="text-red-700 text-[11px]">{q.error}</div> : null}
                    </div>
                    <div className="shrink-0 text-[11px] text-[#81766C]">
                      {QUEUE_STATUS_LABEL[q.status]} {q.status === 'uploading' ? `(${pct}%)` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Block 5: Photo Grid with DnD Reorder, Cover & Preview */}
      <div className="bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-xl">Фотографии ({photos.length})</h2>
          <span className="text-xs text-[#81766C]">Перетаскивайте карточки для изменения порядка</span>
        </div>

        {photos.length === 0 ? (
          <p className="text-sm text-[#81766C] py-8 text-center">Фотографии ещё не загружены.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {photos.map((photo) => {
              const isCover = gallery.cover_photo_id === photo.id;
              return (
                <div
                  key={photo.id}
                  draggable
                  onDragStart={() => setDragPhotoId(photo.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handlePhotoDrop(photo.id)}
                  className={`group relative rounded-xl overflow-hidden border bg-[#F4EFE7] cursor-grab ${
                    isCover ? 'border-[#302722] ring-2 ring-[#A58B70]' : 'border-[#D8C8B6]'
                  }`}
                >
                  <div className="aspect-[4/5] bg-[#EAE0D2]">
                    {photo.previewUrl ? (
                      <img
                        src={photo.previewUrl}
                        alt={photo.filename}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="p-2 text-[11px] flex items-center justify-between gap-1">
                    <span className="truncate text-[#302722]">{photo.filename}</span>
                    {photo.folder_name ? (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#EAE0D2] text-[10px] text-[#81766C]">
                        {photo.folder_name}
                      </span>
                    ) : null}
                  </div>

                  <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(photo)}
                      className="p-1.5 rounded-full bg-[#302722]/85 text-[#F4EFE7]"
                      title="Просмотр"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverPhoto(photo.id)}
                      className={`p-1.5 rounded-full ${
                        isCover ? 'bg-[#A58B70] text-[#FFFFFF]' : 'bg-[#302722]/85 text-[#F4EFE7]'
                      }`}
                      title="Сделать обложкой"
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePhoto(photo.id)}
                      className="p-1.5 rounded-full bg-red-700/90 text-white"
                      title="Удалить"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewPhoto ? (
        <div className="fixed inset-0 z-50 bg-[#20201E]/90 flex items-center justify-center p-6">
          <button
            type="button"
            onClick={() => setPreviewPhoto(null)}
            className="absolute top-5 right-5 p-2 rounded-full bg-[#F4EFE7]/15 text-[#F4EFE7]"
          >
            <X className="w-5 h-5" />
          </button>
          {previewPhoto.previewUrl ? (
            <img
              src={previewPhoto.previewUrl}
              alt={previewPhoto.filename}
              className="max-h-[88vh] max-w-[90vw] object-contain rounded-lg"
            />
          ) : null}
        </div>
      ) : null}
    </AdminShell>
  );
}
