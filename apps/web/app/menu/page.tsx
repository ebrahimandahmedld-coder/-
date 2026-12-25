/**
 * صفحة المنيو (/menu): بحث (مؤجل 300ms) + تصفية بالقسم + ترتيب + ترقيم صفحات.
 * القسم يُقرأ من ?category= (روابط الأقسام في الرئيسية). keepPreviousData يُبقي القائمة القديمة معتمة أثناء جلب الجديدة بدل وميض فارغ.
 * الترتيبات المتاحة في مصفوفة SORTS (يجب أن تطابق ما يدعمه السيرفر في routes/menu.ts).
 */
'use client';
import { useT } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import MenuCard from '@/components/MenuCard';
import Reveal from '@/components/Reveal';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import type { Category, MenuItemSummary } from '@/lib/types';

const SORTS = [['popular', 'الأكثر طلباً'], ['price_asc', 'الأرخص أولاً'], ['price_desc', 'الأغلى أولاً'], ['newest', 'الأحدث']] as const;

/**
 * الحالة: category/search/sort/page. أي تغيير في الفلاتر يرجّع الصفحة للأولى.
 */
export default function MenuPage() {
  const { t, pick } = useT();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('popular');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());

  useEffect(() => { setCategory(new URLSearchParams(window.location.search).get('category') ?? ''); }, []);
  useEffect(() => setPage(1), [category, q, sort]);

  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/categories'), staleTime: 300_000 });
  const params = new URLSearchParams({ page: String(page), limit: '12', sort });
  if (category) params.set('category', category);
  if (q) params.set('search', q);
  const items = useQuery({
    queryKey: ['menu-items', category, q, sort, page],
    queryFn: () => api.page<MenuItemSummary>(`/menu-items?${params}`),
    placeholderData: keepPreviousData,
  });

  const totalPages = items.data?.meta?.totalPages ?? 1;
  return (
    <div>
      <h1 className="font-display text-4xl text-brand">{t("المنيو")}</h1>
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input className="input" type="search" placeholder={t("دوّر على صنف...")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("بحث")} />
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t("ترتيب")}>
          {SORTS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
        </select>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={t("الأقسام")}>
        {[{ slug: '', nameAr: t("الكل") }, ...(cats.data ?? [])].map((c) => (
          <button key={c.slug} role="tab" aria-selected={category === c.slug} onClick={() => setCategory(c.slug)}
            className={`rounded-full border px-4 py-1.5 text-sm transition active:scale-95 ${category === c.slug ? 'border-brand bg-brand text-on-brand' : 'border-line hover:border-brand'}`}>{pick(c.nameAr, 'name' in c ? c.name : undefined)}</button>
        ))}
      </div>

      <div className="mt-6" aria-live="polite">
        {items.isError ? (
          <div className="card p-8 text-center">
            <p>{(items.error as Error).message}</p>
            <button onClick={() => items.refetch()} className="btn-primary mt-4">{t("إعادة المحاولة")}</button>
          </div>
        ) : items.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="card skeleton h-64" />)}</div>
        ) : items.data.data.length === 0 ? (
          <p className="py-16 text-center text-muted">{t("مفيش أصناف مطابقة للبحث. جرّب كلمة تانية أو قسم مختلف.")}</p>
        ) : (
          <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${items.isPlaceholderData ? 'opacity-60' : ''}`}>
            {items.data.data.map((i, n) => <Reveal key={i.id} delay={(n % 4) * 60}><MenuCard item={i} /></Reveal>)}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-4">
          <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("السابق")}</button>
          <span className="text-sm text-muted">{t("صفحة")} {page} {t("من")} {totalPages}</span>
          <button className="btn-ghost" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{t("التالي")}</button>
        </div>
      )}
    </div>
  );
}
