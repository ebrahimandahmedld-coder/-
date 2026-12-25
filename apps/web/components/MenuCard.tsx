'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'sonner';
import { formatPrice } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useCart } from '@/lib/store';
import type { MenuItemSummary } from '@/lib/types';

/**
 * بطاقة صنف: رابط ممتد على كامل البطاقة (stretched link) + زر "+" للإضافة السريعة.
 * الإضافة السريعة تظهر فقط للأصناف التي ليس لها أحجام ولا إضافات (وإلا يلزم فتح صفحة الصنف للاختيار).
 */
export default function MenuCard({ item }: { item: MenuItemSummary }) {
  const { t, pick, locale } = useT();
  const add = useCart((s) => s.add);
  const [added, setAdded] = useState(false);
  const name = pick(item.nameAr, item.name);
  const simple = item._count.variants === 0 && item._count.addons === 0;

  /**
   * إضافة سريعة بكمية 1 للأصناف البسيطة (بدون حجم/إضافات). تعرض toast وعلامة ✓ لـ 1.2 ثانية.
   */
  function quickAdd() {
    add({ menuItemId: item.id, slug: item.slug, name, variantId: null, variantName: null, addonIds: [], addonNames: [], unitPrice: Number(item.price), quantity: 1 });
    toast.success(`${t('اتضاف للسلة:')} ${name}`);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  }

  return (
    <article className="card card-hover group relative flex flex-col overflow-hidden">
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={name} fill sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 25vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="tile flex h-full items-center justify-center transition-transform duration-500 group-hover:scale-105" aria-hidden>
            <span className="rounded-lg bg-bg/90 px-3 py-1 font-display text-xl text-brand">{item.category.nameAr}</span>
          </div>
        )}
        {simple && (
          <button type="button" onClick={quickAdd} aria-label={`${t('أضف للسلة')}: ${name}`}
            className="absolute end-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-accent text-xl font-bold text-[rgb(22_24_29)] shadow-md transition hover:scale-110 active:scale-90">
            {added ? <span className="pop">✓</span> : '+'}
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <div className="menu-row">
          <h3 className="font-semibold">
            <Link href={`/menu/${item.slug}`} className="after:absolute after:inset-0 after:content-['']">{name}</Link>
          </h3>
          <span className="leader" aria-hidden />
          <span className="font-bold text-brand">{formatPrice(item.price, locale)}</span>
        </div>
        {item.description && <p className="line-clamp-2 text-sm text-muted">{item.description}</p>}
        <p className="mt-auto pt-2 text-xs text-muted">
          {[item.isVegetarian && t('نباتي'), item.isSpicy && t('حار'), item.preparationTime && `${item.preparationTime} ${t('دقيقة')}`].filter(Boolean).join(' • ')}
        </p>
      </div>
    </article>
  );
}
