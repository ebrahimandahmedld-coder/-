import { describe, expect, it } from 'vitest';
import { calculateTotals, couponProblem, round2 } from '../src/services/pricing';

describe('calculateTotals', () => {
  it('يحسب الضريبة والتوصيل بدون كوبون', () => {
    expect(calculateTotals({ subtotal: 200, taxRatePercent: 14, deliveryFee: 25 })).toEqual({ subtotal: 200, discount: 0, deliveryFee: 25, tax: 28, total: 253 });
  });
  it('خصم نسبة مئوية قبل الضريبة', () => {
    const t = calculateTotals({ subtotal: 200, coupon: { discountType: 'PERCENT', discountValue: 10 }, taxRatePercent: 14, deliveryFee: 0 });
    expect(t).toMatchObject({ discount: 20, tax: 25.2, total: 205.2 });
  });
  it('الخصم الثابت لا يتجاوز الإجمالي', () => {
    const t = calculateTotals({ subtotal: 20, coupon: { discountType: 'FIXED', discountValue: 50 }, taxRatePercent: 14, deliveryFee: 0 });
    expect(t.discount).toBe(20);
    expect(t.total).toBe(0);
  });
  it('لا أخطاء كسور عشرية', () => { expect(round2(0.1 + 0.2)).toBe(0.3); });
});

describe('couponProblem', () => {
  const base = { discountType: 'FIXED' as const, discountValue: 10, minOrderValue: 100, maxUses: 5, usedCount: 0, startsAt: null, expiresAt: null, isActive: true };
  it('صالح', () => expect(couponProblem(base, 150)).toBeNull());
  it('أقل من الحد الأدنى', () => expect(couponProblem(base, 50)).toContain('الحد الأدنى'));
  it('منتهي', () => expect(couponProblem({ ...base, expiresAt: new Date(Date.now() - 1000) }, 150)).toContain('انتهت'));
  it('مستنفد', () => expect(couponProblem({ ...base, usedCount: 5 }, 150)).toContain('استنفاد'));
  it('غير مفعل', () => expect(couponProblem({ ...base, isActive: false }, 150)).toContain('غير مفعل'));
});
