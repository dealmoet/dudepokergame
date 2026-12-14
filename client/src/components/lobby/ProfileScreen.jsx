import { useEffect, useState } from 'react';
import { Gift, LifeBuoy } from 'lucide-react';
import {
  AVATARS,
  DAILY_BONUS_COOLDOWN_MS,
  REFILL_COOLDOWN_MS,
  REFILL_THRESHOLD,
} from '@pokerbot/shared/constants.js';
import { formatCredits, formatDurationMs } from '../../utils/format';
import { AvatarCircle, getAvatarMeta } from '../common/Avatar';

export default function ProfileScreen({
  player,
  onClaimDaily,
  onClaimRefill,
  onSelectAvatar,
}) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const dailyRem = Math.max(0, (player.lastDailyBonusAt || 0) + DAILY_BONUS_COOLDOWN_MS - now);
  const refillRem = Math.max(0, (player.lastRefillAt || 0) + REFILL_COOLDOWN_MS - now);
  const stats = player.stats || {};

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-[#0B0E13] px-4 py-6 pb-24 lg:pb-10">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Profile Header */}
        <div className="panel-surface rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <AvatarCircle avatarId={player.avatar} photoUrl={player.photoUrl} size="lg" />
            <div>
              <div className="font-display text-lg font-bold text-[#F3F5F8]">{player.name}</div>
              <div className="text-xs text-[#8E97A6]">
                {player.username ? `@${player.username}` : 'Гостевой профиль'}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-[#8E97A6]">Баланс</div>
            <div className="text-xl font-bold text-[#E5B85B] tabular-nums">
              {formatCredits(player.balance)}
            </div>
          </div>
        </div>

        {/* Vector Avatar Selector */}
        <div className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="text-xs font-medium text-[#8E97A6]">Иконка профиля</div>
          <div className="grid grid-cols-4 sm:grid-cols-9 gap-2">
            {player.telegramId && (
              <button
                type="button"
                onClick={() => onSelectAvatar('telegram')}
                className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors ${
                  player.photoUrl
                    ? 'bg-[#181D27] border-[#E5B85B] text-[#F3F5F8]'
                    : 'bg-[#0B0E13]/60 border-white/[0.06] text-[#8E97A6] hover:border-white/20'
                }`}
              >
                <AvatarCircle
                  avatarId={player.avatar}
                  photoUrl={`/api/avatar/${player.telegramId}`}
                  size="sm"
                  className="!w-9 !h-9"
                />
                <span className="text-[10px] font-medium truncate w-full text-center">
                  Telegram
                </span>
              </button>
            )}
            {AVATARS.map((av) => {
              const selected = !player.photoUrl && (player.avatar || 'tophat') === av.id;
              const meta = getAvatarMeta(av.id);
              const Icon = meta.Icon;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => onSelectAvatar(av.id)}
                  className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-[#181D27] border-[#E5B85B] text-[#F3F5F8]'
                      : 'bg-[#0B0E13]/60 border-white/[0.06] text-[#8E97A6] hover:border-white/20'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-full ${meta.tint} flex items-center justify-center`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-medium truncate w-full text-center">
                    {av.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Economy Bonuses */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="panel-surface rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#181D27] border border-white/[0.08] flex items-center justify-center text-[#E5B85B]">
                <Gift className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F3F5F8]">Ежедневный бонус</div>
                <div className="text-[11px] text-[#8E97A6]">+2 000 каждые 24ч</div>
              </div>
            </div>
            <button
              type="button"
              disabled={dailyRem > 0}
              onClick={onClaimDaily}
              className="h-9 px-3 rounded-[10px] bg-white text-[#0B0E13] text-xs font-semibold tabular-nums disabled:bg-[#181D27] disabled:text-[#586170] shrink-0"
            >
              {dailyRem > 0 ? formatDurationMs(dailyRem) : 'Забрать'}
            </button>
          </div>

          <div className="panel-surface rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#181D27] border border-white/[0.08] flex items-center justify-center text-[#4F8CFF]">
                <LifeBuoy className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F3F5F8]">Экстренный рефилл</div>
                <div className="text-[11px] text-[#8E97A6]">До 1 000 при &lt; 500</div>
              </div>
            </div>
            <button
              type="button"
              disabled={player.balance >= REFILL_THRESHOLD || refillRem > 0}
              onClick={onClaimRefill}
              className="h-9 px-3 rounded-[10px] bg-[#4F8CFF] text-white text-xs font-semibold tabular-nums disabled:bg-[#181D27] disabled:text-[#586170] shrink-0"
            >
              {refillRem > 0
                ? formatDurationMs(refillRem)
                : player.balance >= REFILL_THRESHOLD
                ? 'Не нужен'
                : 'Пополнить'}
            </button>
          </div>
        </div>

        {/* Clean Tabular Stats */}
        <div className="panel-surface rounded-2xl p-5">
          <div className="text-xs font-medium text-[#8E97A6] mb-3">Статистика игр</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-[11px] text-[#8E97A6]">Покер победы</div>
              <div className="text-lg font-bold text-[#F3F5F8] tabular-nums mt-0.5">
                {stats.pokerWins || 0}{' '}
                <span className="text-xs font-normal text-[#586170]">/ {stats.pokerHands || 0}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E97A6]">Sit &amp; Go победы</div>
              <div className="text-lg font-bold text-[#F3F5F8] tabular-nums mt-0.5">
                {stats.sngWins || 0}{' '}
                <span className="text-xs font-normal text-[#586170]">/ {stats.sngPlayed || 0}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E97A6]">Блэкджек 21</div>
              <div className="text-lg font-bold text-[#F3F5F8] tabular-nums mt-0.5">
                {stats.bjWins || 0}{' '}
                <span className="text-xs font-normal text-[#586170]">/ {stats.bjHands || 0}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E97A6]">Макс. банк</div>
              <div className="text-lg font-bold text-[#E5B85B] tabular-nums mt-0.5">
                {formatCredits(stats.biggestPot || 0)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
