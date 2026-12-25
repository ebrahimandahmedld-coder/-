/**
 * صفحة تفاصيل صنف (/menu/اسم-الصنف): اختيار الحجم والإضافات والكمية ثم الإضافة للسلة.
 * السعر المعروض تقديري؛ السيرفر يعيد حسابه من القاعدة عند الطلب.
 */
'use client';
import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import FavoriteButton from '@/components/FavoriteButton';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { useCart } from '@/lib/store';
import type { MenuItemDetail } from '@/lib/types';

/**
 * يختار أول حجم تلقائياً. unit = السعر الأساسي + فرق الحجم + مجموع الإضافات.
 */
export default function ItemPage({ params }: { params: { slug: string } }) {
  const { t, pick, locale } = useT();
  const add = useCart((s) => s.add);
  const { data: item, isPending, error } = useQuery({ queryKey: ['item', params.slug], queryFn: () => api.get<MenuItemDetail>(`/menu-items/${params.slug}`) });
  const [variantId, setVariantId] = useState<string | null>(null);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  useEffect(() => { if (item?.variants[0]) setVariantId(item.variants[0].id); }, [item]);

  const unit = useMemo(() => {
    if (!item) return 0;
    const v = item.variants.find((x) => x.id === variantId);
    return Number(item.price) + Number(v?.priceDifference ?? 0) + item.addons.filter((a) => addonIds.includes(a.id)).reduce((s, a) => s + Number(a.price), 0);
  }, [item, variantId, addonIds]);

  if (isPending) return <div className="card h-96 animate-pulse bg-line/40" aria-busy />;
  if (error || !item) return <div className="py-16 text-center"><p>{t("الصنف غير موجود.")}</p><Link href="/menu" className="btn-primary mt-4">{t("رجوع للمنيو")}</Link></div>;

  /**
   * يضيف السطر للسلة (الاسم يُحفظ باللغة الحالية) ويعرض تأكيداً على الزر لـ 1.4 ثانية.
   */
  function addToCart() {
    if (!item) return;
    const v = item.variants.find((x) => x.id === variantId);
    add({
      menuItemId: item.id, slug: item.slug, name: pick(item.nameAr, item.name), variantId: v?.id ?? null, variantName: v?.name ?? null,
      addonIds, addonNames: item.addons.filter((a) => addonIds.includes(a.id)).map((a) => a.name), unitPrice: unit, quantity: qty,
    });
    toast.success(`${t('اتضاف للسلة:')} ${pick(item.nameAr, item.name)}`);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="group relative aspect-[4/3] overflow-hidden rounded-xl">
        {item.imageUrl ? <Image src={item.imageUrl} alt={pick(item.nameAr, item.name)} fill priority sizes="(max-width:768px) 100vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
          : <div className="tile flex h-full items-center justify-center"><span className="rounded-lg bg-bg/90 px-4 py-2 font-display text-3xl text-brand">{item.category.nameAr}</span></div>}
      </div>
      <div>
        <Link href={`/menu?category=${item.category.slug}`} className="text-sm text-muted hover:text-brand">{item.category.nameAr}</Link>
        <h1 className="font-display text-4xl text-brand">{pick(item.nameAr, item.name)}</h1>
        <p className="mt-2 text-muted">{item.description}</p>
        <div className="mt-3"><FavoriteButton menuItemId={item.id} /></div>
        <p className="mt-2 text-sm text-muted">{[item.calories && `${item.calories} ${t('سعرة')}`, item.preparationTime && `${item.preparationTime} ${t('دقيقة تحضير')}`, item.isSpicy && t("حار"), item.isVegetarian && t("نباتي")].filter(Boolean).join(' • ')}</p>

        {item.variants.length > 0 && (
          <fieldset className="mt-6"><legend className="label">{t("الحجم")}</legend>
            <div className="flex flex-wrap gap-2">
              {item.variants.map((v) => (
                <label key={v.id} className={`cursor-pointer rounded-lg border px-4 py-2 ${variantId === v.id ? 'border-brand bg-brand/10' : 'border-line'}`}>
                  <input type="radio" name="variant" className="sr-only" checked={variantId === v.id} onChange={() => setVariantId(v.id)} />
                  {v.name}{Number(v.priceDifference) > 0 && <span className="text-muted"> (+{formatPrice(v.priceDifference, locale)})</span>}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {item.addons.length > 0 && (
          <fieldset className="mt-5"><legend className="label">{t("إضافات")}</legend>
            <div className="space-y-2">
              {item.addons.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={addonIds.includes(a.id)}
                    onChange={(e) => setAddonIds((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))} />
                  <span>{a.name}</span><span className="text-muted">{Number(a.price) > 0 ? `+${formatPrice(a.price, locale)}` : t("مجاناً")}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-8 flex items-center gap-4">
          <div className="flex items-center rounded-lg border border-line">
            <button className="px-4 py-2" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t("تقليل")}>−</button>
            <span key={qty} className="pop inline-block w-8 text-center" aria-live="polite">{qty}</span>
            <button className="px-4 py-2" onClick={() => setQty((q) => Math.min(50, q + 1))} aria-label={t("زيادة")}>+</button>
          </div>
          <button className={`flex-1 ${added ? 'btn-accent' : 'btn-primary'}`} onClick={addToCart}>{added ? <span className="pop">{t("تمت الإضافة ✓")}</span> : <>{t("أضف للسلة ·")} {formatPrice(unit * qty, locale)}</>}</button>
        </div>
      </div>
    </div>
  );
}
