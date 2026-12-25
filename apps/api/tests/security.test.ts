import { describe, expect, it } from 'vitest';
import { canTransition, changePasswordSchema, registerSchema } from '@restaurant/shared';

describe('سياسة كلمة المرور', () => {
  const base = { name: 'أحمد', email: 'a@b.com' };
  it('تقبل كلمة قوية', () => expect(registerSchema.safeParse({ ...base, password: 'Safra2026x' }).success).toBe(true));
  it('ترفض القصيرة', () => expect(registerSchema.safeParse({ ...base, password: 'ab1' }).success).toBe(false));
  it('ترفض بدون أرقام', () => expect(registerSchema.safeParse({ ...base, password: 'onlyletters' }).success).toBe(false));
  it('ترفض بدون حروف', () => expect(registerSchema.safeParse({ ...base, password: '1234567890' }).success).toBe(false));
  it('ترفض الشائعة', () => expect(registerSchema.safeParse({ ...base, password: 'Password123' }).success).toBe(false));
  it('ترفض ما يتجاوز 72 بايت (حد bcrypt)', () => expect(registerSchema.safeParse({ ...base, password: 'a1'.repeat(40) }).success).toBe(false));
  it('تغيير كلمة المرور يرفض نفس الحالية', () =>
    expect(changePasswordSchema.safeParse({ currentPassword: 'Safra2026x', newPassword: 'Safra2026x' }).success).toBe(false));
});

describe('دورة حياة الطلب', () => {
  it('المسار الطبيعي للتوصيل', () => {
    expect(canTransition('PENDING', 'CONFIRMED', 'DELIVERY')).toBe(true);
    expect(canTransition('CONFIRMED', 'PREPARING', 'DELIVERY')).toBe(true);
    expect(canTransition('PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERY')).toBe(true);
    expect(canTransition('OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY')).toBe(true);
  });
  it('الاستلام من الفرع يتخطى "في الطريق"', () => {
    expect(canTransition('PREPARING', 'OUT_FOR_DELIVERY', 'PICKUP')).toBe(false);
    expect(canTransition('PREPARING', 'DELIVERED', 'PICKUP')).toBe(true);
  });
  it('الحالات النهائية لا يخرج منها', () => {
    expect(canTransition('DELIVERED', 'PENDING', 'DELIVERY')).toBe(false);
    expect(canTransition('CANCELLED', 'CONFIRMED', 'DELIVERY')).toBe(false);
    expect(canTransition('DELIVERED', 'CANCELLED', 'DELIVERY')).toBe(false);
  });
  it('لا قفز فوق المراحل', () => expect(canTransition('PENDING', 'DELIVERED', 'DELIVERY')).toBe(false));
});
