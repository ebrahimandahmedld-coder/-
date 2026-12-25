/**
 * مزامنة السلة مع حساب المستخدم (لا يعرض شيئاً):
 *   عند الدخول: دمج سلة المتصفح مع سلة الحساب (نأخذ الأكبر كمية لنفس السطر فلا تتضاعف عند تكرار الدخول).
 *   بعدها: كل تغيير في السلة يُحفظ على السيرفر بعد 0.8 ثانية (debounce).
 *   أي فشل في المزامنة لا يؤثر: السلة المحلية تكفي ويتم الاعتماد على سعر السيرفر عند الطلب.
 */
'use client';
import { useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth, useCart, type CartLine } from '@/lib/store';

/** يدمج سلة المتصفح مع سلة الحساب عند الدخول، ثم يحفظ كل تغيير على السيرفر (بتأخير 0.8 ثانية) */
async function mergeServerCart() {
  const server = await api.get<{ items: CartLine[] }>('/cart');
  const map = new Map(server.items.map((l) => [l.key, l]));
  for (const l of useCart.getState().lines) {
    const e = map.get(l.key);
    map.set(l.key, e ? { ...e, quantity: Math.min(50, Math.max(e.quantity, l.quantity)) } : l);
  }
  const lines = [...map.values()].slice(0, 50);
  useCart.setState({ lines });
  await api.put('/cart', { items: lines });
}

/**
 * يشترك في تغيّر التوكن (دخول/خروج) وتغيّر السلة، ويلغي الاشتراكات عند إزالة المكوّن.
 */
export default function CartSync() {
  useEffect(() => {
    let synced = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => { try { await mergeServerCart(); synced = true; } catch { /* السلة المحلية تكفي إن فشل الدمج */ } };

    if (useAuth.getState().token) run();
    const offAuth = useAuth.subscribe((s, p) => {
      if (s.token && !p.token) run();
      if (!s.token) synced = false;
    });
    const offCart = useCart.subscribe((s, p) => {
      if (!synced || s.lines === p.lines) return;
      clearTimeout(timer);
      timer = setTimeout(() => { api.put('/cart', { items: s.lines }).catch(() => {}); }, 800);
    });
    return () => { offAuth(); offCart(); clearTimeout(timer); };
  }, []);
  return null;
}
