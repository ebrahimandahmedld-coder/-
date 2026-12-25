import { describe, expect, it } from 'vitest';
import { paymobConcat, paymobHmac, verifyPaymobHmac } from '../src/services/paymobHmac';

// نفس السلسلة الموجودة في وثائق Paymob (HMAC Calculation) → يثبت صحة ترتيب الحقول
const sample = {
  amount_cents: 100, created_at: '2020-03-25T18:39:44.719228', currency: 'OMR', error_occured: false, has_parent_transaction: false,
  id: 255670667, integration_id: 41, is_3d_secure: true, is_auto_captured: false, is_capture: false, is_refunded: false,
  is_standalone_payment: true, is_voided: false, order: { id: 47782394 }, owner: 705, pending: false,
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: true,
};

describe('Paymob HMAC', () => {
  it('ترتيب الحقول مطابق للوثائق', () => {
    expect(paymobConcat(sample)).toBe('1002020-03-25T18:39:44.719228OMRfalsefalse25567066741truefalsefalsefalsetruefalse47782394705false2346MasterCardcardtrue');
  });
  it('يقبل توقيعاً صحيحاً ويرفض المعدَّل', () => {
    const h = paymobHmac(sample, 'secret');
    expect(verifyPaymobHmac(sample, h, 'secret')).toBe(true);
    expect(verifyPaymobHmac({ ...sample, amount_cents: 1 }, h, 'secret')).toBe(false);
    expect(verifyPaymobHmac(sample, h, 'other-secret')).toBe(false);
    expect(verifyPaymobHmac(sample, '', 'secret')).toBe(false);
    expect(verifyPaymobHmac(sample, 'zz', 'secret')).toBe(false);
  });
});
