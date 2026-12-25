/**
 * إعدادات المطعم المخزنة في جدول Setting (الضريبة، رسوم التوصيل، الاسم...). تُخزَّن في الكاش 5 دقائق ويُمسح الكاش عند تعديلها من لوحة الإدارة.
 */

import { prisma } from '../db';
import { cached } from '../cache';
import { paymentsEnabled } from './payments';

/**
 * كل الإعدادات (للاستعمال الداخلي في السيرفر فقط، تحتوي قيماً حساسة محتملة).
 */
export const getSettings = () =>
  cached('settings:all', 300, async () => {
    const rows = await prisma.setting.findMany();
    return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, string>;
  });

const PUBLIC_KEYS = ['restaurantName', 'tagline', 'currency', 'taxRate', 'deliveryFee', 'minOrderValue', 'phone', 'email', 'openingHours', 'facebook', 'instagram'];
/**
 * الإعدادات المسموح عرضها للعامة فقط (قائمة PUBLIC_KEYS) + هل الدفع بالكارت مفعّل. لإظهار إعداد جديد في الموقع أضف مفتاحه إلى PUBLIC_KEYS.
 */
export const publicSettings = async () => {
  const s = await getSettings();
  return { ...Object.fromEntries(PUBLIC_KEYS.filter((k) => k in s).map((k) => [k, s[k]])), cardPayments: String(paymentsEnabled) };
};
