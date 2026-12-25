/**
 * عميل قاعدة البيانات (Prisma). نسخة واحدة مشتركة لكل التطبيق (Singleton) حتى لا تُفتح اتصالات كثيرة.
 */

import { PrismaClient } from '@prisma/client';
/**
 * استعمله هكذا: import { prisma } from '../db'. السجلات تُظهر التحذيرات والأخطاء فقط؛ أضف 'query' للتطوير لو أردت رؤية SQL.
 */
export const prisma = new PrismaClient({ log: ['warn', 'error'] });
