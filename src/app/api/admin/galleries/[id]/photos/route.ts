import crypto from 'crypto';
import sharp from 'sharp';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { createServiceClient } from '@/lib/supabase/server';
import { logAdminAudit } from '@/lib/audit';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 });

  const { id: galleryId } = await params;
  const body = await req.json().catch(() => ({}));

  const originalPath = typeof body.original_path === 'string' ? body.original_path.trim() : '';
  const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
  const fileSize = Number(body.file_size || 0);
  const mimeType = typeof body.mime_type === 'string' ? body.mime_type.trim() : 'image/jpeg';
  const relativePath = typeof body.relative_path === 'string' ? body.relative_path.trim() : filename;
  const folderName = typeof body.folder_name === 'string' && body.folder_name.trim() ? body.folder_name.trim() : null;
  const folderOrder = Number.isFinite(Number(body.folder_order)) ? Number(body.folder_order) : 0;
  const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;

  if (!originalPath || !filename || fileSize <= 0) {
    return NextResponse.json({ error: 'Некорректные данные файла' }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(mimeType)) {
    return NextResponse.json({ error: 'Поддерживаются только JPEG, PNG и WebP' }, { status: 400 });
  }

  const supabase = createServiceClient();

  const { data: gallery } = await supabase
    .from('galleries')
    .select('id, cover_photo_id')
    .eq('id', galleryId)
    .neq('status', 'deleted')
    .maybeSingle();

  if (!gallery) {
    return NextResponse.json({ error: 'Галерея не найдена' }, { status: 404 });
  }

  const { data: job } = await supabase
    .from('upload_jobs')
    .insert({
      gallery_id: galleryId,
      filename,
      file_size: fileSize,
      status: 'processing',
    })
    .select('id')
    .single();

  let uploadedPreviewPath: string | null = null;

  try {
    const { data: fileBlob, error: downloadErr } = await supabase.storage
      .from('originals')
      .download(originalPath);

    if (downloadErr || !fileBlob) {
      throw new Error(downloadErr?.message || 'Не удалось прочитать оригинал из хранилища');
    }

    const buffer = Buffer.from(await fileBlob.arrayBuffer());
    const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    const { data: existingPhoto, error: duplicateCheckError } = await supabase
      .from('photos')
      .select('id')
      .eq('gallery_id', galleryId)
      .eq('sha256_checksum', sha256Checksum)
      .limit(1)
      .maybeSingle();

    if (duplicateCheckError) {
      throw new Error(`Ошибка проверки дубликатов: ${duplicateCheckError.message}`);
    }

    if (existingPhoto) {
      if (job?.id) {
        await supabase
          .from('upload_jobs')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
          })
          .eq('id', job.id);
      }

      return NextResponse.json({
        duplicate: true,
        photo_id: existingPhoto.id,
        message: 'Такая фотография уже есть в галерее',
      });
    }

    const oriented = sharp(buffer).rotate();
    const metadata = await oriented.metadata();
    const width = metadata.width || null;
    const height = metadata.height || null;

    const previewBuffer = await oriented
      .resize({ width: 1800, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();

    const previewId = crypto.randomUUID();
    uploadedPreviewPath = `${galleryId}/${previewId}.webp`;

    const { error: previewUploadErr } = await supabase.storage
      .from('previews')
      .upload(uploadedPreviewPath, previewBuffer, {
        contentType: 'image/webp',
        upsert: true,
      });

    if (previewUploadErr) {
      throw new Error(`Ошибка сохранения превью: ${previewUploadErr.message}`);
    }

    const { data: photo, error: insertErr } = await supabase
      .from('photos')
      .upsert(
        {
          gallery_id: galleryId,
          original_path: originalPath,
          preview_path: uploadedPreviewPath,
          filename,
          relative_path: relativePath,
          folder_name: folderName,
          folder_order: folderOrder,
          file_size: fileSize,
          mime_type: mimeType,
          width,
          height,
          sha256_checksum: sha256Checksum,
          backup_status: 'pending',
          sort_order: sortOrder,
          upload_status: 'ready',
        },
        { onConflict: 'gallery_id,original_path' }
      )
      .select()
      .single();

    if (insertErr || !photo) {
      throw new Error(insertErr?.message || 'Ошибка записи фотографии в базу');
    }

    await supabase.from('backup_queue').insert({ photo_id: photo.id });

    if (!gallery.cover_photo_id) {
      await supabase
        .from('galleries')
        .update({ cover_photo_id: photo.id })
        .eq('id', galleryId);
    }

    if (job?.id) {
      await supabase
        .from('upload_jobs')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', job.id);
    }

    const { data: signed } = await supabase.storage
      .from('previews')
      .createSignedUrl(uploadedPreviewPath, 3600);

    await logAdminAudit(admin.id, 'photo.upload', 'photo', photo.id, {
      gallery_id: galleryId,
      filename,
      folder_name: folderName,
    });

    return NextResponse.json({
      photo: { ...photo, previewUrl: signed?.signedUrl || null },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка обработки файла';
    if (uploadedPreviewPath) {
      await supabase.storage.from('previews').remove([uploadedPreviewPath]);
    }
    if (job?.id) {
      await supabase
        .from('upload_jobs')
        .update({
          status: 'failed',
          error_message: message,
          completed_at: new Date().toISOString(),
        })
        .eq('id', job.id);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
