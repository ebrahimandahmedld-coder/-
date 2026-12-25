/**
 * صفحة إنشاء حساب (/register).
 */
import AuthForm from '@/components/AuthForm';
export const metadata = { title: 'إنشاء حساب' };
/** يعرض نموذج إنشاء حساب (AuthForm بوضع register). */
export default function Page() { return <AuthForm mode="register" />; }
