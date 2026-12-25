'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/lib/i18n';

/**
 * صفحة العودة من بوابة الدفع (Paymob "Transaction response callback").
 * تقرأ رقم الطلب من الرابط وتحوّل العميل لصفحة طلبه؛ حالة الدفع الفعلية يحددها الـ webhook من السيرفر وليس هذه الصفحة.
 */
export default function PaymentResult() {
  const { t } = useT();
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const orderId = (q.get('merchant_order_id') ?? '').split('_')[0];
    const ok = q.get('success') === 'true';
    router.replace(/^[a-z0-9]{10,40}$/i.test(orderId) ? `/orders/${orderId}?${ok ? 'paid=1' : 'cancelled=1'}` : '/orders');
  }, [router]);
  return <p className="py-20 text-center text-muted" aria-live="polite">{t('بنأكد الدفع مع البنك...')}</p>;
}
