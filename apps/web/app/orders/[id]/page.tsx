/**
 * صفحة تتبع الطلب (/orders/:id): الحالة اللحظية، البنود، الإجماليات، إلغاء الطلب، الدفع بالكارت، وتقييم الأصناف بعد التسليم.
 * تتحدث الحالة تلقائياً كل 8 ثوان حتى ينتهي الطلب. حالة الدفع الفعلية يحددها السيرفر (webhook) وليس هذه الصفحة.
 */
'use client';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import OrderProgress from '@/components/OrderProgress';
import { api } from '@/lib/api';
import { errMessage, formatDate, formatPrice, TYPE_LABEL } from '@/lib/format';
import { useRequireAuth } from '@/lib/hooks';
import type { Order, OrderItem } from '@/lib/types';

/**
 * يعرض زر الدفع للطلبات الكارت غير المدفوعة، وزر الإلغاء للطلبات المنتظرة غير المدفوعة، وقسم التقييم عند التسليم.
 */
export default function OrderPage({ params }: { params: { id: string } }) {
  const { t, locale } = useT();
  const user = useRequireAuth();
  const qc = useQueryClient();
  const { data: o, isPending, error } = useQuery({
    queryKey: ['order', params.id], queryFn: () => api.get<Order>(`/orders/${params.id}`), enabled: !!user,
    // تتبع الحالة: تحديث كل 8 ثواني حتى ينتهي الطلب
    refetchInterval: (q) => (['DELIVERED', 'CANCELLED'].includes(q.state.data?.status ?? '') ? false : 8000),
  });
  const cancel = useMutation({
    mutationFn: () => api.patch(`/orders/${params.id}/cancel`),
    onSuccess: () => { toast.success(t("تم إلغاء الطلب")); qc.invalidateQueries({ queryKey: ['order', params.id] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  const pay = useMutation({
    mutationFn: () => api.post<{ checkoutUrl: string }>(`/orders/${params.id}/pay`),
    onSuccess: (r) => { window.location.href = r.checkoutUrl; },
    onError: (e) => toast.error(errMessage(e)),
  });
  if (!user || isPending) return <div className="card h-64 animate-pulse bg-line/40" aria-busy />;
  if (error || !o) return <p className="py-10 text-center text-danger">{errMessage(error)}</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><h1 className="font-display text-4xl text-brand">{t("طلبك")} <span dir="ltr">{o.orderNumber}</span></h1><p className="text-muted">{formatDate(o.createdAt, locale)} · {t(TYPE_LABEL[o.type])}</p></div>
      {typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('paid') === '1' && o.paymentStatus !== 'PAID' && <p className="rounded-lg bg-accent/20 p-3 text-sm">{t("بنأكد الدفع مع البنك، هتتحدث الحالة خلال لحظات.")}</p>}
      {o.paymentStatus === 'PAID' && <p className="rounded-lg bg-brand/10 p-3 text-sm">{t("تم الدفع بنجاح ✓")}</p>}
      <OrderProgress status={o.status} />
      <div className="card p-5">
        <ul className="space-y-2">
          {o.items.map((i) => (
            <li key={i.id} className="menu-row">
              <span>{i.quantity}× {i.name}<span className="text-sm text-muted"> {[i.variantName, ...i.addons.map((a) => a.name)].filter(Boolean).join(' + ')}</span></span>
              <span className="leader" /><span>{formatPrice(i.unitPrice * i.quantity, locale)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">{t("المجموع")}</dt><dd>{formatPrice(o.subtotal, locale)}</dd></div>
          {o.discount > 0 && <div className="flex justify-between"><dt className="text-muted">{t("الخصم")}</dt><dd>- {formatPrice(o.discount, locale)}</dd></div>}
          <div className="flex justify-between"><dt className="text-muted">{t("الضريبة")}</dt><dd>{formatPrice(o.tax, locale)}</dd></div>
          {o.deliveryFee > 0 && <div className="flex justify-between"><dt className="text-muted">{t("التوصيل")}</dt><dd>{formatPrice(o.deliveryFee, locale)}</dd></div>}
          <div className="flex justify-between text-lg font-bold"><dt>{t("الإجمالي")}</dt><dd>{formatPrice(o.total, locale)}</dd></div>
        </dl>
        {o.deliveryAddress && <p className="mt-3 text-sm text-muted">{t("العنوان:")} {o.deliveryAddress}</p>}
      </div>
      {o.paymentMethod === 'CARD' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED' && <button className="btn-accent" onClick={() => pay.mutate()} disabled={pay.isPending}>{t("ادفع الآن بالكارت")}</button>}
      {o.status === 'DELIVERED' && (
        <section className="card p-5">
          <h2 className="font-display text-2xl text-brand">{t("قيّم طلبك")}</h2>
          <ul className="mt-3 space-y-4">{o.items.map((i) => <ReviewRow key={i.id} item={i} orderId={o.id} />)}</ul>
        </section>
      )}
      {o.status === 'PENDING' && o.paymentStatus !== 'PAID' && <button className="btn-ghost" onClick={() => confirm(t("متأكد إنك عايز تلغي الطلب؟")) && cancel.mutate()} disabled={cancel.isPending}>{t("إلغاء الطلب")}</button>}
    </div>
  );
}

/**
 * نموذج تقييم صنف (1-5 نجوم + تعليق). السيرفر يتأكد أنك استلمت الصنف فعلاً، ويرفض التقييم المكرر.
 */
function ReviewRow({ item, orderId }: { item: OrderItem; orderId: string }) {
  const { t } = useT();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post('/reviews', { menuItemId: item.menuItemId, orderId, rating, comment: comment || undefined }),
    onSuccess: () => { setDone(true); toast.success(t("شكراً على تقييمك")); },
    onError: (e) => toast.error(errMessage(e)),
  });
  if (done) return <li className="text-muted">{item.name} {t("— تم التقييم ✓")}</li>;
  return (
    <li className="space-y-2">
      <p className="font-semibold">{item.name}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input !w-auto !py-1.5" value={rating} onChange={(e) => setRating(Number(e.target.value))} aria-label={t("التقييم")}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
        </select>
        <input className="input flex-1" placeholder={t("تعليق (اختياري)")} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
        <button className="btn-ghost" onClick={() => send.mutate()} disabled={send.isPending}>{t("إرسال")}</button>
      </div>
    </li>
  );
}
