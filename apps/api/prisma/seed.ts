/**
 * بيانات أولية: الأقسام والأصناف والإضافات والكوبونات والفروع والطاولات والإعدادات + حساب الأدمن.
 * تحذير: يمسح المنيو والطلبات الموجودة ثم يعيد الملء! في الإنتاج يرفض العمل بعد وجود طلبات حقيقية (إلا مع FORCE_SEED=true)،
 * ويتطلب ADMIN_PASSWORD قوية. لتعديل المنيو التجريبي عدّل المصفوفة catalog بالأعلى.
 */

import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

type Flag = 'F' | 'V' | 'S'; // F=مميز، V=نباتي، S=حار
type Item = [ar: string, en: string, price: number, desc: string, flags?: Flag[]];

const catalog: { slug: string; ar: string; en: string; items: Item[]; sizes?: boolean; addons?: boolean }[] = [
  { slug: 'appetizers', ar: 'مقبلات', en: 'Appetizers', items: [
    ['حمص بالطحينة', 'Hummus', 55, 'حمص ناعم بالطحينة وزيت الزيتون', ['V']],
    ['بابا غنوج', 'Baba Ghanoush', 55, 'باذنجان مشوي بالطحينة والثوم', ['V']],
    ['ورق عنب', 'Stuffed Vine Leaves', 85, 'ورق عنب محشي بالأرز والأعشاب', ['V']],
    ['سمبوسك جبنة', 'Cheese Sambousek', 70, 'عجينة مقرمشة محشوة بالجبنة', ['V']],
    ['كبة مقلية', 'Fried Kibbeh', 95, 'كبة محشوة باللحم والصنوبر', ['F']],
    ['فتوش', 'Fattoush', 60, 'خضار طازجة مع خبز مقرمش وسماق', ['V']],
    ['تبولة', 'Tabbouleh', 60, 'بقدونس وبرغل وطماطم وليمون', ['V']],
  ] },
  { slug: 'grills', ar: 'مشويات', en: 'Grills', addons: true, items: [
    ['كباب لحم', 'Beef Kebab', 260, 'كباب لحم بقري على الفحم مع أرز وسلطة', ['F']],
    ['كفتة مشكلة', 'Mixed Kofta', 220, 'كفتة لحم وضاني مع خضار مشوية'],
    ['ريش ضاني', 'Lamb Chops', 340, 'ريش ضاني مشوية على الفحم', ['F']],
    ['شيش طاووق', 'Shish Tawook', 190, 'صدور دجاج متبلة بالثوم والزبادي'],
    ['مشاوي مشكلة', 'Mixed Grill', 420, 'كباب وكفتة وطاووق وريش لشخصين', ['F']],
    ['فراخ مشوية نص', 'Half Grilled Chicken', 170, 'نصف فرخة متبلة على الفحم'],
    ['ستيك لحم', 'Beef Steak', 380, 'ستيك ريب آي مع صوص مشروم'],
    ['ممبار مشوي', 'Grilled Mombar', 150, 'ممبار محشي أرز مشوي', ['S']],
  ] },
  { slug: 'egyptian', ar: 'أطباق مصرية', en: 'Egyptian Dishes', items: [
    ['كشري', 'Koshari', 60, 'أرز وعدس ومكرونة وحمص وصلصة وتقلية', ['V', 'F']],
    ['ملوخية بالفراخ', 'Molokhia with Chicken', 120, 'ملوخية خضراء مع أرز وفراخ مشوية'],
    ['محشي مشكل', 'Mixed Mahshi', 110, 'كرنب وفلفل وكوسة محشية', ['V']],
    ['فتة لحم', 'Meat Fatta', 190, 'أرز وعيش مقرمش وخل وثوم مع لحم ضاني', ['F']],
    ['مسقعة', 'Moussaka', 90, 'باذنجان مقلي بصلصة الطماطم', ['V']],
    ['طاجن بامية باللحم', 'Okra Meat Tagine', 175, 'بامية بالصلصة واللحم في طاجن فخار'],
    ['حمام محشي', 'Stuffed Pigeon', 210, 'حمام محشي فريك مع أرز'],
    ['أرز معمر', 'Creamy Baked Rice', 130, 'أرز بالقشطة في الفرن'],
  ] },
  { slug: 'sandwiches', ar: 'ساندوتشات', en: 'Sandwiches', sizes: true, addons: true, items: [
    ['شاورما فراخ', 'Chicken Shawarma', 85, 'شاورما فراخ بصوص الثوم والمخلل', ['F']],
    ['شاورما لحم', 'Beef Shawarma', 110, 'شاورما لحم بالطحينة والطماطم'],
    ['كبدة إسكندراني', 'Alexandrian Liver', 70, 'كبدة بالفلفل الحار والليمون', ['S']],
    ['فول وطعمية', 'Foul & Falafel', 35, 'فول مدمس وطعمية مقرمشة', ['V']],
    ['برجر لحم', 'Beef Burger', 130, 'برجر لحم بلدي مع جبنة وخضار'],
    ['سجق إسكندراني', 'Alexandrian Sausage', 75, 'سجق متبل بالفلفل والكمون', ['S']],
  ] },
  { slug: 'desserts', ar: 'حلويات', en: 'Desserts', items: [
    ['كنافة بالقشطة', 'Kunafa with Cream', 85, 'كنافة ساخنة بالقشطة والقطر', ['F', 'V']],
    ['بسبوسة', 'Basbousa', 50, 'سميد بجوز الهند والقطر', ['V']],
    ['أم علي', 'Om Ali', 70, 'عجينة بالحليب والمكسرات من الفرن', ['F', 'V']],
    ['بقلاوة', 'Baklava', 80, 'طبقات رقيقة بالفستق والعسل', ['V']],
    ['مهلبية', 'Muhallebi', 45, 'مهلبية بالحليب والمكسرات', ['V']],
    ['رز بلبن', 'Rice Pudding', 45, 'رز بلبن بالقرفة', ['V']],
  ] },
  { slug: 'drinks', ar: 'مشروبات', en: 'Drinks', sizes: true, items: [
    ['عصير ليمون بالنعناع', 'Lemon Mint', 40, 'ليمون طازج مع نعناع مثلج', ['V']],
    ['عصير مانجو', 'Mango Juice', 50, 'مانجو طبيعية بدون سكر مضاف', ['V']],
    ['شاي بالنعناع', 'Mint Tea', 25, 'شاي أحمر بالنعناع الطازج', ['V']],
    ['قهوة تركي', 'Turkish Coffee', 35, 'قهوة تركي مظبوطة', ['V']],
    ['كركديه', 'Hibiscus', 30, 'كركديه مثلج أو ساخن', ['V']],
  ] },
];

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * الدالة الرئيسية: تنظف الجداول بالترتيب الصحيح (البنود قبل الآباء)، ثم تنشئ البيانات الأولية.
 */
