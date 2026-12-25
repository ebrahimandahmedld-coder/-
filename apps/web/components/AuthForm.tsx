/**
 * نموذج الدخول وإنشاء الحساب (نفس المكوّن بوضعين). التحقق يتم بنفس مخططات Zod التي يستعملها السيرفر (packages/shared).
 */
'use client';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { loginSchema, registerSchema } from '@restaurant/shared';
import { api } from '@/lib/api';
import { errMessage } from '@/lib/format';
import { useAuth } from '@/lib/store';
import type { User } from '@/lib/types';

/**
 * mode='login' أو 'register'. بعد النجاح يحفظ الجلسة ويحوّل المستخدم للمسار ?next= (بعد التأكد أنه مسار داخلي) أو للمنيو.
 */
export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { t } = useT();
  const router = useRouter();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  /**
   * يتحقق محلياً أولاً (رسائل فورية)، ثم يرسل للسيرفر. أخطاء السيرفر (مثل قفل الحساب) تظهر كـ toast.
   */
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = mode === 'login' ? { email: f.email, password: f.password } : { name: f.name, email: f.email, phone: f.phone || undefined, password: f.password };
    const parsed = (mode === 'login' ? loginSchema : registerSchema).safeParse(payload);
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0] as string, i.message]))); return; }
    setErrors({}); setBusy(true);
    try {
      const r = await api.post<{ user: User; accessToken: string }>(`/auth/${mode}`, parsed.data);
      useAuth.getState().setSession(r.user, r.accessToken);
      toast.success(mode === 'login' ? `${t('أهلاً')} ${r.user.name}` : t("تم إنشاء حسابك"));
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/menu');
    } catch (err) { toast.error(errMessage(err)); } finally { setBusy(false); }
  }

  const field = (k: keyof typeof f, label: string, type = 'text', dir?: 'ltr') => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      <input id={k} type={type} dir={dir} className="input" value={f[k]} onChange={set(k)} autoComplete={k === 'password' ? (mode === 'login' ? 'current-password' : 'new-password') : k} />
      {errors[k] && <p className="mt-1 text-sm text-danger">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-md space-y-4 p-6" noValidate>
      <h1 className="font-display text-3xl text-brand">{mode === 'login' ? t("تسجيل الدخول") : t("إنشاء حساب")}</h1>
      {mode === 'register' && field('name', t("الاسم"))}
      {field('email', t("البريد الإلكتروني"), 'email', 'ltr')}
      {mode === 'register' && field('phone', t("رقم الموبايل (اختياري)"), 'tel', 'ltr')}
      {field('password', t("كلمة المرور"), 'password', 'ltr')}
      <button className="btn-primary w-full" disabled={busy}>{busy ? t("لحظة...") : mode === 'login' ? t("دخول") : t("إنشاء الحساب")}</button>
      <p className="text-center text-sm text-muted">
        {mode === 'login' ? <>{t("معندكش حساب؟")} <Link className="text-brand underline" href="/register">{t("أنشئ حساب")}</Link></> : <>{t("عندك حساب؟")} <Link className="text-brand underline" href="/login">{t("سجّل دخول")}</Link></>}
      </p>
    </form>
  );
}
