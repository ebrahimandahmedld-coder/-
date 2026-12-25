/**
 * شريط تقدم الطلب: خمس مراحل (انتظار ← تأكيد ← تحضير ← في الطريق ← تسليم). الملغي يعرض رسالة بدل الشريط.
 */
'use client';
import { useT } from '@/lib/i18n';
import { STATUS_LABEL } from '@/lib/format';

const STEPS = ['PENDING', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
/**
 * المراحل المنجزة تُلوَّن، والحالية تُعلَّم بـ aria-current لقارئات الشاشة.
 */
export default function OrderProgress({ status }: { status: string }) {
  const { t } = useT();
  if (status === 'CANCELLED') return <p className="rounded-lg bg-danger/10 p-3 text-danger">{t("تم إلغاء هذا الطلب.")}</p>;
  const idx = STEPS.indexOf(status);
  return (
    <ol className="grid grid-cols-5 gap-2 text-center text-xs sm:text-sm">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === idx ? 'step' : undefined}>
          <div className={`mx-auto mb-1 h-2 rounded-full ${i <= idx ? 'bg-brand' : 'bg-line'}`} />
          <span className={i <= idx ? 'font-semibold' : 'text-muted'}>{t(STATUS_LABEL[s])}</span>
        </li>
      ))}
    </ol>
  );
}
