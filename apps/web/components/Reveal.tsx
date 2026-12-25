'use client';
import { useEffect, useRef } from 'react';

/**
 * يُظهر المحتوى بحركة صعود ناعمة عند وصول المستخدم إليه بالتمرير.
 * - العناصر الظاهرة أصلاً عند التحميل لا تُخفى (لا وميض).
 * - delay بالمللي ثانية لعمل تتابع (stagger) بين عناصر الشبكة.
 * - الحركة نفسها معرّفة في globals.css وتُلغى مع "تقليل الحركة".
 */
export default function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // ظاهر الآن: اتركه كما هو
    el.classList.add('reveal');
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={className} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</div>;
}
