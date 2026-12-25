/**
 * لوحة الإدارة (/admin) — للأدمن والموظفين فقط (useRequireAuth). عربية فقط.
 * التبويبات: الطلبات · الإحصائيات · المنيو · الكوبونات · الحجوزات · الإعدادات (للأدمن فقط في السيرفر).
 * التحديث اللحظي: اتصال SSE يستقبل أحداث الطلبات فيحدّث القوائم فوراً وينبّه بطلب جديد؛ والاستعلام الدوري مجرد احتياط.
 * الصلاحيات الحقيقية يفرضها السيرفر؛ إخفاء الأزرار هنا للراحة فقط.
 */
'use client';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ORDER_STATUSES, allowedNextStatuses, type OrderFlowKind, type OrderFlowStatus } from '@restaurant/shared';
import { api, API_URL } from '@/lib/api';
import { errMessage, formatDate, formatDay, formatPrice, RES_STATUS_LABEL, STATUS_LABEL } from '@/lib/format';
import { useRequireAuth } from '@/lib/hooks';
import type { Order, Reservation, Stats } from '@/lib/types';

const TABS = [['orders', 'الطلبات'], ['stats', 'الإحصائيات'], ['menu', 'المنيو'], ['coupons', 'الكوبونات'], ['reservations', 'الحجوزات'], ['settings', 'الإعدادات']] as const;

/**
 * يفتح قناة SSE بتذكرة قصيرة العمر، ويعيد الاتصال تلقائياً (بتذكرة جديدة) عند الانقطاع، ويغلقها عند مغادرة الصفحة.
 */
