/**
 * قائمة طلباتي (/orders) — تتطلب تسجيل دخول.
 */
'use client';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate, formatPrice, STATUS_LABEL } from '@/lib/format';
import { useRequireAuth } from '@/lib/hooks';
import type { Order } from '@/lib/types';

/**
 * آخر 30 طلباً، كل طلب يرتبط بصفحة تتبعه.
 */
export default function OrdersPage() {
  const { t, locale } = useT();
  const user = useRequireAuth();
  const { data, isPending, error } = useQuery({ queryKey: ['my-orders'], queryFn: () => api.page<Order>('/orders?limit=30'), enabled: !!user });
  if (!user || isPending) return <div className="card h-48 animate-pulse bg-line/40" aria-busy />;
  if (error) return <p className="py-10 text-center text-danger">{(error as Error).message}</p>;
  const orders = data.data;
  return (
    <div>
      <h1 className="font-display text-4xl text-brand">{t("طلباتي")}</h1>
      {orders.length === 0 ? <p className="py-12 text-center text-muted">{t("لسه مفيش طلبات.")} <Link className="text-brand underline" href="/menu">{t("ابدأ أول طلب")}</Link></p> : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-brand">
                <div><p className="font-semibold" dir="ltr">{o.orderNumber}</p><p className="text-sm text-muted">{formatDate(o.createdAt, locale)} · {o.items.map((i) => `${i.quantity}× ${i.name}`).join(t("، "))}</p></div>
                <div className="text-end"><p className="font-bold">{formatPrice(o.total, locale)}</p><p className="text-sm">{t(STATUS_LABEL[o.status])}</p></div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
