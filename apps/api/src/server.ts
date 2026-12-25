/**
 * نقطة تشغيل الخادم: يستمع على المنفذ ويتعامل مع الإغلاق الآمن (SIGTERM/SIGINT) عند إعادة تشغيل Docker أو النشر، فتكتمل الطلبات الجارية قبل الخروج.
 */

import { app } from './app';
import { config } from './config';
import { logger } from './logger';
import { prisma } from './db';

const server = app.listen(config.port, () => logger.info(`API listening on :${config.port}`));

const shutdown = async (sig: string) => {
  logger.info(`${sig} received, shutting down`);
  server.close(async () => { await prisma.$disconnect(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (e) => logger.error({ err: e }, 'unhandledRejection'));
