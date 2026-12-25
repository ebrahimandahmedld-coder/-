/**
 * ملف تركيب تطبيق Express (بدون تشغيل الخادم؛ التشغيل في server.ts حتى يمكن اختباره بـ supertest).
 *
 * ترتيب الـ middleware هنا مهم جداً:
 *   1) Swagger (قبل helmet لأنه يحتاج سكربت داخلي)
 *   2) helmet + cors + compression
 *   3) webhooks (قبل express.json لأن توقيع بعض البوابات يحتاج الجسم خاماً)
 *   4) express.json + cookies + logger + rate limit العام
 *   5) /health ثم /api/v1 (كل المسارات)
 *   6) notFound ثم errorHandler (يجب أن يكونا الأخيرين)
 * لإضافة مجموعة مسارات جديدة: أنشئ ملفاً في routes/ ثم اربطه عند v1.use(...) بالأسفل.
 */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { Prisma } from '@prisma/client';
import { config } from './config';
import { logger } from './logger';
import { prisma } from './db';
import { errorHandler, notFound } from './middleware/error';
import auth from './routes/auth';
import menu from './routes/menu';
import orders from './routes/orders';
import engagement from './routes/engagement';
import admin from './routes/admin';
import stream from './routes/stream';
import cart from './routes/cart';
import account from './routes/account';
import webhooks from './routes/webhooks';
import { mountDocs } from './openapi';

/**
 * كائن التطبيق. يُستورد في server.ts للتشغيل وفي tests/ للاختبار.
 */
export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// تحويل Decimal إلى رقم تلقائياً في كل الاستجابات
app.set('json replacer', function (this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  return raw instanceof Prisma.Decimal ? raw.toNumber() : value;
});

// Swagger UI يحتاج سكربت داخلي فيُركَّب قبل helmet (متاح في التطوير، وفي الإنتاج فقط مع ENABLE_DOCS=true)
if (config.enableDocs) mountDocs(app);

// هذا الـ API يرجّع JSON فقط، فنمنع تحميل أي مورد منه (CSP صارم) ومنع التضمين في iframe ومنع تسريب الـ Referer
app.use(helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  referrerPolicy: { policy: 'no-referrer' },
  crossOriginResourcePolicy: { policy: 'same-site' },
}));
/**
 * CORS: يسمح فقط للأصول المذكورة في CORS_ORIGINS (الموقع) ويسمح بإرسال الكوكيز (credentials) لتجديد الجلسة.
 */
app.use(cors({ origin: config.corsOrigins, credentials: true }));
// البث المباشر (SSE) لا يجب ضغطه وإلا يتأخر وصول الأحداث
app.use(compression({ filter: (req, res) => (String(req.headers.accept).includes('text/event-stream') ? false : compression.filter(req, res)) }));
// Webhook الدفع يحتاج الجسم خاماً → قبل express.json
app.use('/api/v1/webhooks', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest }), webhooks);
/**
 * قراءة JSON بحد أقصى 100KB (يمنع إرسال جسم ضخم لإبطاء السيرفر). غيّر الحد هنا لو احتجت رفع بيانات أكبر.
 */
app.use(express.json({ limit: '100kb' }));
/**
 * قراءة الكوكيز (نحتاجها لـ refresh token فقط).
 */
app.use(cookieParser());
if (!config.isTest) // نسجّل المسار بدون query string لأنها قد تحمل تذاكر/توقيعات (ticket, hmac)
if (!config.isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' }, serializers: { req: (req) => ({ id: req.id, method: req.method, url: String(req.url).split('?')[0] }) } }));
/**
 * حد عام للطلبات: 300 طلب/دقيقة لكل IP. المسارات الحساسة لها حدود أشد في ملفاتها (الدخول، الطلبات، النماذج).
 */
app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest,
  message: { success: false, code: 'RATE_LIMITED', message: 'طلبات كثيرة، حاول بعد قليل' } }));

/**
 * فحص حياة بسيط (بدون قاعدة بيانات): يستعمله Docker/المراقبة ليعرف أن العملية تعمل.
 */
app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
/**
 * فحص الجاهزية: يتأكد أن قاعدة البيانات تستجيب (503 إن لم تفعل). مفيد لموازن الأحمال وعمليات النشر.
 */
app.get('/health/ready', async (_req, res) => {
  try { await prisma.$queryRaw`SELECT 1`; res.json({ status: 'ready' }); }
  catch { res.status(503).json({ status: 'db_unavailable' }); }
});

const v1 = express.Router();
/**
 * المصادقة: تسجيل، دخول، تجديد الجلسة، خروج.
 */
v1.use('/auth', auth);
/**
 * بث الطلبات اللحظي للأدمن (SSE) — يُركَّب قبل /admin لأنه يستعمل تذكرة قصيرة بدل هيدر Authorization.
 */
v1.use('/admin/stream', stream);
/**
 * لوحة الإدارة: كل مساراتها تتطلب دور ADMIN أو STAFF وتُسجَّل في سجل التدقيق.
 */
v1.use('/admin', admin);
/**
 * المنيو والأقسام والإعدادات العامة والفروع (قراءة عامة، مع كاش).
 */
v1.use(menu);
/**
 * عرض الأسعار وإنشاء الطلبات وتتبعها والكوبونات.
 */
v1.use(orders);
/**
 * الحجوزات والتقييمات ورسائل التواصل.
 */
v1.use(engagement);
/**
 * السلة المحفوظة على السيرفر (للمسجلين).
 */
v1.use(cart);
/**
 * حساب المستخدم: البيانات، كلمة المرور، العناوين، المفضلة، الإشعارات.
 */
v1.use(account);
/**
 * كل المسارات تحت /api/v1 — عند إصدار نسخة جديدة غير متوافقة أنشئ v2 بدل كسر v1.
 */
app.use('/api/v1', v1);

/**
 * أي مسار غير معروف → 404 بصيغة JSON موحدة.
 */
app.use(notFound);
/**
 * معالج الأخطاء المركزي: يجب أن يكون آخر middleware. كل خطأ في أي مسار ينتهي هنا ويتحول لاستجابة موحدة.
 */
app.use(errorHandler);
