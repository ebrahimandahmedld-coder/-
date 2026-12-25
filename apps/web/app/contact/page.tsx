/**
 * صفحة تواصل معنا (/contact): نموذج عام يرسل إلى POST /contact وتظهر الرسائل في لوحة الأدمن.
 */
'use client';
import { useT } from '@/lib/i18n';
import { contactSchema } from '@restaurant/shared';
import SimpleForm from '@/components/SimpleForm';

/** يعرض نموذج التواصل: الحقول وقواعد التحقق معرّفة هنا وفي contactSchema المشترك. */
export default function ContactPage() {
  const { t } = useT();
  return (
    <SimpleForm title={t("تواصل معنا")} schema={contactSchema} endpoint="/contact" submitLabel={t("إرسال")} successMessage={t("وصلتنا رسالتك، هنرد عليك قريب")}
      fields={[{ name: 'name', label: t("الاسم") }, { name: 'email', label: t("البريد الإلكتروني"), type: 'email', ltr: true }, { name: 'phone', label: t("رقم الموبايل (اختياري)"), type: 'tel', ltr: true }, { name: 'message', label: t("الرسالة"), textarea: true }]} />
  );
}
