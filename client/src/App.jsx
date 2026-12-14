import { useEffect, useState, useCallback, useRef } from 'react';
import { LayoutGrid, Trophy, User, Shield } from 'lucide-react';
import { getSocket, emitAsync } from './services/socket';
import {
  initTelegramApp,
  getTelegramInitData,
  getTelegramUser,
  getStartParam,
  getOrCreateGuestId,
  getSavedGuestName,
  saveGuestName,
  haptic,
} from './utils/telegram';
import { sound } from './utils/sound';
import SplashScreen from './components/intro/SplashScreen';
import HeaderBar from './components/common/HeaderBar';
import CreateTableModal from './components/common/CreateTableModal';
import InviteModal from './components/common/InviteModal';
import DemoGuestModal from './components/common/DemoGuestModal';
import LobbyScreen from './components/lobby/LobbyScreen';
import LeaderboardScreen from './components/lobby/LeaderboardScreen';
import ProfileScreen from './components/lobby/ProfileScreen';
import AdminScreen from './components/lobby/AdminScreen';
import PokerTableScreen from './components/poker/PokerTableScreen';
import BlackjackTableScreen from './components/blackjack/BlackjackTableScreen';

export default function App() {
  const [introDone, setIntroDone] = useState(() => {
    try {
      return sessionStorage.getItem('dude_poker_intro_seen') === '1';
    } catch {
      return false;
    }
  });
  const [status, setStatus] = useState('connecting');
  const [errorMsg, setErrorMsg] = useState('');
  const [player, setPlayer] = useState(null);
  const [lobby, setLobby] = useState([]);
  const [botConfig, setBotConfig] = useState({});
  const [activeTable, setActiveTable] = useState(null);
  const [navTab, setNavTab] = useState('lobby'); // lobby | leaders | profile
  const [lobbyTab, setLobbyTab] = useState('cash'); // cash | sng | blackjack
  const [mobileDrawer, setMobileDrawer] = useState(null); // null | 'stats' | 'history'
  const [desktopPanels, setDesktopPanels] = useState({ stats: false, history: false });
  const [showCreate, setShowCreate] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [muted, setMuted] = useState(sound.isMuted());
  const [toast, setToast] = useState(null);
  const [emojisBySeat, setEmojisBySeat] = useState({});

  const startParamRef = useRef(getStartParam());

  const showToast = useCallback((text, type = 'info') => {
    setToast({ text, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev));
    }, 3000);
  }, []);

  const authenticate = useCallback(
    async (guestNameOverride = null) => {
      const socket = getSocket();
      if (!socket.connected) socket.connect();

      const initData = getTelegramInitData();
      const guestId = getOrCreateGuestId();
      const guestName = guestNameOverride || getSavedGuestName();

      const res = await emitAsync('auth', { initData, guestId, guestName });
      if (!res.ok) {
        setErrorMsg(res.error || 'Не удалось подключиться');
        setStatus('error');
        return;
      }

      setPlayer(res.player);
      setLobby(res.lobby || []);
      setBotConfig(res.config || {});
      setStatus('ready');

      if (startParamRef.current) {
        const code = startParamRef.current;
        startParamRef.current = '';
        const joinRes = await emitAsync('table:join', { roomCode: code });
        if (joinRes.ok) {
          setActiveTable(joinRes.table);
        } else {
          showToast(joinRes.error || `Стол ${code} не найден`, 'error');
        }
      }
    },
    [showToast]
  );

  useEffect(() => {
    initTelegramApp();
    const tgUser = getTelegramUser();
    const savedGuest = getSavedGuestName();

    if (!tgUser && !savedGuest) {
      setStatus('need_guest_name');
    } else {
      authenticate();
    }

    const socket = getSocket();
    const onLobbyList = (list) => setLobby(list || []);
    const onTableState = (state) => setActiveTable(state);
    const onBalance = ({ balance }) => {
      setPlayer((prev) => (prev ? { ...prev, balance } : prev));
    };
    const onStats = ({ stats }) => {
      setPlayer((prev) => (prev ? { ...prev, stats } : prev));
    };
    const onEmoji = ({ seatIndex, emoji }) => {
      const id = Date.now() + Math.random();
      setEmojisBySeat((prev) => ({ ...prev, [seatIndex]: { emoji, id } }));
      setTimeout(() => {
        setEmojisBySeat((prev) => {
          if (prev[seatIndex]?.id !== id) return prev;
          const next = { ...prev };
          delete next[seatIndex];
          return next;
        });
      }, 2200);
    };

    socket.on('lobby:list', onLobbyList);
    socket.on('table:state', onTableState);
    socket.on('player:balance', onBalance);
    socket.on('player:stats', onStats);
    socket.on('table:emoji', onEmoji);

    return () => {
      socket.off('lobby:list', onLobbyList);
      socket.off('table:state', onTableState);
      socket.off('player:balance', onBalance);
      socket.off('player:stats', onStats);
      socket.off('table:emoji', onEmoji);
    };
  }, [authenticate]);

  const handleGuestConfirm = (name) => {
    saveGuestName(name);
    setStatus('connecting');
    authenticate(name);
  };

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const handleNavigate = (nextNav, nextLobbyTab = null) => {
    setNavTab(nextNav);
    if (nextLobbyTab) setLobbyTab(nextLobbyTab);
  };

  const handleJoinTable = async (tableId) => {
    const res = await emitAsync('table:join', { tableId });
    if (res.ok) {
      setActiveTable(res.table);
      setEmojisBySeat({});
      setMobileDrawer(null);
    } else {
      showToast(res.error, 'error');
    }
  };

  const handleJoinByCode = async (roomCode) => {
    const res = await emitAsync('table:join', { roomCode });
    if (res.ok) {
      setActiveTable(res.table);
      setEmojisBySeat({});
      setMobileDrawer(null);
    } else {
      showToast(res.error || 'Стол не найден', 'error');
    }
  };

  const handleCreateTable = async (params) => {
    const res = await emitAsync('table:create', params);
    if (res.ok) {
      setShowCreate(false);
      setActiveTable(res.table);
      setEmojisBySeat({});
      setMobileDrawer(null);
      if (res.table.isPrivate) setShowInvite(true);
    } else {
      showToast(res.error, 'error');
    }
  };

  const handleLeaveTable = async () => {
    if (!activeTable) return;
    await emitAsync('table:leave', { tableId: activeTable.id });
    setActiveTable(null);
    setEmojisBySeat({});
    setMobileDrawer(null);
    setDesktopPanels({ stats: false, history: false });
    const prof = await emitAsync('profile:get');
    if (prof.ok) setPlayer(prof.player);
  };

  const handleClaimDaily = async () => {
    const res = await emitAsync('economy:daily_bonus');
    if (res.ok) {
      setPlayer(res.player);
      sound.playWin();
      haptic.success();
      showToast(`Получен ежедневный бонус +${res.amount} кр.`, 'success');
    } else {
      showToast(res.error || 'Бонус пока недоступен', 'error');
    }
  };

  const handleClaimRefill = async () => {
    const res = await emitAsync('economy:refill');
    if (res.ok) {
      setPlayer(res.player);
      sound.playChip();
      haptic.success();
      showToast('Баланс пополнен до 1 000 кредитов', 'success');
    } else {
      showToast(res.error || 'Рефилл недоступен', 'error');
    }
  };

  const handleSelectAvatar = async (avatar) => {
    const res = await emitAsync('profile:set_avatar', { avatar });
    if (res.ok) {
      setPlayer(res.player);
      haptic.light();
      showToast('Иконка профиля обновлена', 'success');
    } else {
      showToast(res.error || 'Ошибка смены иконки', 'error');
    }
  };

  const handleAdminAdjustCredits = async ({ playerId, amount, mode }) => {
    const res = await emitAsync('admin:adjust_credits', { playerId, amount, mode });
    if (res.ok && res.player) {
      if (res.player.id === player?.id) {
        setPlayer((prev) => (prev ? { ...prev, balance: res.player.balance } : prev));
      }
      haptic.success();
      showToast(`Баланс ${res.player.name}: ${res.player.balance.toLocaleString('ru-RU')} кр.`, 'success');
    } else {
      showToast(res.error || 'Ошибка изменения баланса', 'error');
    }
    return res;
  };

  const callTableAction = async (event, payload) => {
    const res = await emitAsync(event, { tableId: activeTable.id, ...payload });
    if (!res.ok && res.error) showToast(res.error, 'error');
    return res;
  };

  if (!introDone) {
    return <SplashScreen onComplete={() => setIntroDone(true)} />;
  }

  if (status === 'need_guest_name') {
    return <DemoGuestModal onConfirm={handleGuestConfirm} />;
  }

  if (status === 'connecting') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0E13] text-[#8E97A6] gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-[#E5B85B] animate-spin" />
        <div className="text-xs font-medium tracking-wider uppercase">Подключение...</div>
      </div>
    );
  }

  if (status === 'error' || !player) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0E13] text-center p-6 gap-4">
        <div className="text-base font-semibold text-[#E55A5A]">Ошибка подключения</div>
        <div className="text-xs text-[#8E97A6] max-w-xs">{errorMsg}</div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-10 px-5 rounded-[12px] bg-white text-[#0B0E13] font-semibold text-xs"
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E13] text-[#F3F5F8]">
      <HeaderBar
        player={player}
        activeTable={activeTable}
        navTab={navTab}
        lobbyTab={lobbyTab}
        onNavigate={handleNavigate}
        muted={muted}
        onToggleMute={handleToggleMute}
        onBack={activeTable ? handleLeaveTable : null}
        onInvite={activeTable?.roomCode ? () => setShowInvite(true) : null}
        desktopPanels={desktopPanels}
        onToggleStats={() => {
          if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setDesktopPanels((p) => ({ ...p, stats: !p.stats }));
          } else {
            setMobileDrawer('stats');
          }
        }}
        onToggleHistory={() => {
          if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setDesktopPanels((p) => ({ ...p, history: !p.history }));
          } else {
            setMobileDrawer('history');
          }
        }}
      />

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#12161E] border border-white/[0.1] shadow-2xl text-xs font-medium max-w-[90vw] text-center">
          <span className={toast.type === 'error' ? 'text-[#E55A5A]' : 'text-[#F3F5F8]'}>
            {toast.text}
          </span>
        </div>
      )}

      {activeTable ? (
        activeTable.game === 'poker' ? (
          <PokerTableScreen
            table={activeTable}
            player={player}
            emojisBySeat={emojisBySeat}
            mobileDrawer={mobileDrawer}
            onCloseMobileDrawer={() => setMobileDrawer(null)}
            showLeftPanel={desktopPanels.stats}
            showRightPanel={desktopPanels.history}
            onCloseLeftPanel={() => setDesktopPanels((p) => ({ ...p, stats: false }))}
            onCloseRightPanel={() => setDesktopPanels((p) => ({ ...p, history: false }))}
            onOpenInvite={() => setShowInvite(true)}
            onAction={(action, amount) => callTableAction('poker:action', { action, amount })}
            onSit={(seatIndex, buyIn) => callTableAction('poker:sit', { seatIndex, buyIn })}
            onStand={() => callTableAction('poker:stand', {})}
            onRebuy={(amount) => callTableAction('poker:rebuy', { amount })}
            onToggleSitOut={() => callTableAction('poker:sit_out_toggle', {})}
            onAddBot={() => callTableAction('table:add_bot', {})}
            onRemoveBot={(seatIndex) => callTableAction('table:remove_bot', { seatIndex })}
            onKick={(seatIndex) => callTableAction('table:kick', { seatIndex })}
            onStartSng={() => callTableAction('poker:start_sng', {})}
            onSendEmoji={(emoji) => callTableAction('table:emoji', { emoji })}
          />
        ) : (
          <BlackjackTableScreen
            table={activeTable}
            player={player}
            emojisBySeat={emojisBySeat}
            mobileDrawer={mobileDrawer}
            onCloseMobileDrawer={() => setMobileDrawer(null)}
            showLeftPanel={desktopPanels.stats}
            showRightPanel={desktopPanels.history}
            onCloseLeftPanel={() => setDesktopPanels((p) => ({ ...p, stats: false }))}
            onCloseRightPanel={() => setDesktopPanels((p) => ({ ...p, history: false }))}
            onOpenInvite={() => setShowInvite(true)}
            onSit={(seatIndex) => callTableAction('bj:sit', { seatIndex })}
            onStand={() => callTableAction('bj:stand', {})}
            onBet={(amount) => callTableAction('bj:bet', { amount })}
            onClearBet={() => callTableAction('bj:clear_bet', {})}
            onReady={() => callTableAction('bj:ready', {})}
            onAction={(action) => callTableAction('bj:action', { action })}
            onSendEmoji={(emoji) => callTableAction('table:emoji', { emoji })}
          />
        )
      ) : (
        <>
          {navTab === 'lobby' && (
            <LobbyScreen
              player={player}
              lobby={lobby}
              activeTab={lobbyTab}
              onChangeTab={setLobbyTab}
              onJoinTable={handleJoinTable}
              onJoinByCode={handleJoinByCode}
              onOpenCreate={() => setShowCreate(true)}
              onClaimDaily={handleClaimDaily}
              onClaimRefill={handleClaimRefill}
            />
          )}
          {navTab === 'leaders' && (
            <LeaderboardScreen
              playerId={player.id}
              fetchLeaderboard={() => emitAsync('leaderboard:get')}
            />
          )}
          {navTab === 'profile' && (
            <ProfileScreen
              player={player}
              onClaimDaily={handleClaimDaily}
              onClaimRefill={handleClaimRefill}
              onSelectAvatar={handleSelectAvatar}
            />
          )}
          {navTab === 'admin' && player.isAdmin && (
            <AdminScreen
              currentPlayerId={player.id}
              fetchPlayers={(search) => emitAsync('admin:players', { search })}
              onAdjustCredits={handleAdminAdjustCredits}
            />
          )}

          {/* Mobile-only Bottom Navigation */}
          <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0B0E13]/95 backdrop-blur-md border-t border-white/[0.08]">
            <div className={`max-w-md mx-auto grid ${player.isAdmin ? 'grid-cols-4' : 'grid-cols-3'} py-1.5`}>
              {[
                { id: 'lobby', label: 'Столы', Icon: LayoutGrid },
                { id: 'leaders', label: 'Лидеры', Icon: Trophy },
                { id: 'profile', label: 'Профиль', Icon: User },
                ...(player.isAdmin ? [{ id: 'admin', label: 'Админ', Icon: Shield }] : []),
              ].map(({ id, label, Icon }) => {
                const active = navTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setNavTab(id)}
                    className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
                      active ? 'text-[#F3F5F8]' : 'text-[#586170] hover:text-[#8E97A6]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#E5B85B]' : ''}`} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}

      {showCreate && (
        <CreateTableModal onClose={() => setShowCreate(false)} onCreate={handleCreateTable} />
      )}

      {showInvite && activeTable?.roomCode && (
        <InviteModal
          roomCode={activeTable.roomCode}
          tableName={activeTable.name}
          botConfig={botConfig}
          onClose={() => setShowInvite(false)}
        />
      )}
    </div>
  );
}
