/**
 * مزوّد الخدمات العامة للتطبيق (يلف كل الصفحات من app/layout.tsx):
 *   React Query (كاش الطلبات) · إشعارات toast · استرجاع اللغة والثيم المحفوظين · تجديد الجلسة بعد تحديث الصفحة · مزامنة السلة.
 */
'use client';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { refreshSession } from '@/lib/api';
import { useAuth } from '@/lib/store';
import { useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import CartSync from './CartSync';

/**
 * يُنشأ QueryClient مرة واحدة: staleTime دقيقة (لا نعيد الجلب بلا داعٍ)، محاولة إعادة واحدة، وبدون جلب عند العودة للنافذة.
 */
export default function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
  }));

  // بعد تحديث الصفحة: المستخدم محفوظ لكن التوكن في الذاكرة فقط → نجدده من الـ Refresh Cookie
  useEffect(() => {
    const { user, token } = useAuth.getState();
    if (user && !token) refreshSession().then((okay) => { if (!okay) useAuth.getState().clear(); });
  }, []);

  const theme = useTheme((s) => s.theme);
  useEffect(() => { useTheme.getState().init(); }, []);

  // اللغة: نسترجع المحفوظة بعد أول رندر، ونضبط lang/dir على <html>
  useEffect(() => {
    useLocale.persist.rehydrate();
    const apply = (l: string) => { document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; };
    apply(useLocale.getState().locale);
    return useLocale.subscribe((s) => apply(s.locale));
  }, []);

  return (
    <QueryClientProvider client={client}>
      <CartSync />
      {children}
      <Toaster position="top-center" theme={theme} richColors closeButton />
    </QueryClientProvider>
  );
}
