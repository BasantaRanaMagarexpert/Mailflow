import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { getMailProvider } from './mail/services/mailProviderFactory.js';
import { purgeStaleUploads } from './mail/services/attachmentService.js';
import { purgeExpiredSessions } from './services/sessionService.js';
import { createApp } from './app.js';

getMailProvider(); // fail fast if MAIL_MODE is misconfigured

const server = createApp().listen(env.PORT, () => {
  console.log(`MailFlow API listening on http://localhost:${env.PORT}  (mail mode: ${env.MAIL_MODE}, domain: @${env.MAIL_DOMAIN})`);
});

const purgeTimer = setInterval(() => {
  purgeExpiredSessions().catch((error) => console.error('[sessions] purge failed', error));
  purgeStaleUploads().catch((error) => console.error('[uploads] purge failed', error));
}, 60 * 60 * 1000);
purgeTimer.unref();

async function shutdown(signal) {
  console.log(`\n${signal} received, shutting down...`);
  clearInterval(purgeTimer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