async function main() {
  const prod = process.env.NODE_ENV === 'production';
  const adminPassword = process.env.ADMIN_PASSWORD ?? (prod ? '' : 'Admin@12345');
  if (prod && adminPassword.length < 10) throw new Error('في الإنتاج: اضبط ADMIN_PASSWORD بكلمة مرور قوية (10 أحرف على الأقل)');
  // حماية: الـ seed يمسح المنيو والطلبات، فلا نسمح به في الإنتاج بعد وجود طلبات حقيقية
  if (prod && process.env.FORCE_SEED !== 'true' && (await prisma.order.count()) > 0) throw new Error('يوجد طلبات حقيقية؛ تم إيقاف الـ seed لحمايتها (FORCE_SEED=true لتجاوز الحماية)');
  console.log('🌱 Seeding...');

  // تنظيف آمن بالترتيب الصحيح
  await prisma.$transaction([
    prisma.review.deleteMany(), prisma.orderItem.deleteMany(), prisma.payment.deleteMany(), prisma.order.deleteMany(),
    prisma.favorite.deleteMany(), prisma.menuItemAddon.deleteMany(), prisma.itemVariant.deleteMany(),
    prisma.menuItem.deleteMany(), prisma.category.deleteMany(), prisma.addon.deleteMany(), prisma.coupon.deleteMany(),
    prisma.reservation.deleteMany(), prisma.diningTable.deleteMany(), prisma.branch.deleteMany(),
    prisma.banner.deleteMany(), prisma.setting.deleteMany(),
  ]);

  // مستخدم Admin (غيّر كلمة المرور فوراً في الإنتاج)
  await prisma.user.upsert({
    where: { email: 'admin@safra.local' },
    update: {},
    create: { name: 'مدير النظام', email: 'admin@safra.local', phone: '01000000000', role: 'ADMIN', passwordHash: await bcrypt.hash(adminPassword, 12) },
  });

  // الإضافات
  const addonDefs = [
    { name: 'جبنة إضافية', price: 15 }, { name: 'صوص ثوم', price: 8 }, { name: 'بطاطس مقلية', price: 25 },
    { name: 'حار زيادة', price: 0 }, { name: 'أرز إضافي', price: 20 },
  ];
  const addons = await Promise.all(addonDefs.map((a) => prisma.addon.create({ data: { name: a.name, price: new Prisma.Decimal(a.price) } })));

  let total = 0;
  for (const [ci, c] of catalog.entries()) {
    const category = await prisma.category.create({ data: { name: c.en, nameAr: c.ar, slug: c.slug, sortOrder: ci, description: `${c.ar} من مطبخ سفرة` } });
    for (const [ar, en, price, desc, flags = []] of c.items) {
      await prisma.menuItem.create({
        data: {
          categoryId: category.id, name: en, nameAr: ar, slug: slugify(en), description: desc, price: new Prisma.Decimal(price),
          calories: 250 + Math.floor(Math.random() * 600), preparationTime: 10 + Math.floor(Math.random() * 25),
          isFeatured: flags.includes('F'), isVegetarian: flags.includes('V'), isSpicy: flags.includes('S'),
          variants: c.sizes ? { create: [{ name: 'وسط', priceDifference: 0 }, { name: 'كبير', priceDifference: c.slug === 'drinks' ? 15 : 25 }] } : undefined,
          addons: c.addons ? { create: addons.slice(0, c.slug === 'grills' ? 3 : 4).map((a) => ({ addonId: a.id })) } : undefined,
        },
      });
      total++;
    }
  }

  await prisma.coupon.createMany({ data: [
    { code: 'WELCOME10', description: 'خصم 10% على أول طلب', discountType: 'PERCENT', discountValue: 10, minOrderValue: 100, maxUses: 1000, expiresAt: new Date(Date.now() + 365 * 864e5) },
    { code: 'SAVE30', description: 'خصم 30 جنيه على الطلبات فوق 250', discountType: 'FIXED', discountValue: 30, minOrderValue: 250 },
  ] });

  await prisma.branch.createMany({ data: [
    { name: 'فرع طنطا', address: 'شارع البحر، طنطا، الغربية', phone: '0403000001', openingHours: { daily: '12:00 - 01:00' } },
    { name: 'فرع المنصورة', address: 'شارع الجمهورية، المنصورة، الدقهلية', phone: '0502000002', openingHours: { daily: '12:00 - 01:00' } },
  ] });

  await prisma.diningTable.createMany({ data: Array.from({ length: 10 }, (_, i) => ({ number: i + 1, capacity: i < 4 ? 2 : i < 8 ? 4 : 8 })) });

  await prisma.banner.createMany({ data: [
    { title: 'خصم 10% على أول طلب بكود WELCOME10', link: '/menu', sortOrder: 0 },
    { title: 'احجز طاولتك لعيلتك النهارده', link: '/reservations', sortOrder: 1 },
  ] });

  const settings: Record<string, string> = {
    restaurantName: 'سفرة', tagline: 'مشويات وأكل مصري على أصوله', currency: 'EGP',
    taxRate: '14', deliveryFee: '25', minOrderValue: '60', phone: '19000', email: 'hello@safra.local',
    openingHours: 'يومياً من 12 ظهراً حتى 1 صباحاً', facebook: 'https://facebook.com/', instagram: 'https://instagram.com/',
  };
  await prisma.setting.createMany({ data: Object.entries(settings).map(([key, value]) => ({ key, value })) });

  console.log(`✅ Done: ${catalog.length} categories, ${total} items`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
