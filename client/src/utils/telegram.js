const GUEST_ID_KEY = 'pokerbot_guest_id';
const GUEST_NAME_KEY = 'pokerbot_guest_name';

export function getWebApp() {
  return window.Telegram?.WebApp || null;
}

export function initTelegramApp() {
  const tg = getWebApp();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#0B0F19');
    tg.setBackgroundColor?.('#0B0F19');
  } catch {
    // Ignore outside Telegram
  }
}

export function getTelegramInitData() {
  return getWebApp()?.initData || '';
}

export function getTelegramUser() {
  const u = getWebApp()?.initDataUnsafe?.user;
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
