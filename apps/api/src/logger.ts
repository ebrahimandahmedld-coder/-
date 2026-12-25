import pino from 'pino';
import { config } from './config';

/**
 * المسجِّل (logger) المركزي.
 * redact: نخفي أي أسرار قد تظهر في السجلات (التوكن، الكوكيز) حتى لو تسرب السجل لطرف آخر.
 */
export const logger = pino({
  level: config.isTest ? 'silent' : config.isProd ? 'info' : 'debug',
  redact: { paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', '*.password', '*.currentPassword', '*.newPassword'], censor: '[redacted]' },
});
