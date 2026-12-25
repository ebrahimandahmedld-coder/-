'use client';
import { create } from 'zustand';

/**
 * الوضع الليلي/النهاري.
 * - الاختيار اليدوي يُحفظ في localStorage تحت المفتاح safra-theme.
 * - لو لم يختر المستخدم شيئاً نتبع إعداد الجهاز (ونتابع تغيّره أثناء فتح الموقع).
 * - السكربت المضمّن في <head> (app/layout.tsx) يضبط data-theme قبل أول رسم لمنع وميض الألوان.
 */
export type Theme = 'light' | 'dark';
const KEY = 'safra-theme';

/**
 * يقرأ تفضيل الجهاز (ليلي/نهاري).
 */
const systemTheme = (): Theme => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
/**
 * يقرأ اختيار المستخدم المحفوظ (أو null لو لم يختر)، ويتجاهل أخطاء التخزين المحجوب.
 */
const readSaved = (): Theme | null => {
  try { const v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch { return null; }
};

/** يطبّق الثيم على <html>؛ animate=true يضيف انتقالاً ناعماً للألوان لـ 400ms فقط */
function apply(t: Theme, animate: boolean) {
  const el = document.documentElement;
  if (animate) { el.classList.add('theme-fade'); setTimeout(() => el.classList.remove('theme-fade'), 400); }
  el.dataset.theme = t;
}

interface ThemeState { theme: Theme; ready: boolean; init: () => void; toggle: () => void }

/**
 * مخزن الثيم: init (يُستدعى مرة في Providers)، toggle (يبدّل ويحفظ)، ready (false حتى يُقرأ الثيم الفعلي لتجنب اختلاف الـ hydration).
 */
export const useTheme = create<ThemeState>((set, get) => ({
  theme: 'light',
  ready: false, // false حتى يُقرأ الثيم الفعلي في المتصفح (لتفادي اختلاف الـ hydration)
  init: () => {
    const t = readSaved() ?? systemTheme();
    apply(t, false);
    set({ theme: t, ready: true });
    // متابعة تغيير إعداد الجهاز طالما لم يحدد المستخدم اختياراً يدوياً
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (readSaved()) return;
      const next = systemTheme(); apply(next, true); set({ theme: next });
    });
  },
  toggle: () => {
    const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
    apply(next, true);
    try { localStorage.setItem(KEY, next); } catch { /* التخزين محجوب: يعمل الاختيار لهذه الجلسة فقط */ }
    set({ theme: next });
  },
}));
