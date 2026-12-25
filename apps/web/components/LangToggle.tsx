/**
 * زر تبديل اللغة (EN/عربي). التطبيق الفعلي للاتجاه واللغة على <html> في Providers.tsx.
 */
'use client';
import { useLocale } from '@/lib/i18n';

/** يبدّل اللغة في المخزن useLocale؛ Providers يطبّق lang/dir على <html> ويحفظ الاختيار. */
export default function LangToggle() {
  const { locale, setLocale } = useLocale();
  return (
    <button onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')} className="rounded-lg border border-line px-2.5 py-1 text-sm hover:bg-line/40"
      aria-label={locale === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'} lang={locale === 'ar' ? 'en' : 'ar'}>
      {locale === 'ar' ? 'EN' : 'عربي'}
    </button>
  );
}
