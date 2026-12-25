import { z } from 'zod';

/** كلمات مرور شائعة جداً مرفوضة حتى لو استوفت الشروط الأخرى */
const COMMON_PASSWORDS = new Set(['password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123', 'iloveyou1', '11111111', 'abc12345', 'admin1234', 'welcome1']);

/**
 * سياسة كلمة المرور (تُستعمل في التسجيل وتغيير كلمة المرور):
 * 8 أحرف فأكثر، حروف وأرقام، ليست شائعة، وبحد أقصى 72 بايت لأن bcrypt يتجاهل ما بعد ذلك.
 */
export const strongPassword = z
  .string()
  .min(8, 'كلمة المرور يجب ألا تقل عن 8 أحرف')
  .refine((p) => new TextEncoder().encode(p).length <= 72, 'كلمة المرور طويلة جداً')
  .refine((p) => /[A-Za-z\u0600-\u06FF]/.test(p) && /\d/.test(p), 'كلمة المرور يجب أن تحتوي على حروف وأرقام')
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), 'كلمة المرور شائعة جداً، اختر أخرى');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'الاسم قصير جداً').max(80),
  email: z.string().trim().toLowerCase().email('بريد إلكتروني غير صالح'),
  phone: z.string().trim().min(8, 'رقم الهاتف غير صالح').max(20).optional(),
  password: strongPassword,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('بريد إلكتروني غير صالح'),
  password: z.string().min(1, 'أدخل كلمة المرور'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const ORDER_TYPES = ['DELIVERY', 'PICKUP', 'DINE_IN'] as const;
export const PAYMENT_METHODS = ['CASH', 'CARD'] as const;
export const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] as const;

export const orderLineSchema = z.object({
  menuItemId: z.string().min(1),
  variantId: z.string().min(1).nullish(),
  addonIds: z.array(z.string().min(1)).max(10).default([]),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(300).optional(),
});

export const quoteSchema = z.object({
  type: z.enum(ORDER_TYPES),
  items: z.array(orderLineSchema).min(1, 'السلة فارغة').max(50),
  couponCode: z.string().trim().max(40).optional(),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export const createOrderSchema = quoteSchema
  .extend({
    phone: z.string().trim().min(8, 'رقم الهاتف غير صالح').max(20),
    deliveryAddress: z.string().trim().max(300).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).default('CASH'),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'DELIVERY' && !v.deliveryAddress) {
      ctx.addIssue({ code: 'custom', path: ['deliveryAddress'], message: 'أدخل عنوان التوصيل' });
    }
  });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const couponValidateSchema = z.object({
  code: z.string().trim().min(1).max(40),
  subtotal: z.number().min(0),
});

export const reservationSchema = z.object({
  guestName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(20),
  guests: z.number().int().min(1).max(20),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ غير صالح'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'وقت غير صالح'),
  notes: z.string().trim().max(300).optional(),
});
export type ReservationInput = z.infer<typeof reservationSchema>;

export const reviewSchema = z.object({
  menuItemId: z.string().min(1),
  orderId: z.string().min(1).optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  message: z.string().trim().min(5, 'الرسالة قصيرة جداً').max(1000),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const cartLineSchema = z.object({
  key: z.string().max(300), menuItemId: z.string().min(1), slug: z.string().max(120), name: z.string().max(120),
  variantId: z.string().nullable(), variantName: z.string().max(80).nullable(), addonIds: z.array(z.string()).max(10),
  addonNames: z.array(z.string().max(80)).max(10), unitPrice: z.number().min(0).max(100000), quantity: z.number().int().min(1).max(50),
  notes: z.string().max(300).optional(),
});
export const cartSchema = z.object({ items: z.array(cartLineSchema).max(50) });

export const addressSchema = z.object({
  label: z.string().trim().min(1, 'اسم العنوان مطلوب').max(40),
  street: z.string().trim().min(3, 'أدخل الشارع').max(200),
  city: z.string().trim().min(2, 'أدخل المدينة').max(60),
  area: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(200).optional(),
  isDefault: z.boolean().default(false),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'الاسم قصير جداً').max(80),
  phone: z.string().trim().min(8, 'رقم الهاتف غير صالح').max(20).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'أدخل كلمة المرور الحالية'),
    newPassword: strongPassword,
  })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'كلمة المرور الجديدة مطابقة للحالية' });

/* ===== دورة حياة الطلب (مشتركة بين السيرفر ولوحة الأدمن) =====*/
/**
 * دورة حياة الطلب (آلة حالات).
 * الحالات النهائية DELIVERED و CANCELLED لا يخرج منها الطلب أبداً، فلا يمكن "إحياء" طلب ملغي أو إعادة طلب مُسلَّم.
 * لتغيير مسار العمل (مثلاً إضافة حالة جديدة) عدّل الجدول NEXT فقط.
 */
export type OrderFlowStatus = 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
export type OrderFlowKind = 'DELIVERY' | 'PICKUP' | 'DINE_IN';

const ORDER_NEXT: Record<OrderFlowStatus, OrderFlowStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'], // طلبات الاستلام/الصالة تذهب من PREPARING إلى DELIVERED مباشرة
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

/** هل يسمح بالانتقال من حالة إلى أخرى؟ "في الطريق" متاحة لطلبات التوصيل فقط. */
export function canTransition(from: OrderFlowStatus, to: OrderFlowStatus, type: OrderFlowKind): boolean {
  if (!ORDER_NEXT[from]?.includes(to)) return false;
  if (to === 'OUT_FOR_DELIVERY' && type !== 'DELIVERY') return false;
  return true;
}

/** الحالات التي يمكن الانتقال إليها من حالة معينة (لعرضها في قائمة الأدمن) */
export const allowedNextStatuses = (from: OrderFlowStatus, type: OrderFlowKind) => (Object.keys(ORDER_NEXT) as OrderFlowStatus[]).filter((to) => canTransition(from, to, type));

export interface PageMeta { page: number; limit: number; total: number; totalPages: number }
export interface ApiEnvelope<T> { success: boolean; data: T; message: string; meta?: PageMeta }
