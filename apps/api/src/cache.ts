/**
 * طبقة الكاش: Redis إن ضُبط REDIS_URL، وإلا ذاكرة داخلية. أي عطل في Redis لا يوقف الموقع (نرجع للقاعدة مباشرة).
 * مثال استعمال: const data = await cached('menu:categories', 300, () => prisma.category.findMany());
 * بعد أي تعديل إداري على المنيو استدعِ invalidate('menu:') لمسح الكاش القديم.
 */

import Redis from 'ioredis';
import { config } from './config';
import { logger } from './logger';

const PREFIX = 'safra:';
const mem = new Map<string, { v: string; exp: number }>();
const redis = config.redisUrl
  ? new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false })
  : null;
redis?.on('error', (e) => logger.warn({ err: e.message }, 'redis error — falling back to memory cache'));

/** يرجّع القيمة من الكاش أو ينفّذ fn ويخزّنها. أي عطل في Redis لا يوقف الموقع. */
export async function cached<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
  const k = PREFIX + key;
  try {
    if (redis && redis.status === 'ready') {
      const hit = await redis.get(k);
      if (hit) return JSON.parse(hit) as T;
    } else {
      const hit = mem.get(k);
      if (hit && hit.exp > Date.now()) return JSON.parse(hit.v) as T;
    }
  } catch { /* تجاهل أخطاء الكاش */ }

  const value = await fn();
  const json = JSON.stringify(value);
  try {
    if (redis && redis.status === 'ready') await redis.set(k, json, 'EX', ttlSeconds);
    else mem.set(k, { v: json, exp: Date.now() + ttlSeconds * 1000 });
  } catch { /* تجاهل */ }
  return value;
}

/** مسح كل المفاتيح التي تبدأ بـ prefix (يُستدعى بعد أي تعديل إداري) */
export async function invalidate(prefix: string) {
  const p = PREFIX + prefix;
  for (const k of mem.keys()) if (k.startsWith(p)) mem.delete(k);
  try {
    if (redis && redis.status === 'ready') {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', `${p}*`, 'COUNT', 100);
        cursor = next;
        if (keys.length) await redis.del(...keys);
      } while (cursor !== '0');
    }
  } catch { /* تجاهل */ }
}
