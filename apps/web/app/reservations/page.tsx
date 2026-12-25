/**
 * حجز طاولة (/reservations): نموذج عام (SimpleForm) + حجوزاتي للمسجلين. مخطط التحقق reservationSchema مشترك مع السيرفر.
 */
'use client';
import { useT } from '@/lib/i18n';
import { useQuery } from '@tanstack/react-query';
import { reservationSchema } from '@restaurant/shared';
import SimpleForm from '@/components/SimpleForm';
import { api } from '@/lib/api';
import { formatDay, RES_STATUS_LABEL } from '@/lib/format';
import { useAuth, useHydrated } from '@/lib/store';
import type { Reservation } from '@/lib/types';

/**
 * تاريخ اليوم كحد أدنى لحقل التاريخ (السيرفر يرفض الماضي أيضاً). الاسم والهاتف يُملآن من الحساب لو مسجلاً.
 */
export default function ReservationsPage() {
  const { t, locale } = useT();
  const hydrated = useHydrated();
  const user = useAuth((s) => s.user);
  const mine = useQuery({ queryKey: ['my-reservations'], queryFn: () => api.get<Reservation[]>('/reservations/my'), enabled: hydrated && !!user });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-10">
      <SimpleForm title={t("احجز طاولة")} schema={reservationSchema} endpoint="/reservations" submitLabel={t("تأكيد الحجز")} successMessage={t("وصلنا طلب الحجز، هنكلمك للتأكيد")}
        initial={{ guestName: user?.name ?? '', phone: user?.phone ?? '' }}
        fields={[
          { name: 'guestName', label: t("الاسم") }, { name: 'phone', label: t("رقم الموبايل"), ltr: true, type: 'tel' },
          { name: 'guests', label: t("عدد الأشخاص"), number: true, type: 'number', min: '1', defaultValue: '2' },
          { name: 'date', label: t("التاريخ"), type: 'date', min: today, ltr: true }, { name: 'time', label: t("الوقت"), type: 'time', ltr: true },
          { name: 'notes', label: t("ملاحظات (اختياري)"), textarea: true },
        ]} />
      {mine.data && mine.data.length > 0 && (
        <section className="mx-auto max-w-lg">
          <h2 className="font-display text-2xl text-brand">{t("حجوزاتي")}</h2>
          <ul className="mt-3 space-y-2">
            {mine.data.map((r) => <li key={r.id} className="card flex justify-between p-3"><span>{formatDay(r.date, locale)} · {r.time} · {r.guests} {t("أشخاص")}</span><span className="text-sm text-muted">{t(RES_STATUS_LABEL[r.status])}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
