const GUEST_ID_KEY = 'pokerbot_guest_id';
const GUEST_NAME_KEY = 'pokerbot_guest_name';
const TG_INIT_DATA_KEY = 'dudepoker_tg_init_data';

function urlSafeDecode(value) {
  try {
    return decodeURIComponent(String(value).replace(/\+/g, '%20'));
  } catch {
    return String(value);
  }
}

export function parseHashParams(locationHash) {
  const hashStr = String(locationHash || '').replace(/^#/, '');
  if (!hashStr) return {};

  const qIdx = hashStr.indexOf('?');
  const rawParams = qIdx >= 0 ? hashStr.slice(qIdx + 1) : hashStr;
  if (!rawParams) return {};

  const params = {};
  for (const part of rawParams.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) {
      params[urlSafeDecode(part)] = '';
    } else {
      const k = urlSafeDecode(part.slice(0, eqIdx));
      const v = urlSafeDecode(part.slice(eqIdx + 1));
      params[k] = v;
    }
  }
  return params;
}

export function extractAndCacheInitData() {
  if (typeof window === 'undefined') return '';

  const fromSdk = window.Telegram?.WebApp?.initData;
  if (fromSdk) {
    try {
      sessionStorage.setItem(TG_INIT_DATA_KEY, fromSdk);
    } catch {
      // noop
    }
    return fromSdk;
  }

  let raw = '';
  try {
    const hashParams = parseHashParams(window.location.hash);
    if (hashParams.tgWebAppData) raw = hashParams.tgWebAppData;
  } catch {
    // noop
  }

  if (!raw) {
    try {
      raw = new URLSearchParams(window.location.search).get('tgWebAppData') || '';
    } catch {
      // noop
    }
  }

  if (!raw) {
    try {
      const tgParams = JSON.parse(sessionStorage.getItem('__telegram__initParams') || '{}');
      if (tgParams?.tgWebAppData) raw = tgParams.tgWebAppData;
    } catch {
      // noop
    }
  }

  if (!raw) {
    try {
      raw = sessionStorage.getItem(TG_INIT_DATA_KEY) || '';
    } catch {
      // noop
    }
  }

  if (raw) {
    try {
      sessionStorage.setItem(TG_INIT_DATA_KEY, raw);
    } catch {
      // noop
    }
  }

  return raw;
}

try {
  extractAndCacheInitData();
} catch {
  // noop
}

export function getWebApp() {
  return window.Telegram?.WebApp || null;
}

export function initTelegramApp() {
  extractAndCacheInitData();
  const tg = getWebApp();
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.('#0B0F19');
      tg.setBackgroundColor?.('#0B0F19');
    } catch {
      // Ignore outside Telegram
    }
    return;
  }

  try {
    window.TelegramWebviewProxy?.postEvent('web_app_ready', '');
    window.TelegramWebviewProxy?.postEvent('web_app_expand', '');
  } catch {
    // noop
  }

  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(JSON.stringify({ eventType: 'web_app_ready', eventData: {} }), '*');
      window.parent.postMessage(JSON.stringify({ eventType: 'web_app_expand', eventData: {} }), '*');
    }
  } catch {
    // noop
  }
}

export function getTelegramInitData() {
  return extractAndCacheInitData();
}

export function getTelegramUser() {
  let u = getWebApp()?.initDataUnsafe?.user;
  if (!u || !u.id) {
    const raw = getTelegramInitData();
    if (raw) {
      try {
        const userRaw = new URLSearchParams(raw).get('user');
        if (userRaw) u = JSON.parse(userRaw);
      } catch {
        u = null;
      }
    }
  }
  if (!u || !u.id) return null;
  const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
  return {
    id: `tg_${u.id}`,
    name: fullName || (u.username ? `@${u.username}` : `Игрок ${u.id}`),
    username: u.username || '',
    isTelegram: true,
  };
}

export function getStartParam() {
  const tgParam = getWebApp()?.initDataUnsafe?.start_param;
  if (tgParam) return String(tgParam).trim().toUpperCase();

  try {
    const raw = getTelegramInitData();
    if (raw) {
      const sp = new URLSearchParams(raw).get('start_param');
      if (sp) return sp.trim().toUpperCase();
    }
  } catch {
    // noop
  }

  try {
    const hashParams = parseHashParams(window.location.hash);
    if (hashParams.tgWebAppStartParam) {
      return String(hashParams.tgWebAppStartParam).trim().toUpperCase();
    }
  } catch {
    // noop
  }

  try {
    const urlParam = new URLSearchParams(window.location.search).get('startapp');
    return urlParam ? urlParam.trim().toUpperCase() : '';
  } catch {
    return '';
  }
}

export function getOrCreateGuestId() {
  try {
    // sessionStorage keeps each browser tab as a separate player for easy local testing
    const existing = sessionStorage.getItem(GUEST_ID_KEY);
    if (existing) return existing;
    const rand = Math.random().toString(36).slice(2, 10);
    const id = `guest_${rand}`;
    sessionStorage.setItem(GUEST_ID_KEY, id);
    return id;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getSavedGuestName() {
  try {
    return (sessionStorage.getItem(GUEST_NAME_KEY) || localStorage.getItem(GUEST_NAME_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveGuestName(name) {
  const clean = (name || '').trim();
  try {
    sessionStorage.setItem(GUEST_NAME_KEY, clean);
    localStorage.setItem(GUEST_NAME_KEY, clean);
  } catch {
    // noop
  }
}

export function buildInviteLink(roomCode, botUsername, appShortName = 'app') {
  const user = botUsername || import.meta.env.VITE_BOT_USERNAME || '';
  const app = appShortName || import.meta.env.VITE_APP_SHORT_NAME || 'app';
  if (user) {
    return `https://t.me/${user}/${app}?startapp=${roomCode}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('startapp', roomCode);
  return url.toString();
}

export function shareInviteLink(link, title = 'Заходи ко мне за стол!') {
  const tg = getWebApp();
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(title)}`;
  if (tg?.openTelegramLink && link.startsWith('https://t.me/')) {
    tg.openTelegramLink(shareUrl);
    return;
  }
  window.open(shareUrl, '_blank', 'noopener,noreferrer');
}

export const haptic = {
  light() {
    try {
      getWebApp()?.HapticFeedback?.impactOccurred('light');
    } catch {}
  },
  medium() {
    try {
      getWebApp()?.HapticFeedback?.impactOccurred('medium');
    } catch {}
  },
  heavy() {
    try {
      getWebApp()?.HapticFeedback?.impactOccurred('heavy');
    } catch {}
  },
  success() {
    try {
      getWebApp()?.HapticFeedback?.notificationOccurred('success');
    } catch {}
  },
  warning() {
    try {
      getWebApp()?.HapticFeedback?.notificationOccurred('warning');
    } catch {}
  },
  selection() {
    try {
      getWebApp()?.HapticFeedback?.selectionChanged();
    } catch {}
  },
};
