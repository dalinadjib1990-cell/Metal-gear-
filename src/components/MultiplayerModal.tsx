import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Play,
  Plus,
  Shield,
  Signal,
  Swords,
  User as UserIcon,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ARENAS } from '../data/gameData';
import {
  ArenaId,
  ConnectionStatus,
  OnlineDirectoryPlayer,
  OnlineRoomState,
  TeamId,
} from '../types/game';

const MAX_ROOM_PLAYERS = 8;

interface MultiplayerModalProps {
  status: ConnectionStatus;
  pingMs: number | null;
  room: OnlineRoomState | null;
  playerId: string | null;
  onlinePlayers: OnlineDirectoryPlayer[];
  defaultArena: ArenaId;
  defaultTeam: TeamId;
  initialFocus?: 'create' | 'join';
  loading: boolean;
  error: string | null;
  notice?: string | null;
  onClose: () => void;
  onSelectTeam: (team: TeamId) => void;
  onCreateRoom: (arenaId: ArenaId, team: TeamId) => void;
  onJoinRoom: (code: string, team: TeamId) => void;
  onInvitePlayer: (
    targetId: string,
    relation: 'friend' | 'enemy',
    arenaId: ArenaId,
    team: TeamId,
  ) => void;
  onLeaveRoom: () => void;
  onSwitchTeam: (team: TeamId) => void;
  onSetArena: (arenaId: ArenaId) => void;
  onStartMatch: () => void;
}

