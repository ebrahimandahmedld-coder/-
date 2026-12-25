/**
 * صفحة السلة (/cart): تعديل الكميات والحذف وإفراغ السلة. الضريبة والتوصيل تُحسب في صفحة الدفع من السيرفر.
 */
'use client';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { formatPrice } from '@/lib/format';
import { useCart, useHydrated } from '@/lib/store';

/**
 * تنتظر useHydrated() قبل العرض لأن السلة تأتي من localStorage.
 */
export default function CartPage() {
  const { t, locale } = useT();
  const hydrated = useHydrated();
  const { lines, setQty, remove, clear } = useCart();
  if (!hydrated) return <div className="card h-48 animate-pulse bg-line/40" aria-busy />;
  if (lines.length === 0) return (
    <div className="py-20 text-center">
      <h1 className="font-display text-3xl">{t("السلة فاضية")}</h1>
      <p className="mt-2 text-muted">{t("ضيف أصناف من المنيو وابدأ طلبك.")}</p>
      <Link href="/menu" className="btn-primary mt-6">{t("شوف المنيو")}</Link>
    </div>
  );
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl text-brand">{t("السلة")}</h1>
        <button onClick={clear} className="text-sm text-muted hover:text-danger">{t("إفراغ السلة")}</button>
      </div>
      <ul className="mt-6 divide-y divide-line card">
        {lines.map((l) => (
          <li key={l.key} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <Link href={`/menu/${l.slug}`} className="font-semibold hover:text-brand">{l.name}</Link>
              <p className="text-sm text-muted">{[l.variantName, ...l.addonNames].filter(Boolean).join(' + ') || t("بدون إضافات")}</p>
            </div>
            <div className="flex items-center rounded-lg border border-line">
              <button className="px-3 py-1.5" onClick={() => setQty(l.key, l.quantity - 1)} aria-label={t("تقليل")}>−</button>
              <span className="w-8 text-center">{l.quantity}</span>
              <button className="px-3 py-1.5" onClick={() => setQty(l.key, l.quantity + 1)} aria-label={t("زيادة")}>+</button>
            </div>
            <p className="w-28 text-end font-bold">{formatPrice(l.unitPrice * l.quantity, locale)}</p>
            <button onClick={() => remove(l.key)} className="text-sm text-muted hover:text-danger" aria-label={`${t('حذف')} ${l.name}`}>{t("حذف")}</button>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg">{t("الإجمالي الفرعي:")} <b>{formatPrice(subtotal, locale)}</b> <span className="text-sm text-muted">{t("(الضريبة والتوصيل تتحسب في الخطوة الجاية)")}</span></p>
        <Link href="/checkout" className="btn-primary">{t("إتمام الطلب")}</Link>
      </div>
    </div>
  );
}
