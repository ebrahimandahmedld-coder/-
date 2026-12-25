/**
 * السلة المحفوظة على السيرفر (للمسجلين فقط). الفرونت يدمج سلة المتصفح معها عند الدخول ويحفظ كل تغيير.
 * ملاحظة: السلة هنا للعرض والمزامنة فقط؛ الأسعار الفعلية تُحسب عند الطلب من القاعدة (لا تثق بما فيها).
 */

import { Router } from 'express';
import { cartSchema } from '@restaurant/shared';
import { prisma } from '../db';
import { asyncHandler, ok } from '../utils';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const r = Router();
r.use('/cart', requireAuth);

/**
 * يرجّع السلة المحفوظة ({ items: [] } لو لا توجد).
 */
r.get('/cart', asyncHandler(async (req, res) => {
  const c = await prisma.cart.findUnique({ where: { userId: req.user!.id } });
  ok(res, { items: c?.items ?? [] });
}));

// استبدال كامل لمحتوى السلة (أبسط وأأمن من تعديل عنصر عنصر عند تعدد الأجهزة)
r.put('/cart', validate(cartSchema), asyncHandler(async (req, res) => {
  const items = req.body.items;
  await prisma.cart.upsert({ where: { userId: req.user!.id }, update: { items }, create: { userId: req.user!.id, items } });
  ok(res, { items });
}));

/**
 * يفرّغ السلة المحفوظة.
 */
r.delete('/cart', asyncHandler(async (req, res) => {
  await prisma.cart.deleteMany({ where: { userId: req.user!.id } });
  ok(res, { items: [] });
}));

export default r;
