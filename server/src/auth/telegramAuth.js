import crypto from 'node:crypto';

const MAX_AUTH_AGE_SEC = 24 * 60 * 60;

export function verifyTelegramInitData(initData, botToken) {
  if (!initData || typeof initData !== 'string' || !botToken) {
    return null;
  }

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    const authDate = Number(params.get('auth_date') || 0);
    if (!authDate || Math.floor(Date.now() / 1000) - authDate > MAX_AUTH_AGE_SEC) {
      return null;
    }

    const pairs = [];
    for (const [key, value] of params.entries()) {
      if (key === 'hash') continue;
      pairs.push(`${key}=${value}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();
    const expectedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const hashBuf = Buffer.from(hash, 'hex');
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (hashBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(hashBuf, expectedBuf)) return null;

    const userRaw = params.get('user');
    if (!userRaw) return null;
    const user = JSON.parse(userRaw);
    if (!user || !user.id) return null;

    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    const displayName = fullName || (user.username ? `@${user.username}` : `Игрок ${user.id}`);

    return {
      id: `tg_${user.id}`,
      telegramId: String(user.id),
      name: displayName.slice(0, 40),
      username: user.username ? String(user.username).slice(0, 32) : '',
      photoUrl: typeof user.photo_url === 'string' ? user.photo_url.slice(0, 500) : '',
      isTelegram: true,
    };
  } catch {
    return null;
  }
}

export function authenticatePayload(payload = {}, config) {
  const { initData, guestId, guestName } = payload;

  if (initData && config.botToken) {
    const tgUser = verifyTelegramInitData(initData, config.botToken);
    if (tgUser) return { ok: true, user: tgUser };
    return { ok: false, error: 'Недействительные данные авторизации Telegram' };
  }

  // When BOT_TOKEN is not set (local/demo mode), allow parsing unsafe initData if present, or guest auth
  if (initData && !config.botToken) {
    try {
      const params = new URLSearchParams(initData);
      const userRaw = params.get('user');
      if (userRaw) {
        const u = JSON.parse(userRaw);
        if (u?.id) {
          const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
          return {
            ok: true,
            user: {
              id: `tg_${u.id}`,
              telegramId: String(u.id),
              name: (fullName || u.username || `Игрок ${u.id}`).slice(0, 40),
              username: u.username ? String(u.username).slice(0, 32) : '',
              photoUrl: typeof u.photo_url === 'string' ? u.photo_url.slice(0, 500) : '',
              isTelegram: true,
            },
          };
        }
      }
    } catch {
      // Fall through to guest auth
    }
  }

  if (config.allowGuestAuth || !config.botToken) {
    const cleanId =
      typeof guestId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(guestId)
        ? guestId
        : `guest_${crypto.randomBytes(4).toString('hex')}`;
    const cleanName =
      typeof guestName === 'string' && guestName.trim().length > 0
        ? guestName.trim().slice(0, 32)
        : `Гость ${cleanId.slice(-4)}`;

    return {
      ok: true,
      user: {
        id: cleanId,
        telegramId: null,
        name: cleanName,
        username: '',
        isTelegram: false,
      },
    };
  }

  return { ok: false, error: 'Требуется вход через Telegram' };
}
