/**
 * لوحة الإدارة (/api/v1/admin/*): كل المسارات تتطلب دور ADMIN أو STAFF (الإعدادات ADMIN فقط) وكل عملية تعديل تُسجَّل في AuditLog.
 * الأقسام: إحصائيات · الطلبات · الأقسام · الأصناف · الكوبونات · الحجوزات · الرسائل · الإعدادات.
 * بعد أي تعديل على المنيو/الإعدادات نمسح الكاش (invalidate) كي يرى الزوار التغيير فوراً.
 * الحذف "ناعم" (deletedAt) حتى لا تضيع الطلبات القديمة المرتبطة بالصنف.
 */

import { Router } from 'express';
import { z } from 'zod';
import { ORDER_STATUSES, canTransition } from '@restaurant/shared';
import { prisma } from '../db';
import { invalidate } from '../cache';
import { emitOrder } from '../events';
import { logger } from '../logger';
import { AppError, asyncHandler, ok, pageMeta, pageParams } from '../utils';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

const r = Router();
r.use(requireAuth, requireRole('ADMIN', 'STAFF'));

/**
 * سجل التدقيق: أي طلب تعديل (POST/PATCH/PUT/DELETE) ناجح داخل لوحة الإدارة يُسجَّل
 * (من نفّذه، المسار، الحالة، وجسم الطلب مقتطعاً). فشل التسجيل لا يؤثر على العملية نفسها.
 */
r.use((req, res, next) => {
  if (req.method !== 'GET') {
    const body = JSON.stringify(req.body ?? {}).slice(0, 2000);
    res.on('finish', () => {
      if (res.statusCode >= 400) return;
      prisma.auditLog.create({ data: { userId: req.user!.id, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, meta: { body } } })
        .catch((e) => logger.warn({ err: e.message }, 'audit log failed'));
    });
  }
  next();
});

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug بحروف إنجليزية صغيرة وشرطات فقط');
const money = z.number().min(0).max(100000);

// ---------- Dashboard ----------
r.get('/stats', asyncHandler(async (_req, res) => {
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const weekAgo = new Date(startOfDay.getTime() - 6 * 864e5);
  const valid = { status: { not: 'CANCELLED' as const } };
  const [today, week, byStatus, top, pendingReservations] = await Promise.all([
    prisma.order.aggregate({ where: { ...valid, createdAt: { gte: startOfDay } }, _sum: { total: true }, _count: true }),
    prisma.order.aggregate({ where: { ...valid, createdAt: { gte: weekAgo } }, _sum: { total: true }, _count: true }),
    prisma.order.groupBy({ by: ['status'], _count: true }),
    prisma.orderItem.groupBy({ by: ['menuItemId', 'name'], where: { order: valid }, _sum: { quantity: true }, orderBy: { _sum: { quantity: 'desc' } }, take: 5 }),
    prisma.reservation.count({ where: { status: 'PENDING' } }),
  ]);
  ok(res, {
    todaySales: Number(today._sum.total ?? 0), todayOrders: today._count,
    weekSales: Number(week._sum.total ?? 0), weekOrders: week._count,
    byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])),
    topItems: top.map((t) => ({ name: t.name, quantity: t._sum.quantity ?? 0 })),
    pendingReservations,
  });
}));

// ---------- Orders ----------
r.get('/orders', asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 20, 50);
  const status = ORDER_STATUSES.find((s) => s === req.query.status);
  const where = status ? { status } : {};
  const [rows, total] = await prisma.$transaction([
    prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit, include: { items: true, user: { select: { name: true } } } }),
    prisma.order.count({ where }),
  ]);
  ok(res, rows, pageMeta(page, limit, total));
}));

/**
 * تغيير حالة طلب. القواعد:
 *  - الانتقال يجب أن يكون مسموحاً في packages/shared (canTransition) (لا رجوع من تم التسليم/ملغي).
 *  - التحديث مشروط بالحالة الحالية (compare-and-set) كي لا يتعارض موظفان يعدّلان الطلب معاً.
 *  - عند تسليم طلب كاش يُعتبر مدفوعاً، ويُرسل إشعار للعميل.
 */
