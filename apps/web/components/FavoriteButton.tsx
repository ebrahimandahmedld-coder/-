/**
 * زر المفضلة بتحديث فوري (Optimistic Update): يتغير القلب لحظة الضغط، ولو فشل الطلب يرجع للحالة السابقة مع رسالة.
 * الزائر غير المسجل يرى رسالة تدعوه للدخول.
 */
'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { errMessage } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useAuth, useHydrated } from '@/lib/store';

/**
 * قائمة معرّفات المفضلة تُجلب مرة وتُكاش، والزر يقلبها محلياً ثم يزامن السيرفر.
 */
export default function FavoriteButton({ menuItemId }: { menuItemId: string }) {
  const { t } = useT();
  const hydrated = useHydrated();
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const ids = useQuery({ queryKey: ['fav-ids'], queryFn: () => api.get<string[]>('/account/favorites/ids'), enabled: hydrated && !!user });
  const isFav = ids.data?.includes(menuItemId) ?? false;

  const toggle = useMutation({
    mutationFn: () => (isFav ? api.del(`/account/favorites/${menuItemId}`) : api.put(`/account/favorites/${menuItemId}`)),
    // تحديث فوري للقلب ثم تراجع تلقائي لو فشل الطلب
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['fav-ids'] });
      const prev = qc.getQueryData<string[]>(['fav-ids']) ?? [];
      qc.setQueryData(['fav-ids'], isFav ? prev.filter((x) => x !== menuItemId) : [...prev, menuItemId]);
      return { prev };
    },
    onError: (e, _v, ctx) => { qc.setQueryData(['fav-ids'], ctx?.prev); toast.error(errMessage(e)); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites'] }),
  });

  if (!hydrated) return null;
  return (
    <button type="button" aria-pressed={isFav} disabled={toggle.isPending}
      onClick={() => (user ? toggle.mutate() : toast.info(t(t("سجّل دخول عشان تضيف للمفضلة"))))}
      className="btn-ghost !px-3 !py-1.5 text-sm">
      <span aria-hidden>{isFav ? '♥' : '♡'}</span> {isFav ? t(t("في المفضلة")) : t(t("أضف للمفضلة"))}
    </button>
  );
}
