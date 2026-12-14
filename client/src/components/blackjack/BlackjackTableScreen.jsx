import { useEffect, useRef, useState } from 'react';
import { LogOut, RotateCcw, Play, Share2, X } from 'lucide-react';
import { canDoubleHand, canSplitHand } from '@pokerbot/shared/blackjackLogic.js';
import PlayingCard from '../common/PlayingCard';
import ChipStack from '../common/ChipStack';
import VictoryRibbon from '../common/VictoryRibbon';
import TableAnimationLayer from '../common/TableAnimationLayer';
import EmojiBar, { REACTION_META } from '../common/EmojiBar';
import { AvatarCircle } from '../common/Avatar';
import { formatCompact, formatCredits } from '../../utils/format';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/telegram';
import { getPlayerColor } from '../../utils/playerColors';

const RESULT_LABELS = {
  blackjack: { text: 'Блэкджек 3:2', cls: 'bg-[#E5B85B] text-[#0B0E13]' },
  win: { text: 'Победа', cls: 'bg-[#34B36E] text-[#0B0E13]' },
  push: { text: 'Ничья', cls: 'bg-[#181D27] text-[#F3F5F8] border border-white/15' },
  bust: { text: 'Перебор', cls: 'bg-[#E55A5A] text-white' },
  lose: { text: 'Проигрыш', cls: 'bg-[#E55A5A]/80 text-white' },
};

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return desktop;
}

