/**
 * التحقق من جسم الطلب (req.body) بمخططات Zod. نفس المخططات تُستعمل في الفرونت (packages/shared) فتتطابق القواعد في الطرفين.
 */

import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

/** يتحقق من req.body بنفس Zod Schemas المشتركة مع الفرونت ويستبدلها بالنسخة المنظفة */
/**
 * استعمله: r.post('/x', validate(schema), handler). عند الفشل يمرر ZodError لمعالج الأخطاء (400). عند النجاح يستبدل req.body بالنسخة المنظفة، وأي حقل غير معرّف في المخطط يُحذف (يمنع حقن حقول مثل role).
 */
export const validate = (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
  const r = schema.safeParse(req.body);
  if (!r.success) return next(r.error);
  req.body = r.data;
  next();
};
