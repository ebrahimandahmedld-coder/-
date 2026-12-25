/**
 * التخطيط الرئيسي لكل الصفحات: الخطوط، اتجاه RTL الافتراضي، السكربت الذي يضبط الثيم/اللغة قبل أول رسم، الهيدر والفوتر وشريط السلة.
 * metadata هنا هي العنوان والوصف الافتراضيان لمحركات البحث؛ كل صفحة تستطيع تخصيصهما.
 */
import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Reem_Kufi } from 'next/font/google';
import './globals.css';
import Providers from '@/components/Providers';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileCartBar from '@/components/MobileCartBar';

const body = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-body', display: 'swap' });
const display = Reem_Kufi({ subsets: ['arabic', 'latin'], variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'سفرة | مشويات وأكل مصري', template: '%s | سفرة' },
  description: 'اطلب مشويات وأطباق مصرية أونلاين واحجز طاولتك في سفرة.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

/**
 * الهيكل: Providers > Header + main + MobileCartBar + Footer. suppressHydrationWarning لأن السكربت يغيّر lang/dir/data-theme قبل رسم React.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        {/* يضبط الاتجاه قبل الرسم لمن اختار الإنجليزية (يقلل الوميض) */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('safra-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}try{var s=JSON.parse(localStorage.getItem('safra-locale')||'null');if(s&&s.state&&s.state.locale==='en'){var d=document.documentElement;d.lang='en';d.dir='ltr'}}catch(e){}" }} />
      </head>
      <body>
        <Providers>
          <Header />
          <main className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:pb-8">{children}</main>
          <MobileCartBar />
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
