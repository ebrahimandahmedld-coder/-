/**
 * صفحة الدخول (/login).
 */
import AuthForm from '@/components/AuthForm';
export const metadata = { title: 'تسجيل الدخول' };
/** يعرض نموذج الدخول (AuthForm بوضع login). */
export default function Page() { return <AuthForm mode="login" />; }
