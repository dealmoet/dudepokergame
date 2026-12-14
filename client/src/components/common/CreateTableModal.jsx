import { useState } from 'react';
import { X, Lock, Globe } from 'lucide-react';

export default function CreateTableModal({ onClose, onCreate }) {
  const [game, setGame] = useState('poker');
  const [mode, setMode] = useState('cash');
  const [isPrivate, setIsPrivate] = useState(true);
  const [name, setName] = useState('');
  const [smallBlind, setSmallBlind] = useState(25);
  const [buyIn, setBuyIn] = useState(500);
  const [minBet, setMinBet] = useState(50);
  const [maxPlayers, setMaxPlayers] = useState(5);
  const [turnTimeoutSec, setTurnTimeoutSec] = useState(25);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onCreate({
      game,
      mode: game === 'poker' ? mode : 'blackjack',
      isPrivate,
      name: name.trim() || undefined,
      smallBlind: Number(smallBlind),
      buyIn: Number(buyIn),
      minBet: Number(minBet),
      maxBet: Number(minBet) * 40,
      maxPlayers: game === 'blackjack' ? Math.min(5, Number(maxPlayers)) : Number(maxPlayers),
      turnTimeoutSec: Number(turnTimeoutSec),
    });
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3">
      <div className="w-full max-w-md rounded-2xl bg-[#12161E] border border-white/[0.08] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-base font-bold text-[#F3F5F8]">Создать стол</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8E97A6] mb-1.5">Игра</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setGame('poker');
                  setMaxPlayers(5);
                }}
                className={`py-2.5 rounded-[10px] text-xs font-semibold border transition-colors ${
                  game === 'poker'
                    ? 'bg-white text-[#0B0E13] border-white'
                    : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
                }`}
              >
                Покер (Hold&apos;em)
              </button>
              <button
                type="button"
                onClick={() => {
                  setGame('blackjack');
                  setMaxPlayers(5);
                }}
                className={`py-2.5 rounded-[10px] text-xs font-semibold border transition-colors ${
                  game === 'blackjack'
                    ? 'bg-white text-[#0B0E13] border-white'
                    : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
                }`}
              >
                Блэкджек (21)
              </button>
            </div>
          </div>

          {game === 'poker' && (
            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1.5">Формат</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('cash')}
                  className={`py-2 rounded-[10px] text-xs font-medium border transition-colors ${
                    mode === 'cash'
                      ? 'bg-[#4F8CFF] border-[#4F8CFF] text-white'
                      : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6]'
                  }`}
                >
                  Кэш-стол
                </button>
                <button
                  type="button"
                  onClick={() => setMode('sng')}
                  className={`py-2 rounded-[10px] text-xs font-medium border transition-colors ${
                    mode === 'sng'
                      ? 'bg-[#4F8CFF] border-[#4F8CFF] text-white'
                      : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6]'
                  }`}
                >
                  Турнир Sit &amp; Go
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#8E97A6] mb-1.5">Доступ</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsPrivate(true)}
                className={`py-2 rounded-[10px] text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                  isPrivate
                    ? 'bg-[#181D27] border-[#E5B85B]/60 text-[#E5B85B]'
                    : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" /> Закрытый
              </button>
              <button
                type="button"
                onClick={() => setIsPrivate(false)}
                className={`py-2 rounded-[10px] text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                  !isPrivate
                    ? 'bg-[#181D27] border-[#34B36E]/60 text-[#34B36E]'
                    : 'bg-[#181D27] border-white/[0.08] text-[#8E97A6]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> Открытый
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8E97A6] mb-1">Название стола</label>
            <input
              type="text"
              maxLength={30}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Вечер с друзьями"
              className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8] placeholder:text-[#586170] focus:outline-none focus:border-white/25"
            />
          </div>

          {game === 'poker' && mode === 'cash' && (
            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1">Блайнды</label>
              <select
                value={smallBlind}
                onChange={(e) => setSmallBlind(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8]"
              >
                <option value={10}>10 / 20 (мин. вход 400)</option>
                <option value={25}>25 / 50 (мин. вход 1 000)</option>
                <option value={50}>50 / 100 (мин. вход 2 000)</option>
                <option value={100}>100 / 200 (мин. вход 4 000)</option>
                <option value={250}>250 / 500 (мин. вход 10 000)</option>
              </select>
            </div>
          )}

          {game === 'poker' && mode === 'sng' && (
            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1">Бай-ин турнира</label>
              <select
                value={buyIn}
                onChange={(e) => setBuyIn(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8]"
              >
                <option value={250}>250 кредитов</option>
                <option value={500}>500 кредитов</option>
                <option value={1000}>1 000 кредитов</option>
                <option value={2500}>2 500 кредитов</option>
                <option value={5000}>5 000 кредитов</option>
              </select>
            </div>
          )}

          {game === 'blackjack' && (
            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1">Лимиты ставок</label>
              <select
                value={minBet}
                onChange={(e) => setMinBet(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8]"
              >
                <option value={25}>25 – 1 000</option>
                <option value={50}>50 – 2 000</option>
                <option value={100}>100 – 4 000</option>
                <option value={250}>250 – 10 000</option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1">Макс. игроков</label>
              <select
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8]"
              >
                {game === 'poker' ? (
                  <>
                    <option value={2}>2 (Heads-Up)</option>
                    <option value={4}>4 игрока</option>
                    <option value={5}>5 игроков</option>
                  </>
                ) : (
                  <>
                    <option value={1}>1 (Соло)</option>
                    <option value={3}>3 игрока</option>
                    <option value={5}>5 игроков</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8E97A6] mb-1">Таймер хода</label>
              <select
                value={turnTimeoutSec}
                onChange={(e) => setTurnTimeoutSec(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8]"
              >
                <option value={15}>15 секунд</option>
                <option value={25}>25 секунд</option>
                <option value={45}>45 секунд</option>
                <option value={0}>Без таймера</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-[14px] bg-white text-[#0B0E13] font-semibold text-sm hover:bg-white/90 transition-colors disabled:opacity-50"
          >
            {busy ? 'Создаём стол...' : 'Создать и войти'}
          </button>
        </form>
      </div>
    </div>
  );
}
