'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatPrice } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useCart, useHydrated } from '@/lib/store';

const HIDE_ON = ['/cart', '/checkout', '/admin', '/login', '/register', '/payment'];

/** شريط سلة عائم على الموبايل: عدد الأصناف والإجمالي مع زر مباشر للسلة */
export default function MobileCartBar() {
  const { t, locale } = useT();
  const hydrated = useHydrated();
  const pathname = usePathname();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.quantity, 0));
  const total = useCart((s) => s.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0));
  if (!hydrated || count === 0 || HIDE_ON.some((p) => pathname.startsWith(p))) return null;
  return (
    <Link href="/cart" className="slide-up btn-primary fixed inset-x-3 bottom-3 z-30 justify-between shadow-lg sm:hidden">
      <span><span key={count} className="bump inline-block rounded-full bg-accent px-2 text-sm text-[rgb(22_24_29)]">{count}</span> {t('عنصر')}</span>
      <span>{t('عرض السلة')} · {formatPrice(total, locale)}</span>
    </Link>
  );
}
