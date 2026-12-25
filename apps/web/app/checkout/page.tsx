/**
 * صفحة إتمام الطلب (/checkout) — تتطلب تسجيل دخول.
 *   الإجماليات تأتي من السيرفر عبر POST /orders/quote (نفس معادلة إنشاء الطلب) فلا تختلف الأرقام.
 *   الدفع: كاش دائماً، والكارت يظهر فقط إن كان مفعّلاً في السيرفر (cardPayments).
 *   عند الدفع بالكارت يحوّلنا الرد إلى صفحة البوابة الآمنة (checkoutUrl).
 */
'use client';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { createOrderSchema, type CreateOrderInput } from '@restaurant/shared';
import { api } from '@/lib/api';
import { errMessage, formatPrice, TYPE_LABEL } from '@/lib/format';
import { useRequireAuth } from '@/lib/hooks';
import { useCart, useHydrated } from '@/lib/store';
import type { Address, Order, Settings, Totals } from '@/lib/types';

/**
 * الحالة: نوع الطلب، الهاتف، العنوان (يمكن اختياره من العناوين المحفوظة)، الملاحظات، الكوبون، طريقة الدفع.
 */
export default function CheckoutPage() {
  const { t, locale } = useT();
  const user = useRequireAuth();
  const router = useRouter();
  const hydrated = useHydrated();
  const { lines, clear } = useCart();
  const [type, setType] = useState<CreateOrderInput['type']>('DELIVERY');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [coupon, setCoupon] = useState<string | undefined>();
  const [payment, setPayment] = useState<'CASH' | 'CARD'>('CASH');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const items = lines.map((l) => ({ menuItemId: l.menuItemId, variantId: l.variantId, addonIds: l.addonIds, quantity: l.quantity, notes: l.notes }));

  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Settings>('/settings/public'), staleTime: 300_000 });
  const cardOk = settings.data?.cardPayments === 'true';
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: () => api.get<Address[]>('/account/addresses'), enabled: !!user });

  // الأرقام تأتي من السيرفر دائماً (نفس معادلة إنشاء الطلب)
  const quote = useQuery({
    queryKey: ['quote', type, coupon, JSON.stringify(items)],
    queryFn: () => api.post<Totals>('/orders/quote', { type, items, couponCode: coupon }),
    enabled: hydrated && items.length > 0, retry: false,
  });

  const submit = useMutation({
    mutationFn: (body: CreateOrderInput) => api.post<Order>('/orders', body),
    onSuccess: (o) => {
      clear();
      if (o.checkoutUrl) { window.location.href = o.checkoutUrl; return; } // صفحة الدفع الآمنة
      if (payment === 'CARD') toast.error(t("تعذر بدء الدفع، تقدر تدفع من صفحة الطلب"));
      else toast.success(t("تم استلام طلبك!"));
      router.replace(`/orders/${o.id}`);
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  if (!user || !hydrated) return <div className="card h-64 animate-pulse bg-line/40" aria-busy />;
  if (lines.length === 0 && !submit.isSuccess) return <p className="py-16 text-center">{t("السلة فاضية.")} <a className="text-brand underline" href="/menu">{t("ارجع للمنيو")}</a></p>;

  /**
   * يتحقق بمخطط createOrderSchema المشترك ثم يرسل الطلب. أخطاء كل حقل تظهر تحته.
   */
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createOrderSchema.safeParse({ type, items, couponCode: coupon, phone, deliveryAddress: address || undefined, paymentMethod: payment, notes: notes || undefined });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0] as string, i.message])));
      return;
    }
    setErrors({});
    submit.mutate(parsed.data);
  }

  /**
   * تطبيق الكوبون = تغيير قيمة coupon فيعيد React Query حساب الإجمالي من السيرفر (والسيرفر يرفض الكوبون غير الصالح برسالة).
   */
  async function applyCoupon() {
    if (!codeInput.trim()) { setCoupon(undefined); return; }
    setCoupon(codeInput.trim().toUpperCase());
  }
  const tot = quote.data;
  const couponError = quote.error && coupon ? errMessage(quote.error) : null;

  return (
    <form onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-[1.2fr_1fr]" noValidate>
      <div className="space-y-5">
        <h1 className="font-display text-4xl text-brand">{t("إتمام الطلب")}</h1>
        <fieldset><legend className="label">{t("طريقة الاستلام")}</legend>
          <div className="flex flex-wrap gap-2">
            {(['DELIVERY', 'PICKUP', 'DINE_IN'] as const).map((v) => (
              <label key={v} className={`cursor-pointer rounded-lg border px-4 py-2 ${type === v ? 'border-brand bg-brand/10' : 'border-line'}`}>
                <input type="radio" className="sr-only" name="type" checked={type === v} onChange={() => setType(v)} />{t(TYPE_LABEL[v])}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="phone">{t("رقم الموبايل")}</label>
          <input id="phone" className="input" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {errors.phone && <p className="mt-1 text-sm text-danger">{errors.phone}</p>}
        </div>
        {type === 'DELIVERY' && (
          <div>
            {addresses.data && addresses.data.length > 0 && (
              <select className="input mb-2" aria-label={t("عنوان محفوظ")} defaultValue="" onChange={(e) => {
                const a = addresses.data?.find((x) => x.id === e.target.value);
                if (a) setAddress([a.street, a.area, a.city].filter(Boolean).join(t("، ")));
              }}>
                <option value="">{t("اختر من عناوينك المحفوظة")}</option>
                {addresses.data.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            )}
            <label className="label" htmlFor="addr">{t("عنوان التوصيل")}</label>
            <textarea id="addr" className="input" rows={2} placeholder={t("الشارع، رقم العمارة، الدور، علامة مميزة")} value={address} onChange={(e) => setAddress(e.target.value)} />
            {errors.deliveryAddress && <p className="mt-1 text-sm text-danger">{errors.deliveryAddress}</p>}
          </div>
        )}
        <div>
          <label className="label" htmlFor="notes">{t("ملاحظات (اختياري)")}</label>
          <textarea id="notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <fieldset><legend className="label">{t("طريقة الدفع")}</legend>
          <div className="flex flex-wrap gap-2">
            <label className={`cursor-pointer rounded-lg border px-4 py-2 ${payment === 'CASH' ? 'border-brand bg-brand/10' : 'border-line'}`}>
              <input type="radio" className="sr-only" name="pay" checked={payment === 'CASH'} onChange={() => setPayment('CASH')} />{t("كاش عند الاستلام")}
            </label>
            {cardOk && (
              <label className={`cursor-pointer rounded-lg border px-4 py-2 ${payment === 'CARD' ? 'border-brand bg-brand/10' : 'border-line'}`}>
                <input type="radio" className="sr-only" name="pay" checked={payment === 'CARD'} onChange={() => setPayment('CARD')} />{t("كارت (فيزا / ماستركارد)")}
              </label>
            )}
          </div>
        </fieldset>
      </div>

      <aside className="card h-fit space-y-3 p-5">
        <h2 className="font-display text-2xl text-brand">{t("ملخص الطلب")}</h2>
        <ul className="space-y-1 text-sm">
          {lines.map((l) => <li key={l.key} className="menu-row"><span>{l.quantity}× {l.name}</span><span className="leader" /><span>{formatPrice(l.unitPrice * l.quantity, locale)}</span></li>)}
        </ul>
        <div className="flex gap-2">
          <input className="input" placeholder={t("كود الخصم")} dir="ltr" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} aria-label={t("كود الخصم")} />
          <button type="button" className="btn-ghost" onClick={applyCoupon}>{t("تطبيق")}</button>
        </div>
        {couponError && <p className="text-sm text-danger">{couponError}</p>}
        {quote.isError && !coupon && <p className="text-sm text-danger">{errMessage(quote.error)}</p>}
        <dl className="space-y-1 border-t border-line pt-3 text-sm">
          {tot ? (<>
            <Row k={t("المجموع")} v={formatPrice(tot.subtotal, locale)} />
            {tot.discount > 0 && <Row k={`${t('خصم')} (${tot.couponCode})`} v={`- ${formatPrice(tot.discount, locale)}`} />}
            <Row k={t("الضريبة")} v={formatPrice(tot.tax, locale)} />
            {type === 'DELIVERY' && <Row k={t("التوصيل")} v={formatPrice(tot.deliveryFee, locale)} />}
            <div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><dt>{t("الإجمالي")}</dt><dd>{formatPrice(tot.total, locale)}</dd></div>
          </>) : <p className="text-muted">{quote.isFetching ? t("بنحسب الإجمالي...") : '—'}</p>}
        </dl>
        <button className="btn-primary w-full" disabled={submit.isPending || !tot}>{submit.isPending ? t("جاري إرسال الطلب...") : payment === 'CARD' ? t("الدفع وتأكيد الطلب") : t("تأكيد الطلب")}</button>
      </aside>
    </form>
  );
}
/**
 * سطر في ملخص الأسعار (اسم ← قيمة).
 */
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>;
