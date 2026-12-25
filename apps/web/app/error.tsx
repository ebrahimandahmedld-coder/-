/**
 * صفحة خطأ عامة لأي استثناء غير متوقع أثناء الرسم، مع زر إعادة المحاولة.
 */
'use client';
import { useT } from '@/lib/i18n';
/** حدّ الأخطاء (Error Boundary) لهذه الصفحات: يعرض رسالة ودّية بدل شاشة بيضاء، وreset يعيد محاولة الرسم. */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return (
    <div className="py-20 text-center">
      <h1 className="font-display text-3xl">{t("حصلت مشكلة غير متوقعة")}</h1>
      <p className="mt-2 text-muted">{t("جرّب تاني، ولو المشكلة استمرت كلمنا على 19000.")}</p>
      <button onClick={reset} className="btn-primary mt-6">{t("إعادة المحاولة")}</button>
    </div>
  );
}