r.patch('/orders/:id/status', validate(z.object({ status: z.enum(ORDER_STATUSES) })), asyncHandler(async (req, res) => {
  const { status } = req.body as { status: (typeof ORDER_STATUSES)[number] };
  const order = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!order) throw new AppError(404, 'NOT_FOUND', 'الطلب غير موجود');
  if (!canTransition(order.status, status, order.type)) throw new AppError(409, 'BAD_TRANSITION', 'لا يمكن نقل الطلب لهذه الحالة من حالته الحالية');

  const updated = await prisma.$transaction(async (tx) => {
    const cashDelivered = status === 'DELIVERED' && order.paymentMethod === 'CASH';
    const u = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status, ...(cashDelivered ? { paymentStatus: 'PAID' } : {}) } });
    if (u.count === 0) throw new AppError(409, 'CONFLICT', 'تم تعديل الطلب من شخص آخر، حدّث الصفحة');
    if (cashDelivered) await tx.payment.updateMany({ where: { orderId: order.id }, data: { status: 'PAID' } });
    await tx.notification.create({ data: { userId: order.userId, title: `تحديث الطلب ${order.orderNumber}`, body: `حالة طلبك الآن: ${status}` } });
    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });
  emitOrder({ type: 'order:status', orderId: updated.id, orderNumber: updated.orderNumber, status: updated.status });
  ok(res, updated);
}));


// ---------- Categories ----------
const categorySchema = z.object({ name: z.string().min(1), nameAr: z.string().min(1), slug, description: z.string().optional(), imageUrl: z.string().url().optional(), sortOrder: z.number().int().default(0), isActive: z.boolean().default(true) });
/**
 * كل الأقسام غير المحذوفة (بما فيها غير النشطة).
 */
r.get('/categories', asyncHandler(async (_req, res) => ok(res, await prisma.category.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } }))));
/**
 * إنشاء قسم. slug يجب أن يكون فريداً بحروف إنجليزية صغيرة وشرطات.
 */
r.post('/categories', validate(categorySchema), asyncHandler(async (req, res) => { const c = await prisma.category.create({ data: req.body }); await invalidate('menu:'); ok(res, c, undefined, 201); }));
/**
 * تعديل جزئي لقسم (أي حقل من المخطط).
 */
r.patch('/categories/:id', validate(categorySchema.partial()), asyncHandler(async (req, res) => { const c = await prisma.category.update({ where: { id: req.params.id }, data: req.body }); await invalidate('menu:'); ok(res, c); }));
/**
 * حذف ناعم لقسم (يُخفى من الموقع ولا يُمسح من القاعدة).
 */
r.delete('/categories/:id', asyncHandler(async (req, res) => { await prisma.category.update({ where: { id: req.params.id }, data: { deletedAt: new Date(), isActive: false } }); await invalidate('menu:'); ok(res, null); }));

// ---------- Menu items ----------
const itemSchema = z.object({
  categoryId: z.string().min(1), name: z.string().min(1), nameAr: z.string().min(1), slug,
  description: z.string().optional(), price: money, imageUrl: z.string().url().optional(),
  calories: z.number().int().min(0).optional(), preparationTime: z.number().int().min(0).optional(),
  isAvailable: z.boolean().default(true), isFeatured: z.boolean().default(false), isVegetarian: z.boolean().default(false), isSpicy: z.boolean().default(false),
});
/**
 * كل الأصناف (حتى غير المتاحة) للإدارة، مع ترقيم حتى 100.
 */
r.get('/menu-items', asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 20, 100);
  const where = { deletedAt: null };
  const [rows, total] = await prisma.$transaction([
    prisma.menuItem.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit, include: { category: { select: { nameAr: true } } } }),
    prisma.menuItem.count({ where }),
  ]);
  ok(res, rows, pageMeta(page, limit, total));
}));
/**
 * إنشاء صنف جديد (التحقق من السعر والحقول عبر itemSchema).
 */
