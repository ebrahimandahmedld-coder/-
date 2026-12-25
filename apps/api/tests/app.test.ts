import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app';

describe('API smoke (بدون قاعدة بيانات)', () => {
  it('GET /health', async () => {
    const r = await request(app).get('/health');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('ok');
  });
  it('POST /orders بدون تسجيل دخول → 401 بصيغة موحدة', async () => {
    const r = await request(app).post('/api/v1/orders').send({});
    expect(r.status).toBe(401);
    expect(r.body).toMatchObject({ success: false, code: 'UNAUTHENTICATED' });
  });
  it('POST /auth/register ببيانات خاطئة → 400', async () => {
    const r = await request(app).post('/api/v1/auth/register').send({ email: 'bad' });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('VALIDATION_ERROR');
  });
  it('POST /orders/quote بسلة فارغة → 400', async () => {
    const r = await request(app).post('/api/v1/orders/quote').send({ type: 'PICKUP', items: [] });
    expect(r.status).toBe(400);
  });
  it('مسار غير موجود → 404', async () => {
    expect((await request(app).get('/api/v1/nope')).status).toBe(404);
  });
  it('الأدمن بدون توكن → 401', async () => {
    expect((await request(app).get('/api/v1/admin/stats')).status).toBe(401);
  });
  it('السلة تتطلب تسجيل دخول', async () => {
    expect((await request(app).get('/api/v1/cart')).status).toBe(401);
  });
  it('الـ webhook يرفض توقيعاً غير صالح', async () => {
    const r = await request(app).post('/api/v1/webhooks/stripe').set('content-type', 'application/json').send('{}');
    expect([400, 503]).toContain(r.status);
  });
  it('OpenAPI متاح', async () => {
    const r = await request(app).get('/openapi.json');
    expect(r.status).toBe(200);
    expect(r.body.paths['/orders']).toBeDefined();
  });
});