export default function BlackjackTableScreen({
  table,
  player,
  emojisBySeat,
  mobileDrawer,
  onCloseMobileDrawer,
  showLeftPanel = false,
  showRightPanel = false,
  onCloseLeftPanel,
  onCloseRightPanel,
  onOpenInvite,
  onSit,
  onStand,
  onBet,
  onClearBet,
  onReady,
  onAction,
  onSendEmoji,
}) {
  const isDesktop = useIsDesktop();
  const heroSeat = table.seats.find((s) => s && s.playerId === player.id) || null;
  const otherSeats = table.seats.filter((s) => s && s.playerId !== player.id);

  const isHeroTurn =
    Boolean(heroSeat) &&
    table.phase === 'player_turns' &&
    table.activeSeatIndex === heroSeat.seatIndex;

  const activeHand = isHeroTurn ? heroSeat.hands[table.activeHandIndex] : null;
  const [lastBet, setLastBet] = useState(table.minBet);
  const [rightTab, setRightTab] = useState('rules');
  const [now, setNow] = useState(Date.now());
  const [anims, setAnims] = useState([]);

  const prevRef = useRef({
    roundNumber: table.roundNumber,
    phase: table.phase,
    heroBet: 0,
  });

  const pushAnims = (items) => {
    if (!items.length) return;
    setAnims((prev) => [...prev, ...items]);
    setTimeout(() => {
      const ids = new Set(items.map((i) => i.id));
      setAnims((prev) => prev.filter((a) => !ids.has(a.id)));
    }, 1400);
  };

  useEffect(() => {
    if (!table.bettingDeadline && !table.turnDeadline) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [table.bettingDeadline, table.turnDeadline]);

  useEffect(() => {
    if (heroSeat?.bet > 0) setLastBet(heroSeat.bet);
  }, [heroSeat?.bet]);

  useEffect(() => {
    const prev = prevRef.current;
    const batch = [];
    const ts = Date.now();

    if (table.roundNumber > prev.roundNumber && table.phase !== 'betting') {
      sound.playCardDeal();
      batch.push(
        { id: `bj-d1-${ts}`, type: 'card_deal', from: { x: 50, y: 14 }, to: { x: 50, y: 74 }, delay: 0 },
        { id: `bj-d2-${ts}`, type: 'card_deal', from: { x: 50, y: 14 }, to: { x: 50, y: 28 }, delay: 0.08 }
      );
    }

    if ((heroSeat?.bet || 0) > prev.heroBet) {
      batch.push({
        id: `bj-bet-${ts}`,
        type: 'chip',
        from: { x: 50, y: 90 },
        to: { x: 50, y: 72 },
        amount: (heroSeat?.bet || 0) - prev.heroBet,
      });
    }

    if (prev.phase !== 'settlement' && table.phase === 'settlement' && heroSeat?.hands?.length) {
      const totalPayout = heroSeat.hands.reduce((s, h) => s + (h.payout || 0), 0);
      const won = heroSeat.hands.some((h) => h.result === 'blackjack' || h.result === 'win');
      if (totalPayout > 0) {
        batch.push({
          id: `bj-win-${ts}`,
          type: 'chip',
          from: { x: 50, y: 26 },
          to: { x: 50, y: 76 },
          amount: totalPayout,
          labelDelta: totalPayout,
        });
      }
      if (won) {
        sound.playWin();
        haptic.success();
      } else if (heroSeat.hands.every((h) => h.result === 'lose' || h.result === 'bust')) {
        sound.playLose();
      }
    }

    pushAnims(batch);
    prevRef.current = {
      roundNumber: table.roundNumber,
      phase: table.phase,
      heroBet: heroSeat?.bet || 0,
    };
  }, [table.roundNumber, table.phase, heroSeat?.bet, heroSeat?.hands]);

  const chipValues = [
    table.minBet,
    table.minBet * 2,
    table.minBet * 5,
    table.minBet * 20,
  ].filter((v) => v <= table.maxBet);

  const bettingRemSec = table.bettingDeadline
    ? Math.max(0, Math.ceil((table.bettingDeadline - now) / 1000))
    : 0;
  const turnRemSec = table.turnDeadline
    ? Math.max(0, Math.ceil((table.turnDeadline - now) / 1000))
    : 0;

  const heroSettledWin =
    table.phase === 'settlement' &&
    heroSeat?.hands?.find((h) => h.result === 'blackjack' || h.result === 'win');
  const heroTotalPayout =
    heroSeat?.hands?.reduce((sum, h) => sum + (h.payout || 0), 0) || 0;

  const stats = player.stats || {};
  const bjWinRate =
    stats.bjHands > 0 ? Math.round(((stats.bjWins || 0) / stats.bjHands) * 100) : 0;

  const openCount = (showLeftPanel ? 1 : 0) + (showRightPanel ? 1 : 0);
  const desktopTableSizeCls =
    openCount === 0
      ? 'max-w-[1040px] max-h-[560px]'
      : openCount === 1
      ? 'max-w-[900px] max-h-[500px]'
      : 'max-w-[820px] max-h-[460px]';
  const seatedPlayers = table.seats.filter(Boolean);

  const renderStatsPanel = () => {
    const selfColor = getPlayerColor(player.name);
    return (
      <div className="space-y-3">
        <div className="panel-surface rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8E97A6]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selfColor.hex }}
            />
            <span>Статистика 21</span>
          </div>
          <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#8E97A6]">Раздач</span>
            <span className="font-semibold text-[#F3F5F8] tabular-nums">{stats.bjHands || 0}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E97A6]">Побед</span>
            <span className="font-semibold text-[#F3F5F8] tabular-nums">{stats.bjWins || 0}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E97A6]">Блэкджеков</span>
            <span className="font-semibold text-[#E5B85B] tabular-nums">
              {stats.bjBlackjacks || 0}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E97A6]">Винрейт</span>
            <span className="font-semibold text-[#34B36E] tabular-nums">{bjWinRate}%</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-white/[0.06]">
            <span className="text-[#8E97A6]">Банкролл</span>
            <span className="font-semibold text-[#E5B85B] tabular-nums">
              {formatCredits(player.balance)}
            </span>
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-3.5 space-y-2">
        <div className="text-xs font-medium text-[#8E97A6]">Участники стола</div>
        {seatedPlayers.length === 0 ? (
          <div className="text-[11px] text-[#586170]">За столом пока никого нет</div>
        ) : (
          <div className="space-y-1.5">
            {seatedPlayers.map((s) => {
              const col = getPlayerColor(s.name);
              const isSelf = s.playerId === player.id;
              return (
                <div
                  key={s.seatIndex}
                  className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-[#0B0E13]/45"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: col.hex }}
                    />
                    <span className="font-medium truncate" style={{ color: col.hex }}>
                      {s.name}
                    </span>
                    {isSelf && (
                      <span className="text-[10px] text-[#8E97A6] shrink-0">(Вы)</span>
                    )}
                  </div>
                  <span className="font-semibold text-[#E5B85B] tabular-nums shrink-0">
                    {s.bet > 0 ? formatCompact(s.bet) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {table.roomCode && (
        <button
          type="button"
          onClick={onOpenInvite}
          className="w-full h-9 px-3 rounded-[10px] bg-[#12161E] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#F3F5F8] flex items-center justify-center gap-2 transition-colors"
        >
          <Share2 className="w-3.5 h-3.5 text-[#E5B85B]" /> Пригласить друзей
        </button>
      )}
    </div>
    );
  };

  const renderRightPanel = () => (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-4 border-b border-white/[0.08] pb-2.5 mb-3 text-xs font-medium">
        <button
          type="button"
          onClick={() => setRightTab('rules')}
          className={rightTab === 'rules' ? 'text-[#F3F5F8]' : 'text-[#8E97A6] hover:text-[#F3F5F8]'}
        >
          Правила
        </button>
        <button
          type="button"
          onClick={() => setRightTab('reactions')}
          className={rightTab === 'reactions' ? 'text-[#F3F5F8]' : 'text-[#8E97A6] hover:text-[#F3F5F8]'}
        >
          Реакции
        </button>
      </div>

      {rightTab === 'rules' ? (
        <div className="space-y-2.5 text-xs text-[#8E97A6] leading-relaxed">
          <div className="flex justify-between py-1 border-b border-white/[0.05]">
            <span>Выплата за Блэкджек</span>
            <span className="text-[#E5B85B] font-semibold">3 : 2</span>
          </div>
          <div className="flex justify-between py-1 border-b border-white/[0.05]">
            <span>Дилер добирает</span>
            <span className="text-[#F3F5F8] font-medium">до 16</span>
          </div>
          <div className="flex justify-between py-1 border-b border-white/[0.05]">
            <span>Дилер стоит</span>
            <span className="text-[#F3F5F8] font-medium">на всех 17</span>
          </div>
          <div className="flex justify-between py-1">
            <span>Лимиты стола</span>
            <span className="text-[#F3F5F8] font-medium tabular-nums">
              {formatCredits(table.minBet)} – {formatCredits(table.maxBet)}
            </span>
          </div>
        </div>
      ) : (
        <EmojiBar onSend={onSendEmoji} disabled={!heroSeat} />
      )}
    </div>
  );

  const renderActionDock = () => (
    <div className="max-w-[560px] w-full mx-auto h-[108px] flex flex-col justify-end gap-2 shrink-0">
      {!heroSeat ? (
        <div className="flex items-center justify-center h-full">
          <button
            type="button"
            onClick={() => onSit(null)}
            className="h-11 px-8 rounded-[14px] bg-white hover:bg-white/90 text-[#0B0E13] text-sm font-semibold transition-colors"
          >
            Сесть за стол · {table.seats.filter(Boolean).length}/{table.maxPlayers}
          </button>
        </div>
      ) : table.phase === 'betting' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            {chipValues.map((val) => (
              <button
                key={val}
                type="button"
                disabled={player.balance < val || heroSeat.bet + val > table.maxBet}
                onClick={() => {
                  sound.playChip();
                  haptic.light();
                  onBet(val);
                }}
                className="flex-1 h-9 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-white/25 text-[#F3F5F8] text-xs font-semibold tabular-nums disabled:opacity-35 transition-colors"
              >
                +{formatCompact(val)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearBet}
              disabled={heroSeat.bet === 0}
              className="h-11 px-4 rounded-[14px] bg-[#181D27] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] text-xs font-medium disabled:opacity-35"
            >
              Сброс
            </button>

            {heroSeat.bet === 0 && lastBet >= table.minBet && (
              <button
                type="button"
                disabled={player.balance < lastBet}
                onClick={() => {
                  sound.playChip();
                  onBet(lastBet);
                }}
                className="h-11 px-4 rounded-[14px] bg-[#181D27] border border-white/[0.08] text-[#F3F5F8] text-xs font-semibold flex items-center gap-1.5 tabular-nums disabled:opacity-35"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {formatCompact(lastBet)}
              </button>
            )}

            <button
              type="button"
              disabled={heroSeat.bet < table.minBet || heroSeat.ready}
              onClick={() => {
                sound.playCardDeal();
                haptic.medium();
                onReady();
              }}
              className="flex-1 h-11 rounded-[14px] bg-white hover:bg-white/90 text-[#0B0E13] text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-35 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {heroSeat.ready ? 'Ожидание...' : 'Раздать'}
            </button>
          </div>
        </div>
      ) : isHeroTurn && activeHand ? (
        <div className="space-y-1.5">
          {turnRemSec > 0 && (
            <div className="text-center text-[11px] font-medium text-[#8E97A6] tabular-nums">
              Ваш ход · {turnRemSec}s
            </div>
          )}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playCardDeal();
                haptic.light();
                onAction('hit');
              }}
              className="h-11 rounded-[14px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-white text-xs sm:text-sm font-semibold"
            >
              Ещё
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCheck();
                haptic.light();
                onAction('stand');
              }}
              className="h-11 rounded-[14px] bg-[#E55A5A] hover:bg-[#E55A5A]/90 text-white text-xs sm:text-sm font-semibold"
            >
              Хватит
            </button>
            <button
              type="button"
              disabled={!canDoubleHand(activeHand, player.balance)}
              onClick={() => {
                sound.playChip();
                haptic.medium();
                onAction('double');
              }}
              className="h-11 rounded-[14px] bg-white hover:bg-white/90 text-[#0B0E13] text-xs sm:text-sm font-semibold disabled:opacity-30"
            >
              ×2
            </button>
            <button
              type="button"
              disabled={!canSplitHand(activeHand, heroSeat.hands.length, player.balance)}
              onClick={() => {
                sound.playChip();
                haptic.medium();
                onAction('split');
              }}
              className="h-11 rounded-[14px] bg-[#1E2430] hover:bg-[#262E3D] text-[#F3F5F8] text-xs sm:text-sm font-semibold disabled:opacity-30"
            >
              Сплит
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center h-full text-xs text-[#586170]">
          {table.phase === 'dealer_turn'
            ? 'Ход дилера...'
            : table.phase === 'settlement'
            ? 'Итоги раздачи'
            : 'Ожидание хода'}
        </div>
      )}
    </div>
  );

  const renderTable = () => (
    <div className="relative flex-1 min-h-0 flex items-center justify-center">
      <div
        className={`relative w-full h-full transition-all duration-300 ease-out ${
          isDesktop ? desktopTableSizeCls : 'max-w-[390px] max-h-[520px]'
        }`}
      >
        <div
          className={`felt-rail-matte absolute ${
            isDesktop
              ? 'inset-x-[6%] inset-y-[7%] rounded-[220px]'
              : 'inset-x-[6%] inset-y-[5%] rounded-[140px]'
          } p-3`}
        >
          <div
            className={`felt-emerald w-full h-full ${
              isDesktop ? 'rounded-[206px]' : 'rounded-[126px]'
            } relative flex flex-col items-center justify-between py-5 px-4`}
          >
            <div
              className={`pointer-events-none absolute inset-4 border border-white/[0.04] ${
                isDesktop ? 'rounded-[190px]' : 'rounded-[110px]'
              }`}
            />

            {/* Dealer Zone */}
            <div className="z-10 flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="uppercase tracking-[0.18em] text-[10px] font-medium text-[#8E97A6]">
                  Дилер
                </span>
                {table.dealerCards.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#0B0E13]/85 border border-white/[0.1] text-xs font-semibold text-[#F3F5F8] tabular-nums">
                    {table.dealerScore?.total || 0}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 min-h-[82px]">
                {table.dealerCards.length > 0 ? (
                  table.dealerCards.map((c, idx) => (
                    <PlayingCard
                      key={`${table.roundNumber}-d-${idx}-${c.hidden ? 'h' : c.rank}`}
                      card={c}
                      size={isDesktop ? 'md' : 'sm'}
                      flipDelay={idx * 0.08}
                    />
                  ))
                ) : (
                  <div className="font-display text-xs font-bold tracking-[0.28em] text-white/[0.07] uppercase">
                    DUDE POKER · 21
                  </div>
                )}
              </div>
            </div>

            {/* Center: Victory Banner or Watermark */}
            <div className="z-20 min-h-[44px] flex items-center justify-center">
              {heroSettledWin ? (
                <VictoryRibbon
                  visible
                  winnerName={heroSeat.name}
                  amount={heroTotalPayout}
                  title={heroSettledWin.result === 'blackjack' ? 'Блэкджек 3:2' : 'Победа'}
                />
              ) : (
                table.dealerCards.length > 0 && (
                  <div className="pointer-events-none select-none font-display text-[11px] font-bold tracking-[0.28em] text-white/[0.05] uppercase">
                    DUDE POKER · 21
                  </div>
                )
              )}
            </div>

            {/* Bottom Player Arc */}
            {(() => {
              const renderOtherSeat = (s) => {
                const isTurn =
                  table.phase === 'player_turns' && table.activeSeatIndex === s.seatIndex;
                const col = getPlayerColor(s.name);
                const rawReaction = emojisBySeat[s.seatIndex];
                return (
                  <div
                    key={s.seatIndex}
                    className="relative flex flex-col items-center gap-1.5 shrink-0"
                  >
                    {rawReaction && (
                      <div
                        key={rawReaction.id}
                        className="absolute -top-6 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-[#181D27] border border-white/15 text-[10px] text-[#F3F5F8] whitespace-nowrap"
                      >
                        {REACTION_META[rawReaction.emoji]?.label || rawReaction.emoji}
                      </div>
                    )}

                    {s.hands.length > 0 ? (
                      <div className="flex items-end justify-center gap-2">
                        {s.hands.map((h, hIdx) => {
                          const resBadge = h.result ? RESULT_LABELS[h.result] : null;
                          const highlightMode =
                            h.result === 'blackjack' || h.result === 'win'
                              ? 'winner'
                              : h.result === 'bust' || h.result === 'lose'
                              ? 'dimmed'
                              : isTurn
                              ? 'active'
                              : 'none';
                          return (
                            <div key={hIdx} className="relative flex flex-col items-center gap-1">
                              <div className="flex -space-x-2">
                                {h.cards.map((c, cIdx) => (
                                  <PlayingCard
                                    key={`${table.roundNumber}-o-${s.seatIndex}-${hIdx}-${cIdx}`}
                                    card={c}
                                    size={s.hands.length > 1 || !isDesktop ? 'xxs' : 'xs'}
                                    rotateDeg={cIdx === 0 ? -3 : 3}
                                    highlightMode={highlightMode}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="px-1.5 py-0.5 rounded-full bg-[#0B0E13]/85 border border-white/[0.1] text-[10px] font-semibold text-[#F3F5F8] tabular-nums">
                                  {h.eval?.total || 0}
                                </span>
                                <ChipStack amount={h.bet} />
                              </div>
                              {resBadge && (
                                <span
                                  className={`absolute -top-2.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap shadow ${resBadge.cls}`}
                                >
                                  {resBadge.text}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="px-2.5 py-1 rounded-full bg-[#0B0E13]/80 border border-white/[0.08] text-[11px] font-semibold text-[#E5B85B] tabular-nums flex items-center gap-1">
                        {s.bet > 0 ? (
                          <>
                            <span>{formatCompact(s.bet)}</span>
                            {s.ready && <span className="text-[#34B36E]">✓</span>}
                          </>
                        ) : (
                          <span className="text-[#8E97A6] font-normal">Ждёт</span>
                        )}
                      </div>
                    )}

                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[12px] bg-[#12161E]/90 border ${
                        isTurn ? 'border-[#4F8CFF]' : 'border-white/[0.08]'
                      }`}
                    >
                      <AvatarCircle
                        avatarId={s.avatar}
                        photoUrl={s.photoUrl}
                        size="sm"
                        className="!w-6 !h-6"
                      />
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: col.hex }}
                      />
                      <span
                        className="max-w-[78px] truncate text-[11px] font-medium"
                        style={{ color: col.hex }}
                      >
                        {s.name}
                      </span>
                    </div>
                  </div>
                );
              };

              const renderHeroSeat = () => {
                const heroCol = getPlayerColor(heroSeat.name);
                return (
                  <div className="relative flex flex-col items-center gap-2 shrink-0">
                    {heroSeat.hands.length > 0 ? (
                      <div className="flex items-end justify-center gap-4">
                        {heroSeat.hands.map((h, hIdx) => {
                          const isCurrentHand = isHeroTurn && table.activeHandIndex === hIdx;
                          const resBadge = h.result ? RESULT_LABELS[h.result] : null;
                          const highlightMode =
                            h.result === 'blackjack' || h.result === 'win'
                              ? 'winner'
                              : h.result === 'bust' || h.result === 'lose'
                              ? 'dimmed'
                              : isCurrentHand
                              ? 'active'
                              : 'none';
                          return (
                            <div key={hIdx} className="relative flex flex-col items-center gap-1.5">
                              <div className="flex -space-x-2.5">
                                {h.cards.map((c, cIdx) => (
                                  <PlayingCard
                                    key={`${table.roundNumber}-${hIdx}-${cIdx}`}
                                    card={c}
                                    size={heroSeat.hands.length > 1 || !isDesktop ? 'board' : 'md'}
                                    rotateDeg={cIdx === 0 ? -4 : 4}
                                    highlightMode={highlightMode}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-[#0B0E13]/85 border border-white/[0.1] text-[11px] font-semibold text-[#F3F5F8] tabular-nums">
                                  {h.eval?.total || 0}
                                </span>
                                <ChipStack amount={h.bet} />
                              </div>
                              {resBadge && (
                                <span
                                  className={`absolute -top-3 px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shadow ${resBadge.cls}`}
                                >
                                  {resBadge.text}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <div className="px-4 py-1.5 rounded-full bg-[#0B0E13]/85 border border-white/[0.1] flex items-center gap-2">
                          <span className="text-[11px] text-[#8E97A6]">Ставка</span>
                          <span className="text-sm font-semibold text-[#E5B85B] tabular-nums">
                            {formatCredits(heroSeat.bet)}
                          </span>
                        </div>
                        {bettingRemSec > 0 && (
                          <span className="text-[11px] text-[#8E97A6] tabular-nums">
                            Старт через {bettingRemSec}s
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`flex items-center gap-2 px-3 py-1 rounded-[12px] bg-[#141923]/95 border ${
                        isHeroTurn ? 'border-[#4F8CFF]' : 'border-white/[0.14]'
                      }`}
                    >
                      <AvatarCircle
                        avatarId={player.avatar}
                        photoUrl={heroSeat.photoUrl || player.photoUrl}
                        size="sm"
                        className="!w-7 !h-7"
                      />
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: heroCol.hex }}
                      />
                      <span className="text-[11px] font-medium text-[#F3F5F8] max-w-[96px] truncate">
                        {heroSeat.name}
                      </span>
                    </div>
                  </div>
                );
              };

              if (isDesktop) {
                const splitIdx = Math.ceil(otherSeats.length / 2);
                const leftOthers = otherSeats.slice(0, splitIdx);
                const rightOthers = otherSeats.slice(splitIdx);
                return (
                  <div className="z-10 w-full flex items-end justify-center gap-6 xl:gap-9 px-3 min-h-[130px]">
                    {leftOthers.map((s) => (
                      <div key={s.seatIndex} className="-translate-y-2">
                        {renderOtherSeat(s)}
                      </div>
                    ))}
                    {heroSeat
                      ? renderHeroSeat()
                      : otherSeats.length === 0 && (
                          <div className="text-xs text-[#8E97A6]">Займите место за столом</div>
                        )}
                    {rightOthers.map((s) => (
                      <div key={s.seatIndex} className="-translate-y-2">
                        {renderOtherSeat(s)}
                      </div>
                    ))}
                  </div>
                );
              }

              return (
                <div className="z-10 w-full flex flex-col items-center gap-2.5">
                  {otherSeats.length > 0 && (
                    <div className="flex flex-wrap items-end justify-center gap-2.5">
                      {otherSeats.map((s) => renderOtherSeat(s))}
                    </div>
                  )}
                  {heroSeat
                    ? renderHeroSeat()
                    : otherSeats.length === 0 && (
                        <div className="text-xs text-[#8E97A6]">Займите место за столом</div>
                      )}
                </div>
              );
            })()}
          </div>
        </div>

        <TableAnimationLayer animations={anims} />
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-56px)] overflow-hidden bg-[#0B0E13]">
      {isDesktop ? (
        <div className="h-full max-w-[1440px] mx-auto flex px-5 py-4">
          <aside
            className={`transition-all duration-300 ease-out shrink-0 flex flex-col min-h-0 overflow-hidden ${
              showLeftPanel ? 'w-[250px] opacity-100 mr-4' : 'w-0 opacity-0 mr-0 pointer-events-none'
            }`}
          >
            <div className="w-[250px] flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2 px-1">
                <div>
                  <div className="font-display text-base font-bold text-[#F3F5F8]">Блэкджек 21</div>
                  <div className="text-xs text-[#8E97A6] tabular-nums mt-0.5">
                    {formatCredits(table.minBet)} – {formatCredits(table.maxBet)} · Раунд #
                    {table.roundNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseLeftPanel}
                  className="w-7 h-7 rounded-lg bg-[#12161E] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center shrink-0"
                  title="Скрыть панель"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {renderStatsPanel()}
            </div>
          </aside>

          <main className="flex-1 min-w-0 flex flex-col justify-between h-full gap-2 transition-all duration-300">
            {renderTable()}
            {renderActionDock()}
          </main>

          <aside
            className={`transition-all duration-300 ease-out shrink-0 flex flex-col min-h-0 h-full overflow-hidden ${
              showRightPanel ? 'w-[270px] opacity-100 ml-4' : 'w-0 opacity-0 ml-0 pointer-events-none'
            }`}
          >
            <div className="w-[270px] flex-1 min-h-0 flex flex-col justify-between gap-3">
              <div className="panel-surface rounded-2xl p-4 flex-1 min-h-0 flex flex-col relative">
                <button
                  type="button"
                  onClick={onCloseRightPanel}
                  className="absolute top-3 right-3 w-6 h-6 rounded-lg bg-[#181D27] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
                  title="Скрыть панель"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                {renderRightPanel()}
              </div>
              <button
                type="button"
                onClick={onStand}
                className="h-10 px-3 rounded-[12px] hover:bg-[#12161E] text-[#E55A5A]/80 hover:text-[#E55A5A] text-xs font-medium flex items-center justify-end gap-2 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Выйти со стола
              </button>
            </div>
          </aside>
        </div>
      ) : (
        <div className="h-full flex flex-col justify-between px-3 py-2 gap-1.5">
          <div className="text-[11px] text-[#8E97A6] px-1 tabular-nums">
            Блэкджек 21 · {formatCredits(table.minBet)} – {formatCredits(table.maxBet)}
          </div>
          {renderTable()}
          {renderActionDock()}
        </div>
      )}

      {mobileDrawer && (
        <div
          onClick={onCloseMobileDrawer}
          className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75vh] rounded-t-2xl bg-[#12161E] border-t border-white/[0.08] p-4 flex flex-col gap-3 overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-[#F3F5F8]">
                {mobileDrawer === 'stats' ? 'Статистика' : 'Правила и реакции'}
              </span>
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                className="w-8 h-8 rounded-[10px] bg-[#181D27] text-[#8E97A6] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {mobileDrawer === 'stats' ? renderStatsPanel() : renderRightPanel()}
            {heroSeat && (
              <button
                type="button"
                onClick={() => {
                  onStand();
                  onCloseMobileDrawer();
                }}
                className="h-10 rounded-[12px] bg-[#E55A5A]/15 text-[#E55A5A] text-xs font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" /> Встать со стола
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
