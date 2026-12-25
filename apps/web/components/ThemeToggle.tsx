'use client';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

/** زر تبديل الوضع الليلي/النهاري (شمس/قمر برسوم دوران) */
export default function ThemeToggle() {
  const { t } = useT();
  const { theme, ready, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button onClick={toggle} aria-pressed={dark} disabled={!ready}
      aria-label={t(dark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي')}
      title={t(dark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي')}
      className="relative h-9 w-9 rounded-lg border border-line transition hover:bg-line/40 active:scale-90">
      <svg viewBox="0 0 24 24" className={`absolute inset-0 m-auto h-5 w-5 transition duration-300 ${ready && !dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg viewBox="0 0 24 24" className={`absolute inset-0 m-auto h-5 w-5 transition duration-300 ${ready && dark ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-50 opacity-0'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    </button>
  );
}
