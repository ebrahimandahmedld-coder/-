/**
 * مسارات الطلبات:
 *   POST /orders/quote       حساب الإجمالي بدون إنشاء (يستعمله الفرونت لعرض المبلغ)
 *   POST /orders             إنشاء طلب (يتطلب دخولاً) + بدء الدفع بالكارت إن اختير
 *   POST /orders/:id/pay     رابط دفع جديد لطلب كارت غير مدفوع
 *   GET  /orders · /orders/:id   طلباتي / تفاصيل طلب (صاحبه أو الموظفون فقط)
 *   PATCH /orders/:id/cancel إلغاء قبل التأكيد والدفع
 *   POST /coupons/validate   فحص كوبون
 * المبالغ كلها تُحسب من services/orders.ts + services/pricing.ts.
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config';
import { createOrderSchema, couponValidateSchema, quoteSchema } from '@restaurant/shared';
import { prisma } from '../db';
import { AppError, asyncHandler, ok, pageMeta, pageParams } from '../utils';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { buildDraft, newOrderNumber } from '../services/orders';
import { couponProblem } from '../services/pricing';
import { createCheckout, paymentsEnabled } from '../services/payments';
import { emitOrder } from '../events';

const r = Router();

/** حد إنشاء الطلبات لكل مستخدم (وليس لكل IP): 15 طلباً كل 10 دقائق يمنع الإغراق والطلبات المكررة */
const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest,
  keyGenerator: (req) => req.user?.id ?? 'anonymous',
  message: { success: false, code: 'RATE_LIMITED', message: 'طلبات كثيرة في وقت قصير، حاول بعد قليل' },
});
/** حد لحساب الأسعار (مسار عام بدون تسجيل دخول): 60 في الدقيقة لكل IP */
const quoteLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest, message: { success: false, code: 'RATE_LIMITED', message: 'طلبات كثيرة، حاول بعد قليل' } });

// عرض الأسعار (Quote) — نفس الحساب المستخدم عند إنشاء الطلب لضمان تطابق الأرقام
r.post('/orders/quote', quoteLimiter, validate(quoteSchema), asyncHandler(async (req, res) => {
  const { totals, coupon } = await buildDraft(req.body);
  ok(res, { ...totals, couponCode: coupon?.code ?? null });
}));

/**
 * إنشاء طلب. الخطوات: (1) فحص توفر الدفع بالكارت، (2) بناء المسودة وحساب كل المبالغ من القاعدة، (3) معاملة واحدة: زيادة عداد الكوبون بشرط (تمنع تجاوز الحد عند الطلبات المتزامنة) + إنشاء الطلب وبنوده وسجل الدفع، (4) بث حدث للأدمن، (5) للكارت: إنشاء رابط الدفع (لو فشل يبقى الطلب ويدفع العميل لاحقاً). يرجّع الطلب + checkoutUrl.
 */
r.post('/orders', requireAuth, orderLimiter, validate(createOrderSchema), asyncHandler(async (req, res) => {
  const input = req.body as ReturnType<typeof createOrderSchema.parse>;
  if (input.paymentMethod === 'CARD' && !paymentsEnabled) throw new AppError(422, 'PAYMENT_UNAVAILABLE', 'الدفع بالكارت غير متاح حالياً، اختر الدفع عند الاستلام');
  const { lines, coupon, totals } = await buildDraft(input);

  const order = await prisma.$transaction(async (tx) => {
    if (coupon) {
      // زيادة العداد بشرط الشرط نفسه لمنع تجاوز maxUses عند الطلبات المتزامنة
      const upd = await tx.coupon.updateMany({
        where: { id: coupon.id, OR: [{ maxUses: null }, { usedCount: { lt: coupon.maxUses ?? 0 } }] },
        data: { usedCount: { increment: 1 } },
      });
      if (upd.count === 0) throw new AppError(422, 'COUPON_INVALID', 'تم استنفاد عدد مرات استخدام الكوبون');
    }
    return tx.order.create({
      data: {
        orderNumber: newOrderNumber(), userId: req.user!.id, couponId: coupon?.id, type: input.type,
        customerPhone: input.phone, deliveryAddress: input.type === 'DELIVERY' ? input.deliveryAddress : null,
        paymentMethod: input.paymentMethod, notes: input.notes, ...totals,
        items: { create: lines.map((l) => ({ menuItemId: l.menuItemId, name: l.name, variantName: l.variantName, addons: l.addons, unitPrice: l.unitPrice, quantity: l.quantity, notes: l.notes })) },
        payments: { create: { provider: input.paymentMethod === 'CASH' ? 'cash' : 'card', amount: totals.total } },
      },
      include: { items: true },
    });
  });
  emitOrder({ type: 'order:new', orderId: order.id, orderNumber: order.orderNumber, status: order.status });

  // الدفع بالكارت: الطلب يُنشأ غير مدفوع ثم ننتقل لصفحة الدفع. لو فشلت بوابة الدفع يبقى الطلب ويمكن الدفع لاحقاً من صفحته.
  let checkoutUrl: string | null = null;
  if (input.paymentMethod === 'CARD') {
    try {
      const u = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { name: true, email: true } });
      checkoutUrl = await createCheckout({ id: order.id, orderNumber: order.orderNumber, total: Number(order.total), customer: { name: u?.name ?? 'Customer', email: u?.email ?? 'NA', phone: input.phone } });
    }
    catch { checkoutUrl = null; }
  }
  ok(res, { ...order, checkoutUrl }, undefined, 201);
}));

