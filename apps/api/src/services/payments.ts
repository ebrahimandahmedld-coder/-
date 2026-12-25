/**
 * طبقة الدفع بالكارت: Paymob (الأساسي لمصر) وStripe (بديل). باقي الكود يتعامل فقط مع:
 *   paymentsEnabled → هل الدفع بالكارت مفعّل؟   createCheckout(order) → رابط صفحة الدفع الآمنة
 * لإضافة بوابة جديدة: أضف دالة checkout لها، وأدرجها في الاختيار عند provider، وأنشئ route للـ webhook في routes/webhooks.ts.
 * بيانات الكارت لا تمر على سيرفرنا أبداً؛ العميل يدخلها في صفحة البوابة.
 */

import Stripe from 'stripe';
import { config } from '../config';
import { logger } from '../logger';
import { AppError } from '../utils';

export interface CheckoutOrder {
  id: string; orderNumber: string; total: number;
  customer: { name: string; email: string; phone: string };
}

const stripe = config.stripeKey ? new Stripe(config.stripeKey) : null;
const pm = config.paymob;
const paymobReady = !!(pm.apiKey && pm.integrationId && pm.iframeId && pm.hmacSecret);
const stripeReady = !!stripe && !!config.stripeWebhookSecret;

/** الأولوية: PAYMENT_PROVIDER المحدد، وإلا Paymob (للسوق المصري) ثم Stripe */
export const provider: 'paymob' | 'stripe' | null =
  config.paymentProvider === 'paymob' ? (paymobReady ? 'paymob' : null)
  : config.paymentProvider === 'stripe' ? (stripeReady ? 'stripe' : null)
  : paymobReady ? 'paymob' : stripeReady ? 'stripe' : null;
export const paymentsEnabled = provider !== null;

/**
 * يحوّل مبلغاً بالجنيه إلى قروش (سنت) كما تطلب البوابات. نستعمل Math.round لتفادي كسور.
 */
export const toCents = (amount: number) => Math.round(amount * 100);

/** رابط صفحة الدفع الآمنة (يُدخل فيها العميل بيانات الفيزا/الماستركارد عند البوابة، لا عندنا) */
export async function createCheckout(order: CheckoutOrder): Promise<string> {
  if (provider === 'paymob') return paymobCheckout(order);
  if (provider === 'stripe') return stripeCheckout(order);
  throw new AppError(503, 'PAYMENT_UNAVAILABLE', 'الدفع بالكارت غير متاح حالياً');
}

// ---------------- Paymob (Accept): Order → Payment Key → iFrame ----------------
const PAYMOB = 'https://accept.paymob.com';

/**
 * طلب POST إلى Paymob بمهلة 15 ثانية. أي فشل يُسجَّل (بدون أسرار) ويتحول لخطأ 502 عام للعميل.
 */
async function paymobPost<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PAYMOB}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    logger.error({ path, err: (e as Error).message }, 'paymob unreachable');
    throw new AppError(502, 'PAYMENT_FAILED', 'تعذر الاتصال ببوابة الدفع، حاول مرة أخرى');
  }
  if (!res.ok) {
    logger.error({ path, status: res.status, body: (await res.text()).slice(0, 300) }, 'paymob error');
    throw new AppError(502, 'PAYMENT_FAILED', 'تعذر بدء عملية الدفع');
  }
  return (await res.json()) as T;
}

/**
 * خطوات Paymob الثلاث: (1) توكن مصادقة بالـ API key، (2) تسجيل الطلب عندهم بمبلغ بالقروش، (3) مفتاح دفع ببيانات العميل → رابط الـ iframe. merchant_order_id يحمل رقم طلبنا + طابعاً زمنياً لأن Paymob يرفض تكراره عند إعادة المحاولة.
 */
async function paymobCheckout(o: CheckoutOrder): Promise<string> {
  const currency = config.currency.toUpperCase();
  const cents = toCents(o.total);
  const auth = await paymobPost<{ token: string }>('/api/auth/tokens', { api_key: pm.apiKey });
  // merchant_order_id يجب أن يكون فريداً عند كل محاولة دفع → نضيف لاحقة، والـ webhook يقرأ ما قبل "_"
  const order = await paymobPost<{ id: number }>('/api/ecommerce/orders', {
    auth_token: auth.token, delivery_needed: false, amount_cents: cents, currency, merchant_order_id: `${o.id}_${Date.now()}`, items: [],
  });
  const [first, ...rest] = o.customer.name.trim().split(/\s+/);
  const key = await paymobPost<{ token: string }>('/api/acceptance/payment_keys', {
    auth_token: auth.token, amount_cents: cents, expiration: 3600, order_id: order.id, currency, integration_id: Number(pm.integrationId),
    billing_data: {
      first_name: first || 'NA', last_name: rest.join(' ') || 'NA', email: o.customer.email, phone_number: o.customer.phone || 'NA',
      apartment: 'NA', floor: 'NA', street: 'NA', building: 'NA', shipping_method: 'NA', postal_code: 'NA', city: 'NA', country: 'EG', state: 'NA',
    },
  });
  return `${PAYMOB}/api/acceptance/iframes/${pm.iframeId}?payment_token=${key.token}`;
}

// ---------------- Stripe (بديل) ----------------
async function stripeCheckout(o: CheckoutOrder): Promise<string> {
  if (!stripe) throw new AppError(503, 'PAYMENT_UNAVAILABLE', 'الدفع بالكارت غير متاح حالياً');
  const session = await stripe.checkout.sessions.create({
    mode: 'payment', client_reference_id: o.id, metadata: { orderId: o.id },
    line_items: [{ quantity: 1, price_data: { currency: config.currency, unit_amount: toCents(o.total), product_data: { name: `Order ${o.orderNumber}` } } }],
    success_url: `${config.webUrl}/orders/${o.id}?paid=1`,
    cancel_url: `${config.webUrl}/orders/${o.id}?cancelled=1`,
  });
  if (!session.url) throw new AppError(502, 'PAYMENT_FAILED', 'تعذر بدء عملية الدفع');
  return session.url;
}

/**
 * يتحقق من توقيع webhook الخاص بـ Stripe (يحتاج الجسم خاماً). يرمي خطأ لو التوقيع غير صالح.
 */
export function verifyWebhook(raw: Buffer, signature: string) {
  if (!stripe || !config.stripeWebhookSecret) throw new AppError(503, 'PAYMENT_UNAVAILABLE', 'Payments not configured');
  return stripe.webhooks.constructEvent(raw, signature, config.stripeWebhookSecret);
}
