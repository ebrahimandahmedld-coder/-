/**
 * التحقق من توقيع إشعارات Paymob (HMAC-SHA512). دوال نقية بلا اعتماد على الإعدادات ليسهل اختبارها (tests/paymob.test.ts).
 * لو غيّرت Paymob ترتيب الحقول المعتمدة في التوقيع عدّل PAYMOB_HMAC_FIELDS فقط.
 */

import crypto from 'node:crypto';

/** ترتيب الحقول كما في وثائق Paymob لـ Transaction Processed Callback */
export const PAYMOB_HMAC_FIELDS = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id',
  'is_3d_secure', 'is_auto_captured', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided',
  'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
] as const;

const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);

/**
 * يدمج قيم الحقول بالترتيب المعتمد في سلسلة واحدة (القيم المفقودة تصبح نصاً فارغاً، والـ boolean يصبح true/false).
 */
export const paymobConcat = (obj: unknown) =>
  PAYMOB_HMAC_FIELDS.map((f) => { const v = get(obj, f); return v === undefined || v === null ? '' : String(v); }).join('');

/**
 * يحسب التوقيع المتوقع بالسر المشترك.
 */
export const paymobHmac = (obj: unknown, secret: string) => crypto.createHmac('sha512', secret).update(paymobConcat(obj)).digest('hex');

/** مقارنة ثابتة الزمن (تمنع هجمات التوقيت) */
export function verifyPaymobHmac(obj: unknown, received: string, secret: string) {
  const expected = Buffer.from(paymobHmac(obj, secret), 'hex');
  const got = Buffer.from(received, 'hex');
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}
