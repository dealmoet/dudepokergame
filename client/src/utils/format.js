export function formatCredits(num) {
  const n = Math.trunc(Number(num || 0));
  return n.toLocaleString('ru-RU');
}

export function formatCompact(num) {
  const n = Math.trunc(Number(num || 0));
  if (Math.abs(n) >= 1000000) return `${(n / 1000000).toFixed(1).replace('.0', '')}M`;
  if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(1).replace('.0', '')}K`;
  return n.toLocaleString('ru-RU');
}

export function formatDurationMs(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
