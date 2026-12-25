/**
 * صفحة 404.
 */
'use client';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
/** يظهر تلقائياً لأي مسار غير موجود أو عند استدعاء notFound(). */
export default function NotFound() {
  const { t } = useT();
  return (
    <div className="py-20 text-center">
      <h1 className="font-display text-4xl">{t("الصفحة دي مش موجودة")}</h1>
      <Link href="/menu" className="btn-primary mt-6">{t("شوف المنيو")}</Link>
    </div>
  );
}
