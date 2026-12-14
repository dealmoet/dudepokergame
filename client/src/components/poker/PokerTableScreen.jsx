import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Play, LogOut, PlusCircle, PauseCircle, Share2, X } from 'lucide-react';
import PlayingCard from '../common/PlayingCard';
import SeatBadge from '../common/Avatar';
import ChipStack from '../common/ChipStack';
import VictoryRibbon from '../common/VictoryRibbon';
import TableAnimationLayer from '../common/TableAnimationLayer';
import EmojiBar, { REACTION_META } from '../common/EmojiBar';
import { formatCompact, formatCredits } from '../../utils/format';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/telegram';
import { getPlayerColor, parseActionLogLine } from '../../utils/playerColors';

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

const LANDSCAPE_COORDS = [
  {
    seat: { x: 50, y: 89 },
    cards: { x: 50, y: 71 },
    combo: { x: 50, y: 80 },
    bet: { x: 50, y: 58 },
    dealer: { x: 37, y: 80 },
  },
  {
    seat: { x: 10, y: 69 },
    cards: { x: 22, y: 67 },
    bet: { x: 31, y: 62 },
    dealer: { x: 21, y: 57 },
  },
  {
    seat: { x: 11, y: 21 },
    cards: { x: 24, y: 23 },
    bet: { x: 34, y: 23 },
    dealer: { x: 22, y: 14 },
  },
  {
    seat: { x: 89, y: 21 },
    cards: { x: 76, y: 23 },
    bet: { x: 66, y: 23 },
    dealer: { x: 78, y: 14 },
  },
  {
    seat: { x: 90, y: 69 },
    cards: { x: 78, y: 67 },
    bet: { x: 69, y: 62 },
    dealer: { x: 79, y: 57 },
  },
];

const PORTRAIT_COORDS = [
  {
    seat: { x: 50, y: 92 },
    cards: { x: 50, y: 76 },
    combo: { x: 50, y: 84 },
    bet: { x: 50, y: 61 },
    dealer: { x: 31, y: 89 },
  },
  {
    seat: { x: 17, y: 63 },
    cards: { x: 10, y: 54 },
    bet: { x: 24, y: 74 },
    dealer: { x: 34, y: 63 },
  },
  {
    seat: { x: 18, y: 12 },
    cards: { x: 40, y: 12 },
    bet: { x: 29, y: 24 },
    dealer: { x: 18, y: 23 },
  },
  {
    seat: { x: 82, y: 12 },
    cards: { x: 60, y: 12 },
    bet: { x: 71, y: 24 },
    dealer: { x: 82, y: 23 },
  },
  {
    seat: { x: 83, y: 63 },
    cards: { x: 90, y: 54 },
    bet: { x: 76, y: 74 },
    dealer: { x: 66, y: 63 },
  },
];

function cardKey(c) {
  if (!c || c.hidden) return '';
  return `${c.rank}-${c.suit}`;
}

