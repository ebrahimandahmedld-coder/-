/**
 * مسارات المنيو العامة (قراءة فقط، بدون تسجيل دخول). معظمها يُخزَّن في الكاش ويُمسح تلقائياً عند التعديل من الأدمن.
 *   GET /categories · /menu-items · /menu-items/:slug · /menu-items/:id/reviews · /settings/public · /branches · /banners
 */

import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { cached } from '../cache';
import { publicSettings } from '../services/settings';
import { AppError, asyncHandler, ok, pageMeta, pageParams } from '../utils';

const r = Router();

/**
 * الأقسام النشطة مرتبة، مع عدد الأصناف المتاحة في كل قسم (كاش 5 دقائق).
 */
r.get('/categories', asyncHandler(async (_req, res) => {
  const data = await cached('menu:categories', 300, () =>
    prisma.category.findMany({
      where: { isActive: true, deletedAt: null }, orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, nameAr: true, slug: true, description: true, imageUrl: true, _count: { select: { items: { where: { deletedAt: null, isAvailable: true } } } } },
    }));
  ok(res, data);
}));

const ORDER: Record<string, Prisma.MenuItemOrderByWithRelationInput[]> = {
  popular: [{ isFeatured: 'desc' }, { ratingCount: 'desc' }, { createdAt: 'desc' }],
  price_asc: [{ price: 'asc' }],
  price_desc: [{ price: 'desc' }],
  newest: [{ createdAt: 'desc' }],
};

const listSelect = {
  id: true, name: true, nameAr: true, slug: true, description: true, price: true, imageUrl: true,
  isFeatured: true, isVegetarian: true, isSpicy: true, rating: true, ratingCount: true, preparationTime: true,
  category: { select: { nameAr: true, slug: true } },
  _count: { select: { variants: true, addons: true } },
} satisfies Prisma.MenuItemSelect;

/**
 * قائمة الأصناف المتاحة. باراميترات: category (slug) · search · sort (popular|price_asc|price_desc|newest) · featured · page · limit(≤50). البحث لا يُخزَّن في الكاش، والتصفح العادي يُخزَّن دقيقة. لإضافة ترتيب جديد أضفه في الجدول ORDER.
 */
r.get('/menu-items', asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 12, 50);
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 60) : '';
  const sort = typeof req.query.sort === 'string' && req.query.sort in ORDER ? req.query.sort : 'popular';
  const featured = req.query.featured === 'true';

  const where: Prisma.MenuItemWhereInput = {
    deletedAt: null, isAvailable: true,
    ...(category ? { category: { slug: category } } : {}),
    ...(featured ? { isFeatured: true } : {}),
    ...(search ? { OR: [{ nameAr: { contains: search, mode: 'insensitive' } }, { name: { contains: search, mode: 'insensitive' } }] } : {}),
  };
  const run = () => prisma.$transaction([
    prisma.menuItem.findMany({ where, orderBy: ORDER[sort], skip, take: limit, select: listSelect }),
    prisma.menuItem.count({ where }),
  ]);
  // البحث النصي لا يُخزَّن في الكاش، أما التصفح العادي فيُخزَّن دقيقة
  const [items, total] = search ? await run() : await cached(`menu:items:${category}|${sort}|${featured}|${page}|${limit}`, 60, run);
  ok(res, items, pageMeta(page, limit, total));
}));

/**
 * تفاصيل صنف واحد بالـ slug: الأحجام والإضافات المتاحة والقسم. 404 لو محذوف أو غير موجود.
 */
r.get('/menu-items/:slug', asyncHandler(async (req, res) => {
  const item = await prisma.menuItem.findFirst({
    where: { slug: req.params.slug, deletedAt: null },
    include: { category: { select: { nameAr: true, slug: true } }, variants: { orderBy: { priceDifference: 'asc' } }, addons: { include: { addon: true } } },
  });
  if (!item) throw new AppError(404, 'NOT_FOUND', 'الصنف غير موجود');
  const { addons, ...rest } = item;
  ok(res, { ...rest, addons: addons.map((a) => a.addon).filter((a) => a.isAvailable) });
}));

/**
 * تقييمات صنف (الأحدث أولاً) مع ترقيم الصفحات؛ نُرجع اسم المقيِّم فقط (لا إيميل).
 */
r.get('/menu-items/:id/reviews', asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 10, 30);
  const where = { menuItemId: req.params.id };
  const [rows, total] = await prisma.$transaction([
    prisma.review.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit, select: { id: true, rating: true, comment: true, createdAt: true, user: { select: { name: true } } } }),
    prisma.review.count({ where }),
  ]);
  ok(res, rows, pageMeta(page, limit, total));
}));

/**
 * الإعدادات العامة للموقع (اسم المطعم، الضريبة، رسوم التوصيل، الهاتف، تفعيل الكارت).
 */
r.get('/settings/public', asyncHandler(async (_req, res) => ok(res, await publicSettings())));
/**
 * الفروع النشطة (كاش 10 دقائق).
 */
r.get('/branches', asyncHandler(async (_req, res) =>
  ok(res, await cached('menu:branches', 600, () => prisma.branch.findMany({ where: { isActive: true } })))));
/**
 * البانرات الإعلانية النشطة مرتبة (كاش 5 دقائق).
 */
r.get('/banners', asyncHandler(async (_req, res) =>
  ok(res, await cached('menu:banners', 300, () => prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } })))));

export default r;
