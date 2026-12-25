import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { config } from '../config';

/**
 * إدارة جلسات الدخول (JWT) في مكان واحد.
 *
 * نظام التوكنات:
 *  - Access Token: عمره 15 دقيقة، يُرسل في Authorization header، ولا نسأل قاعدة البيانات عند التحقق منه (سريع).
 *  - Refresh Token: عمره 7 أيام، يُحفظ في كوكي HttpOnly (لا تقرأه جافاسكربت المتصفح) ويحمل tokenVersion.
 *    لو تغيّر tokenVersion للمستخدم في القاعدة (تغيير كلمة المرور أو الخروج من كل الأجهزة) يُرفض التجديد.
 */
export const REFRESH_COOKIE = 'rt';
const COOKIE_PATH = '/api/v1/auth'; // الكوكي يُرسل فقط لمسارات المصادقة، وليس مع كل طلب

export interface SessionUser { id: string; role: Role; tokenVersion: number }

/** ينشئ Access Token قصير العمر */
export function signAccessToken(u: Pick<SessionUser, 'id' | 'role'>): string {
  return jwt.sign({ role: u.role }, config.accessSecret, { subject: u.id, expiresIn: '15m' });
}

/**
 * يبدأ جلسة كاملة: يضع Refresh Token في كوكي HttpOnly ويرجّع Access Token.
 * secure=true في الإنتاج (HTTPS فقط) و sameSite=strict لمنع إرسال الكوكي من مواقع أخرى (CSRF).
 */
export function issueSession(res: Response, u: SessionUser): string {
  const refresh = jwt.sign({ tv: u.tokenVersion }, config.refreshSecret, { subject: u.id, expiresIn: '7d' });
  res.cookie(REFRESH_COOKIE, refresh, { httpOnly: true, secure: config.isProd, sameSite: config.isProd ? 'strict' : 'lax', path: COOKIE_PATH, maxAge: 7 * 864e5 });
  return signAccessToken(u);
}

/**
 * يمسح كوكي الـ refresh من المتصفح (الخروج).
 */
export const clearSession = (res: Response) => { res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH }); };

/** يتحقق من Refresh Token ويرجّع صاحبه ورقم النسخة، أو null لو غير صالح/منتهٍ */
export function verifyRefreshToken(token: string | undefined): { sub: string; tv: number } | null {
  if (!token) return null;
  try {
    const p = jwt.verify(token, config.refreshSecret) as { sub: string; tv?: number };
    return { sub: p.sub, tv: p.tv ?? 0 };
  } catch { return null; }
}
