import { Volume2, VolumeX, Share2, BarChart2, History, ArrowLeft } from 'lucide-react';
import RollingNumber from './RollingNumber';
import SuitIcon from './SuitIcon';
import { AvatarCircle } from './Avatar';

export default function HeaderBar({
  player,
  activeTable,
  navTab,
  lobbyTab,
  onNavigate,
  muted,
  onToggleMute,
  onBack,
  onInvite,
  desktopPanels = {},
  onToggleStats,
  onToggleHistory,
  onOpenMobileStats,
  onOpenMobileHistory,
}) {
  const handleStatsClick = onToggleStats || onOpenMobileStats;
  const handleHistoryClick = onToggleHistory || onOpenMobileHistory;
  return (
    <header className="sticky top-0 z-30 h-14 flex items-center justify-between gap-3 px-4 sm:px-6 bg-[#0B0E13] border-b border-white/[0.08]">
      {/* Left: Brand or Back + Table Title */}
      <div className="flex items-center gap-3 min-w-0">
        {activeTable && (
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-[10px] bg-[#12161E] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center transition-colors"
            aria-label="Назад"
            title="Выйти со стола"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => (activeTable ? onBack?.() : onNavigate?.('lobby', 'cash'))}
          className="flex items-center gap-2 shrink-0 text-left"
        >
          <div className="w-7 h-7 rounded-lg bg-[#12161E] border border-white/[0.08] flex items-center justify-center">
            <SuitIcon suit="spades" className="w-3.5 h-3.5 text-[#E5B85B]" />
          </div>
          <span
            className={`font-display text-sm font-bold tracking-[0.1em] text-[#F3F5F8] ${
              activeTable ? 'hidden sm:inline' : ''
            }`}
          >
            DUDE POKER
          </span>
        </button>

        {activeTable && (
          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-white/[0.08] text-xs text-[#8E97A6] truncate">
            <span className="text-[#F3F5F8] font-medium truncate">{activeTable.name}</span>
            {activeTable.roomCode && (
              <span className="px-2 py-0.5 rounded-md bg-[#12161E] border border-white/[0.08] text-[11px] font-mono text-[#E5B85B]">
                {activeTable.roomCode}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center: Desktop Minimal Navigation */}
      {!activeTable && (
        <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium">
          {[
            { id: 'poker', label: 'Покер', active: navTab === 'lobby' && lobbyTab !== 'blackjack', action: () => onNavigate('lobby', 'cash') },
            { id: 'blackjack', label: 'Блэкджек', active: navTab === 'lobby' && lobbyTab === 'blackjack', action: () => onNavigate('lobby', 'blackjack') },
            { id: 'leaders', label: 'Лидеры', active: navTab === 'leaders', action: () => onNavigate('leaders') },
            { id: 'profile', label: 'Профиль', active: navTab === 'profile', action: () => onNavigate('profile') },
            ...(player?.isAdmin
              ? [{ id: 'admin', label: 'Админ', active: navTab === 'admin', gold: true, action: () => onNavigate('admin') }]
              : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className={`transition-colors ${
                item.active
                  ? item.gold
                    ? 'text-[#E5B85B]'
                    : 'text-[#F3F5F8]'
                  : item.gold
                  ? 'text-[#E5B85B]/75 hover:text-[#E5B85B]'
                  : 'text-[#8E97A6] hover:text-[#F3F5F8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}

      {/* Right: Mobile Table Drawers + Invite + Balance + Profile + Mute */}
      <div className="flex items-center gap-2 shrink-0">
        {activeTable && (
          <>
            <button
              type="button"
              onClick={handleStatsClick}
              className={`w-8 h-8 lg:w-auto lg:h-8 lg:px-2.5 rounded-[10px] border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                desktopPanels?.stats
                  ? 'bg-[#1B2333] border-[#4F8CFF]/50 text-[#F3F5F8]'
                  : 'bg-[#12161E] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
              }`}
              title="Статистика"
            >
              <BarChart2 className="w-4 h-4" />
              <span className="hidden lg:inline">Статистика</span>
            </button>
            <button
              type="button"
              onClick={handleHistoryClick}
              className={`w-8 h-8 lg:w-auto lg:h-8 lg:px-2.5 rounded-[10px] border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                desktopPanels?.history
                  ? 'bg-[#1B2333] border-[#4F8CFF]/50 text-[#F3F5F8]'
                  : 'bg-[#12161E] border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8]'
              }`}
              title="История и реакции"
            >
              <History className="w-4 h-4" />
              <span className="hidden lg:inline">История</span>
            </button>
          </>
        )}

        {onInvite && (
          <button
            type="button"
            onClick={onInvite}
            className="h-8 px-2.5 rounded-[10px] bg-[#12161E] border border-white/[0.08] hover:border-white/20 text-[#F3F5F8] text-xs font-medium flex items-center gap-1.5"
            title="Пригласить друзей"
          >
            <Share2 className="w-3.5 h-3.5 text-[#E5B85B]" />
            <span className="hidden sm:inline">Пригласить</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => !activeTable && onNavigate?.('profile')}
          className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[#12161E] border border-white/[0.08] hover:border-white/15 transition-colors"
        >
          <AvatarCircle
            avatarId={player?.avatar}
            photoUrl={player?.photoUrl}
            size="sm"
            className="!w-6 !h-6"
          />
          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline font-medium text-[#F3F5F8] max-w-[96px] truncate">
              {player?.name}
            </span>
            <RollingNumber
              value={player?.balance || 0}
              className="font-semibold text-[#E5B85B] tabular-nums"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className="w-8 h-8 rounded-[10px] bg-[#12161E] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
          title={muted ? 'Включить звук' : 'Выключить звук'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
