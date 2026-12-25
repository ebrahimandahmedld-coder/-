# نشر المشروع على سيرفر (VPS)

## ما تحتاجه
1. **سيرفر VPS** (Ubuntu 22.04 أو 24.04، ذاكرة 2 جيجا فأكثر يُفضّل) من أي مزوّد.
2. **دومين** (مثل `mysafra.com`). أضف في إعدادات الـ DNS سجلّين من نوع A يشيران إلى IP السيرفر: `@` و`api` (ويُفضّل `www` أيضاً).
3. (اختياري) حساب Paymob لتفعيل الدفع بالكارت.

## الخطوات
```bash
# 1) على السيرفر: ثبّت Docker
curl -fsSL https://get.docker.com | sh

# 2) افتح المنافذ المطلوبة فقط (جدار الحماية)
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable

# 3) ارفع المشروع (من جهازك) أو فك الملف المضغوط على السيرفر، ثم ادخل مجلده
cd restaurant-app

# 4) جهّز الإعدادات
cp .env.prod.example .env.prod
nano .env.prod          # املأ DOMAIN وكلمات السر (openssl rand -hex 32 لكل سر)

# 5) شغّل
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

# 6) أول مرة فقط: املأ البيانات التجريبية وأنشئ الأدمن
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api npm run db:seed -w apps/api
```
افتح `https://دومينك` — الشهادة تُصدر تلقائياً خلال دقائق. ادخل للأدمن بـ `admin@safra.local` وكلمة `ADMIN_PASSWORD`، ثم عدّل المنيو والأسعار والإعدادات من لوحة الإدارة بدل بيانات التجربة.

## مهم قبل فتح الموقع للناس
- **migrations:** على جهازك شغّل مرة `npm run db:migrate -w apps/api -- --name init` وارفع مجلد `apps/api/prisma/migrations` مع المشروع. بدونه يستعمل التشغيل `db push` وهو أقل أماناً لتعديلات الجداول لاحقاً.
- **لا تعيد تشغيل `db:seed` بعد بدء الطلبات الحقيقية** (يمسح المنيو والطلبات). في الإنتاج هو يرفض ذلك تلقائياً.
- **نسخ احتياطي يومي لقاعدة البيانات:**
  `docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db pg_dump -U safra safra | gzip > backup-$(date +%F).sql.gz`
  (ضعه في cron واحفظ النسخ خارج السيرفر.)
- **تحديث الموقع بعد تعديل الكود:** ارفع الملفات ثم أعد أمر `up -d --build`.
- **الدفع بالكارت:** اضبط روابط الـ callbacks في Paymob على `https://api.دومينك/api/v1/webhooks/paymob` و`https://دومينك/payment/result`.
- **الأخطاء والسجلات:** `docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f api`

## بدائل بدون سيرفر خاص
- الفرونت على Vercel (مع `NEXT_PUBLIC_API_URL` يشير للـ API)، والـ API على Render/Railway/Fly.io، وقاعدة البيانات على Neon أو Supabase. أسهل في الإدارة لكن أغلى مع نمو الاستخدام، ويلزم ضبط `CORS_ORIGINS` و`WEB_URL` ودومين مشترك للـ cookies.
- **الاستضافة المشتركة (cPanel العادية) لا تناسب هذا المشروع**؛ تحتاج Node.js وPostgreSQL وعمليات تعمل باستمرار.
