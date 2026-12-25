/**
 * عميل الـ API المركزي: كل اتصال بين الموقع والسيرفر يمر من هنا (لا تستعمل fetch مباشرة في الصفحات).
 * المسؤوليات:
 *   1) العنوان الأساسي من NEXT_PUBLIC_API_URL (لا عناوين ثابتة في الكود).
 *   2) إضافة access token تلقائياً، وإرسال الكوكيز (credentials) لتجديد الجلسة.
 *   3) عند 401: يجدد الجلسة مرة واحدة ثم يعيد الطلب (وإن فشل يسجل الخروج).
 *   4) توحيد الأخطاء في ApiError برسالة عربية جاهزة للعرض.
 *   5) هيدر X-Requested-With: حماية CSRF يطلبها السيرفر على /auth/refresh و /auth/logout.
 * مثال: const items = await api.get<MenuItemSummary[]>('/menu-items');
 */
import type { PageMeta } from '@restaurant/shared';
import { useAuth } from './store';

/**
 * عنوان الـ API (يُحقن وقت البناء). في الإنتاج: https://api.دومينك/api/v1
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

/**
 * خطأ موحد: status (رمز HTTP، و0 لانقطاع الشبكة) · code (مثل VALIDATION_ERROR) · message (نص عربي للعرض) · details.
 */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

let refreshing: Promise<boolean> | null = null;
/** تجديد الـ Access Token عبر الـ Refresh Cookie — طلب واحد فقط حتى لو فشلت عدة طلبات معاً */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    const p = (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'safra-web' } });
        if (!res.ok) return false;
        const j = await res.json();
        useAuth.getState().setSession(j.data.user, j.data.accessToken);
        return true;
      } catch { return false; }
    })();
    refreshing = p;
    p.finally(() => { refreshing = null; });
  }
  return refreshing;
}

/**
 * الدالة الأساسية. ترجّع { data, meta } وترمي ApiError عند أي فشل. retry=false يمنع إعادة المحاولة بعد تجديد الجلسة (لتفادي حلقة لا نهائية).
 */
export async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<{ data: T; meta?: PageMeta }> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  headers.set('X-Requested-With', 'safra-web'); // حماية CSRF: يطلبها السيرفر على /auth/refresh و /auth/logout
  const token = useAuth.getState().token;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let res: Response;
  try { res = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' }); }
  catch { throw new ApiError(0, 'NETWORK', 'تعذر الاتصال بالخادم، تأكد من الإنترنت وحاول مرة أخرى'); }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return request<T>(path, init, false);
    useAuth.getState().clear();
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new ApiError(res.status, json?.code ?? 'ERROR', json?.message ?? 'حدث خطأ غير متوقع', json?.details);
  return { data: json.data as T, meta: json.meta };
}

/**
 * يحوّل كائن JS إلى نص JSON للإرسال.
 */
const body = (b: unknown) => JSON.stringify(b);
/**
 * اختصارات الاستعمال: get / page (ترجّع meta للترقيم) / post / put / patch / del. كلها ترجّع data مباشرة ما عدا page.
 */
export const api = {
  get: <T>(p: string) => request<T>(p).then((r) => r.data),
  page: <T>(p: string) => request<T[]>(p),
  post: <T>(p: string, b?: unknown) => request<T>(p, { method: 'POST', body: b === undefined ? undefined : body(b) }).then((r) => r.data),
  put: <T>(p: string, b?: unknown) => request<T>(p, { method: 'PUT', body: b === undefined ? undefined : body(b) }).then((r) => r.data),
  del: <T>(p: string) => request<T>(p, { method: 'DELETE' }).then((r) => r.data),
  patch: <T>(p: string, b?: unknown) => request<T>(p, { method: 'PATCH', body: b === undefined ? undefined : body(b) }).then((r) => r.data),
};

/** للاستخدام داخل Server Components: لا يكسر الصفحة إن كان الـ API متوقفاً وقت البناء */
export async function serverGet<T>(path: string, fallback: T, revalidate = 60): Promise<T> {
  const base = process.env.API_URL_INTERNAL ?? API_URL;
  try {
    const res = await fetch(`${base}${path}`, { next: { revalidate } });
    if (!res.ok) return fallback;
    const j = await res.json();
    return (j.data ?? fallback) as T;
  } catch { return fallback; }
}
