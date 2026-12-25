/**
 * مسارات التفاعل: الحجوزات، التقييمات، رسائل التواصل. النماذج العامة عليها حد 20 طلب/ساعة لكل IP ضد الإزعاج (spam).
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { contactSchema, reservationSchema, reviewSchema } from '@restaurant/shared';
import { prisma } from '../db';
import { config } from '../config';
import { AppError, asyncHandler, ok, pageMeta, pageParams } from '../utils';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const r = Router();
const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'محاولات كثيرة، حاول لاحقاً' }, skip: () => config.isTest });

/**
 * حجز طاولة (مفتوح للزوار؛ يُربط بالحساب لو المستخدم مسجل). يرفض التواريخ السابقة. الحالة تبدأ PENDING ويؤكدها الأدمن.
 */
r.post('/reservations', formLimiter, optionalAuth, validate(reservationSchema), asyncHandler(async (req, res) => {
  const { date, ...rest } = req.body;
  const day = new Date(`${date}T00:00:00.000Z`);
  if (day.getTime() < new Date().setUTCHours(0, 0, 0, 0)) throw new AppError(422, 'PAST_DATE', 'لا يمكن الحجز في تاريخ سابق');
  const created = await prisma.reservation.create({ data: { ...rest, date: day, userId: req.user?.id } });
  ok(res, created, undefined, 201);
}));

/**
 * حجوزاتي (آخر 50).
 */
r.get('/reservations/my', requireAuth, asyncHandler(async (req, res) => {
  ok(res, await prisma.reservation.findMany({ where: { userId: req.user!.id }, orderBy: { date: 'desc' }, take: 50 }));
}));

/**
 * تقييم صنف. الشرط: المستخدم استلم هذا الصنف فعلاً (طلب بحالة DELIVERED). بعد الحفظ نعيد حساب متوسط تقييم الصنف وعدده داخل نفس المعاملة. التقييم المكرر لنفس الطلب يُرفض بقيد unique.
 */
r.post('/reviews', requireAuth, validate(reviewSchema), asyncHandler(async (req, res) => {
  const { menuItemId, orderId, rating, comment } = req.body as { menuItemId: string; orderId?: string; rating: number; comment?: string };
  // التقييم فقط لمن استلم الصنف فعلاً
  const bought = await prisma.orderItem.findFirst({
    where: { menuItemId, order: { userId: req.user!.id, status: 'DELIVERED', ...(orderId ? { id: orderId } : {}) } },
    select: { orderId: true },
  });
  if (!bought) throw new AppError(403, 'NOT_PURCHASED', 'يمكنك تقييم الأصناف التي استلمتها فقط');

  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.review.create({ data: { userId: req.user!.id, menuItemId, orderId: bought.orderId, rating, comment } });
    const agg = await tx.review.aggregate({ where: { menuItemId }, _avg: { rating: true }, _count: true });
    await tx.menuItem.update({ where: { id: menuItemId }, data: { rating: Math.round((agg._avg.rating ?? 0) * 10) / 10, ratingCount: agg._count } });
    return created;
  });
  ok(res, review, undefined, 201);
}));

/**
 * رسالة تواصل من الموقع (تظهر للأدمن في /admin/messages).
 */
r.post('/contact', formLimiter, validate(contactSchema), asyncHandler(async (req, res) => {
  await prisma.contactMessage.create({ data: req.body });
  ok(res, null, undefined, 201);
}));

export default r;