export default function AdminPage() {
  const user = useRequireAuth(['ADMIN', 'STAFF']);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('orders');
  const qc = useQueryClient();

  // بث مباشر (SSE): أي طلب جديد أو تغيير حالة أو دفع يظهر فوراً بدون تحديث الصفحة
  useEffect(() => {
    if (!user) return;
    let es: EventSource | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    /**
     * يطلب تذكرة من السيرفر ثم يفتح EventSource. عند حدث order: يحدّث الطلبات والإحصائيات ويعرض تنبيهاً للطلب الجديد/المدفوع.
     */
    async function open() {
      try {
        const { ticket } = await api.post<{ ticket: string }>('/admin/stream/ticket');
        es = new EventSource(`${API_URL}/admin/stream?ticket=${encodeURIComponent(ticket)}`);
        es.addEventListener('order', (ev) => {
          const d = JSON.parse((ev as MessageEvent).data) as { type: string; orderNumber: string };
          qc.invalidateQueries({ queryKey: ['admin-orders'] });
          qc.invalidateQueries({ queryKey: ['admin-stats'] });
          if (d.type === 'order:new') toast.info(`طلب جديد ${d.orderNumber}`);
          if (d.type === 'order:paid') toast.success(`تم دفع الطلب ${d.orderNumber}`);
        });
        es.onerror = () => { es?.close(); if (!stopped) retry = setTimeout(open, 5000); }; // إعادة اتصال تلقائية بتذكرة جديدة
      } catch { if (!stopped) retry = setTimeout(open, 10_000); }
    }
    open();
    return () => { stopped = true; clearTimeout(retry); es?.close(); };
  }, [user, qc]);

  if (!user) return <div className="card h-64 animate-pulse bg-line/40" aria-busy />;
  return (
    <div>
      <h1 className="font-display text-4xl text-brand">لوحة الإدارة</h1>
      <div className="mt-4 flex gap-2" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === k ? 'border-brand bg-brand text-on-brand' : 'border-line'}`}>{l}</button>)}
      </div>
      <div className="mt-6">{tab === 'orders' ? <OrdersTab /> : tab === 'stats' ? <StatsTab /> : tab === 'menu' ? <MenuTab /> : tab === 'coupons' ? <CouponsTab /> : tab === 'settings' ? <SettingsTab /> : <ReservationsTab />}</div>
    </div>
  );
}

/**
 * الطلبات مع فلتر الحالة. قائمة تغيير الحالة تعرض الحالة الحالية والحالات المسموح الانتقال إليها فقط (نفس قواعد السيرفر في packages/shared).
 */
function OrdersTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  // التحديث اللحظي عبر SSE، وهذا الاستعلام الدوري مجرد احتياط
  const { data, isPending, error } = useQuery({ queryKey: ['admin-orders', status], queryFn: () => api.page<Order>(`/admin/orders?limit=30${status ? `&status=${status}` : ''}`), refetchInterval: 60_000 });
  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/admin/orders/${id}/status`, { status }),
    onSuccess: () => { toast.success('تم تحديث الحالة'); qc.invalidateQueries({ queryKey: ['admin-orders'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  return (
    <div>
      <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="فلترة بالحالة">
        <option value="">كل الحالات</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
      {isPending ? <div className="card mt-4 h-40 animate-pulse bg-line/40" /> : error ? <p className="mt-4 text-danger">{errMessage(error)}</p> : (
        <ul className="mt-4 space-y-3">
          {data.data.length === 0 && <p className="py-8 text-center text-muted">مفيش طلبات.</p>}
          {data.data.map((o) => (
            <li key={o.id} className="card flex flex-wrap items-start justify-between gap-3 p-4">
              <div>
                <p className="font-semibold"><span dir="ltr">{o.orderNumber}</span> · {o.user?.name}</p>
                <p className="text-sm text-muted">{formatDate(o.createdAt, 'ar')} · <span dir="ltr">{o.customerPhone}</span></p>
                <p className="mt-1 text-sm">{o.items.map((i) => `${i.quantity}× ${i.name}`).join('، ')}</p>
                {o.deliveryAddress && <p className="text-sm text-muted">{o.deliveryAddress}</p>}
              </div>
              <div className="space-y-2 text-end">
                <p className="font-bold">{formatPrice(o.total, 'ar')}</p>
                <select className="input !py-1.5" value={o.status} disabled={change.isPending} onChange={(e) => change.mutate({ id: o.id, status: e.target.value })} aria-label="تغيير الحالة">
                  {[o.status as OrderFlowStatus, ...allowedNextStatuses(o.status as OrderFlowStatus, o.type as OrderFlowKind)].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * مبيعات اليوم وآخر 7 أيام والأكثر مبيعاً وحجوزات تنتظر المراجعة.
 */
function StatsTab() {
  const { data: s, isPending, error } = useQuery({ queryKey: ['admin-stats'], queryFn: () => api.get<Stats>('/admin/stats'), refetchInterval: 120_000 });
  if (isPending) return <div className="card h-40 animate-pulse bg-line/40" />;
  if (error || !s) return <p className="text-danger">{errMessage(error)}</p>;
  const box = (k: string, v: string) => <div className="card p-4"><p className="text-sm text-muted">{k}</p><p className="text-2xl font-bold text-brand">{v}</p></div>;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {box('مبيعات النهارده', formatPrice(s.todaySales, 'ar'))}{box('طلبات النهارده', String(s.todayOrders))}
        {box('مبيعات آخر 7 أيام', formatPrice(s.weekSales, 'ar'))}{box('حجوزات تنتظر المراجعة', String(s.pendingReservations))}
      </div>
      <div className="card p-5">
        <h2 className="font-display text-2xl text-brand">الأكثر مبيعاً</h2>
        <ul className="mt-3 space-y-2">{s.topItems.map((t) => <li key={t.name} className="menu-row"><span>{t.name}</span><span className="leader" /><span>{t.quantity} طلب</span></li>)}</ul>
      </div>
    </div>
  );
}

/**
 * تأكيد/إلغاء/إكمال حجوزات الطاولات.
 */
function ReservationsTab() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin-res'], queryFn: () => api.get<Reservation[]>('/admin/reservations') });
  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/admin/reservations/${id}`, { status }),
    onSuccess: () => { toast.success('تم التحديث'); qc.invalidateQueries({ queryKey: ['admin-res'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  if (isPending) return <div className="card h-40 animate-pulse bg-line/40" />;
  return (
    <ul className="space-y-3">
      {data?.length === 0 && <p className="py-8 text-center text-muted">مفيش حجوزات.</p>}
      {data?.map((r) => (
        <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-semibold">{r.guestName} · {r.guests} أشخاص</p><p className="text-sm text-muted">{formatDay(r.date, 'ar')} · {r.time} · <span dir="ltr">{r.phone}</span></p></div>
          <select className="input !w-auto !py-1.5" value={r.status} onChange={(e) => change.mutate({ id: r.id, status: e.target.value })} aria-label="حالة الحجز">
            {Object.entries(RES_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </li>
      ))}
    </ul>
  );
}

interface AdminItem { id: string; nameAr: string; name: string; slug: string; price: number; isAvailable: boolean; isFeatured: boolean; category: { nameAr: string } }
interface AdminCat { id: string; nameAr: string }
interface AdminCoupon { id: string; code: string; discountType: 'PERCENT' | 'FIXED'; discountValue: number; minOrderValue: number; maxUses: number | null; usedCount: number; expiresAt: string | null; isActive: boolean }

/**
 * إدارة المنيو: إضافة صنف، تعديل السعر (يُحفظ عند مغادرة الخانة)، إيقاف/تشغيل الإتاحة والتمييز، وحذف ناعم.
 */
function MenuTab() {
  const qc = useQueryClient();
  const items = useQuery({ queryKey: ['admin-items'], queryFn: () => api.page<AdminItem>('/admin/menu-items?limit=100') });
  const cats = useQuery({ queryKey: ['admin-cats'], queryFn: () => api.get<AdminCat[]>('/admin/categories') });
  const patch = useMutation({
    mutationFn: ({ id, ...b }: { id: string } & Record<string, unknown>) => api.patch(`/admin/menu-items/${id}`, b),
    onSuccess: () => { toast.success('تم الحفظ'); qc.invalidateQueries({ queryKey: ['admin-items'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/admin/menu-items/${id}`),
    onSuccess: () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: ['admin-items'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  const [f, setF] = useState({ categoryId: '', name: '', nameAr: '', slug: '', price: '' });
  const create = useMutation({
    mutationFn: () => api.post('/admin/menu-items', { ...f, price: Number(f.price) }),
    onSuccess: () => { toast.success('تمت إضافة الصنف'); setF({ categoryId: '', name: '', nameAr: '', slug: '', price: '' }); qc.invalidateQueries({ queryKey: ['admin-items'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  return (
    <div className="space-y-8">
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="card grid gap-3 p-4 sm:grid-cols-6">
        <select className="input" required value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })} aria-label="القسم">
          <option value="">القسم</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
        </select>
        <input className="input" required placeholder="الاسم بالعربي" value={f.nameAr} onChange={(e) => setF({ ...f, nameAr: e.target.value })} />
        <input className="input" required dir="ltr" placeholder="English name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" required dir="ltr" placeholder="slug-example" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
        <input className="input" required type="number" min="0" step="0.5" placeholder="السعر" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
        <button className="btn-primary" disabled={create.isPending}>إضافة صنف</button>
      </form>
      {items.isPending ? <div className="card h-40 animate-pulse bg-line/40" /> : (
        <ul className="divide-y divide-line card">
          {items.data?.data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><p className="font-semibold">{i.nameAr}</p><p className="text-xs text-muted">{i.category.nameAr}</p></div>
              <input className="input !w-24 !py-1.5" type="number" min="0" step="0.5" defaultValue={i.price} aria-label={`سعر ${i.nameAr}`}
                onBlur={(e) => { const v = Number(e.target.value); if (v !== Number(i.price) && v >= 0) patch.mutate({ id: i.id, price: v }); }} />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={i.isAvailable} onChange={(e) => patch.mutate({ id: i.id, isAvailable: e.target.checked })} />متاح</label>
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={i.isFeatured} onChange={(e) => patch.mutate({ id: i.id, isFeatured: e.target.checked })} />مميز</label>
              <button className="text-sm text-muted hover:text-danger" onClick={() => confirm(`حذف ${i.nameAr}؟`) && remove.mutate(i.id)}>حذف</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * إنشاء الكوبونات وتفعيلها/إيقافها مع عرض عدد الاستعمالات.
 */
function CouponsTab() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['admin-coupons'], queryFn: () => api.get<AdminCoupon[]>('/admin/coupons') });
  const toggle = useMutation({
    mutationFn: (c: AdminCoupon) => api.patch(`/admin/coupons/${c.id}`, { isActive: !c.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-coupons'] }), onError: (e) => toast.error(errMessage(e)),
  });
  const [f, setF] = useState({ code: '', discountType: 'PERCENT', discountValue: '', minOrderValue: '0', maxUses: '', expiresAt: '' });
  const create = useMutation({
    mutationFn: () => api.post('/admin/coupons', {
      code: f.code, discountType: f.discountType, discountValue: Number(f.discountValue), minOrderValue: Number(f.minOrderValue || 0),
      maxUses: f.maxUses ? Number(f.maxUses) : null, expiresAt: f.expiresAt ? new Date(f.expiresAt).toISOString() : null,
    }),
    onSuccess: () => { toast.success('تم إنشاء الكوبون'); setF({ code: '', discountType: 'PERCENT', discountValue: '', minOrderValue: '0', maxUses: '', expiresAt: '' }); qc.invalidateQueries({ queryKey: ['admin-coupons'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  return (
    <div className="space-y-8">
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="card grid gap-3 p-4 sm:grid-cols-6">
        <input className="input" required dir="ltr" placeholder="CODE" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        <select className="input" value={f.discountType} onChange={(e) => setF({ ...f, discountType: e.target.value })} aria-label="النوع"><option value="PERCENT">نسبة %</option><option value="FIXED">مبلغ ثابت</option></select>
        <input className="input" required type="number" min="0" placeholder="القيمة" value={f.discountValue} onChange={(e) => setF({ ...f, discountValue: e.target.value })} />
        <input className="input" type="number" min="0" placeholder="حد أدنى للطلب" value={f.minOrderValue} onChange={(e) => setF({ ...f, minOrderValue: e.target.value })} />
        <input className="input" type="number" min="1" placeholder="أقصى استخدام" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />
        <input className="input" type="date" dir="ltr" aria-label="ينتهي في" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} />
        <button className="btn-primary sm:col-span-6" disabled={create.isPending}>إنشاء كوبون</button>
      </form>
      <ul className="space-y-2">
        {list.data?.map((c) => (
          <li key={c.id} className="card flex flex-wrap items-center justify-between gap-3 p-3">
            <div>
              <p className="font-semibold" dir="ltr">{c.code}</p>
              <p className="text-sm text-muted">{c.discountType === 'PERCENT' ? `${c.discountValue}%` : formatPrice(c.discountValue, 'ar')} · حد أدنى {formatPrice(c.minOrderValue, 'ar')} · استُخدم {c.usedCount}{c.maxUses ? ` / ${c.maxUses}` : ''}{c.expiresAt ? ` · ينتهي ${formatDay(c.expiresAt, 'ar')}` : ''}</p>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.isActive} onChange={() => toggle.mutate(c)} />مفعّل</label>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SETTING_FIELDS: [string, string][] = [
  ['restaurantName', 'اسم المطعم'], ['tagline', 'الشعار'], ['taxRate', 'نسبة الضريبة %'], ['deliveryFee', 'رسوم التوصيل'],
  ['minOrderValue', 'الحد الأدنى للطلب'], ['phone', 'الهاتف'], ['email', 'البريد'], ['openingHours', 'مواعيد العمل'],
];
/**
 * إعدادات المطعم (الاسم، الضريبة، التوصيل...). تُحفظ المفاتيح المعدّلة فقط. لإضافة إعداد جديد أضفه في SETTING_FIELDS (وفي PUBLIC_KEYS بالسيرفر لو سيظهر للزوار).
 */
function SettingsTab() {
  const qc = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['admin-settings'], queryFn: () => api.get<Record<string, string>>('/admin/settings'), retry: false });
  const [edit, setEdit] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api.put('/admin/settings', edit),
    onSuccess: () => { toast.success('تم حفظ الإعدادات'); setEdit({}); qc.invalidateQueries({ queryKey: ['admin-settings'] }); },
    onError: (e) => toast.error(errMessage(e)),
  });
  if (error) return <p className="text-danger">{errMessage(error)}</p>;
  if (!data) return <div className="card h-40 animate-pulse bg-line/40" />;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="card max-w-xl space-y-3 p-5">
      {SETTING_FIELDS.map(([k, label]) => (
        <div key={k}><label className="label" htmlFor={`s-${k}`}>{label}</label>
          <input id={`s-${k}`} className="input" value={edit[k] ?? data[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></div>
      ))}
      <button className="btn-primary" disabled={save.isPending || Object.keys(edit).length === 0}>حفظ</button>
    </form>
  );
}
