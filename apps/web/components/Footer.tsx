/**
 * غلاف سيرفر للتذييل: يجلب الإعدادات العامة (كاش 5 دقائق) ويمررها للمكوّن التفاعلي FooterView.
 */
import FooterView from './FooterView';
import { serverGet } from '@/lib/api';
import type { Settings } from '@/lib/types';

export default async function Footer() {
  return <FooterView settings={await serverGet<Settings>('/settings/public', {}, 300)} />;
}
