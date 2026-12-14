'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, X, ChevronLeft, ChevronRight, Lock } from 'lucide-react';

interface ClientPhoto {
  id: string;
  filename: string;
  folder_name: string | null;
  width: number | null;
  height: number | null;
  previewUrl: string | null;
  downloadUrl: string | null;
}

interface ClientGallery {
  id: string;
  title: string;
  client_name: string | null;
  description: string | null;
  shoot_date: string | null;
  allow_download: boolean;
  download_zip_enabled: boolean;
  download_single_enabled: boolean;
}

export default function ClientGalleryView({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<ClientGallery | null>(null);
  const [photos, setPhotos] = useState<ClientPhoto[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('ALL');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/gallery/${encodeURIComponent(token)}`, {
          method: 'POST',
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data.error || 'Доступ к этой галерее закрыт. Пожалуйста, свяжитесь с фотографом');
          return;
        }
        if (!cancelled) {
          setGallery(data.gallery);
          setPhotos(data.photos || []);
        }
      } catch {
        if (!cancelled) setError('Не удалось загрузить галерею');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const p of photos) {
      if (p.folder_name) set.add(p.folder_name);
    }
    return Array.from(set);
  }, [photos]);

  const visiblePhotos = useMemo(() => {
    if (activeFolder === 'ALL') return photos;
    return photos.filter((p) => p.folder_name === activeFolder);
  }, [photos, activeFolder]);

  async function handleDownloadZip() {
    if (!gallery?.download_zip_enabled || downloadingZip) return;
    setDownloadingZip(true);
    try {
      const res = await fetch(`/api/gallery/${encodeURIComponent(token)}/zip`, { method: 'POST' });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${gallery.title || 'gallery'}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4EFE7] text-[#302722] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="font-serif tracking-[0.28em] text-xl">SHAHBANOVA</div>
          <p className="text-sm text-[#81766C]">Загружаем вашу фотогалерею…</p>
        </div>
      </div>
    );
  }

  if (error || !gallery) {
    return (
      <div className="min-h-screen bg-[#F4EFE7] text-[#302722] flex items-center justify-center px-6">
        <div className="max-w-md w-full bg-[#FFFFFF] border border-[#D8C8B6] rounded-2xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-[#EAE0D2] text-[#302722] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="font-serif tracking-[0.25em] text-base">SHAHBANOVA</div>
          <p className="text-sm leading-relaxed text-[#302722]">
            {error || 'Доступ к этой галерее закрыт. Пожалуйста, свяжитесь с фотографом'}
          </p>
        </div>
      </div>
    );
  }

  const activeLightbox = lightboxIdx !== null ? visiblePhotos[lightboxIdx] : null;

  return (
    <div className="min-h-screen bg-[#F4EFE7] text-[#302722]">
      <header className="border-b border-[#D8C8B6] bg-[#F4EFE7]/95 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="font-serif tracking-[0.28em] text-sm text-[#81766C]">SHAHBANOVA</div>
            <h1 className="font-serif text-2xl sm:text-3xl mt-1">{gallery.title}</h1>
            <div className="text-xs text-[#81766C] mt-1 flex flex-wrap gap-3">
              {gallery.client_name ? <span>{gallery.client_name}</span> : null}
              {gallery.shoot_date ? <span>{gallery.shoot_date}</span> : null}
              <span>{photos.length} кадров</span>
            </div>
          </div>

          {gallery.download_zip_enabled ? (
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#302722] text-[#F4EFE7] text-xs uppercase tracking-[0.14em] hover:bg-[#302722]/90 disabled:opacity-60 transition self-start sm:self-auto"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingZip ? 'Собираем архив…' : 'Скачать всё (ZIP)'}</span>
            </button>
          ) : null}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {gallery.description ? (
          <p className="max-w-2xl text-sm text-[#81766C] leading-relaxed mb-8">{gallery.description}</p>
        ) : null}

        {folders.length > 0 ? (
          <div className="flex flex-wrap gap-2 mb-8">
            <button
              type="button"
              onClick={() => setActiveFolder('ALL')}
              className={`px-4 py-1.5 rounded-full text-xs tracking-wide border transition ${
                activeFolder === 'ALL'
                  ? 'bg-[#302722] text-[#F4EFE7] border-[#302722]'
                  : 'bg-[#FFFFFF] text-[#302722] border-[#D8C8B6] hover:bg-[#EAE0D2]'
              }`}
            >
              Все фотографии ({photos.length})
            </button>
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => setActiveFolder(folder)}
                className={`px-4 py-1.5 rounded-full text-xs tracking-wide border transition ${
                  activeFolder === folder
                    ? 'bg-[#302722] text-[#F4EFE7] border-[#302722]'
                    : 'bg-[#FFFFFF] text-[#302722] border-[#D8C8B6] hover:bg-[#EAE0D2]'
                }`}
              >
                {folder}
              </button>
            ))}
          </div>
        ) : null}

        <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
          {visiblePhotos.map((photo, index) => (
            <div
              key={photo.id}
              className="break-inside-avoid group relative overflow-hidden rounded-xl bg-[#EAE0D2] border border-[#D8C8B6]/60"
            >
              {photo.previewUrl ? (
                <img
                  src={photo.previewUrl}
                  alt={photo.filename}
                  loading="lazy"
                  onClick={() => setLightboxIdx(index)}
                  className="w-full h-auto block cursor-pointer transition duration-500 group-hover:scale-[1.015]"
                />
              ) : null}
              {gallery.download_single_enabled && photo.downloadUrl ? (
                <a
                  href={photo.downloadUrl}
                  download={photo.filename}
                  className="absolute bottom-3 right-3 p-2.5 rounded-full bg-[#302722]/85 text-[#F4EFE7] opacity-0 group-hover:opacity-100 transition"
                  title="Скачать оригинал"
                >
                  <Download className="w-4 h-4" />
                </a>
              ) : null}
            </div>
          ))}
        </div>
      </main>

      {activeLightbox ? (
        <div className="fixed inset-0 z-50 bg-[#20201E]/95 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            className="absolute top-5 right-5 p-2 rounded-full bg-[#F4EFE7]/10 text-[#F4EFE7] hover:bg-[#F4EFE7]/20"
          >
            <X className="w-5 h-5" />
          </button>

          {lightboxIdx !== null && lightboxIdx > 0 ? (
            <button
              type="button"
              onClick={() => setLightboxIdx(lightboxIdx - 1)}
              className="absolute left-4 p-3 rounded-full bg-[#F4EFE7]/10 text-[#F4EFE7] hover:bg-[#F4EFE7]/20"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : null}

          {activeLightbox.previewUrl ? (
            <img
              src={activeLightbox.previewUrl}
              alt={activeLightbox.filename}
              className="max-h-[88vh] max-w-[90vw] object-contain rounded-lg"
            />
          ) : null}

          {lightboxIdx !== null && lightboxIdx < visiblePhotos.length - 1 ? (
            <button
              type="button"
              onClick={() => setLightboxIdx(lightboxIdx + 1)}
              className="absolute right-4 p-3 rounded-full bg-[#F4EFE7]/10 text-[#F4EFE7] hover:bg-[#F4EFE7]/20"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
