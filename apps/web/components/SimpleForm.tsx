/**
 * نموذج عام قابل لإعادة الاستعمال (حجز الطاولة، تواصل معنا): تمرر له الحقول والمخطط والمسار فيتولى التحقق والإرسال والرسائل.
 * لإنشاء نموذج جديد لا تكتب كوداً جديداً: استعمله مع fields و schema (من packages/shared) و endpoint.
 */
'use client';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { toast } from 'sonner';
import type { ZodTypeAny } from 'zod';
import { api } from '@/lib/api';
import { errMessage } from '@/lib/format';

/**
 * وصف حقل: name (اسم الحقل في المخطط) · label · type · ltr (اتجاه يسار لليمين للأرقام/الإيميل) · textarea · number (يحوّل النص لرقم قبل التحقق).
 */
export interface FieldDef { name: string; label: string; type?: string; ltr?: boolean; textarea?: boolean; number?: boolean; defaultValue?: string; min?: string }

/** نموذج عام يتحقق بنفس Zod Schema المشترك مع الباك قبل الإرسال */
/**
 * يتحقق بـ schema.safeParse قبل الإرسال، ويعرض أخطاء كل حقل تحته، ويفرغ النموذج بعد النجاح.
 */
export default function SimpleForm({ fields, schema, endpoint, submitLabel, successMessage, title, initial }: {
  fields: FieldDef[]; schema: ZodTypeAny; endpoint: string; submitLabel: string; successMessage: string; title: string; initial?: Record<string, string>;
}) {
  const { t } = useT();
  const [v, setV] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ''])), ...initial }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  /**
   * تحويل القيم (الأرقام، الفراغ ⇒ undefined) ثم التحقق ثم POST إلى endpoint.
   */
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = Object.fromEntries(fields.map((f) => [f.name, f.number ? (v[f.name] === '' ? undefined : Number(v[f.name])) : v[f.name] === '' ? undefined : v[f.name]]));
    const parsed = schema.safeParse(raw);
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]))); return; }
    setErrors({}); setBusy(true);
    try {
      await api.post(endpoint, parsed.data);
      toast.success(successMessage);
      setV(Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ''])));
    } catch (err) { toast.error(errMessage(err)); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-lg space-y-4 p-6" noValidate>
      <h1 className="font-display text-3xl text-brand">{title}</h1>
      {fields.map((f) => (
        <div key={f.name}>
          <label className="label" htmlFor={f.name}>{f.label}</label>
          {f.textarea
            ? <textarea id={f.name} rows={4} className="input" value={v[f.name]} onChange={(e) => setV((s) => ({ ...s, [f.name]: e.target.value }))} />
            : <input id={f.name} type={f.type ?? 'text'} min={f.min} dir={f.ltr ? 'ltr' : undefined} className="input" value={v[f.name]} onChange={(e) => setV((s) => ({ ...s, [f.name]: e.target.value }))} />}
          {errors[f.name] && <p className="mt-1 text-sm text-danger">{errors[f.name]}</p>}
        </div>
      ))}
      <button className="btn-primary w-full" disabled={busy}>{busy ? t("لحظة...") : submitLabel}</button>
    </form>
  );
}
