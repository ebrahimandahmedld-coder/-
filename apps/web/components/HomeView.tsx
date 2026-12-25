/**
 * واجهة الصفحة الرئيسية (مكوّن عميل لأنه يترجم ويتحرك). البيانات تأتي جاهزة من app/page.tsx (ISR).
 * الأقسام: البانر · الهيرو مع لوحة "أطباق النهارده" · الأقسام · الأكثر طلباً · الفروع.
 */
'use client';
import Link from 'next/link';
import MenuCard from '@/components/MenuCard';
import Reveal from '@/components/Reveal';
import { formatPrice } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Banner, Branch, Category, MenuItemSummary, Settings } from '@/lib/types';

/**
 * البيانات التي تمررها app/page.tsx للواجهة.
 */
export interface HomeData { featured: MenuItemSummary[]; categories: Category[]; banners: Banner[]; branches: Branch[]; settings: Settings }

/**
 * كل قسم يُعرض فقط لو عنده بيانات. عناصر الهيرو تظهر بتتابع (fade-up بتأخير متدرج)، وباقي الأقسام تظهر عند التمرير (Reveal).
 */
export default function HomeView({ featured, categories, banners, branches, settings }: HomeData) {
  const { t, pick, locale } = useT();
  return (
    <div className="space-y-16">
      {banners[0] && <p className="rounded-lg bg-accent/20 px-4 py-2 text-center text-sm font-medium">{banners[0].title}</p>}

      <section className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div className="pt-4">
          <h1 className="fade-up font-display text-5xl font-bold leading-tight text-brand sm:text-6xl">
            {settings.restaurantName ?? t("سفرة")}{t("،")}<br />{t("الأكل زي ما اتعودت عليه")}
          </h1>
          <p className="fade-up mt-5 max-w-md text-lg text-muted" style={{ animationDelay: '120ms' }}>{settings.tagline ?? t("مشويات على الفحم وأطباق مصرية متحضرة يومياً.")} {t("بنوصّل لحد باب البيت أو احجز طاولتك.")}</p>
          <div className="fade-up mt-8 flex flex-wrap gap-3" style={{ animationDelay: '240ms' }}>
            <Link href="/menu" className="btn-primary">{t("اطلب دلوقتي")}</Link>
            <Link href="/reservations" className="btn-ghost">{t("احجز طاولة")}</Link>
          </div>
        </div>

        {/* لوحة قائمة الطعام: العنصر المميز في الصفحة */}
        <div className="card fade-up overflow-hidden" style={{ animationDelay: '200ms' }}>
          <div className="tile tile-animate h-4" aria-hidden />
          <div className="p-6">
            <h2 className="font-display text-2xl text-brand">{t("أطباق النهارده")}</h2>
            {featured.length === 0 ? (
              <p className="mt-4 text-muted">{t("المنيو بيتحدث، ارجع كمان شوية.")}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {featured.slice(0, 6).map((i, n) => (
                  <li key={i.id} className="fade-up" style={{ animationDelay: `${350 + n * 70}ms` }}>
                    <Link href={`/menu/${i.slug}`} className="menu-row rounded transition hover:translate-x-[-4px] hover:text-brand rtl:hover:translate-x-1">
                      <span className="font-medium">{pick(i.nameAr, i.name)}</span><span className="leader" aria-hidden />
                      <span className="font-bold">{formatPrice(i.price, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {categories.length > 0 && (
        <Reveal><section aria-labelledby="cats">
          <h2 id="cats" className="mb-4 font-display text-3xl text-brand">{t("تصفح حسب القسم")}</h2>
          <div className="flex flex-wrap gap-3">
            {categories.map((c) => (
              <Link key={c.id} href={`/menu?category=${c.slug}`} className="card card-hover px-5 py-3">
                <span className="font-semibold">{pick(c.nameAr, c.name)}</span>
                {c._count && <span className="ms-2 text-sm text-muted">{c._count.items} {t("صنف")}</span>}
              </Link>
            ))}
          </div>
        </section></Reveal>
      )}

      {featured.length > 0 && (
        <Reveal><section aria-labelledby="feat">
          <h2 id="feat" className="mb-4 font-display text-3xl text-brand">{t("الأكثر طلباً")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{featured.slice(0, 8).map((i, n) => <Reveal key={i.id} delay={(n % 4) * 80}><MenuCard item={i} /></Reveal>)}</div>
        </section></Reveal>
      )}

      {branches.length > 0 && (
        <Reveal><section aria-labelledby="br">
          <h2 id="br" className="mb-4 font-display text-3xl text-brand">{t("فروعنا")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {branches.map((b) => (
              <div key={b.id} className="card card-hover p-5">
                <h3 className="font-semibold">{b.name}</h3>
                <p className="text-muted">{b.address}</p>
                <p className="mt-1 text-sm">{Object.values(b.openingHours).join(' / ')} · <span dir="ltr">{b.phone}</span></p>
              </div>
            ))}
          </div>
        </section></Reveal>
      )}
    </div>
  );
}
