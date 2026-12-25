/**
 * منطق بناء الطلب (قلب المشروع المالي). مبدأ أساسي: الفرونت يرسل فقط معرّفات وكميات، والسيرفر يجلب الأسعار من قاعدة البيانات ويحسب كل شيء. لا تثق أبداً بسعر قادم من المتصفح.
 */

import type { QuoteInput } from '@restaurant/shared';
import { prisma } from '../db';
import { AppError } from '../utils';
import { calculateTotals, couponProblem, round2 } from './pricing';
import { getSettings } from './settings';

const MAX_SUBTOTAL = 100_000;

/** يبني مسودة الطلب بالكامل من قاعدة البيانات — السعر لا يُؤخذ أبداً من الفرونت */
export async function buildDraft(input: QuoteInput) {
  const ids = [...new Set(input.items.map((i) => i.menuItemId))];
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: ids }, deletedAt: null, isAvailable: true },
    include: { variants: true, addons: { include: { addon: true } } },
  });
  const byId = new Map(menuItems.map((m) => [m.id, m]));

  const lines = input.items.map((line) => {
    const mi = byId.get(line.menuItemId);
    if (!mi) throw new AppError(422, 'ITEM_UNAVAILABLE', 'أحد الأصناف في السلة لم يعد متاحاً، حدّث السلة');
    let unit = Number(mi.price);
    let variantName: string | null = null;
    if (line.variantId) {
      const v = mi.variants.find((x) => x.id === line.variantId);
      if (!v) throw new AppError(422, 'VARIANT_INVALID', `الحجم المختار غير متاح للصنف ${mi.nameAr}`);
      unit += Number(v.priceDifference);
      variantName = v.name;
    }
    const addons = [...new Set(line.addonIds ?? [])].map((id) => {
      const a = mi.addons.find((x) => x.addonId === id)?.addon;
      if (!a || !a.isAvailable) throw new AppError(422, 'ADDON_INVALID', `إضافة غير متاحة للصنف ${mi.nameAr}`);
      return { id: a.id, name: a.name, price: Number(a.price) };
    });
    unit += addons.reduce((s, a) => s + a.price, 0);
    return { menuItemId: mi.id, name: mi.nameAr, variantName, addons, unitPrice: round2(unit), quantity: line.quantity, notes: line.notes ?? null };
  });

  const subtotal = round2(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  // سقف منطقي لقيمة الطلب الواحد (يمنع الطلبات الوهمية الضخمة أو أخطاء الإدخال)
  if (subtotal > MAX_SUBTOTAL) throw new AppError(422, 'ORDER_TOO_LARGE', 'قيمة الطلب كبيرة جداً، تواصل معنا هاتفياً');
  const settings = await getSettings();
  const minOrder = Number(settings.minOrderValue ?? 0);
  if (subtotal < minOrder) throw new AppError(422, 'MIN_ORDER', `الحد الأدنى للطلب ${minOrder} ج.م`);

  let coupon = null as Awaited<ReturnType<typeof prisma.coupon.findUnique>>;
  if (input.couponCode) {
    coupon = await prisma.coupon.findUnique({ where: { code: input.couponCode.toUpperCase() } });
    const problem = !coupon
      ? 'كود الخصم غير صحيح'
      : couponProblem({ ...coupon, discountValue: Number(coupon.discountValue), minOrderValue: Number(coupon.minOrderValue) }, subtotal);
    if (problem) throw new AppError(422, 'COUPON_INVALID', problem);
  }

  const totals = calculateTotals({
    subtotal,
    coupon: coupon ? { discountType: coupon.discountType, discountValue: Number(coupon.discountValue) } : null,
    taxRatePercent: Number(settings.taxRate ?? 0),
    deliveryFee: input.type === 'DELIVERY' ? Number(settings.deliveryFee ?? 0) : 0,
  });

  return { lines, coupon, totals };
}

/**
 * يولّد رقم طلب مقروءاً (SF-xxxx) مبنياً على الوقت + حروف عشوائية. العمود unique في القاعدة فلو تصادف تكرار نادر يفشل الإنشاء وتُعاد المحاولة.
 */
export const newOrderNumber = () =>
  `SF-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
