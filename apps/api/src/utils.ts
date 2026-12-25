/**
 * أدوات مساعدة مشتركة بين كل المسارات: الأخطاء الموحدة، الاستجابة الموحدة، الترقيم (pagination).
 */

import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

/**
 * يرجّع استجابة النجاح الموحدة: { success, data, message, meta? }. استعملها في كل مسار بدل res.json مباشرة ليبقى شكل الاستجابة ثابتاً للفرونت.
 */
export const ok = (res: Response, data: unknown, meta?: Record<string, unknown>, status = 200) =>
  res.status(status).json({ success: true, data, message: 'OK', ...(meta ? { meta } : {}) });

/**
 * يقرأ page/limit من الـ query بأمان: يضبط الحدود (limit ≤ maxLimit) ويحسب skip لـ Prisma. أي قيمة غير رقمية تتحول للافتراضي.
 */
export function pageParams(q: Record<string, unknown>, defaultLimit = 12, maxLimit = 50) {
  const page = Math.max(1, parseInt(String(q.page ?? '1'), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(String(q.limit ?? defaultLimit), 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * يبني كائن meta للترقيم (الصفحة، الحد، الإجمالي، عدد الصفحات) ليرجع مع القوائم.
 */
export const pageMeta = (page: number, limit: number, total: number) => ({
  page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)),
});
