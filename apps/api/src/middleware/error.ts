/**
 * المعالج المركزي للأخطاء: يحوّل أي خطأ إلى استجابة JSON موحدة { success:false, code, message, details? }.
 * لا يُسرَّب أي تفاصيل داخلية (stack) للعميل؛ الأخطاء غير المتوقعة تُسجَّل في السجل وتُرجع 500 عامة.
 * لإضافة نوع خطأ جديد: أضف فرعاً داخل errorHandler.
 */

import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils';
import { logger } from '../logger';

/**
 * يُحوّل أي مسار غير معروف إلى 404.
 */
export const notFound = (_req: Request, _res: Response, next: NextFunction) =>
  next(new AppError(404, 'NOT_FOUND', 'المسار المطلوب غير موجود'));

/**
 * يعالج بالترتيب: AppError (أخطاؤنا المقصودة) ← ZodError (تحقق) ← أخطاء JWT ← أخطاء Prisma المعروفة (P2002 تكرار، P2025 غير موجود) ← JSON فاسد ← أي شيء آخر (500).
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const send = (status: number, code: string, message: string, details?: unknown) =>
    res.status(status).json({ success: false, code, message, ...(details ? { details } : {}) });

  if (err instanceof AppError) return send(err.status, err.code, err.message, err.details);
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return send(400, 'VALIDATION_ERROR', details[0]?.message ?? 'بيانات غير صالحة', details);
  }
  if (err instanceof jwt.JsonWebTokenError) return send(401, 'TOKEN_INVALID', 'انتهت الجلسة، سجّل الدخول مرة أخرى');
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return send(409, 'DUPLICATE', 'هذه البيانات مسجلة من قبل');
    if (err.code === 'P2025') return send(404, 'NOT_FOUND', 'العنصر غير موجود');
  }
  if ((err as { type?: string })?.type === 'entity.parse.failed') return send(400, 'BAD_JSON', 'صيغة البيانات غير صحيحة');

  logger.error({ err, path: req.path }, 'unhandled error');
  return send(500, 'INTERNAL_ERROR', 'حدث خطأ في الخادم، حاول لاحقاً');
}
