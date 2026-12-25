/**
 * توثيق OpenAPI/Swagger للـ API (يُعرض على /docs). مخططات الطلبات تُولَّد تلقائياً من Zod المشتركة فلا تتعارض مع الواقع.
 * عند إضافة مسار جديد أضفه في الكائن paths بالأسفل (استعمل الدالة op).
 */

import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ZodTypeAny } from 'zod';
import {
  addressSchema, cartSchema, changePasswordSchema, contactSchema, couponValidateSchema, createOrderSchema, loginSchema, profileSchema,
  quoteSchema, registerSchema, reservationSchema, reviewSchema,
} from '@restaurant/shared';

const body = (s: ZodTypeAny) => ({ required: true, content: { 'application/json': { schema: zodToJsonSchema(s, { target: 'openApi3', $refStrategy: 'none' }) } } });
const res = (description = 'OK') => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } } });
const secured = [{ bearerAuth: [] }];
const op = (tag: string, summary: string, extra: Record<string, unknown> = {}) => ({ tags: [tag], summary, responses: { 200: res(), 400: res('Validation error'), 401: res('Unauthenticated') }, ...extra });
const page = [
  { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', default: 12, maximum: 50 } },
];
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };

/**
 * كائن مواصفات OpenAPI الكامل.
 */
export const spec = {
  openapi: '3.0.3',
  info: { title: 'Safra Restaurant API', version: '1.0.0', description: 'كل الاستجابات: `{ success, data, message, meta? }` — الأخطاء: `{ success:false, code, message, details? }`' },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: { Envelope: { type: 'object', properties: { success: { type: 'boolean' }, data: {}, message: { type: 'string' }, meta: { type: 'object' }, code: { type: 'string' } } } },
  },
  paths: {
    '/auth/register': { post: op('Auth', 'إنشاء حساب', { requestBody: body(registerSchema) }) },
    '/auth/login': { post: op('Auth', 'تسجيل الدخول (يرجّع accessToken ويضع refresh cookie)', { requestBody: body(loginSchema) }) },
    '/auth/refresh': { post: op('Auth', 'تجديد الـ access token من الـ refresh cookie') },
    '/auth/logout': { post: op('Auth', 'تسجيل الخروج') },
    '/auth/me': { get: op('Auth', 'بيانات المستخدم الحالي', { security: secured }) },
    '/categories': { get: op('Menu', 'الأقسام') },
    '/menu-items': { get: op('Menu', 'الأصناف مع فلترة وبحث', { parameters: [...page, { name: 'category', in: 'query', schema: { type: 'string' } }, { name: 'search', in: 'query', schema: { type: 'string' } }, { name: 'sort', in: 'query', schema: { type: 'string', enum: ['popular', 'price_asc', 'price_desc', 'newest'] } }, { name: 'featured', in: 'query', schema: { type: 'boolean' } }] }) },
    '/menu-items/{slug}': { get: op('Menu', 'تفاصيل صنف', { parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }] }) },
    '/menu-items/{id}/reviews': { get: op('Menu', 'تقييمات صنف', { parameters: [idParam, ...page] }) },
    '/settings/public': { get: op('Menu', 'إعدادات المطعم العامة') },
    '/branches': { get: op('Menu', 'الفروع') },
    '/banners': { get: op('Menu', 'البانرات') },
    '/cart': {
      get: op('Cart', 'السلة المحفوظة', { security: secured }),
      put: op('Cart', 'استبدال محتوى السلة', { security: secured, requestBody: body(cartSchema) }),
      delete: op('Cart', 'إفراغ السلة', { security: secured }),
    },
    '/orders/quote': { post: op('Orders', 'حساب الإجمالي من السيرفر (بدون إنشاء طلب)', { requestBody: body(quoteSchema) }) },
    '/orders': {
      post: op('Orders', 'إنشاء طلب (CASH أو CARD → يرجّع checkoutUrl)', { security: secured, requestBody: body(createOrderSchema) }),
      get: op('Orders', 'طلباتي', { security: secured, parameters: page }),
    },
    '/orders/{id}': { get: op('Orders', 'تفاصيل طلب', { security: secured, parameters: [idParam] }) },
    '/orders/{id}/cancel': { patch: op('Orders', 'إلغاء طلب (قبل التأكيد والدفع)', { security: secured, parameters: [idParam] }) },
    '/orders/{id}/pay': { post: op('Orders', 'إنشاء رابط دفع جديد لطلب كارت غير مدفوع', { security: secured, parameters: [idParam] }) },
    '/coupons/validate': { post: op('Orders', 'التحقق من كوبون', { requestBody: body(couponValidateSchema) }) },
    '/reservations': { post: op('Engagement', 'حجز طاولة', { requestBody: body(reservationSchema) }) },
    '/reservations/my': { get: op('Engagement', 'حجوزاتي', { security: secured }) },
    '/reviews': { post: op('Engagement', 'تقييم صنف تم استلامه', { security: secured, requestBody: body(reviewSchema) }) },
    '/contact': { post: op('Engagement', 'رسالة تواصل', { requestBody: body(contactSchema) }) },
    '/account/profile': { patch: op('Account', 'تعديل البيانات', { security: secured, requestBody: body(profileSchema) }) },
    '/account/password': { patch: op('Account', 'تغيير كلمة المرور', { security: secured, requestBody: body(changePasswordSchema) }) },
    '/account/addresses': {
      get: op('Account', 'عناويني', { security: secured }),
      post: op('Account', 'إضافة عنوان', { security: secured, requestBody: body(addressSchema) }),
    },
    '/account/addresses/{id}': { delete: op('Account', 'حذف عنوان', { security: secured, parameters: [idParam] }) },
    '/account/favorites': { get: op('Account', 'المفضلة', { security: secured }) },
    '/account/favorites/ids': { get: op('Account', 'معرّفات المفضلة', { security: secured }) },
    '/account/favorites/{menuItemId}': {
      put: op('Account', 'إضافة للمفضلة', { security: secured, parameters: [{ name: 'menuItemId', in: 'path', required: true, schema: { type: 'string' } }] }),
      delete: op('Account', 'حذف من المفضلة', { security: secured, parameters: [{ name: 'menuItemId', in: 'path', required: true, schema: { type: 'string' } }] }),
    },
    '/account/notifications': { get: op('Account', 'الإشعارات', { security: secured }) },
    '/admin/stats': { get: op('Admin', 'إحصائيات الداشبورد', { security: secured }) },
    '/admin/orders': { get: op('Admin', 'كل الطلبات', { security: secured, parameters: page }) },
    '/admin/orders/{id}/status': { patch: op('Admin', 'تغيير حالة طلب', { security: secured, parameters: [idParam] }) },
    '/admin/stream/ticket': { post: op('Admin', 'تذكرة 60 ثانية لفتح قناة SSE', { security: secured }) },
    '/admin/stream': { get: op('Admin', 'بث مباشر للطلبات (SSE) — ?ticket=', { parameters: [{ name: 'ticket', in: 'query', required: true, schema: { type: 'string' } }] }) },
    '/webhooks/paymob': { post: op('Payments', 'Webhook بوابة Paymob (?hmac= مطلوب)') },
    '/webhooks/stripe': { post: op('Payments', 'Webhook بوابة الدفع (توقيع مطلوب)') },
  },
};

/**
 * يركّب /openapi.json و /docs. يُستدعى فقط لو config.enableDocs (دائماً في التطوير، وفي الإنتاج فقط مع ENABLE_DOCS=true).
 */
export function mountDocs(app: Express) {
  app.get('/openapi.json', (_req, r) => r.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'Safra API' }));
}
