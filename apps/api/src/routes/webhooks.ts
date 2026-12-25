/**
 * إشعارات بوابات الدفع (webhooks): تُستدعى من سيرفر البوابة وليس من المتصفح، لذلك لا تعتمد على تسجيل الدخول بل على التوقيع.
 * قواعد أمان كل webhook: (1) تحقق التوقيع قبل أي شيء، (2) طابق المبلغ مع قاعدة بياناتنا، (3) التحديث مشروط بـ UNPAID فيكون آمناً عند تكرار الإرسال، (4) أي خطأ داخلي → 500 لتعيد البوابة المحاولة.
 */

import express, { Router } from 'express';
import type Stripe from 'stripe';
import { prisma } from '../db';
import { logger } from '../logger';
import { emitOrder } from '../events';
import { verifyWebhook, toCents } from '../services/payments';
import { verifyPaymobHmac } from '../services/paymobHmac';
import { config } from '../config';

const r = Router();

// يجب أن يستقبل الجسم خاماً (raw) للتحقق من التوقيع — لذلك يُركَّب قبل express.json()
r.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let event: Stripe.Event;
  try { event = verifyWebhook(req.body as Buffer, String(req.headers['stripe-signature'] ?? '')); }
  catch (e) { logger.warn({ err: (e as Error).message }, 'bad stripe signature'); return res.status(400).send('invalid signature'); }

  try {
    if (event.type === 'checkout.session.completed') {
      const s = event.data.object as Stripe.Checkout.Session;
      const orderId = s.metadata?.orderId;
      if (orderId && s.payment_status === 'paid') {
        // updateMany بشرط UNPAID يجعل المعالجة آمنة عند تكرار الـ webhook
        const done = await prisma.$transaction(async (tx) => {
          const u = await tx.order.updateMany({ where: { id: orderId, paymentStatus: 'UNPAID' }, data: { paymentStatus: 'PAID' } });
          if (u.count === 0) return false;
          await tx.payment.updateMany({ where: { orderId }, data: { status: 'PAID', transactionId: typeof s.payment_intent === 'string' ? s.payment_intent : s.id } });
          return true;
        });
        if (done) {
          const o = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, status: true } });
          if (o) emitOrder({ type: 'order:paid', orderId, orderNumber: o.orderNumber, status: o.status });
        }
      }
    }
    res.json({ received: true });
  } catch (e) {
    logger.error({ err: e }, 'stripe webhook handler failed');
    res.status(500).send('error'); // Stripe سيعيد المحاولة
  }
});

// Paymob: Transaction Processed Callback (POST JSON + ?hmac=...)
r.post('/paymob', express.json({ limit: '100kb' }), async (req, res) => {
  const secret = config.paymob.hmacSecret;
  const obj = req.body?.obj;
  if (!secret || !obj || !verifyPaymobHmac(obj, String(req.query.hmac ?? ''), secret)) {
    logger.warn('paymob callback rejected: bad or missing hmac');
    return res.status(400).send('invalid hmac');
  }
  try {
    const orderId = String(obj.order?.merchant_order_id ?? '').split('_')[0];
    const paid = obj.success === true && obj.pending === false && !obj.is_voided && !obj.is_refunded;
    if (orderId && paid) {
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      // نتأكد أن المبلغ والعملة مطابقان لما في قاعدة بياناتنا، ولا نثق بالقيمة القادمة فقط
      if (!order || toCents(Number(order.total)) !== Number(obj.amount_cents) || String(obj.currency).toUpperCase() !== config.currency.toUpperCase()) {
        logger.warn({ orderId, amount: obj.amount_cents }, 'paymob callback amount/currency mismatch');
      } else {
        const done = await prisma.$transaction(async (tx) => {
          const u = await tx.order.updateMany({ where: { id: orderId, paymentStatus: 'UNPAID' }, data: { paymentStatus: 'PAID' } });
          if (u.count === 0) return false; // مكرر
          await tx.payment.updateMany({ where: { orderId }, data: { status: 'PAID', transactionId: String(obj.id) } });
          return true;
        });
        if (done) emitOrder({ type: 'order:paid', orderId, orderNumber: order.orderNumber, status: order.status });
      }
    }
    res.json({ received: true });
  } catch (e) {
    logger.error({ err: e }, 'paymob webhook handler failed');
    res.status(500).send('error');
  }
});

export default r;
