import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils';

/**
 * حماية CSRF إضافية لنقاط تعتمد على الكوكي (تجديد الجلسة والخروج).
 * الهيدر المخصص X-Requested-With لا يستطيع موقع غريب إرساله دون موافقة CORS مسبقة (preflight) نرفضها،
 * فيمنع أي صفحة خبيثة من تنفيذ هذه الطلبات باسم المستخدم حتى لو أُرسل الكوكي.
 * الفرونت يضيف الهيدر تلقائياً في apps/web/lib/api.ts.
 */
export function requireCsrfHeader(req: Request, _res: Response, next: NextFunction) {
  if (req.headers['x-requested-with'] !== 'safra-web') return next(new AppError(403, 'CSRF_BLOCKED', 'طلب غير مصرح به'));
  next();
}
