const PLAYER_PALETTE = [
  { hex: '#4F8CFF', bg: 'rgba(79, 140, 255, 0.14)', border: 'rgba(79, 140, 255, 0.35)' },
  { hex: '#E5B85B', bg: 'rgba(229, 184, 91, 0.14)', border: 'rgba(229, 184, 91, 0.35)' },
  { hex: '#34B36E', bg: 'rgba(52, 179, 110, 0.14)', border: 'rgba(52, 179, 110, 0.35)' },
  { hex: '#E879A9', bg: 'rgba(232, 121, 169, 0.14)', border: 'rgba(232, 121, 169, 0.35)' },
  { hex: '#38BDF8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.35)' },
  { hex: '#F59E56', bg: 'rgba(245, 158, 86, 0.14)', border: 'rgba(245, 158, 86, 0.35)' },
  { hex: '#A78BFA', bg: 'rgba(167, 139, 250, 0.14)', border: 'rgba(167, 139, 250, 0.35)' },
  { hex: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.14)', border: 'rgba(45, 212, 191, 0.35)' },
];

export function getPlayerColor(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return PLAYER_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return PLAYER_PALETTE[hash % PLAYER_PALETTE.length];
}

function detectTone(rest) {
  const lower = String(rest || '').toLowerCase();
  if (lower.includes('забирает') || lower.includes('выиграл')) return 'win';
  if (lower.includes('пас') || lower.includes('выбыл')) return 'fold';
  if (lower.includes('рейз') || lower.includes('олл-ин') || lower.includes('бет')) return 'raise';
  return 'neutral';
}

const ACTION_VERBS = [
  'забирает',
  'сел',
  'покинул',
  'выиграл',
  'выбыл',
  'докупил',
  'отошёл',
  'вернулся',
  'ставит',
];

export function parseActionLogLine(line, knownNames = []) {
  const raw = String(line || '').trim();
  if (!raw) return { type: 'system', text: '' };

  if (raw.startsWith('Раздача #') || raw.startsWith('Раунд #')) {
    return { type: 'hand', text: raw };
  }

  const sortedNames = [...new Set(knownNames.filter(Boolean).map((n) => String(n).trim()))].sort(
    (a, b) => b.length - a.length
  );

  for (const name of sortedNames) {
    if (raw.startsWith(`${name}:`)) {
      const rest = raw.slice(name.length + 1).trim();
      return {
        type: 'player',
        playerName: name,
        rest,
        color: getPlayerColor(name),
        tone: detectTone(rest),
      };
    }
    if (raw.startsWith(`${name} `)) {
      const rest = raw.slice(name.length + 1).trim();
      return {
        type: 'player',
        playerName: name,
        rest,
        color: getPlayerColor(name),
        tone: detectTone(rest),
      };
    }
  }

  const colonIdx = raw.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 36) {
    const playerName = raw.slice(0, colonIdx).trim();
    const rest = raw.slice(colonIdx + 1).trim();
    return {
      type: 'player',
      playerName,
      rest,
      color: getPlayerColor(playerName),
      tone: detectTone(rest),
    };
  }

  for (const verb of ACTION_VERBS) {
    const marker = ` ${verb}`;
    const idx = raw.indexOf(marker);
    if (idx > 0 && idx <= 36) {
      const playerName = raw.slice(0, idx).trim();
      const rest = raw.slice(idx + 1).trim();
      return {
        type: 'player',
        playerName,
        rest,
        color: getPlayerColor(playerName),
        tone: detectTone(rest),
      };
    }
  }

  return { type: 'system', text: raw };
}
