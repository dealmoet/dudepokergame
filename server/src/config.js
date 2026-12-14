import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3001),
  botToken: (process.env.BOT_TOKEN || '').trim(),
  botUsername: (process.env.BOT_USERNAME || '').trim(),
  appShortName: (process.env.APP_SHORT_NAME || 'app').trim(),
  webappUrl: (process.env.WEBAPP_URL || '').trim(),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  corsOrigin: (process.env.CORS_ORIGIN || '*').trim(),
  allowGuestAuth: process.env.ALLOW_GUEST_AUTH !== 'false',
  serveStatic: process.env.SERVE_STATIC === 'true',
};
