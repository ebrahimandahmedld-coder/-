/**
 * الصفحة الرئيسية (/): مكوّن سيرفر يجلب البيانات العامة بالتوازي ويمررها لـ HomeView.
 * serverGet لا يكسر الصفحة لو الـ API متوقف (يرجّع قيماً فارغة).
 */
import HomeView from '@/components/HomeView';
import { serverGet } from '@/lib/api';
import type { Banner, Branch, Category, MenuItemSummary, Settings } from '@/lib/types';

/**
 * ISR: تُبنى الصفحة مسبقاً وتتجدد كل 60 ثانية، فتكون سريعة جداً. غيّر الرقم لتغيير مدة الكاش.
 */
export const revalidate = 60; // ISR: الصفحة تُبنى مسبقاً وتتجدد كل دقيقة (اللغة تُطبَّق في المتصفح فلا نفقد الكاش)

export default async function Home() {
  const [featured, categories, banners, branches, settings] = await Promise.all([
    serverGet<MenuItemSummary[]>('/menu-items?featured=true&limit=8', []),
    serverGet<Category[]>('/categories', []),
    serverGet<Banner[]>('/banners', []),
    serverGet<Branch[]>('/branches', []),
    serverGet<Settings>('/settings/public', {}),
  ]);
  return <HomeView featured={featured} categories={categories} banners={banners} branches={branches} settings={settings} />;
}
