/**
 * الإعدادات المركزية: تقرأ متغيرات البيئة (.env) وتتحقق منها بـ Zod عند الإقلاع.
 * إن كان متغير ناقصاً أو غير صالح يتوقف السيرفر فوراً برسالة واضحة بدل أن يفشل لاحقاً بشكل غامض.
 * لإضافة إعداد جديد: أضفه في مخطط z.object بالأعلى، ثم في كائن cfg، ثم في .env.example.
 */

import 'dotenv/config';
import { z } from 'zod';

const env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(16),
    JWT_REFRESH_SECRET: z.string().min(16),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    REDIS_URL: z.string().optional(),
    WEB_URL: z.string().default('http://localhost:3000'),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    PAYMENT_CURRENCY: z.string().default('egp'),
    ENABLE_DOCS: z.string().optional(),
    PAYMENT_PROVIDER: z
      .enum(['paymob', 'stripe'])
      .optional()
      .or(z.literal('').transform(() => undefined)),
    PAYMOB_API_KEY: z.string().optional(),
    PAYMOB_INTEGRATION_ID: z.string().optional(),
    PAYMOB_IFRAME_ID: z.string().optional(),
    PAYMOB_HMAC_SECRET: z.string().optional(),
  })
  .parse(process.env);

const cfg = {
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  accessSecret: env.JWT_ACCESS_SECRET,
  refreshSecret: env.JWT_REFRESH_SECRET,
  corsOrigins: env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  redisUrl: env.REDIS_URL || undefined,
  webUrl: env.WEB_URL.replace(/\/$/, ''),
  stripeKey: env.STRIPE_SECRET_KEY || undefined,
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || undefined,
  currency: env.PAYMENT_CURRENCY.toLowerCase(),
  paymentProvider: env.PAYMENT_PROVIDER,
  paymob: { apiKey: env.PAYMOB_API_KEY || undefined, integrationId: env.PAYMOB_INTEGRATION_ID || undefined, iframeId: env.PAYMOB_IFRAME_ID || undefined, hmacSecret: env.PAYMOB_HMAC_SECRET || undefined },
  enableDocs: env.NODE_ENV !== 'production' || env.ENABLE_DOCS === 'true',
};

// فحوصات إقلاع الإنتاج: نفضّل أن يفشل التشغيل فوراً على أن يعمل بإعدادات غير آمنة
if (cfg.isProd) {
  const weak = (s: string) => s.length < 32 || /change-?me/i.test(s);
  if (weak(cfg.accessSecret) || weak(cfg.refreshSecret)) throw new Error('JWT secrets ضعيفة: استخدم قيمتين عشوائيتين طول كل منهما 32+ حرفاً (openssl rand -hex 32)');
  if (cfg.accessSecret === cfg.refreshSecret) throw new Error('JWT_ACCESS_SECRET و JWT_REFRESH_SECRET يجب أن يختلفا');
  if (cfg.corsOrigins.includes('*') || cfg.corsOrigins.length === 0) throw new Error('CORS_ORIGINS يجب أن يحدد أصول الموقع بدقة (بدون *)');
}

/**
 * الكائن الوحيد الذي يُقرأ منه أي إعداد في باقي الكود (لا تستعمل process.env مباشرة خارج هذا الملف).
 */
export const config = cfg;
