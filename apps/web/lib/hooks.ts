/**
 * Hooks مساعدة عامة.
 */
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useHydrated } from './store';

/**
 * يؤخر تحديث القيمة (300ms افتراضياً): نستعمله في البحث كي لا نرسل طلباً مع كل حرف.
 */
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** يحوّل غير المسجلين إلى صفحة الدخول (ويرجعهم بعد الدخول) */
export function useRequireAuth(roles?: string[]) {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useAuth((s) => s.user);
  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    else if (roles && !roles.includes(user.role)) router.replace('/');
  }, [hydrated, user, roles, router]);
  return hydrated && !!user && (!roles || roles.includes(user.role)) ? user : null;
}
