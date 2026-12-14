import type { Metadata } from 'next';
import ClientGalleryView from '@/components/ClientGalleryView';

export const metadata: Metadata = {
  title: 'Личная фотогалерея — SHAHBANOVA',
  robots: { index: false, follow: false },
};

export default async function ClientGalleryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ClientGalleryView token={token} />;
}
