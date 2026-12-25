/**
 * إعداد Tailwind. الألوان كلها متغيرات CSS (في app/globals.css) فتتبدل تلقائياً بين الوضع الليلي والنهاري؛ لتغيير هوية الموقع عدّل المتغيرات هناك لا هنا.
 */
import type { Config } from 'tailwindcss';
/**
 * يحوّل اسم متغير لون إلى قيمة Tailwind تدعم الشفافية (مثل bg-brand/20).
 */
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { bg: c('bg'), surface: c('surface'), ink: c('ink'), muted: c('muted'), line: c('line'), brand: c('brand'), accent: c('accent'), danger: c('danger'), 'on-brand': c('on-brand') },
      fontFamily: { display: ['var(--font-display)', 'serif'], sans: ['var(--font-body)', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
} satisfies Config;
