import { useCallback, useEffect, useState } from 'react';
import { Shield, Search, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { formatCredits } from '../../utils/format';
import { AvatarCircle } from '../common/Avatar';
import { getPlayerColor } from '../../utils/playerColors';

const PRESET_AMOUNTS = [1000, 5000, 10000, 50000, -1000];

export default function AdminScreen({ currentPlayerId, fetchPlayers, onAdjustCredits }) {
  const [players, setPlayers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [customAmount, setCustomAmount] = useState('5000');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(
    async (query = search) => {
      setLoading(true);
      const res = await fetchPlayers(query);
      if (res?.ok) {
        setPlayers(res.players || []);
      }
      setLoading(false);
    },
    [fetchPlayers, search]
  );

  useEffect(() => {
    load('');
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    load(search);
  };

  const applyChange = async (playerId, amount, mode = 'add') => {
    const num = Math.trunc(Number(amount));
    if (!Number.isFinite(num)) return;
    setBusyId(playerId);
    const res = await onAdjustCredits({ playerId, amount: num, mode });
    setBusyId(null);
    if (res?.ok && res.player) {
      setPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, balance: res.player.balance } : p))
      );
    }
  };

  const totalCredits = players.reduce((sum, p) => sum + (Number(p.balance) || 0), 0);

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-[#0B0E13] px-4 py-6 pb-24 lg:pb-10">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E5B85B]/15 border border-[#E5B85B]/35 flex items-center justify-center text-[#E5B85B]">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3F5F8]">Админ-панель</h2>
              <div className="text-[11px] text-[#8E97A6]">Управление кредитами игроков</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => load(search)}
            className="w-9 h-9 rounded-[10px] bg-[#12161E] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
            title="Обновить список"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="panel-surface rounded-2xl p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#8E97A6]">Игроков найдено</div>
            <div className="text-xl font-bold text-[#F3F5F8] tabular-nums mt-0.5">
              {players.length}
            </div>
          </div>
          <div className="panel-surface rounded-2xl p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#8E97A6]">Кредитов в списке</div>
            <div className="text-xl font-bold text-[#E5B85B] tabular-nums mt-0.5">
              {formatCredits(totalCredits)}
            </div>
          </div>
        </div>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#586170] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по имени, @username или ID"
              className="w-full h-11 pl-10 pr-3 rounded-[12px] bg-[#12161E] border border-white/[0.08] text-sm text-[#F3F5F8] placeholder:text-[#586170] focus:outline-none focus:border-white/25"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-4 rounded-[12px] bg-white hover:bg-white/90 text-[#0B0E13] text-xs font-semibold transition-colors"
          >
            Найти
          </button>
        </form>

        {/* Players List */}
        <div className="panel-surface rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {players.map((p) => {
            const isOpen = expandedId === p.id;
            const isBusy = busyId === p.id;
            const isMe = p.id === currentPlayerId;
            const col = getPlayerColor(p.name);
            const totalGames = (p.stats?.pokerHands || 0) + (p.stats?.bjHands || 0);
            const totalWins = (p.stats?.pokerWins || 0) + (p.stats?.bjWins || 0);

            return (
              <div key={p.id} className={isMe ? 'bg-[#181D27]/45' : ''}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : p.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-1 h-7 rounded-full shrink-0"
                      style={{ backgroundColor: col.hex }}
                    />
                    <AvatarCircle avatarId={p.avatar} photoUrl={p.photoUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate flex items-center gap-1.5">
                        <span style={{ color: col.hex }}>{p.name}</span>
                        {isMe && <span className="text-[11px] text-[#4F8CFF]">(Вы)</span>}
                      </div>
                      <div className="text-[11px] text-[#8E97A6] truncate tabular-nums">
                        {p.username ? `@${p.username}` : p.id} · Игр: {totalGames} · Побед: {totalWins}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm font-semibold text-[#E5B85B] tabular-nums">
                      {formatCredits(p.balance)}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#8E97A6]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8E97A6]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-2.5 bg-[#0B0E13]/45 border-t border-white/[0.04]">
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_AMOUNTS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={isBusy}
                          onClick={() => applyChange(p.id, amt, 'add')}
                          className={`h-8 px-2.5 rounded-[10px] text-xs font-semibold tabular-nums border transition-colors disabled:opacity-40 ${
                            amt > 0
                              ? 'bg-[#181D27] border-white/[0.08] hover:border-[#34B36E]/60 text-[#34B36E]'
                              : 'bg-[#181D27] border-white/[0.08] hover:border-[#E55A5A]/60 text-[#E55A5A]'
                          }`}
                        >
                          {amt > 0 ? `+${formatCredits(amt)}` : formatCredits(amt)}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        placeholder="Сумма"
                        className="flex-1 h-9 px-3 rounded-[10px] bg-[#12161E] border border-white/[0.08] text-xs text-[#F3F5F8] tabular-nums focus:outline-none focus:border-white/25"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => applyChange(p.id, customAmount, 'add')}
                          className="flex-1 sm:flex-none h-9 px-3.5 rounded-[10px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
                        >
                          Начислить
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => applyChange(p.id, customAmount, 'set')}
                          className="flex-1 sm:flex-none h-9 px-3.5 rounded-[10px] bg-[#181D27] border border-white/[0.1] hover:border-white/25 text-[#F3F5F8] text-xs font-semibold disabled:opacity-40 transition-colors"
                        >
                          Задать баланс
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {!loading && players.length === 0 && (
            <div className="text-center py-10 text-xs text-[#586170]">Игроки не найдены</div>
          )}
        </div>
      </div>
    </div>
  );
}