/**
 * يعيد إنشاء رابط الدفع لطلب كارت غير مدفوع وغير ملغي (حالة: العميل أغلق صفحة الدفع أو فشلت المحاولة الأولى). صاحب الطلب فقط.
 */
r.post('/orders/:id/pay', requireAuth, asyncHandler(async (req, res) => {
  const o = await prisma.order.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
  if (!o) throw new AppError(404, 'NOT_FOUND', 'الطلب غير موجود');
  if (o.paymentMethod !== 'CARD' || o.paymentStatus !== 'UNPAID' || o.status === 'CANCELLED') throw new AppError(409, 'NOT_PAYABLE', 'لا يمكن دفع هذا الطلب');
  const u = await prisma.user.findUnique({ where: { id: o.userId }, select: { name: true, email: true } });
  ok(res, { checkoutUrl: await createCheckout({ id: o.id, orderNumber: o.orderNumber, total: Number(o.total), customer: { name: u?.name ?? 'Customer', email: u?.email ?? 'NA', phone: o.customerPhone } }) });
}));

/**
 * طلباتي الأحدث أولاً مع ترقيم، وعناصر مختصرة لكل طلب.
 */
r.get('/orders', requireAuth, asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 10, 30);
  const where = { userId: req.user!.id };
  const [rows, total] = await prisma.$transaction([
    prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit, include: { items: { select: { name: true, quantity: true } } } }),
    prisma.order.count({ where }),
  ]);
  ok(res, rows, pageMeta(page, limit, total));
}));

/**
 * تفاصيل طلب. نرجع 404 (وليس 403) لو الطلب لغيرك كي لا نكشف وجود طلبات الآخرين.
 */
r.get('/orders/:id', requireAuth, asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { items: true } });
  const staff = req.user!.role === 'ADMIN' || req.user!.role === 'STAFF';
  if (!order || (order.userId !== req.user!.id && !staff)) throw new AppError(404, 'NOT_FOUND', 'الطلب غير موجود');
  ok(res, order);
}));

/**
 * إلغاء طلب بشرط: ملك المستخدم + حالته PENDING + غير مدفوع بالكارت. الشرط داخل نفس استعلام التحديث فلا يمكن تجاوزه بسباق زمني. المدفوع يُلغى بالتواصل مع المطعم (استرجاع يدوي).
 */
r.patch('/orders/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
  const upd = await prisma.order.updateMany({ where: { id: req.params.id, userId: req.user!.id, status: 'PENDING', paymentStatus: { not: 'PAID' } }, data: { status: 'CANCELLED' } });
  if (upd.count === 0) throw new AppError(409, 'CANNOT_CANCEL', 'لا يمكن إلغاء هذا الطلب (تم تأكيده أو دفعه). تواصل معنا لو محتاج مساعدة');
  const o = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (o) emitOrder({ type: 'order:status', orderId: o.id, orderNumber: o.orderNumber, status: o.status });
  ok(res, o);
}));

/**
 * فحص كود خصم قبل الطلب (الصلاحية، الحد الأدنى، عدد الاستعمالات). الخصم الفعلي يُحسب مجدداً عند إنشاء الطلب.
 */
r.post('/coupons/validate', validate(couponValidateSchema), asyncHandler(async (req, res) => {
  const { code, subtotal } = req.body as { code: string; subtotal: number };
  const c = await prisma.coupon.findUnique({ where: { code: code.toUpperCase() } });
  const problem = !c ? 'كود الخصم غير صحيح' : couponProblem({ ...c, discountValue: Number(c.discountValue), minOrderValue: Number(c.minOrderValue) }, subtotal);
  if (problem || !c) throw new AppError(422, 'COUPON_INVALID', problem ?? 'كود الخصم غير صحيح');
  ok(res, { code: c.code, discountType: c.discountType, discountValue: Number(c.discountValue), description: c.description });
}));

export default r;
