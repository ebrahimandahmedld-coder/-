/**
 * تقريب لمنزلتين عشريتين مع تعويض خطأ الفاصلة العائمة (0.1+0.2 → 0.3).
 */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface CouponLike {
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderValue: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}

/** يرجّع رسالة خطأ بالعربي لو الكوبون غير صالح، أو null لو صالح */
export function couponProblem(c: CouponLike, subtotal: number, now = new Date()): string | null {
  if (!c.isActive) return 'الكوبون غير مفعل';
  if (c.startsAt && c.startsAt > now) return 'الكوبون لم يبدأ بعد';
  if (c.expiresAt && c.expiresAt < now) return 'انتهت صلاحية الكوبون';
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return 'تم استنفاد عدد مرات استخدام الكوبون';
  if (subtotal < c.minOrderValue) return `الحد الأدنى للطلب لاستخدام الكوبون ${c.minOrderValue} ج.م`;
  return null;
}

export interface TotalsInput {
  subtotal: number;
  coupon?: Pick<CouponLike, 'discountType' | 'discountValue'> | null;
  taxRatePercent: number;
  deliveryFee: number;
}

/**
 * يحسب إجماليات الطلب: المجموع الفرعي ← الخصم (نسبة أو ثابت، لا يتجاوز المجموع) ← الضريبة على الباقي ← رسوم التوصيل ← الإجمالي. هذه هي الدالة الوحيدة المعتمدة لحساب المبالغ (العرض والطلب الفعلي يستعملانها معاً).
 */
export function calculateTotals({ subtotal, coupon, taxRatePercent, deliveryFee }: TotalsInput) {
  const sub = round2(subtotal);
  let discount = 0;
  if (coupon) {
    discount = coupon.discountType === 'PERCENT' ? (sub * coupon.discountValue) / 100 : coupon.discountValue;
    discount = Math.min(round2(discount), sub);
  }
  const taxable = sub - discount;
  const tax = round2((taxable * taxRatePercent) / 100);
  const total = round2(taxable + tax + deliveryFee);
  return { subtotal: sub, discount, deliveryFee: round2(deliveryFee), tax, total };
}
