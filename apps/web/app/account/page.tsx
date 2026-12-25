/**
 * صفحة حسابي (/account) — تتطلب تسجيل دخول. تبويبات: بياناتي (مع تغيير كلمة المرور والخروج من كل الأجهزة) · عناويني · المفضلة · الإشعارات.
 */
'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { addressSchema, changePasswordSchema, profileSchema } from '@restaurant/shared';
import MenuCard from '@/components/MenuCard';
import { api } from '@/lib/api';
import { errMessage, formatDate } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useRequireAuth } from '@/lib/hooks';
import { useAuth } from '@/lib/store';
import type { Address, MenuItemSummary, Notification, User } from '@/lib/types';

const TABS = [['profile', 'بياناتي'], ['addresses', 'عناويني'], ['favorites', 'المفضلة'], ['notifications', 'الإشعارات']] as const;

/**
 * حاوية التبويبات.
 */
export default function AccountPage() {
  const user = useRequireAuth();
  const { t } = useT();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('profile');
  if (!user) return <div className="card h-64 animate-pulse bg-line/40" aria-busy />;
  return (
    <div>
      <h1 className="font-display text-4xl text-brand">{t('حسابي')}</h1>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === k ? 'border-brand bg-brand text-on-brand' : 'border-line'}`}>{t(l)}</button>)}
      </div>
      <div className="mt-6">
        {tab === 'profile' ? <><Profile user={user} /><PasswordForm /><LogoutAll /></> : tab === 'addresses' ? <Addresses /> : tab === 'favorites' ? <Favorites /> : <Notifications />}
      </div>
    </div>
  );
}

/**
 * تعديل الاسم والهاتف (البريد لا يتغير).
 */
function Profile({ user }: { user: User }) {
  const { t } = useT();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [err, setErr] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (b: unknown) => api.patch<User>('/account/profile', b),
    onSuccess: (u) => { useAuth.setState({ user: u }); toast.success(t('تم حفظ بياناتك')); },
    onError: (e) => toast.error(errMessage(e)),
  });
  /**
   * تحقق محلي بـ profileSchema ثم حفظ.
   */
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = profileSchema.safeParse({ name, phone: phone || undefined });
    if (!p.success) return setErr(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErr({}); save.mutate(p.data);
  }
  return (
    <form onSubmit={submit} className="card max-w-md space-y-4 p-5" noValidate>
      <div><label className="label" htmlFor="n">{t('الاسم')}</label><input id="n" className="input" value={name} onChange={(e) => setName(e.target.value)} />{err.name && <p className="mt-1 text-sm text-danger">{err.name}</p>}</div>
      <div><label className="label" htmlFor="ph">{t('رقم الموبايل')}</label><input id="ph" dir="ltr" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />{err.phone && <p className="mt-1 text-sm text-danger">{err.phone}</p>}</div>
      <p className="text-sm text-muted" dir="ltr">{user.email}</p>
      <button className="btn-primary" disabled={save.isPending}>{t('حفظ')}</button>
    </form>
  );
}

/**
 * قائمة العناوين المحفوظة + نموذج إضافة عنوان. العنوان الأول يصبح افتراضياً (السيرفر).
 */
function Addresses() {
  const { t } = useT();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['addresses'], queryFn: () => api.get<Address[]>('/account/addresses') });
  const [f, setF] = useState({ label: '', street: '', city: '', area: '', notes: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const add = useMutation({
    mutationFn: (b: unknown) => api.post('/account/addresses', b),
    onSuccess: () => { toast.success(t('تم حفظ العنوان')); setF({ label: '', street: '', city: '', area: '', notes: '' }); qc.invalidateQueries({ queryKey: ['addresses'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/account/addresses/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }), onError: (e) => toast.error(errMessage(e)),
  });
  /**
   * تحقق محلي بـ addressSchema ثم حفظ.
   */
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = addressSchema.safeParse({ label: f.label, street: f.street, city: f.city, area: f.area || undefined, notes: f.notes || undefined });
    if (!p.success) return setErr(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErr({}); add.mutate(p.data);
  }
  const fld = (k: keyof typeof f, label: string) => (
    <div><label className="label" htmlFor={`a-${k}`}>{t(label)}</label><input id={`a-${k}`} className="input" value={f[k]} onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))} />{err[k] && <p className="mt-1 text-sm text-danger">{err[k]}</p>}</div>
  );
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <ul className="space-y-3">
        {list.isPending && <div className="card h-24 animate-pulse bg-line/40" />}
        {list.data?.length === 0 && <p className="text-muted">{t('مفيش عناوين محفوظة لسه.')}</p>}
        {list.data?.map((a) => (
          <li key={a.id} className="card flex items-start justify-between gap-3 p-4">
            <div><p className="font-semibold">{a.label}{a.isDefault && <span className="ms-2 rounded bg-accent/30 px-2 text-xs">{t('افتراضي')}</span>}</p><p className="text-sm text-muted">{[a.street, a.area, a.city].filter(Boolean).join('، ')}</p></div>
            <button onClick={() => del.mutate(a.id)} className="text-sm text-muted hover:text-danger">{t('حذف')}</button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="card space-y-3 p-5" noValidate>
        <h2 className="font-display text-2xl text-brand">{t('عنوان جديد')}</h2>
        {fld('label', 'الاسم (البيت، الشغل...)')}{fld('street', 'الشارع ورقم العمارة')}{fld('area', 'المنطقة')}{fld('city', 'المدينة')}{fld('notes', 'علامة مميزة')}
        <button className="btn-primary" disabled={add.isPending}>{t('حفظ العنوان')}</button>
      </form>
    </div>
  );
}

/**
 * شبكة الأصناف المفضلة.
 */
function Favorites() {
  const { t } = useT();
  const { data, isPending } = useQuery({ queryKey: ['favorites'], queryFn: () => api.get<MenuItemSummary[]>('/account/favorites') });
  if (isPending) return <div className="card h-40 animate-pulse bg-line/40" />;
  if (!data?.length) return <p className="py-10 text-center text-muted">{t('مفيش أصناف في المفضلة. افتح أي صنف واضغط "أضف للمفضلة".')}</p>;
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{data.map((i) => <MenuCard key={i.id} item={i} />)}</div>;
}

/**
 * إشعارات الحساب (مثل تغيّر حالة الطلب) مع زر تعليم الكل كمقروء.
 */
function Notifications() {
  const { t, locale } = useT();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<Notification[]>('/account/notifications') });
  const read = useMutation({ mutationFn: () => api.post('/account/notifications/read'), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <div className="max-w-xl">
      {data?.some((n) => !n.isRead) && <button className="btn-ghost mb-3" onClick={() => read.mutate()}>{t('تعليم الكل كمقروء')}</button>}
      {data?.length === 0 && <p className="text-muted">{t('مفيش إشعارات.')}</p>}
      <ul className="space-y-2">{data?.map((n) => <li key={n.id} className={`card p-3 ${n.isRead ? '' : 'border-brand'}`}><p className="font-semibold">{n.title}</p><p className="text-sm">{n.body}</p><p className="text-xs text-muted">{formatDate(n.createdAt, locale)}</p></li>)}</ul>
    </div>
  );
}

/**
 * تغيير كلمة المرور. الخادم ينهي جلسات الأجهزة الأخرى ويرجّع توكن جديداً نحفظه لتبقى هذه الجلسة.
 */
function PasswordForm() {
  const { t } = useT();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const change = useMutation({
    mutationFn: (b: unknown) => api.patch<{ accessToken: string }>('/account/password', b),
    // الخادم ينهي جلسات الأجهزة الأخرى ويعطي هذا الجهاز توكن جديداً كي يبقى مسجلاً
    onSuccess: (r) => { useAuth.setState({ token: r.accessToken }); toast.success(t('تم تغيير كلمة المرور')); setF({ currentPassword: '', newPassword: '', confirm: '' }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  /**
   * تحقق بـ changePasswordSchema + تطابق خانة التأكيد.
   */
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = changePasswordSchema.safeParse({ currentPassword: f.currentPassword, newPassword: f.newPassword });
    const errors: Record<string, string> = p.success ? {} : Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message]));
    if (f.newPassword !== f.confirm) errors.confirm = t('كلمتا المرور غير متطابقتين');
    setErr(errors);
    if (p.success && !errors.confirm) change.mutate(p.data);
  }
  const fld = (k: keyof typeof f, label: string, auto: string) => (
    <div>
      <label className="label" htmlFor={`pw-${k}`}>{t(label)}</label>
      <input id={`pw-${k}`} type="password" dir="ltr" autoComplete={auto} className="input" value={f[k]} onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))} />
      {err[k] && <p className="mt-1 text-sm text-danger">{err[k]}</p>}
    </div>
  );
  return (
    <form onSubmit={submit} className="card mt-6 max-w-md space-y-4 p-5" noValidate>
      <h2 className="font-display text-2xl text-brand">{t('تغيير كلمة المرور')}</h2>
      {fld('currentPassword', 'كلمة المرور الحالية', 'current-password')}
      {fld('newPassword', 'كلمة المرور الجديدة', 'new-password')}
      {fld('confirm', 'تأكيد كلمة المرور الجديدة', 'new-password')}
      <button className="btn-primary" disabled={change.isPending}>{t('تغيير كلمة المرور')}</button>
      <p className="text-xs text-muted">{t('تغيير كلمة المرور يُسجّل خروجك من باقي الأجهزة.')}</p>
    </form>
  );
}

/** خروج من كل الأجهزة (يُبطل كل الجلسات الأخرى ويخرجك من هذا الجهاز أيضاً) */
function LogoutAll() {
  const { t } = useT();
  const out = useMutation({
    mutationFn: () => api.post('/auth/logout-all'),
    onSuccess: () => { useAuth.getState().clear(); toast.success(t('تم تسجيل الخروج من كل الأجهزة')); window.location.href = '/login'; },
    onError: (e) => toast.error(errMessage(e)),
  });
  return (
    <div className="mt-6 max-w-md">
      <button className="btn-ghost" disabled={out.isPending} onClick={() => confirm(t('تسجيل الخروج من كل الأجهزة؟')) && out.mutate()}>{t('تسجيل الخروج من كل الأجهزة')}</button>
    </div>
  );
}