export default function PokerTableScreen({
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
  onAction,
  onSit,
  onStand,
  onRebuy,
  onToggleSitOut,
  onAddBot,
  onRemoveBot,
  onKick,
  onStartSng,
  onSendEmoji,
}) {
  const isDesktop = useIsDesktop();
  const heroSeat = table.seats.find((s) => s && s.playerId === player.id) || null;
  const heroSeatIdx = heroSeat ? heroSeat.seatIndex : 0;
  const isHost = table.hostId === player.id;

  const isHeroTurn =
    Boolean(heroSeat) &&
    table.turnIndex === heroSeat.seatIndex &&
    table.phase !== 'waiting' &&
    table.phase !== 'showdown' &&
    table.phase !== 'finished';

  const toCall = heroSeat ? Math.max(0, table.currentBet - heroSeat.currentBet) : 0;
  const maxBetTo = heroSeat ? heroSeat.currentBet + heroSeat.stack : 0;
  const minRaiseTo = Math.min(maxBetTo, table.currentBet + Math.max(table.minRaise, table.bigBlind));

  const [raiseAmount, setRaiseAmount] = useState(minRaiseTo);
  const [rightTab, setRightTab] = useState('history'); // history | reactions
  const [preAction, setPreAction] = useState(null);
  const [buyInModal, setBuyInModal] = useState(null);
  const [rebuyModal, setRebuyModal] = useState(false);
  const [rebuyAmount, setRebuyAmount] = useState(table.minBuyIn);
  const [now, setNow] = useState(Date.now());
  const [anims, setAnims] = useState([]);

  const prevRef = useRef({
    handNumber: table.handNumber,
    phase: table.phase,
    bets: {},
    folded: {},
    winnersKey: '',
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
    setRaiseAmount(minRaiseTo);
  }, [minRaiseTo, table.turnIndex, table.phase]);

  useEffect(() => {
    setPreAction(null);
  }, [table.handNumber, heroSeat?.folded]);

  useEffect(() => {
    if (!isHeroTurn || !preAction) return;
    const chosen = preAction;
    setPreAction(null);
    if (chosen === 'check_fold') {
      if (toCall === 0) {
        sound.playCheck();
        onAction('check');
      } else {
        sound.playFold();
        onAction('fold');
      }
    } else if (chosen === 'call_any') {
      sound.playChip();
      onAction(toCall === 0 ? 'check' : 'call');
    }
  }, [isHeroTurn, preAction, toCall, onAction]);

  useEffect(() => {
    if (table.mode !== 'sng' || table.sngPhase !== 'playing') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [table.mode, table.sngPhase]);

  useEffect(() => {
    if (isHeroTurn) haptic.medium();
  }, [isHeroTurn]);

  const rotatedSeats = useMemo(() => {
    const arr = [];
    for (let i = 0; i < table.maxPlayers; i++) {
      const actualIdx = (heroSeatIdx + i) % table.maxPlayers;
      arr.push({ slot: i, actualIdx, seat: table.seats[actualIdx] });
    }
    return arr;
  }, [table.seats, table.maxPlayers, heroSeatIdx]);

  const getCoord = (slotIdx) => {
    const map = isDesktop ? LANDSCAPE_COORDS : PORTRAIT_COORDS;
    let mapped = slotIdx;
    if (table.maxPlayers === 2) mapped = slotIdx === 0 ? 0 : 2;
    else if (table.maxPlayers === 4) mapped = [0, 1, 2, 4][slotIdx] ?? 0;
    return map[mapped] || map[0];
  };

  useEffect(() => {
    const prev = prevRef.current;
    const batch = [];
    const ts = Date.now();
    const dealerOrigin = { x: 50, y: 12 };
    const potCenter = { x: 50, y: 31 };

    const coordByActual = {};
    for (const r of rotatedSeats) {
      coordByActual[r.actualIdx] = getCoord(r.slot);
    }

    if (table.handNumber > prev.handNumber && table.phase === 'preflop') {
      sound.playCardDeal();
      let idx = 0;
      for (const s of table.seats) {
        if (s && s.inHand && coordByActual[s.seatIndex]) {
          batch.push({
            id: `deal-${ts}-${s.seatIndex}`,
            type: 'card_deal',
            from: dealerOrigin,
            to: coordByActual[s.seatIndex].cards,
            delay: idx * 0.09,
          });
          idx += 1;
        }
      }
    }

    for (const s of table.seats) {
      if (!s) continue;
      const c = coordByActual[s.seatIndex];
      if (!c) continue;
      const oldBet = prev.bets[s.seatIndex] || 0;
      if (s.currentBet > oldBet) {
        if (s.playerId !== player.id) sound.playChip();
        batch.push({
          id: `bet-${ts}-${s.seatIndex}`,
          type: 'chip',
          from: c.seat,
          to: c.bet,
          amount: s.currentBet - oldBet,
        });
      }
      if (s.folded && !prev.folded[s.seatIndex]) {
        batch.push({
          id: `fold-${ts}-${s.seatIndex}`,
          type: 'card_fold',
          from: c.cards,
          to: dealerOrigin,
        });
      }
    }

    if (prev.phase !== table.phase && ['flop', 'turn', 'river', 'showdown'].includes(table.phase)) {
      sound.playCardDeal();
      for (const [sIdx, oldBet] of Object.entries(prev.bets)) {
        if (oldBet > 0 && coordByActual[sIdx]) {
          batch.push({
            id: `collect-${ts}-${sIdx}`,
            type: 'chip',
            from: coordByActual[sIdx].bet,
            to: potCenter,
            amount: oldBet,
          });
        }
      }
    }

    const winnersKey = (table.lastWinners || [])
      .map((w) => `${w.seatIndex}:${w.amount}`)
      .join('|');
    if (winnersKey && winnersKey !== prev.winnersKey) {
      for (const w of table.lastWinners) {
        if (coordByActual[w.seatIndex]) {
          batch.push({
            id: `win-${ts}-${w.seatIndex}`,
            type: 'chip',
            from: potCenter,
            to: coordByActual[w.seatIndex].seat,
            amount: w.amount,
            labelDelta: w.amount,
          });
        }
      }
      if (table.lastWinners.some((w) => w.playerId === player.id)) {
        sound.playWin();
        haptic.success();
      }
    }

    pushAnims(batch);

    const nextBets = {};
    const nextFolded = {};
    for (const s of table.seats) {
      if (s) {
        nextBets[s.seatIndex] = s.currentBet;
        nextFolded[s.seatIndex] = s.folded;
      }
    }
    prevRef.current = {
      handNumber: table.handNumber,
      phase: table.phase,
      bets: nextBets,
      folded: nextFolded,
      winnersKey,
    };
  }, [table.handNumber, table.phase, table.seats, table.lastWinners, player.id, isDesktop]);

  const isShowdownWithCards =
    table.phase === 'showdown' &&
    Boolean(table.lastWinners?.some((w) => w.bestCards && w.bestCards.length > 0));

  const winnerBestKeys = useMemo(() => {
    const set = new Set();
    if (!isShowdownWithCards) return set;
    for (const w of table.lastWinners || []) {
      for (const c of w.bestCards || []) set.add(cardKey(c));
    }
    return set;
  }, [isShowdownWithCards, table.lastWinners]);

  const heroActiveKeys = useMemo(() => {
    const set = new Set();
    for (const c of table.viewerActiveCards || []) set.add(cardKey(c));
    return set;
  }, [table.viewerActiveCards]);

  const winnerSet = new Set((table.lastWinners || []).map((w) => w.seatIndex));

  const getCardHighlight = (card, ownerSeatIndex = null) => {
    if (!card || card.hidden) return 'none';
    const k = cardKey(card);
    if (isShowdownWithCards) {
      if (ownerSeatIndex !== null && !winnerSet.has(ownerSeatIndex)) return 'dimmed';
      return winnerBestKeys.has(k) ? 'winner' : 'dimmed';
    }
    if (heroSeat && !heroSeat.folded && heroActiveKeys.has(k)) {
      return 'active';
    }
    return 'none';
  };

  const handleEmptySeatClick = (actualIdx) => {
    if (heroSeat) return;
    if (table.mode === 'sng') {
      onSit(actualIdx, table.buyIn);
      return;
    }
    const defaultBuyIn = Math.min(player.balance, Math.max(table.minBuyIn, table.bigBlind * 50));
    setBuyInModal({ seatIndex: actualIdx, amount: Math.max(table.minBuyIn, defaultBuyIn) });
  };

  const primaryWinner = table.lastWinners?.[0] || null;
  const blindRemSec = table.sngNextBlindAt
    ? Math.max(0, Math.ceil((table.sngNextBlindAt - now) / 1000))
    : 0;

  const stats = player.stats || {};
  const winRate =
    stats.pokerHands > 0 ? Math.round(((stats.pokerWins || 0) / stats.pokerHands) * 100) : 0;

  const canAddBot =
    (table.isPreset || isHost) &&
    table.seats.some((s) => s === null) &&
    (table.mode === 'cash' || table.sngPhase === 'registering');

  const canStartSng =
    table.mode === 'sng' &&
    table.sngPhase === 'registering' &&
    table.seats.filter(Boolean).length >= 2 &&
    (!table.isPrivate || isHost);

  const openCount = (showLeftPanel ? 1 : 0) + (showRightPanel ? 1 : 0);
  const desktopTableSizeCls =
    openCount === 0
      ? 'max-w-[1060px] max-h-[580px]'
      : openCount === 1
      ? 'max-w-[920px] max-h-[520px]'
      : 'max-w-[820px] max-h-[470px]';

  const seatedPlayers = table.seats.filter(Boolean);
  const knownNames = useMemo(
    () => [player.name, ...seatedPlayers.map((s) => s.name)].filter(Boolean),
    [player.name, table.seats]
  );

  const renderStatsContent = () => {
    const selfColor = getPlayerColor(player.name);
    return (
      <div className="space-y-3">
        <div className="panel-surface rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8E97A6]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selfColor.hex }}
            />
            <span>Ваша статистика</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#8E97A6]">Раздач сыграно</span>
              <span className="font-semibold text-[#F3F5F8] tabular-nums">{stats.pokerHands || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E97A6]">Побед</span>
              <span className="font-semibold text-[#F3F5F8] tabular-nums">{stats.pokerWins || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E97A6]">Винрейт</span>
              <span className="font-semibold text-[#34B36E] tabular-nums">{winRate}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E97A6]">Макс. банк</span>
              <span className="font-semibold text-[#F3F5F8] tabular-nums">
                {formatCredits(stats.biggestPot || 0)}
              </span>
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
                      {s.isBot && (
                        <span className="text-[10px] text-[#586170] shrink-0">Бот</span>
                      )}
                    </div>
                    <span className="font-semibold text-[#F3F5F8] tabular-nums shrink-0">
                      {formatCompact(s.stack)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      <div className="panel-surface rounded-2xl p-3 space-y-2">
        <div className="text-xs font-medium text-[#8E97A6] px-1">Управление столом</div>

        {canAddBot && (
          <button
            type="button"
            onClick={onAddBot}
            className="w-full h-9 px-3 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#F3F5F8] flex items-center gap-2 transition-colors"
          >
            <Bot className="w-3.5 h-3.5 text-[#4F8CFF]" /> Добавить бота
          </button>
        )}

        {canStartSng && (
          <button
            type="button"
            onClick={onStartSng}
            className="w-full h-9 px-3 rounded-[10px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Запустить Sit &amp; Go
          </button>
        )}

        {heroSeat && table.mode === 'cash' && (
          <>
            <button
              type="button"
              disabled={heroSeat.stack >= table.maxBuyIn}
              onClick={() => {
                setRebuyAmount(Math.min(table.maxBuyIn - heroSeat.stack, table.minBuyIn));
                setRebuyModal(true);
              }}
              className="w-full h-9 px-3 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#F3F5F8] flex items-center gap-2 disabled:opacity-40 transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#E5B85B]" /> Докупить фишки
            </button>

            <button
              type="button"
              onClick={onToggleSitOut}
              className={`w-full h-9 px-3 rounded-[10px] border text-xs font-medium flex items-center gap-2 transition-colors ${
                heroSeat.sittingOut
                  ? 'bg-[#E5B85B]/15 border-[#E5B85B]/45 text-[#E5B85B]'
                  : 'bg-[#181D27] border-white/[0.08] text-[#F3F5F8] hover:border-white/20'
              }`}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              {heroSeat.sittingOut ? 'Вернуться в игру' : 'Отойти от стола'}
            </button>
          </>
        )}

        {table.roomCode && (
          <button
            type="button"
            onClick={onOpenInvite}
            className="w-full h-9 px-3 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#F3F5F8] flex items-center gap-2 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-[#E5B85B]" /> Пригласить друзей
          </button>
        )}
      </div>
    </div>
    );
  };

  const renderHistoryContent = () => (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-4 border-b border-white/[0.08] pb-2.5 mb-3 text-xs font-medium">
        <button
          type="button"
          onClick={() => setRightTab('history')}
          className={rightTab === 'history' ? 'text-[#F3F5F8]' : 'text-[#8E97A6] hover:text-[#F3F5F8]'}
        >
          История
        </button>
        <button
          type="button"
          onClick={() => setRightTab('reactions')}
          className={rightTab === 'reactions' ? 'text-[#F3F5F8]' : 'text-[#8E97A6] hover:text-[#F3F5F8]'}
        >
          Реакции
        </button>
      </div>

      {rightTab === 'history' ? (
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
          {(!table.actionLog || table.actionLog.length === 0) ? (
            <div className="text-xs text-[#586170] py-4 text-center">Событий пока нет</div>
          ) : (
            table.actionLog
              .slice()
              .reverse()
              .map((line, i) => {
                const parsed = parseActionLogLine(line, knownNames);
                if (parsed.type === 'hand') {
                  return (
                    <div
                      key={i}
                      className="text-[11px] font-medium text-[#E5B85B] bg-[#E5B85B]/10 border border-[#E5B85B]/20 rounded-lg px-2.5 py-1 my-1"
                    >
                      {parsed.text}
                    </div>
                  );
                }
                if (parsed.type === 'player') {
                  const restCls =
                    parsed.tone === 'win'
                      ? 'text-[#E5B85B] font-medium'
                      : parsed.tone === 'fold'
                      ? 'text-[#E55A5A]'
                      : parsed.tone === 'raise'
                      ? 'text-[#F3F5F8]'
                      : 'text-[#9CA6B5]';
                  return (
                    <div
                      key={i}
                      className="flex items-start gap-2 text-xs py-1.5 border-b border-white/[0.04] leading-snug"
                    >
                      <span
                        className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: parsed.color.hex }}
                      />
                      <div className="min-w-0">
                        <span className="font-semibold" style={{ color: parsed.color.hex }}>
                          {parsed.playerName}
                        </span>{' '}
                        <span className={restCls}>{parsed.rest}</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={i}
                    className="text-xs text-[#8E97A6] py-1.5 border-b border-white/[0.04] leading-snug"
                  >
                    {parsed.text}
                  </div>
                );
              })
          )}
        </div>
      ) : (
        <div className="pt-1">
          <EmojiBar onSend={onSendEmoji} disabled={!heroSeat} />
          {!heroSeat && (
            <div className="text-[11px] text-[#586170] mt-2">
              Сядьте за стол, чтобы отправлять реакции
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderActionDock = () => (
    <div className="max-w-[560px] w-full mx-auto h-[120px] flex flex-col justify-end gap-2.5 shrink-0">
      {!heroSeat ? (
        <div className="flex items-center justify-center h-full">
          <button
            type="button"
            onClick={() => handleEmptySeatClick(null)}
            className="h-11 px-8 rounded-[14px] bg-white hover:bg-white/90 text-[#0B0E13] text-sm font-semibold transition-colors"
          >
            {table.mode === 'sng'
              ? `Войти в турнир · ${formatCredits(table.buyIn)}`
              : 'Сесть за стол'}
          </button>
        </div>
      ) : isHeroTurn ? (
        <>
          {/* Thin Minimalist Range Slider */}
          {maxBetTo > minRaiseTo ? (
            <div className="space-y-2">
              <input
                type="range"
                min={minRaiseTo}
                max={maxBetTo}
                step={Math.max(5, table.smallBlind)}
                value={Math.min(maxBetTo, Math.max(minRaiseTo, raiseAmount))}
                onChange={(e) => setRaiseAmount(Number(e.target.value))}
                className="arena-slider w-full"
              />
              <div className="flex items-center gap-1.5">
                {[
                  { label: 'Min', val: minRaiseTo },
                  {
                    label: '1/2 Pot',
                    val: Math.min(
                      maxBetTo,
                      Math.max(minRaiseTo, table.currentBet + Math.round(table.pot / 2))
                    ),
                  },
                  {
                    label: 'Pot',
                    val: Math.min(maxBetTo, Math.max(minRaiseTo, table.currentBet + table.pot)),
                  },
                  {
                    label: '2x Pot',
                    val: Math.min(maxBetTo, Math.max(minRaiseTo, table.currentBet + table.pot * 2)),
                  },
                  { label: 'All In', val: maxBetTo },
                ].map((preset) => {
                  const active = raiseAmount === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setRaiseAmount(preset.val)}
                      className={`h-8 px-2 sm:px-2.5 rounded-[10px] text-[10px] sm:text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[#4F8CFF] text-white'
                          : 'bg-[#181D27] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <div className="ml-auto h-8 px-2.5 sm:px-3 rounded-[10px] bg-[#12161E] border border-white/[0.08] flex items-center text-xs font-semibold text-[#F3F5F8] tabular-nums">
                  {formatCredits(raiseAmount)}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-[52px]" />
          )}

          {/* 3 Clean Pill Action Buttons */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                sound.playFold();
                haptic.light();
                onAction('fold');
              }}
              className="h-11 rounded-[14px] bg-[#E55A5A] hover:bg-[#E55A5A]/90 text-white text-sm font-semibold transition-colors"
            >
              Fold
            </button>

            <button
              type="button"
              onClick={() => {
                if (toCall === 0) sound.playCheck();
                else sound.playChip();
                haptic.light();
                onAction(toCall === 0 ? 'check' : 'call');
              }}
              className={`h-11 rounded-[14px] text-sm font-semibold tabular-nums transition-colors ${
                toCall === 0
                  ? 'bg-[#1E2430] hover:bg-[#262E3D] text-[#F3F5F8]'
                  : 'bg-white hover:bg-white/90 text-[#0B0E13]'
              }`}
            >
              {toCall === 0
                ? 'Check'
                : `Call ${formatCompact(Math.min(toCall, heroSeat.stack))}`}
            </button>

            <button
              type="button"
              disabled={heroSeat.stack <= toCall}
              onClick={() => {
                sound.playChip();
                haptic.medium();
                if (raiseAmount >= maxBetTo) onAction('allin');
                else onAction('raise', raiseAmount);
              }}
              className="h-11 rounded-[14px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-white text-sm font-semibold tabular-nums transition-colors disabled:opacity-35"
            >
              {raiseAmount >= maxBetTo
                ? `All In ${formatCompact(maxBetTo)}`
                : table.currentBet === 0
                ? `Bet ${formatCompact(raiseAmount)}`
                : `Raise ${formatCompact(raiseAmount)}`}
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-center gap-2.5 h-full">
          {heroSeat.inHand && !heroSeat.folded && !heroSeat.allIn && table.phase !== 'waiting' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setPreAction((p) => (p === 'check_fold' ? null : 'check_fold'))
                }
                className={`h-10 px-4 rounded-[12px] text-xs font-medium border transition-colors ${
                  preAction === 'check_fold'
                    ? 'bg-[#E55A5A]/20 border-[#E55A5A] text-[#E55A5A]'
                    : 'bg-[#12161E] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
                }`}
              >
                {preAction === 'check_fold' ? '✓ ' : ''}Check / Fold
              </button>
              <button
                type="button"
                onClick={() => setPreAction((p) => (p === 'call_any' ? null : 'call_any'))}
                className={`h-10 px-4 rounded-[12px] text-xs font-medium border transition-colors ${
                  preAction === 'call_any'
                    ? 'bg-[#4F8CFF]/20 border-[#4F8CFF] text-[#4F8CFF]'
                    : 'bg-[#12161E] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
                }`}
              >
                {preAction === 'call_any' ? '✓ ' : ''}Call Any
              </button>
            </>
          ) : (
            <div className="text-xs text-[#586170]">
              {heroSeat.sittingOut ? 'Вы отошли от стола' : 'Ожидание хода'}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderOvalTable = () => (
    <div className="relative flex-1 min-h-0 flex items-center justify-center">
      <div
        className={`relative w-full h-full transition-all duration-300 ease-out ${
          isDesktop ? desktopTableSizeCls : 'max-w-[390px] max-h-[520px]'
        }`}
      >
        {/* Matte Graphite Rail + Felt */}
        <div
          className={`felt-rail-matte absolute ${
            isDesktop
              ? 'inset-x-[7%] inset-y-[9%] rounded-[240px]'
              : 'inset-x-[6%] inset-y-[6%] rounded-[150px]'
          } p-3`}
        >
          <div
            className={`felt-graphite w-full h-full ${
              isDesktop ? 'rounded-[226px]' : 'rounded-[136px]'
            } relative flex flex-col items-center justify-center`}
          >
            {/* Subtle Inner Border */}
            <div
              className={`pointer-events-none absolute inset-4 border border-white/[0.04] ${
                isDesktop ? 'rounded-[210px]' : 'rounded-[120px]'
              }`}
            />

            {/* Faint Watermark */}
            <div className="pointer-events-none select-none font-display text-xs font-bold tracking-[0.3em] text-white/[0.04] uppercase">
              DUDE POKER
            </div>
          </div>
        </div>

        {/* Center POT */}
        <div
          style={{ left: '50%', top: isDesktop ? '28%' : '32%' }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
        >
          <ChipStack amount={table.pot} variant="pot" />
        </div>

        {/* 5 Community Cards */}
        <div
          style={{ left: '50%', top: isDesktop ? '44%' : '44%' }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center ${
            isDesktop ? 'gap-2' : 'gap-1'
          }`}
        >
          {[0, 1, 2, 3, 4].map((idx) => {
            const card = table.communityCards[idx];
            return card ? (
              <PlayingCard
                key={`${table.handNumber}-${idx}-${card.rank}-${card.suit}`}
                card={card}
                size={isDesktop ? 'md' : 'board'}
                highlightMode={getCardHighlight(card)}
                flipDelay={idx >= 3 ? 0.08 : idx * 0.13}
              />
            ) : (
              <div
                key={idx}
                className={`${
                  isDesktop
                    ? 'w-[58px] h-[82px] rounded-[10px]'
                    : 'w-[40px] h-[56px] rounded-[8px]'
                } border border-dashed border-white/[0.08] bg-black/15`}
              />
            );
          })}
        </div>

        {/* Showdown Victory Banner */}
        {(primaryWinner || table.sngWinners?.length > 0) && (
          <div
            style={{ left: '50%', top: isDesktop ? '58%' : '59%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30"
          >
            {primaryWinner ? (
              <VictoryRibbon
                visible
                winnerName={primaryWinner.name}
                amount={primaryWinner.amount}
                title={primaryWinner.handName || 'Победа'}
                subtitle={primaryWinner.handDetail}
              />
            ) : (
              <VictoryRibbon
                visible
                winnerName={table.sngWinners[0].name}
                amount={table.sngWinners[0].prize}
                title="Победитель Sit & Go"
              />
            )}
          </div>
        )}

        <TableAnimationLayer animations={anims} />

        {/* 5 Percentage-Positioned Seats */}
        {rotatedSeats.map(({ slot, actualIdx, seat }) => {
          const coord = getCoord(slot);
          const isSelf = seat?.playerId === player.id;
          const isTurn =
            Boolean(seat) &&
            table.turnIndex === actualIdx &&
            table.phase !== 'waiting' &&
            table.phase !== 'finished' &&
            table.phase !== 'showdown';
          const canKick =
            Boolean(seat) &&
            !isSelf &&
            ((seat.isBot && (table.isPreset || isHost)) || (table.isPrivate && isHost));
          const showCards = Boolean(seat && seat.holeCards?.length > 0 && !seat.folded);
          const isDealer = table.dealerIndex === actualIdx && table.phase !== 'waiting';
          const rawReaction = emojisBySeat[actualIdx];
          const reactionText = rawReaction
            ? { id: rawReaction.id, label: REACTION_META[rawReaction.emoji]?.label || rawReaction.emoji }
            : null;

          return (
            <div key={actualIdx}>
              {/* Seat Pill */}
              <div
                style={{ left: `${coord.seat.x}%`, top: `${coord.seat.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
              >
                <SeatBadge
                  seat={seat}
                  compact={!isDesktop}
                  isTurn={isTurn}
                  turnDeadline={table.turnDeadline}
                  turnTimeoutSec={table.turnTimeoutSec}
                  isSmallBlind={table.sbIndex === actualIdx && table.phase !== 'waiting'}
                  isBigBlind={table.bbIndex === actualIdx && table.phase !== 'waiting'}
                  isSelf={isSelf}
                  isWinner={winnerSet.has(actualIdx)}
                  reactionText={reactionText}
                  canKick={canKick}
                  onKick={() => (seat.isBot ? onRemoveBot(actualIdx) : onKick(actualIdx))}
                  onClickEmpty={() => handleEmptySeatClick(actualIdx)}
                  emptyLabel={table.mode === 'sng' ? 'Войти' : 'Сесть'}
                />
              </div>

              {/* Cards */}
              {showCards && (
                <div
                  style={{ left: `${coord.cards.x}%`, top: `${coord.cards.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                    isSelf || isDesktop ? 'z-20' : 'z-10'
                  } flex -space-x-2 pointer-events-none`}
                >
                  {seat.holeCards.map((c, idx) => (
                    <PlayingCard
                      key={`${table.handNumber}-${actualIdx}-${idx}`}
                      card={c}
                      size={isSelf ? (isDesktop ? 'md' : 'board') : isDesktop ? 'xs' : 'xxs'}
                      rotateDeg={idx === 0 ? -5 : 5}
                      flipDelay={isSelf ? idx * 0.06 : 0}
                      highlightMode={
                        isShowdownWithCards || isSelf ? getCardHighlight(c, actualIdx) : 'none'
                      }
                    />
                  ))}
                </div>
              )}

              {/* Hero Live Combination Label */}
              {isSelf && showCards && table.viewerHandDetail && coord.combo && (
                <div
                  style={{ left: `${coord.combo.x}%`, top: `${coord.combo.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none"
                >
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0B0E13]/90 border border-white/[0.12] text-[10px] font-medium text-[#F3F5F8] whitespace-nowrap shadow">
                    {table.viewerHandDetail}
                  </span>
                </div>
              )}

              {/* Muted Gold Dealer Puck */}
              {isDealer && (
                <div
                  style={{ left: `${coord.dealer.x}%`, top: `${coord.dealer.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#E5B85B] text-[#0B0E13] text-[10px] sm:text-[11px] font-bold flex items-center justify-center shadow pointer-events-none"
                >
                  D
                </div>
              )}

              {/* Bet Pill */}
              {seat && seat.currentBet > 0 && (
                <div
                  style={{ left: `${coord.bet.x}%`, top: `${coord.bet.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                >
                  <ChipStack amount={seat.currentBet} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-56px)] overflow-hidden bg-[#0B0E13]">
      {isDesktop ? (
        /* DESKTOP: Collapsible Side Panels + Expanding Poker Arena */
        <div className="h-full max-w-[1440px] mx-auto flex px-5 py-4">
          {/* Left Column: Title + Stats + Controls */}
          <aside
            className={`transition-all duration-300 ease-out shrink-0 flex flex-col min-h-0 overflow-hidden ${
              showLeftPanel ? 'w-[250px] opacity-100 mr-4' : 'w-0 opacity-0 mr-0 pointer-events-none'
            }`}
          >
            <div className="w-[250px] flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2 px-1">
                <div>
                  <div className="font-display text-base font-bold text-[#F3F5F8]">
                    {table.mode === 'sng' ? 'Sit & Go' : "No Limit Hold'em"}
                  </div>
                  <div className="text-xs text-[#8E97A6] tabular-nums mt-0.5">
                    {table.smallBlind} / {table.bigBlind} · Раздача #{table.handNumber}
                    {table.mode === 'sng' && table.sngPhase === 'playing' && blindRemSec > 0
                      ? ` · ${blindRemSec}s`
                      : ''}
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
              {renderStatsContent()}
            </div>
          </aside>

          {/* Center Column: Table + Fixed Bottom Action Bar */}
          <main className="flex-1 min-w-0 flex flex-col justify-between h-full gap-2 transition-all duration-300">
            {renderOvalTable()}
            {renderActionDock()}
          </main>

          {/* Right Column: History / Reactions + Leave Table */}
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
                {renderHistoryContent()}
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
        /* MOBILE: Portrait Oval + Thumb Dock + Drawers */
        <div className="h-full flex flex-col justify-between px-3 py-2 gap-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#8E97A6] px-1 shrink-0">
            <span className="tabular-nums font-medium">
              {table.mode === 'sng' ? `Sit & Go Ур.${table.sngBlindLevel}` : "Hold'em"}{' '}
              {table.smallBlind}/{table.bigBlind}
            </span>
            <div className="flex items-center gap-2">
              {canAddBot && (
                <button
                  type="button"
                  onClick={onAddBot}
                  className="px-2.5 py-1 rounded-[8px] bg-[#12161E] border border-white/[0.08] text-[#F3F5F8] font-medium flex items-center gap-1"
                >
                  <Bot className="w-3 h-3 text-[#4F8CFF]" /> + Бот
                </button>
              )}
              {canStartSng && (
                <button
                  type="button"
                  onClick={onStartSng}
                  className="px-2.5 py-1 rounded-[8px] bg-[#4F8CFF] text-white font-semibold"
                >
                  Старт
                </button>
              )}
            </div>
          </div>

          {renderOvalTable()}
          {renderActionDock()}
        </div>
      )}

      {/* Mobile Bottom-Sheet Drawers */}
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
                {mobileDrawer === 'stats' ? 'Статистика и управление' : 'История и реакции'}
              </span>
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                className="w-8 h-8 rounded-[10px] bg-[#181D27] text-[#8E97A6] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {mobileDrawer === 'stats' ? renderStatsContent() : renderHistoryContent()}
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

      {/* Cash Buy-in Modal */}
      {buyInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#12161E] border border-white/[0.08] p-5 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#F3F5F8]">Выбор бай-ина</h3>
            <div className="text-center text-2xl font-bold text-[#E5B85B] tabular-nums">
              {formatCredits(buyInModal.amount)}
            </div>
            <input
              type="range"
              min={table.minBuyIn}
              max={Math.max(table.minBuyIn, Math.min(table.maxBuyIn, player.balance))}
              step={table.bigBlind}
              value={buyInModal.amount}
              onChange={(e) => setBuyInModal({ ...buyInModal, amount: Number(e.target.value) })}
              className="arena-slider w-full"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBuyInModal(null)}
                className="h-10 rounded-[12px] bg-[#181D27] border border-white/[0.08] text-[#8E97A6] text-xs font-medium"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={player.balance < table.minBuyIn}
                onClick={() => {
                  onSit(buyInModal.seatIndex, buyInModal.amount);
                  setBuyInModal(null);
                }}
                className="h-10 rounded-[12px] bg-white text-[#0B0E13] text-xs font-semibold disabled:opacity-40"
              >
                Сесть
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rebuy Modal */}
      {rebuyModal && heroSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#12161E] border border-white/[0.08] p-5 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#F3F5F8]">Докупить фишки</h3>
            <div className="text-center text-2xl font-bold text-[#E5B85B] tabular-nums">
              +{formatCredits(rebuyAmount)}
            </div>
            <input
              type="range"
              min={table.bigBlind}
              max={Math.max(table.bigBlind, Math.min(table.maxBuyIn - heroSeat.stack, player.balance))}
              step={table.bigBlind}
              value={rebuyAmount}
              onChange={(e) => setRebuyAmount(Number(e.target.value))}
              className="arena-slider w-full"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRebuyModal(false)}
                className="h-10 rounded-[12px] bg-[#181D27] border border-white/[0.08] text-[#8E97A6] text-xs font-medium"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  onRebuy(rebuyAmount);
                  setRebuyModal(false);
                }}
                className="h-10 rounded-[12px] bg-white text-[#0B0E13] text-xs font-semibold"
              >
                Докупить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
