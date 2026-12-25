/**
 * أنواع TypeScript لبيانات الـ API (مرآة لاستجابات السيرفر). عند تغيير شكل استجابة في الباك إند حدّث النوع المقابل هنا.
 * ملاحظة: المبالغ تصل أرقاماً (الـ API يحوّل Decimal إلى number)، والتواريخ نصوص ISO.
 */
export interface Category { id: string; name: string; nameAr: string; slug: string; description: string | null; imageUrl: string | null; _count?: { items: number } }
/**
 * صنف في القوائم (مختصر). _count = عدد الأحجام/الإضافات: لو صفر نعرض زر الإضافة السريعة.
 */
export interface MenuItemSummary {
  id: string; name: string; nameAr: string; slug: string; description: string | null; price: number; imageUrl: string | null;
  isFeatured: boolean; isVegetarian: boolean; isSpicy: boolean; rating: number; ratingCount: number; preparationTime: number | null;
  category: { nameAr: string; slug: string }; _count: { variants: number; addons: number };
}
export interface Variant { id: string; name: string; priceDifference: number }
export interface Addon { id: string; name: string; price: number }
export interface MenuItemDetail extends Omit<MenuItemSummary, '_count'> { calories: number | null; variants: Variant[]; addons: Addon[] }
export interface Branch { id: string; name: string; address: string; phone: string; openingHours: Record<string, string> }
export interface Banner { id: string; title: string; link: string | null }
export type Settings = Record<string, string>;
/**
 * المستخدم المسجل (بدون أي بيانات حساسة).
 */
export interface User { id: string; name: string; email: string; phone: string | null; role: 'CUSTOMER' | 'ADMIN' | 'STAFF' | 'DELIVERY' }
/**
 * إجماليات الطلب كما يحسبها السيرفر (للعرض فقط في الواجهة).
 */
export interface Totals { subtotal: number; discount: number; deliveryFee: number; tax: number; total: number; couponCode?: string | null }
export interface Address { id: string; label: string; street: string; city: string; area: string | null; notes: string | null; isDefault: boolean }
export interface Notification { id: string; title: string; body: string; isRead: boolean; createdAt: string }
/**
 * بند طلب بنسخة الاسم والسعر وقت الطلب (لا تتغير بتعديل المنيو لاحقاً).
 */
export interface OrderItem { id: string; menuItemId: string; name: string; variantName: string | null; addons: { name: string; price: number }[]; unitPrice: number; quantity: number }
/**
 * طلب كامل. status: PENDING | CONFIRMED | PREPARING | OUT_FOR_DELIVERY | DELIVERED | CANCELLED. checkoutUrl يأتي فقط بعد إنشاء طلب بالكارت.
 */
export interface Order {
  id: string; orderNumber: string; status: string; type: string; subtotal: number; discount: number; deliveryFee: number; tax: number; total: number;
  deliveryAddress: string | null; customerPhone: string; checkoutUrl?: string | null; paymentMethod: string; paymentStatus: string; createdAt: string; items: OrderItem[];
  user?: { name: string };
}
export interface Reservation { id: string; guestName: string; phone: string; guests: number; date: string; time: string; status: string }
/**
 * إحصائيات لوحة الأدمن.
 */
export interface Stats {
  todaySales: number; todayOrders: number; weekSales: number; weekOrders: number;
  byStatus: Record<string, number>; topItems: { name: string; quantity: number }[]; pendingReservations: number;
}
