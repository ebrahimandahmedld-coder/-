/**
 * وسائط المصادقة والصلاحيات:
 *   requireAuth  → يجب أن يكون المستخدم مسجلاً (وإلا 401)
 *   optionalAuth → يقرأ المستخدم لو موجود ولا يمنع الزائر
 *   requireRole  → يحصر المسار في أدوار معينة (وإلا 403)
 * بعد requireAuth يتوفر req.user = { id, role } في المسار.
 */

import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { config } from '../config';
import { AppError } from '../utils';

export interface AuthUser { id: string; role: Role }
declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser }
}

/**
 * يستخرج المستخدم من هيدر Authorization: Bearer <token>. يرجّع null لو لا يوجد هيدر، ويرمي 401 لو التوكن فاسد أو منتهٍ.
 */
function parse(req: Request): AuthUser | null {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return null;
  try {
    const p = jwt.verify(h.slice(7), config.accessSecret) as { sub: string; role: Role };
    return { id: p.sub, role: p.role };
  } catch {
    throw new AppError(401, 'TOKEN_INVALID', 'انتهت الجلسة، سجّل الدخول مرة أخرى');
  }
}

/**
 * يمنع غير المسجلين. ضعه قبل أي مسار يحتاج تسجيل دخول: r.get('/x', requireAuth, handler).
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const u = parse(req);
  if (!u) return next(new AppError(401, 'UNAUTHENTICATED', 'سجّل الدخول أولاً'));
  req.user = u;
  next();
}

/**
 * للمسارات المفتوحة للجميع لكن تستفيد من هوية المستخدم لو وُجدت (مثل الحجز: يُربط بالحساب إن كان مسجلاً).
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try { req.user = parse(req) ?? undefined; next(); } catch (e) { next(e); }
}

/**
 * يحصر المسار في أدوار محددة. مثال: requireRole('ADMIN') أو requireRole('ADMIN','STAFF'). يُستعمل بعد requireAuth.
 */
export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new AppError(401, 'UNAUTHENTICATED', 'سجّل الدخول أولاً'));
  if (!roles.includes(req.user.role)) return next(new AppError(403, 'FORBIDDEN', 'ليس لديك صلاحية لهذا الإجراء'));
  next();
};
