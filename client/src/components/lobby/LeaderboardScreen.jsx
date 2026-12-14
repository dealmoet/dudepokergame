import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatCredits } from '../../utils/format';
import { AvatarCircle } from '../common/Avatar';
import { getPlayerColor } from '../../utils/playerColors';

export default function LeaderboardScreen({ playerId, fetchLeaderboard }) {
  const [leaders, setLeaders] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await fetchLeaderboard();
    if (res?.ok) setLeaders(res.leaders || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-[#0B0E13] px-4 py-6 pb-24 lg:pb-10">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#F3F5F8]">Таблица лидеров</h2>
          <button
            type="button"
            onClick={load}
            className="w-9 h-9 rounded-[10px] bg-[#12161E] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="panel-surface rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {leaders.map((item) => {
            const isMe = item.id === playerId;
            const col = getPlayerColor(item.name);
            return (
              <div
                key={item.id}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  isMe ? 'bg-[#181D27]/70' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-7 text-xs font-semibold tabular-nums shrink-0 ${
                      item.rank === 1 ? 'text-[#E5B85B]' : 'text-[#8E97A6]'
                    }`}
                  >
                    #{item.rank}
                  </div>
                  <span
                    className="w-1 h-6 rounded-full shrink-0"
                    style={{ backgroundColor: col.hex }}
                  />
                  <AvatarCircle avatarId={item.avatar} photoUrl={item.photoUrl} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate flex items-center gap-1.5">
                      <span style={{ color: col.hex }}>{item.name}</span>
                      {isMe && <span className="text-[11px] text-[#4F8CFF]">(Вы)</span>}
                    </div>
                    <div className="text-[11px] text-[#8E97A6] tabular-nums">
                      Побед: {(item.stats?.pokerWins || 0) + (item.stats?.bjWins || 0)} · Sit &amp; Go:{' '}
                      {item.stats?.sngWins || 0}
                    </div>
                  </div>
                </div>
                <div className="text-sm font-semibold text-[#E5B85B] tabular-nums shrink-0">
                  {formatCredits(item.balance)}
                </div>
              </div>
            );
          })}
          {!loading && leaders.length === 0 && (
            <div className="text-center py-10 text-xs text-[#586170]">Пока нет игроков</div>
          )}
        </div>
      </div>
    </div>
  );
}
