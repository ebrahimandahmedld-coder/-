/**
 * تذييل الموقع: الاسم والشعار ومواعيد العمل والهاتف من إعدادات المطعم (تُعدَّل من لوحة الأدمن → الإعدادات).
 */
'use client';
import { useT } from '@/lib/i18n';
import type { Settings } from '@/lib/types';

/**
 * يستقبل الإعدادات من Footer.tsx (مكوّن سيرفر يجلبها مع كاش 5 دقائق).
 */
export default function FooterView({ settings: s }: { settings: Settings }) {
  const { t } = useT();
  return (
    <footer className="mt-20">
      <div className="tile tile-animate h-6" aria-hidden />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-2xl font-bold text-brand">{s.restaurantName ?? t("سفرة")}</p>
          <p className="mt-1 text-muted">{s.tagline ?? t("مشويات وأكل مصري على أصوله")}</p>
        </div>
        <div>
          <p className="font-semibold">{t("مواعيد العمل")}</p>
          <p className="text-muted">{s.openingHours ?? t("يومياً من 12 ظهراً حتى 1 صباحاً")}</p>
        </div>
        <div>
          <p className="font-semibold">{t("اطلب بالتليفون")}</p>
          <p className="text-muted" dir="ltr">{s.phone ?? '19000'}</p>
        </div>
      </div>
    </footer>
  );
}
