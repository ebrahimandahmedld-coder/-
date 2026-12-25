/**
 * ناقل أحداث الطلبات (لوحة الأدمن اللحظية). مع Redis تصل الأحداث لكل نسخ السيرفر، وبدونه تعمل داخل نسخة واحدة.
 * المنتجون: إنشاء الطلب، تغيير الحالة، الدفع. المستهلك: routes/stream.ts (SSE).
 */

import { EventEmitter } from 'node:events';
import Redis from 'ioredis';
import { config } from './config';

export interface OrderEvent { type: 'order:new' | 'order:status' | 'order:paid'; orderId: string; orderNumber: string; status: string }

const local = new EventEmitter();
local.setMaxListeners(200);
const CHANNEL = 'safra:orders';
let pub: Redis | null = null;

// مع Redis: الأحداث تصل لكل نسخ السيرفر (Scale أفقي). بدونه: داخل نسخة واحدة.
if (config.redisUrl) {
  pub = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  const sub = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  pub.on('error', () => {}); sub.on('error', () => {});
  sub.subscribe(CHANNEL).catch(() => {});
  sub.on('message', (_c, m) => { try { local.emit('order', JSON.parse(m)); } catch { /* تجاهل */ } });
}

/**
 * ينشر حدثاً عن طلب. مع Redis نمرره عبر قناة pub/sub، وإن فشل نبثه محلياً.
 */
export function emitOrder(e: OrderEvent) {
  if (pub && pub.status === 'ready') pub.publish(CHANNEL, JSON.stringify(e)).catch(() => local.emit('order', e));
  else local.emit('order', e);
}
/**
 * يشترك في الأحداث ويرجّع دالة لإلغاء الاشتراك (يجب استدعاؤها عند إغلاق الاتصال لتفادي تسرب الذاكرة).
 */
export function onOrder(fn: (e: OrderEvent) => void) {
  local.on('order', fn);
  return () => { local.off('order', fn); };
}
