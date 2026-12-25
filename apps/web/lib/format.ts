/**
 * دوال العرض المشتركة: تنسيق الأسعار والتواريخ بحسب اللغة الحالية، وأسماء الحالات بالعربي (مفاتيح قاموس الترجمة).
 * عند إضافة حالة جديدة في السيرفر أضف اسمها هنا وفي lib/en.ts.
 */
import type { Locale } from './i18n';

/**
 * السعر بالجنيه المصري. مرّر اللغة من useT() حتى تكون صيغة العرض متطابقة أثناء hydration.
 */
export const formatPrice = (n: number | string, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ar-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 2 }).format(Number(n));
/**
 * تاريخ ووقت (للطلبات والإشعارات).
 */
export const formatDate = (d: string, locale: Locale) => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));
/**
 * تاريخ فقط بتوقيت UTC (لحجوزات الطاولات المخزنة كتاريخ بلا وقت).
 */
export const formatDay = (d: string, locale: Locale) => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d));

export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'في انتظار التأكيد', CONFIRMED: 'تم التأكيد', PREPARING: 'جاري التحضير',
  OUT_FOR_DELIVERY: 'في الطريق إليك', DELIVERED: 'تم التسليم', CANCELLED: 'ملغي',
};
export const RES_STATUS_LABEL: Record<string, string> = { PENDING: 'قيد المراجعة', CONFIRMED: 'مؤكد', CANCELLED: 'ملغي', COMPLETED: 'مكتمل' };
export const TYPE_LABEL: Record<string, string> = { DELIVERY: 'توصيل', PICKUP: 'استلام من الفرع', DINE_IN: 'داخل المطعم' };

/**
 * يستخرج نص الخطأ للعرض في toast من أي نوع خطأ.
 */
export const errMessage = (e: unknown) => (e instanceof Error ? e.message : 'حدث خطأ غير متوقع');
