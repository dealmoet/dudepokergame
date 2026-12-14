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
  adminUsernames: (process.env.ADMIN_USERNAMES || 'dealmoet')
    .split(',')
    .map((s) => s.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean),
  adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};

export function isAdminUser(user, cfg = config) {
  if (!user || !user.telegramId) return false;
  const uname = user.username ? String(user.username).trim().replace(/^@/, '').toLowerCase() : '';
  if (uname && Array.isArray(cfg.adminUsernames) && cfg.adminUsernames.includes(uname)) {
    return true;
  }
  if (
    Array.isArray(cfg.adminTelegramIds) &&
    cfg.adminTelegramIds.includes(String(user.telegramId))
  ) {
    return true;
  }
  return false;
}
