import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import type { Role } from '@prisma/client';
import { loginSchema, registerSchema } from '@restaurant/shared';
import { prisma } from '../db';
import { config } from '../config';
import { AppError, asyncHandler, ok } from '../utils';
import { requireAuth } from '../middleware/auth';
import { requireCsrfHeader } from '../middleware/csrf';
import { validate } from '../middleware/validate';
import { clearSession, issueSession, REFRESH_COOKIE, verifyRefreshToken } from '../services/tokens';

/**
 * مسارات المصادقة (/api/v1/auth):
 *   POST /register    إنشاء حساب
 *   POST /login       دخول (مع قفل مؤقت بعد محاولات فاشلة)
 *   POST /refresh     تجديد الـ access token من كوكي الـ refresh (يتطلب هيدر CSRF)
 *   POST /logout      خروج من هذا الجهاز
 *   POST /logout-all  خروج من كل الأجهزة
 *   GET  /me          بيانات المستخدم الحالي
 */
const r = Router();

const MAX_FAILED_LOGINS = 5;           // عدد المحاولات الفاشلة قبل القفل
const LOCK_MINUTES = 15;               // مدة قفل الحساب
// هاش وهمي: عند إيميل غير موجود نقارن به كي يستغرق الرد نفس زمن الحساب الموجود (يمنع تخمين الإيميلات من زمن الاستجابة)
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', 12);

/** حد لمحاولات المصادقة لكل IP: 30 كل 15 دقيقة (إضافة لقفل الحساب الفردي) */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'محاولات كثيرة، حاول بعد قليل' }, skip: () => config.isTest,
});

/** الحقول الآمنة للإرجاع للفرونت (لا نرجّع passwordHash أبداً) */
const publicUser = (u: { id: string; name: string; email: string; phone: string | null; role: Role }) =>
  ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

/** إنشاء حساب عميل جديد ثم بدء جلسة مباشرة. الدور دائماً CUSTOMER (لا يمكن اختيار الدور من الطلب). */
r.post('/register', authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  if (await prisma.user.findUnique({ where: { email } })) throw new AppError(409, 'EMAIL_TAKEN', 'البريد الإلكتروني مسجل من قبل');
  const user = await prisma.user.create({ data: { name, email, phone, passwordHash: await bcrypt.hash(password, 12) } });
  ok(res, { user: publicUser(user), accessToken: issueSession(res, user) }, undefined, 201);
}));

/**
 * تسجيل الدخول.
 * الأمان: (1) رسالة خطأ واحدة لكل الحالات، (2) زمن رد متساوٍ حتى لو الإيميل غير موجود،
 * (3) قفل الحساب 15 دقيقة بعد 5 محاولات خاطئة، (4) تصفير العداد عند النجاح.
 */
r.post('/login', authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user?.lockedUntil && user.lockedUntil > new Date())
    throw new AppError(429, 'ACCOUNT_LOCKED', `تم إيقاف الدخول مؤقتاً بسبب محاولات خاطئة كثيرة. حاول بعد ${LOCK_MINUTES} دقيقة`);

  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk || !user.isActive || user.deletedAt) {
    if (user) {
      const u = await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
      if (u.failedLogins >= MAX_FAILED_LOGINS)
        await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
    }
    throw new AppError(401, 'BAD_CREDENTIALS', 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
  }
  if (user.failedLogins > 0 || user.lockedUntil) await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  ok(res, { user: publicUser(user), accessToken: issueSession(res, user) });
}));

/** تجديد الجلسة: يقرأ كوكي الـ refresh، ويتأكد أن tokenVersion ما زال مطابقاً (لم تُغيَّر كلمة المرور/لم يُطلب خروج شامل). */
r.post('/refresh', requireCsrfHeader, asyncHandler(async (req, res) => {
  const claims = verifyRefreshToken(req.cookies?.[REFRESH_COOKIE]);
  const user = claims ? await prisma.user.findUnique({ where: { id: claims.sub } }) : null;
  if (!claims || !user || !user.isActive || user.deletedAt || user.tokenVersion !== claims.tv) {
    clearSession(res);
    throw new AppError(401, 'NO_REFRESH', 'سجّل الدخول مرة أخرى');
  }
  ok(res, { user: publicUser(user), accessToken: issueSession(res, user) });
}));

/** خروج من هذا الجهاز فقط (يمسح الكوكي). */
r.post('/logout', requireCsrfHeader, (_req, res) => { clearSession(res); ok(res, null); });

/** خروج من كل الأجهزة: رفع tokenVersion يُبطل كل الـ refresh tokens الصادرة سابقاً. */
r.post('/logout-all', requireAuth, asyncHandler(async (req, res) => {
  await prisma.user.update({ where: { id: req.user!.id }, data: { tokenVersion: { increment: 1 } } });
  clearSession(res);
  ok(res, null);
}));

/** بيانات المستخدم الحالي من قاعدة البيانات. */
r.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) throw new AppError(404, 'NOT_FOUND', 'الحساب غير موجود');
  ok(res, publicUser(user));
}));

export default r;
