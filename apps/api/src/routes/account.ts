/**
 * مسارات حساب المستخدم (كلها تتطلب تسجيل دخول، ومحصورة في بيانات المستخدم نفسه عبر userId في كل استعلام).
 *   بياناتي · كلمة المرور · العناوين · المفضلة · الإشعارات
 */

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { addressSchema, changePasswordSchema, profileSchema } from '@restaurant/shared';
import { config } from '../config';
import { issueSession } from '../services/tokens';
import { prisma } from '../db';
import { AppError, asyncHandler, ok } from '../utils';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const r = Router();
r.use('/account', requireAuth);

/**
 * تعديل الاسم والهاتف فقط. لا يمكن تغيير البريد أو الدور من هنا (validate يحذف أي حقل آخر).
 */
r.patch('/account/profile', validate(profileSchema), asyncHandler(async (req, res) => {
  const u = await prisma.user.update({ where: { id: req.user!.id }, data: req.body });
  ok(res, { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });
}));

// تغيير كلمة المرور: يتطلب الحالية، مع حد للمحاولات لمنع التخمين
const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'محاولات كثيرة، حاول بعد قليل' }, skip: () => config.isTest });

/**
 * تغيير كلمة المرور: يتطلب الحالية، ويرفع tokenVersion لإنهاء الجلسات الأخرى، ويرجّع access token جديداً لهذا الجهاز. محدود بـ 10 محاولات/15 دقيقة.
 */
r.patch('/account/password', passwordLimiter, validate(changePasswordSchema), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash)))
    throw new AppError(400, 'WRONG_PASSWORD', 'كلمة المرور الحالية غير صحيحة');
  // رفع tokenVersion يُنهي جلسات كل الأجهزة الأخرى؛ ونعيد إصدار جلسة لهذا الجهاز كي لا يُطرد صاحب الطلب
  const updated = await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12), tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null } });
  ok(res, { accessToken: issueSession(res, updated) });
}));

// ---------- العناوين ----------
r.get('/account/addresses', asyncHandler(async (req, res) => {
  ok(res, await prisma.address.findMany({ where: { userId: req.user!.id }, orderBy: [{ isDefault: 'desc' }, { label: 'asc' }], take: 20 }));
}));

/**
 * إضافة عنوان (حد أقصى 10). أول عنوان يصبح افتراضياً تلقائياً، وجعل عنوان افتراضي يُلغي الافتراضي السابق داخل معاملة واحدة.
 */
r.post('/account/addresses', validate(addressSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  if ((await prisma.address.count({ where: { userId } })) >= 10) throw new AppError(422, 'LIMIT', 'الحد الأقصى 10 عناوين');
  const a = await prisma.$transaction(async (tx) => {
    const first = (await tx.address.count({ where: { userId } })) === 0;
    const isDefault = req.body.isDefault || first;
    if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.address.create({ data: { ...req.body, isDefault, userId } });
  });
  ok(res, a, undefined, 201);
}));

/**
 * حذف عنوان يملكه المستخدم فقط (شرط userId داخل الاستعلام يمنع حذف عناوين الآخرين).
 */
r.delete('/account/addresses/:id', asyncHandler(async (req, res) => {
  const d = await prisma.address.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (d.count === 0) throw new AppError(404, 'NOT_FOUND', 'العنوان غير موجود');
  ok(res, null);
}));

// ---------- المفضلة ----------
r.get('/account/favorites', asyncHandler(async (req, res) => {
  const rows = await prisma.favorite.findMany({
    where: { userId: req.user!.id, menuItem: { deletedAt: null } }, orderBy: { createdAt: 'desc' }, take: 100,
    select: { menuItem: { select: { id: true, name: true, nameAr: true, slug: true, description: true, price: true, imageUrl: true, isFeatured: true, isVegetarian: true, isSpicy: true, rating: true, ratingCount: true, preparationTime: true, category: { select: { nameAr: true, slug: true } }, _count: { select: { variants: true, addons: true } } } } },
  });
  ok(res, rows.map((x) => x.menuItem));
}));

/**
 * معرّفات الأصناف المفضلة فقط (خفيف، لتلوين أزرار القلب).
 */
r.get('/account/favorites/ids', asyncHandler(async (req, res) => {
  ok(res, (await prisma.favorite.findMany({ where: { userId: req.user!.id }, select: { menuItemId: true } })).map((f) => f.menuItemId));
}));

/**
 * إضافة للمفضلة (upsert → آمن عند التكرار).
 */
r.put('/account/favorites/:menuItemId', asyncHandler(async (req, res) => {
  const item = await prisma.menuItem.findFirst({ where: { id: req.params.menuItemId, deletedAt: null }, select: { id: true } });
  if (!item) throw new AppError(404, 'NOT_FOUND', 'الصنف غير موجود');
  await prisma.favorite.upsert({ where: { userId_menuItemId: { userId: req.user!.id, menuItemId: item.id } }, update: {}, create: { userId: req.user!.id, menuItemId: item.id } });
  ok(res, null);
}));

/**
 * حذف من المفضلة.
 */
r.delete('/account/favorites/:menuItemId', asyncHandler(async (req, res) => {
  await prisma.favorite.deleteMany({ where: { userId: req.user!.id, menuItemId: req.params.menuItemId } });
  ok(res, null);
}));

// ---------- الإشعارات ----------
r.get('/account/notifications', asyncHandler(async (req, res) => {
  ok(res, await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 30 }));
}));
/**
 * تعليم كل إشعاراتي كمقروءة.
 */
r.post('/account/notifications/read', asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.id, isRead: false }, data: { isRead: true } });
  ok(res, null);
}));

export default r;
