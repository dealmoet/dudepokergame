import { useEffect, useState } from 'react';
import {
  Crown,
  Spade,
  Shield,
  Compass,
  Gem,
  Flame,
  Zap,
  User,
  Bot,
  X,
  Plus,
} from 'lucide-react';
import { AVATARS, DEFAULT_AVATAR } from '@pokerbot/shared/constants.js';
import RollingNumber from './RollingNumber';
import { getPlayerColor } from '../../utils/playerColors';

const AVATAR_VECTOR_MAP = {
  tophat: { Icon: Spade, tint: 'text-[#E5B85B] bg-[#1C212B]' },
  crown: { Icon: Crown, tint: 'text-[#E5B85B] bg-[#1E1D18]' },
  shark: { Icon: Shield, tint: 'text-[#4F8CFF] bg-[#161E2B]' },
  fox: { Icon: Compass, tint: 'text-[#E5925B] bg-[#211B18]' },
  lion: { Icon: Flame, tint: 'text-[#E55A5A] bg-[#221719]' },
  diamond: { Icon: Gem, tint: 'text-[#38BDF8] bg-[#15202B]' },
  joker: { Icon: Zap, tint: 'text-[#A78BFA] bg-[#1C1929]' },
  dice: { Icon: User, tint: 'text-[#34B36E] bg-[#15221C]' },
};

export function getAvatarMeta(avatarId) {
  const base =
    AVATARS.find((a) => a.id === avatarId) ||
    AVATARS.find((a) => a.id === DEFAULT_AVATAR) ||
    AVATARS[0];
  const vec = AVATAR_VECTOR_MAP[base.id] || AVATAR_VECTOR_MAP.tophat;
  return { ...base, ...vec };
}

function resolveAvatarUrl(photoUrl) {
  const clean = String(photoUrl || '').trim();
  if (!clean) return '';
  if (clean.startsWith('/api/')) {
    const base = (import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '');
    return base ? `${base}${clean}` : clean;
  }
  return clean;
}

