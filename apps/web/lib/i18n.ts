/**
 * نظام اللغات (عربي/إنجليزي) بدون مكتبات خارجية.
 * الفكرة: النص العربي نفسه هو المفتاح؛ t('نص عربي') يرجّع الإنجليزي من lib/en.ts عند اختيار EN، وإن لم توجد ترجمة يظهر العربي (لا شاشات فارغة).
 * لإضافة نص جديد: اكتبه في الواجهة داخل t('...') ثم أضف ترجمته في lib/en.ts.
 * أسماء الأصناف والأقسام تأتي من القاعدة (nameAr/name) عبر pick(). تحميل اللغة المحفوظة يتم في Providers.tsx.
 */
'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { en } from './en';

/**
 * اللغات المدعومة. لإضافة لغة: وسّع هذا النوع وأضف قاموسها واضبط الاتجاه في Providers.tsx.
 */
export type Locale = 'ar' | 'en';
interface LocaleState { locale: Locale; setLocale: (l: Locale) => void }

/** skipHydration: أول رندر في المتصفح يطابق السيرفر (عربي) ثم نطبّق اللغة المحفوظة — بدون hydration mismatch */
export const useLocale = create<LocaleState>()(
  persist((set) => ({ locale: 'ar', setLocale: (locale) => set({ locale }) }), { name: 'safra-locale', skipHydration: true }),
);

/** المفتاح هو النص العربي نفسه؛ لو لا توجد ترجمة يظهر العربي (لا شاشات فارغة أبداً) */
export const translate = (locale: Locale, ar: string) => (locale === 'ar' ? ar : en[ar.trim()] ?? ar);

/**
 * الـ hook الذي تستعمله كل الصفحات: t = ترجمة نص واجهة · pick(ar, en) = اختيار اسم من بيانات القاعدة بحسب اللغة · locale = اللغة الحالية.
 */
export function useT() {
  const locale = useLocale((s) => s.locale);
  return {
    locale,
    t: (ar: string) => translate(locale, ar),
    /** اسم من الداتابيز بحسب اللغة (name إنجليزي / nameAr عربي) */
    pick: (arValue: string, enValue?: string | null) => (locale === 'en' && enValue ? enValue : arValue),
  };
}
