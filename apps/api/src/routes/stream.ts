/**
 * البث المباشر لطلبات الأدمن عبر SSE (Server-Sent Events).
 * المتصفح لا يسمح بإرسال هيدر Authorization مع EventSource، لذلك: الأدمن يطلب تذكرة (ticket) صالحة 60 ثانية عبر POST /ticket (محمية بالتوكن)
 * ثم يفتح GET /?ticket=... ويبقى الاتصال مفتوحاً. كل حدث طلب يصل فوراً. نرسل نبضة كل 25 ثانية كي لا تقطع الوسائط الاتصال.
 */

import { Router } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { config } from '../config';
import { onOrder } from '../events';
import { AppError, ok } from '../utils';
import { requireAuth, requireRole } from '../middleware/auth';

const r = Router();

// EventSource لا يدعم Authorization header → نعطي الأدمن تذكرة قصيرة العمر (60 ثانية) تُستعمل مرة عند فتح القناة
r.post('/ticket', requireAuth, requireRole('ADMIN', 'STAFF'), (req, res) => {
  const ticket = jwt.sign({ purpose: 'sse', role: req.user!.role }, config.accessSecret, { subject: req.user!.id, expiresIn: '60s' });
  ok(res, { ticket });
});

/**
 * يفتح قناة البث: يتحقق من التذكرة والدور، يضبط هيدرات SSE، ويشترك في أحداث الطلبات. عند انقطاع العميل نلغي الاشتراك والمؤقت (مهم لعدم تسرب الذاكرة).
 */
r.get('/', (req, res, next) => {
  try {
    const p = jwt.verify(String(req.query.ticket ?? ''), config.accessSecret) as { purpose?: string; role?: Role };
    if (p.purpose !== 'sse' || (p.role !== 'ADMIN' && p.role !== 'STAFF')) throw new Error('bad');
  } catch { return next(new AppError(401, 'TOKEN_INVALID', 'تذكرة البث غير صالحة')); }

  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 5000\n\n');
  const off = onOrder((e) => res.write(`event: order\ndata: ${JSON.stringify(e)}\n\n`));
  const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
  req.on('close', () => { off(); clearInterval(beat); });
});

export default r;
