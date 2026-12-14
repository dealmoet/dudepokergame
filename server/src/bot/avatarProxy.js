const initDataPhotoUrls = new Map();
const avatarCache = new Map();

const FOUND_TTL_MS = 30 * 60 * 1000;
const MISS_TTL_MS = 5 * 60 * 1000;
const MAX_URL_ENTRIES = 500;
const MAX_CACHE_ENTRIES = 200;

function isAllowedTelegramHost(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 't.me' ||
      host.endsWith('.t.me') ||
      host === 'telegram.org' ||
      host.endsWith('.telegram.org') ||
      host === 'telegram-cdn.org' ||
      host.endsWith('.telegram-cdn.org')
    );
  } catch {
    return false;
  }
}

export function rememberTelegramPhotoUrl(telegramId, url) {
  const id = String(telegramId || '').trim();
  const cleanUrl = String(url || '').trim();
  if (!/^\d{4,20}$/.test(id) || !isAllowedTelegramHost(cleanUrl)) return;

  if (initDataPhotoUrls.size >= MAX_URL_ENTRIES && !initDataPhotoUrls.has(id)) {
    const oldestKey = initDataPhotoUrls.keys().next().value;
    if (oldestKey) initDataPhotoUrls.delete(oldestKey);
  }
  initDataPhotoUrls.set(id, cleanUrl);
}

function setAvatarCache(id, entry) {
  if (avatarCache.size >= MAX_CACHE_ENTRIES && !avatarCache.has(id)) {
    const oldestKey = avatarCache.keys().next().value;
    if (oldestKey) avatarCache.delete(oldestKey);
  }
  avatarCache.set(id, entry);
}

async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchViaBotApi(telegramId, botToken) {
  if (!botToken) return null;
  try {
    const photosRes = await fetchWithTimeout(
      `https://api.telegram.org/bot${botToken}/getUserProfilePhotos?user_id=${telegramId}&limit=1`
    );
    if (!photosRes.ok) return null;
    const photosJson = await photosRes.json();
    const sizes = photosJson?.ok ? photosJson?.result?.photos?.[0] : null;
    if (!Array.isArray(sizes) || sizes.length === 0) return null;

    const chosen = sizes[1] || sizes[0];
    if (!chosen?.file_id) return null;

    const fileRes = await fetchWithTimeout(
      `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(chosen.file_id)}`
    );
    if (!fileRes.ok) return null;
    const fileJson = await fileRes.json();
    const filePath = fileJson?.ok ? fileJson?.result?.file_path : '';
    if (!filePath) return null;

    const imgRes = await fetchWithTimeout(
      `https://api.telegram.org/file/bot${botToken}/${filePath}`
    );
    if (!imgRes.ok) return null;

    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return null;

    const buf = Buffer.from(await imgRes.arrayBuffer());
    return buf.length > 0 ? { buffer: buf, contentType } : null;
  } catch {
    return null;
  }
}

async function fetchViaInitDataUrl(telegramId) {
  const url = initDataPhotoUrls.get(telegramId);
  if (!url) return null;
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 ? { buffer: buf, contentType } : null;
  } catch {
    return null;
  }
}

export function createAvatarProxyHandler({ botToken = '' } = {}) {
  return async (req, res) => {
    const telegramId = String(req.params?.telegramId || '').trim();
    if (!/^\d{4,20}$/.test(telegramId)) {
      return res.status(404).end();
    }

    const now = Date.now();
    const cached = avatarCache.get(telegramId);
    if (cached && cached.expiresAt > now) {
      if (cached.missing) {
        return res.status(404).end();
      }
      res.set('Content-Type', cached.contentType);
      res.set('Cache-Control', 'public, max-age=1800');
      return res.send(cached.buffer);
    }

    let img = await fetchViaBotApi(telegramId, botToken);
    if (!img) {
      img = await fetchViaInitDataUrl(telegramId);
    }

    if (!img) {
      setAvatarCache(telegramId, { missing: true, expiresAt: now + MISS_TTL_MS });
      return res.status(404).end();
    }

    setAvatarCache(telegramId, {
      missing: false,
      buffer: img.buffer,
      contentType: img.contentType,
      expiresAt: now + FOUND_TTL_MS,
    });

    res.set('Content-Type', img.contentType);
    res.set('Cache-Control', 'public, max-age=1800');
    return res.send(img.buffer);
  };
}
