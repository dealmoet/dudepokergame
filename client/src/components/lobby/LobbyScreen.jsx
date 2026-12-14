import { useState } from 'react';
import { Plus, KeyRound, Users, Gift, LifeBuoy } from 'lucide-react';
import { REFILL_THRESHOLD } from '@pokerbot/shared/constants.js';
import { formatCredits } from '../../utils/format';
import RollingNumber from '../common/RollingNumber';
import { AvatarCircle } from '../common/Avatar';

export default function LobbyScreen({
  player,
  lobby,
  activeTab,
  onChangeTab,
  onJoinTable,
  onJoinByCode,
  onOpenCreate,
  onClaimDaily,
  onClaimRefill,
}) {
  const [codeInput, setCodeInput] = useState('');

  const filtered = lobby.filter((t) => {
    if (activeTab === 'cash') return t.game === 'poker' && t.mode === 'cash';
    if (activeTab === 'sng') return t.game === 'poker' && t.mode === 'sng';
    return t.game === 'blackjack';
  });

  const handleCodeJoin = (e) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    onJoinByCode(codeInput.trim().toUpperCase());
  };

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-[#0B0E13] px-4 py-6 pb-24 lg:pb-10">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Minimal Bankroll & Economy Strip */}
        <div className="panel-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <AvatarCircle avatarId={player.avatar} photoUrl={player.photoUrl} size="lg" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8E97A6]">
                Виртуальный баланс
              </div>
              <div className="text-2xl font-bold text-[#F3F5F8] tabular-nums leading-tight mt-0.5">
                <RollingNumber value={player.balance} />{' '}
                <span className="text-xs font-medium text-[#E5B85B]">кр.</span>
              </div>
              <div className="text-[11px] text-[#586170] mt-0.5">
                Только для игры · без обмена на реальные деньги
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClaimDaily}
              className="h-9 px-3.5 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-[#E5B85B]/45 text-[#F3F5F8] text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Gift className="w-3.5 h-3.5 text-[#E5B85B]" /> +2 000
            </button>
            {player.balance < REFILL_THRESHOLD && (
              <button
                type="button"
                onClick={onClaimRefill}
                className="h-9 px-3.5 rounded-[10px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <LifeBuoy className="w-3.5 h-3.5" /> Рефилл
              </button>
            )}
          </div>
        </div>

        {/* Create Table & Join by Code */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 sm:gap-3">
          <form onSubmit={handleCodeJoin} className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-[#586170] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={8}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Код закрытого стола"
                className="w-full h-11 pl-10 pr-3 rounded-[12px] bg-[#12161E] border border-white/[0.08] text-sm text-[#F3F5F8] placeholder:text-[#586170] uppercase tracking-wider focus:outline-none focus:border-white/25"
              />
            </div>
            <button
              type="submit"
              disabled={!codeInput.trim()}
              className="h-11 px-4 rounded-[12px] bg-[#181D27] border border-white/[0.08] hover:border-white/20 text-xs font-semibold text-[#F3F5F8] disabled:opacity-40 transition-colors"
            >
              Войти
            </button>
          </form>

          <button
            type="button"
            onClick={onOpenCreate}
            className="h-11 px-5 rounded-[12px] bg-white hover:bg-white/90 text-[#0B0E13] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" /> Создать стол
          </button>
        </div>

        {/* Mode Filter Tabs */}
        <div className="flex items-center gap-6 border-b border-white/[0.08] px-1 text-sm font-medium">
          {[
            { id: 'cash', label: 'Покер Кэш' },
            { id: 'sng', label: 'Sit & Go' },
            { id: 'blackjack', label: 'Блэкджек 21' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`pb-3 border-b-2 transition-colors ${
                activeTab === t.id
                  ? 'border-[#E5B85B] text-[#F3F5F8]'
                  : 'border-transparent text-[#8E97A6] hover:text-[#F3F5F8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Clean Table Rows */}
        <div className="panel-surface rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-xs text-[#586170]">Открытых столов пока нет</div>
          ) : (
            filtered.map((t) => {
              const stakes =
                t.game === 'blackjack'
                  ? `Ставки ${formatCredits(t.minBet)} – ${formatCredits(t.maxBet)}`
                  : t.mode === 'sng'
                  ? `Бай-ин ${formatCredits(t.buyIn)} · ${
                      t.sngPhase === 'playing' ? 'Идёт игра' : 'Регистрация'
                    }`
                  : `Блайнды ${t.smallBlind}/${t.bigBlind} · Вход от ${formatCredits(t.minBuyIn)}`;

              return (
                <div
                  key={t.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#181D27]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F3F5F8] truncate">{t.name}</span>
                      {!t.isPreset && (
                        <span className="px-2 py-0.5 rounded-full bg-[#181D27] border border-white/[0.08] text-[#8E97A6] text-[10px] font-medium">
                          Игровой
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#8E97A6] mt-0.5 tabular-nums">{stakes}</div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="flex items-center gap-1.5 text-xs text-[#8E97A6] tabular-nums">
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {t.occupiedCount}/{t.maxPlayers}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onJoinTable(t.id)}
                      className="h-9 px-4 rounded-[10px] bg-white hover:bg-white/90 text-[#0B0E13] text-xs font-semibold transition-colors"
                    >
                      Играть
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
