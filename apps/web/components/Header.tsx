/**
 * الهيدر العلوي الثابت: الشعار، روابط التنقل، تبديل الثيم واللغة، الدخول/الخروج، والسلة بعدّاد.
 * روابط التنقل في المصفوفة links بالأعلى؛ أضف رابطاً جديداً هناك (وترجمته في lib/en.ts).
 */
'use client';
import { useT } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import LangToggle from './LangToggle';
import ThemeToggle from './ThemeToggle';
import { useAuth, useCart, useHydrated } from '@/lib/store';

const links = [
  { href: '/menu', label: 'المنيو' },
  { href: '/reservations', label: 'احجز طاولة' },
  { href: '/contact', label: 'تواصل معنا' },
];

/**
 * الهيدر. يظلّل نفسه عند التمرير، ويعرض زر الإدارة للأدمن/الموظف فقط، وعدّاد السلة ينبض عند تغيّره.
 */
export default function Header() {
  const { t } = useT();
  const hydrated = useHydrated();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.quantity, 0));

  /**
   * خروج: ينهي الجلسة على السيرفر (يمسح الكوكي) ثم يمسح الحالة المحلية؛ حتى لو فشل الطلب نخرج محلياً.
   */
  async function logout() {
    try { await api.post('/auth/logout'); } catch { /* حتى لو فشل الطلب نخرج محلياً */ }
    useAuth.getState().clear();
    toast.success(t("تم تسجيل الخروج"));
    router.push('/');
  }

  return (
    <header className={`sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur transition-shadow duration-300 ${scrolled ? 'shadow-md' : ''}`}>
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/" className="font-display text-3xl font-bold text-brand" aria-label={t("سفرة - الرئيسية")}>{t("سفرة")}</Link>
        <nav className="hidden items-center gap-5 sm:flex" aria-label={t("التنقل الرئيسي")}>
          {links.map((l) => <Link key={l.href} href={l.href} className="hover:text-brand">{t(l.label)}</Link>)}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <ThemeToggle />
          <LangToggle />
          {hydrated && user ? (
            <>
              {(user.role === 'ADMIN' || user.role === 'STAFF') && <Link href="/admin" className="btn-ghost !py-1.5 text-sm">{t("الإدارة")}</Link>}
              <Link href="/orders" className="btn-ghost !py-1.5 text-sm">{t("طلباتي")}</Link>
              <Link href="/account" className="hidden text-sm hover:text-brand sm:block">{t("حسابي")}</Link>
              <button onClick={logout} className="hidden text-sm text-muted hover:text-ink sm:block">{t("خروج")}</button>
            </>
          ) : (
            <Link href="/login" className="btn-ghost !py-1.5 text-sm">{t("دخول")}</Link>
          )}
          <Link href="/cart" className="btn-accent !py-1.5 text-sm" aria-label={`${t('السلة')} (${hydrated ? count : 0})`}>
            {t("السلة")}{hydrated && count > 0 && <span key={count} className="bump rounded-full bg-ink px-2 text-xs text-bg">{count}</span>}
          </Link>
        </div>
      </div>
      <nav className="flex justify-center gap-6 border-t border-line py-1.5 text-sm sm:hidden" aria-label={t("التنقل")}>
        {links.map((l) => <Link key={l.href} href={l.href}>{t(l.label)}</Link>)}
      </nav>
    </header>
  );
}