export function AvatarCircle({ avatarId, photoUrl = '', size = 'md', className = '' }) {
  const { Icon, tint } = getAvatarMeta(avatarId);
  const resolvedUrl = resolveAvatarUrl(photoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  const sz =
    size === 'lg'
      ? 'w-12 h-12'
      : size === 'sm'
      ? 'w-8 h-8'
      : 'w-10 h-10';
  const iconSz =
    size === 'lg' ? 'w-5 h-5' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  if (resolvedUrl && !failed) {
    return (
      <div
        className={`${sz} rounded-full overflow-hidden border border-white/[0.14] bg-[#181D27] shrink-0 ${className}`}
      >
        <img
          src={resolvedUrl}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sz} rounded-full ${tint} border border-white/[0.12] flex items-center justify-center shrink-0 ${className}`}
    >
      <Icon className={iconSz} />
    </div>
  );
}

const ACTION_COLOR = {
  fold: 'text-[#E55A5A]',
  check: 'text-[#8E97A6]',
  call: 'text-[#F3F5F8]',
  raise: 'text-[#4F8CFF]',
  allin: 'text-[#E5B85B]',
  blind: 'text-[#8E97A6]',
};

export default function SeatBadge({
  seat,
  isTurn = false,
  turnDeadline = null,
  turnTimeoutSec = 25,
  isSmallBlind = false,
  isBigBlind = false,
  isSelf = false,
  isWinner = false,
  reactionText = null,
  canKick = false,
  onKick,
  onClickEmpty,
  emptyLabel = 'Сесть',
  compact = false,
}) {
  const [remSec, setRemSec] = useState(turnTimeoutSec);
  const [pct, setPct] = useState(100);

  useEffect(() => {
    if (!isTurn || !turnDeadline || turnTimeoutSec <= 0) {
      setPct(100);
      setRemSec(turnTimeoutSec);
      return;
    }
    const update = () => {
      const remMs = Math.max(0, turnDeadline - Date.now());
      setRemSec(Math.ceil(remMs / 1000));
      setPct(Math.min(100, (remMs / (turnTimeoutSec * 1000)) * 100));
    };
    update();
    const id = setInterval(update, 150);
    return () => clearInterval(id);
  }, [isTurn, turnDeadline, turnTimeoutSec]);

  const boxSize = compact ? 'w-[110px] h-[44px]' : 'w-[164px] h-[56px]';

  if (!seat) {
    return (
      <button
        type="button"
        onClick={onClickEmpty}
        className={`${boxSize} ${
          compact ? 'rounded-[12px]' : 'rounded-[14px]'
        } border border-dashed border-white/[0.12] bg-[#12161E]/65 hover:border-white/25 hover:bg-[#181D27]/80 text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors select-none`}
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{emptyLabel}</span>
      </button>
    );
  }

  const playerColor = getPlayerColor(seat.name);
  const blindLabel = isSmallBlind ? 'SB' : isBigBlind ? 'BB' : null;
  const subText = seat.lastAction || (seat.sittingOut ? 'Отошёл' : blindLabel || (seat.isBot ? 'Бот' : 'В игре'));
  const subColor = seat.lastAction
    ? ACTION_COLOR[seat.lastActionType] || 'text-[#8E97A6]'
    : 'text-[#8E97A6]';

  const ringSize = compact ? 30 : 40;
  const radius = compact ? 13 : 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const borderCls = isWinner
    ? 'border-[#E5B85B]/80 bg-[#181B22]'
    : isTurn
    ? 'border-[#4F8CFF]/80 bg-[#161D29]'
    : isSelf
    ? 'border-white/[0.16] bg-[#141923]'
    : 'border-white/[0.08] bg-[#12161E]';

  return (
    <div
      className={`${boxSize} group relative ${
        compact ? 'rounded-[12px] px-1.5 gap-1.5' : 'rounded-[14px] px-2 gap-2'
      } border ${borderCls} flex items-center shadow-[0_8px_24px_rgba(0,0,0,0.45)] select-none transition-colors ${
        seat.folded || seat.sittingOut ? 'opacity-50' : ''
      }`}
    >
      {/* Subtle reaction bubble */}
      {reactionText && (
        <div
          key={reactionText.id}
          className="absolute -top-7 left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full bg-[#181D27] border border-white/[0.12] text-[10px] font-medium text-[#F3F5F8] whitespace-nowrap shadow-lg pointer-events-none"
        >
          {reactionText.label}
        </div>
      )}

      {/* Avatar Circle + Timer Ring */}
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: `${ringSize}px`, height: `${ringSize}px` }}
      >
        <AvatarCircle
          avatarId={seat.avatar}
          photoUrl={seat.photoUrl}
          size={compact ? 'sm' : 'md'}
          className={compact ? '!w-[28px] !h-[28px]' : '!w-[38px] !h-[38px]'}
        />

        {isTurn && turnDeadline && turnTimeoutSec > 0 && (
          <>
            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
              <circle
                cx="50%"
                cy="50%"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="2.5"
              />
              <circle
                cx="50%"
                cy="50%"
                r={radius}
                fill="none"
                stroke={remSec <= 6 ? '#E55A5A' : '#FFFFFF'}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute -bottom-1 -right-1 px-1 py-[1px] rounded-full bg-[#0B0E13] border border-white/20 text-[9px] font-semibold text-[#F3F5F8] tabular-nums leading-none">
              {remSec}s
            </span>
          </>
        )}
      </div>

      {/* 3-line Tabular Info Stack */}
      <div className="min-w-0 flex-1 flex flex-col justify-center leading-tight">
        <div
          className={`flex items-center gap-1 ${
            compact ? 'text-[11px]' : 'text-[12px]'
          } font-medium text-[#F3F5F8] truncate`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: playerColor.hex }}
          />
          {seat.isBot && <Bot className="w-3 h-3 text-[#8E97A6] shrink-0" />}
          <span className="truncate">{seat.name}</span>
        </div>

        <div
          className={`${
            compact ? 'text-[9.5px]' : 'text-[10px]'
          } font-medium truncate ${subColor}`}
        >
          {subText}
        </div>

        <div
          className={`${
            compact ? 'text-[11px]' : 'text-[12px]'
          } font-semibold text-[#F3F5F8] tabular-nums`}
        >
          <RollingNumber value={seat.stack} compact={compact} />
        </div>
      </div>

      {canKick && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onKick?.();
          }}
          title="Удалить со стола"
          className="opacity-0 group-hover:opacity-100 absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#181D27] border border-white/[0.14] text-[#8E97A6] hover:text-[#E55A5A] flex items-center justify-center transition-opacity"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