r.post('/menu-items', validate(itemSchema), asyncHandler(async (req, res) => { const i = await prisma.menuItem.create({ data: req.body }); await invalidate('menu:'); ok(res, i, undefined, 201); }));
/**
 * تعديل جزئي: السعر، الإتاحة، التمييز، إلخ. تغيير السعر لا يؤثر على الطلبات القديمة لأنها تحتفظ بنسخة من السعر (OrderItem.unitPrice).
 */
r.patch('/menu-items/:id', validate(itemSchema.partial()), asyncHandler(async (req, res) => { const i = await prisma.menuItem.update({ where: { id: req.params.id }, data: req.body }); await invalidate('menu:'); ok(res, i); }));
/**
 * حذف ناعم للصنف (يصبح غير متاح ومخفياً).
 */
r.delete('/menu-items/:id', asyncHandler(async (req, res) => { await prisma.menuItem.update({ where: { id: req.params.id }, data: { deletedAt: new Date(), isAvailable: false } }); await invalidate('menu:'); ok(res, null); }));

// ---------- Coupons ----------
const couponSchema = z.object({
  code: z.string().min(3).max(40).transform((s) => s.toUpperCase()), description: z.string().optional(),
  discountType: z.enum(['PERCENT', 'FIXED']), discountValue: money, minOrderValue: money.default(0),
  maxUses: z.number().int().min(1).nullable().optional(), startsAt: z.coerce.date().nullable().optional(), expiresAt: z.coerce.date().nullable().optional(), isActive: z.boolean().default(true),
}).refine((c) => c.discountType !== 'PERCENT' || c.discountValue <= 100, { message: 'النسبة لا تتجاوز 100%', path: ['discountValue'] });
/**
 * كل الكوبونات.
 */
r.get('/coupons', asyncHandler(async (_req, res) => ok(res, await prisma.coupon.findMany({ orderBy: { code: 'asc' } }))));
/**
 * إنشاء كوبون (الكود يُحوَّل لحروف كبيرة، والنسبة لا تتجاوز 100%).
 */
r.post('/coupons', validate(couponSchema), asyncHandler(async (req, res) => ok(res, await prisma.coupon.create({ data: req.body }), undefined, 201)));
/**
 * تفعيل/إيقاف كوبون أو تعديل حد الاستعمال والانتهاء فقط (لا تغيير القيمة بعد الإنشاء للحفاظ على السجل).
 */
r.patch('/coupons/:id', validate(z.object({ isActive: z.boolean().optional(), maxUses: z.number().int().min(1).nullable().optional(), expiresAt: z.coerce.date().nullable().optional() })),
  asyncHandler(async (req, res) => ok(res, await prisma.coupon.update({ where: { id: req.params.id }, data: req.body }))));

// ---------- Reservations / messages / settings ----------
r.get('/reservations', asyncHandler(async (_req, res) => ok(res, await prisma.reservation.findMany({ orderBy: [{ date: 'desc' }, { time: 'asc' }], take: 100 }))));
/**
 * تغيير حالة حجز (تأكيد/إلغاء/اكتمال).
 */
r.patch('/reservations/:id', validate(z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED']) })),
  asyncHandler(async (req, res) => ok(res, await prisma.reservation.update({ where: { id: req.params.id }, data: { status: req.body.status } }))));
/**
 * رسائل التواصل (آخر 100).
 */
r.get('/messages', asyncHandler(async (_req, res) => ok(res, await prisma.contactMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }))));

/**
 * كل الإعدادات (ADMIN فقط).
 */
r.get('/settings', requireRole('ADMIN'), asyncHandler(async (_req, res) => ok(res, Object.fromEntries((await prisma.setting.findMany()).map((s) => [s.key, s.value])))));
/**
 * تحديث/إنشاء إعدادات (ADMIN فقط، حد 30 مفتاحاً و200 حرف للقيمة) ثم مسح الكاش.
 */
r.put('/settings', requireRole('ADMIN'), validate(z.record(z.string().max(200)).refine((o) => Object.keys(o).length <= 30)),
  asyncHandler(async (req, res) => {
    const entries = Object.entries(req.body as Record<string, string>);
    await prisma.$transaction(entries.map(([key, value]) => prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })));
    await invalidate('settings:');
    ok(res, null);
  }));

export default r;
