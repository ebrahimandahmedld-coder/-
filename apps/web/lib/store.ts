/**
 * مخازن الحالة العامة (Zustand): المستخدم المسجل والسلة.
 *   useAuth: المستخدم يُحفظ في localStorage، أما الـ access token فيبقى في الذاكرة فقط (أأمن؛ يُجدَّد من كوكي الـ refresh بعد تحديث الصفحة).
 *   useCart: السلة تُحفظ في المتصفح، ويزامنها components/CartSync.tsx مع السيرفر للمسجلين.
 * تنبيه hydration: لأن القيم تأتي من localStorage، اعرضها بعد useHydrated() لتتفادى اختلاف رسم السيرفر عن المتصفح.
 */
'use client';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from './types';

interface AuthState {
  user: User | null;
  token: string | null; // في الذاكرة فقط (لا يُخزَّن في localStorage)
  setSession: (u: User, t: string) => void;
  clear: () => void;
}
/**
 * حالة الدخول: user (بياناته)، token (access token في الذاكرة)، setSession عند الدخول، clear عند الخروج.
 */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({ user: null, token: null, setSession: (user, token) => set({ user, token }), clear: () => set({ user: null, token: null }) }),
    { name: 'safra-auth', partialize: (s) => ({ user: s.user }) },
  ),
);

/**
 * سطر في السلة. key = (الصنف + الحجم + الإضافات) يدمج الأسطر المتطابقة. unitPrice للعرض فقط؛ السعر الحقيقي يحسبه السيرفر عند الطلب.
 */
export interface CartLine {
  key: string; menuItemId: string; slug: string; name: string; variantId: string | null; variantName: string | null;
  addonIds: string[]; addonNames: string[]; unitPrice: number; quantity: number; notes?: string;
}
interface CartState {
  lines: CartLine[];
  add: (l: Omit<CartLine, 'key'>) => void;
  setQty: (key: string, q: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}
/**
 * يبني مفتاح السطر: نفس الصنف/الحجم/الإضافات ⇒ نفس المفتاح ⇒ تزيد الكمية بدل سطر جديد.
 */
export const lineKey = (menuItemId: string, variantId: string | null, addonIds: string[]) => [menuItemId, variantId ?? '-', [...addonIds].sort().join(',')].join('|');

/**
 * السلة: add (دمج بالمفتاح مع سقف 50)، setQty (0 أو أقل يحذف السطر)، remove، clear.
 */
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (l) => set((s) => {
        const key = lineKey(l.menuItemId, l.variantId, l.addonIds);
        const found = s.lines.find((x) => x.key === key);
        const lines = found
          ? s.lines.map((x) => (x.key === key ? { ...x, quantity: Math.min(50, x.quantity + l.quantity) } : x))
          : [...s.lines, { ...l, key }];
        return { lines };
      }),
      setQty: (key, q) => set((s) => ({ lines: q <= 0 ? s.lines.filter((x) => x.key !== key) : s.lines.map((x) => (x.key === key ? { ...x, quantity: Math.min(50, q) } : x)) })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((x) => x.key !== key) })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'safra-cart' },
  ),
);

/** لتفادي اختلاف الـ hydration بين السيرفر والمتصفح عند قراءة localStorage */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