export function MultiplayerModal({
  status,
  pingMs,
  room,
  playerId,
  onlinePlayers,
  defaultArena,
  defaultTeam,
  initialFocus = 'create',
  loading,
  error,
  notice,
  onClose,
  onSelectTeam,
  onCreateRoom,
  onJoinRoom,
  onInvitePlayer,
  onLeaveRoom,
  onSwitchTeam,
  onSetArena,
  onStartMatch,
}: MultiplayerModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [selectedArena, setSelectedArena] = useState<ArenaId>(defaultArena);
  const [team, setTeam] = useState<TeamId>(defaultTeam);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTeam(defaultTeam);
  }, [defaultTeam]);

  const isHost = Boolean(room && playerId && room.hostId === playerId);
  const canStart = Boolean(room && room.players.length >= 2);
  const bluePlayers = room ? room.players.filter((p) => p.team === 'blue') : [];
  const redPlayers = room ? room.players.filter((p) => p.team === 'red') : [];
  const myPlayer = room && playerId ? room.players.find((p) => p.id === playerId) : null;

  // Exclude self and players already in my current room from the quick-invite list
  const myRoomMemberIds = new Set(room ? room.players.map((p) => p.id) : []);
  const otherOnlinePlayers = onlinePlayers.filter(
    (p) => p.id !== playerId && !myRoomMemberIds.has(p.id),
  );

  const handlePickTeam = (next: TeamId) => {
    setTeam(next);
    onSelectTeam(next);
  };

  const copyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeArena = room?.arenaId ?? selectedArena;
  const activeTeam = myPlayer?.team ?? team;

  const renderOnlineDirectory = () => (
    <div className="bg-[#0b1528] border border-emerald-400/35 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-bold text-white min-w-0">
          <Users className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">اللاعبون المتصلون الآن</span>
        </div>
        <span className="font-mono-num text-[11px] font-bold text-emerald-300 shrink-0">
          {otherOnlinePlayers.length} متاح
        </span>
      </div>

      {otherOnlinePlayers.length === 0 ? (
        <div className="bg-[#060c18] border border-white/10 px-3 py-3 text-[11px] text-slate-400 text-center leading-relaxed">
          لا يوجد لاعب آخر متصل في هذه اللحظة. بمجرد تسجيل دخول صديقك بحساب Google من هاتف آخر، سيظهر اسمه وصورته هنا تلقائياً.
        </div>
      ) : (
        <div className="space-y-2 max-h-52 overflow-y-auto">
          {otherOnlinePlayers.map((p) => {
            const inRoom = Boolean(p.roomCode);
            return (
              <div
                key={p.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#060c18] border border-white/10 px-2.5 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {p.photoURL ? (
                    <img
                      src={p.photoURL}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full border border-emerald-400/60 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full border border-[#00D4FF]/50 bg-[#0b1b33] flex items-center justify-center shrink-0">
                      <UserIcon className="w-4 h-4 text-[#00D4FF]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{p.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono-num">
                      <span className="text-[#00D4FF]">LV {p.level}</span>
                      <span>·</span>
                      <span className={inRoom ? 'text-amber-300' : 'text-emerald-300'}>
                        {inRoom ? `في غرفة #${p.roomCode}` : 'في القائمة الرئيسية'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onInvitePlayer(p.id, 'friend', activeArena, activeTeam)}
                    className="chamfer-btn px-2.5 py-1.5 bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/70 text-sky-100 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>{inRoom ? 'انضم كصديق' : 'صديق'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onInvitePlayer(p.id, 'enemy', activeArena, activeTeam)}
                    className="chamfer-btn px-2.5 py-1.5 bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/70 text-rose-100 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Swords className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                    <span>{inRoom ? 'انضم كخصم' : 'خصم'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-2.5 sm:p-4">
      <div className="w-full max-w-xl bg-[#070e1c] border border-[#00D4FF]/45 chamfer-card flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-3 border-b border-white/10 bg-[#050b16] gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-[#00D4FF] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate">
                غرف اللعب الجماعي (فريق ضد فريق)
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] mt-0.5 flex-wrap">
                {status === 'connected' ? (
                  <>
                    <Signal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-emerald-300 font-semibold">متصل بالخادم</span>
                    <span className="text-white/25">·</span>
                    <span className="text-slate-300 font-mono-num">
                      {onlinePlayers.length} متصل
                    </span>
                    {pingMs !== null && (
                      <>
                        <span className="text-white/25">·</span>
                        <span className="text-cyan-300 font-mono-num">{pingMs}ms</span>
                      </>
                    )}
                  </>
                ) : status === 'connecting' || status === 'reconnecting' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
                    <span className="text-amber-200 font-semibold">جاري الاتصال بالخادم...</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="text-rose-300 font-semibold">غير متصل حالياً</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 text-slate-300 hover:text-white border border-white/15 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3.5">
          {/* Error Banner */}
          {error && (
            <div className="bg-[#2a0c16] border border-[#FF2E54]/70 px-3 py-2.5 text-xs text-rose-100 leading-relaxed flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF2E54] shrink-0 mt-0.5" />
              <span className="break-words min-w-0">{error}</span>
            </div>
          )}

          {/* Success / Invite Notice */}
          {notice && (
            <div className="bg-emerald-500/15 border border-emerald-400/60 px-3 py-2 text-xs text-emerald-100 leading-relaxed flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="break-words min-w-0">{notice}</span>
            </div>
          )}

          {!room ? (
            <div className="space-y-3.5">
              {/* Live Online Players Directory */}
              {renderOnlineDirectory()}

              {/* Team Selection */}
              <div className="bg-[#0b1528] border border-white/10 p-3 space-y-2">
                <div className="text-xs text-slate-300 font-semibold">اختر فريقك قبل الدخول</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handlePickTeam('blue')}
                    className={`py-2.5 text-xs sm:text-sm font-bold border cursor-pointer transition-colors ${
                      team === 'blue'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#060c18] border-white/10 text-slate-400'
                    }`}
                  >
                    الفريق الأزرق
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickTeam('red')}
                    className={`py-2.5 text-xs sm:text-sm font-bold border cursor-pointer transition-colors ${
                      team === 'red'
                        ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                        : 'bg-[#060c18] border-white/10 text-slate-400'
                    }`}
                  >
                    الفريق الأحمر
                  </button>
                </div>
              </div>

              {/* Join Room by Code (responsive stack on narrow portrait phones!) */}
              <div
                className={`bg-[#0b1528] border p-3.5 space-y-2.5 ${
                  initialFocus === 'join' ? 'border-[#FF2E54]/60' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <KeyRound className="w-4 h-4 text-[#FF2E54] shrink-0" />
                  <span>الانضمام إلى غرفة باستخدام رمز</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    autoFocus={initialFocus === 'join'}
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="K7M2"
                    className="w-full min-w-0 sm:flex-1 bg-[#060c18] border border-white/20 px-3 py-2.5 text-center text-lg font-mono-num tracking-[0.3em] uppercase text-white focus:border-[#FF2E54] outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading || joinCode.length !== 4}
                    onClick={() => onJoinRoom(joinCode, team)}
                    className="chamfer-btn w-full sm:w-auto py-2.5 px-5 bg-[#FF2E54] hover:bg-[#ff4b6f] disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>انضمام</span>
                  </button>
                </div>
              </div>

              {/* Create Room */}
              <div
                className={`bg-[#0b1528] border p-3.5 space-y-2.5 ${
                  initialFocus === 'create' ? 'border-[#00D4FF]/60' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Plus className="w-4 h-4 text-[#00D4FF] shrink-0" />
                  <span>إنشاء غرفة جديدة</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedArena(id)}
                      className={`py-2 text-xs font-semibold border cursor-pointer ${
                        selectedArena === id
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-[#060c18] border-white/10 text-slate-400'
                      }`}
                    >
                      {ARENAS[id].nameAr}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onCreateRoom(selectedArena, team)}
                  className="chamfer-btn w-full py-3 bg-[#00D4FF] hover:bg-[#3ee1ff] disabled:opacity-45 text-[#050912] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري إنشاء الغرفة...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>إنشاء غرفة ومشاركة الرمز</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* ACTIVE ROOM LOBBY */
            <div className="space-y-3.5">
              {/* Shareable Code Card */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0b1528] border border-[#00D4FF]/50 px-3.5 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">رمز الغرفة للمشاركة مع أصدقائك</div>
                  <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                    <span className="font-mono-num text-2xl sm:text-3xl font-bold tracking-[0.25em] text-[#00D4FF]">
                      {room.code}
                    </span>
                    <span className="font-mono-num text-xs text-slate-300">
                      {room.players.length}/{MAX_ROOM_PLAYERS} لاعبين
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(room.code)}
                  className="px-3.5 py-2 border border-white/20 text-xs text-slate-100 hover:border-[#00D4FF] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>

              {/* Invite other online players directly into this room as Friend/Enemy */}
              {otherOnlinePlayers.length > 0 && renderOnlineDirectory()}

              {/* Host Arena Selector */}
              {isHost && room.phase === 'lobby' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetArena(id)}
                      className={`py-2 text-xs font-semibold border cursor-pointer ${
                        room.arenaId === id
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-[#0b1528] border-white/10 text-slate-300'
                      }`}
                    >
                      {ARENAS[id].nameAr}
                    </button>
                  ))}
                </div>
              )}

              {/* Team Switch Buttons */}
              {room.phase === 'lobby' && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onSwitchTeam('blue')}
                    className={`py-2.5 font-bold border cursor-pointer ${
                      myPlayer?.team === 'blue'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#0b1528] border-white/10 text-slate-400'
                    }`}
                  >
                    الفريق الأزرق ({bluePlayers.length}/4)
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onSwitchTeam('red')}
                    className={`py-2.5 font-bold border cursor-pointer ${
                      myPlayer?.team === 'red'
                        ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                        : 'bg-[#0b1528] border-white/10 text-slate-400'
                    }`}
                  >
                    الفريق الأحمر ({redPlayers.length}/4)
                  </button>
                </div>
              )}

              {/* Live Connected Rosters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="border border-sky-400/35 bg-[#071525] p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-sky-300">
                    <span>الفريق الأزرق</span>
                    <span className="font-mono-num">{bluePlayers.length}/4</span>
                  </div>
                  {bluePlayers.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-slate-100 gap-2">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300 shrink-0">(مضيف)</span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {p.id === playerId ? 'أنت' : 'متصل'}
                      </span>
                    </div>
                  ))}
                  {bluePlayers.length === 0 && (
                    <div className="text-slate-500">لا يوجد لاعبون بعد</div>
                  )}
                </div>

                <div className="border border-rose-400/35 bg-[#200b13] p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-rose-300">
                    <span>الفريق الأحمر</span>
                    <span className="font-mono-num">{redPlayers.length}/4</span>
                  </div>
                  {redPlayers.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-slate-100 gap-2">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300 shrink-0">(مضيف)</span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {p.id === playerId ? 'أنت' : 'متصل'}
                      </span>
                    </div>
                  ))}
                  {redPlayers.length === 0 && (
                    <div className="text-slate-500">لا يوجد لاعبون بعد</div>
                  )}
                </div>
              </div>

              {!canStart && (
                <div className="bg-amber-500/10 border border-amber-400/40 px-3 py-2.5 text-xs text-amber-100 leading-relaxed">
                  شارك رمز الغرفة <strong className="font-mono-num">{room.code}</strong> أو اضغط «صديق» / «خصم» بجانب اسم اللاعب المتصل — تبدأ المباراة عند وجود لاعبين اثنين على الأقل.
                </div>
              )}

              {/* Start / Leave */}
              <div className="flex items-center gap-2 pt-1">
                {isHost ? (
                  <button
                    type="button"
                    disabled={!canStart || loading}
                    onClick={onStartMatch}
                    className="chamfer-btn flex-1 py-3 bg-[#FF2E54] hover:bg-[#ff496b] disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Play className="w-4 h-4 shrink-0" />
                    <span>
                      {canStart
                        ? `بدء المباراة (${room.scoreLimit} نقطة)`
                        : 'بانتظار لاعب ثانٍ (1/2)'}
                    </span>
                  </button>
                ) : (
                  <div className="flex-1 py-3 text-center text-xs text-slate-300 bg-[#0b1528] border border-white/10">
                    بانتظار منشئ الغرفة لبدء المباراة...
                  </div>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="chamfer-btn px-3.5 py-3 border border-white/20 text-slate-200 hover:border-[#FF2E54] flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  title="مغادرة الغرفة"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">مغادرة</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
