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
  Signal,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ARENAS } from '../data/gameData';
import { MAX_ROOM_PLAYERS } from '../net/firebaseTeamClient';
import { ArenaId, ConnectionStatus, OnlineRoomState, TeamId } from '../types/game';

interface MultiplayerModalProps {
  status: ConnectionStatus;
  room: OnlineRoomState | null;
  playerId: string | null;
  defaultArena: ArenaId;
  defaultTeam: TeamId;
  initialFocus?: 'create' | 'join';
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onSelectTeam: (team: TeamId) => void;
  onCreateRoom: (arenaId: ArenaId, team: TeamId) => void;
  onJoinRoom: (code: string, team: TeamId) => void;
  onLeaveRoom: () => void;
  onSwitchTeam: (team: TeamId) => void;
  onSetArena: (arenaId: ArenaId) => void;
  onStartMatch: () => void;
}

export function MultiplayerModal({
  status,
  room,
  playerId,
  defaultArena,
  defaultTeam,
  initialFocus = 'create',
  loading,
  error,
  onClose,
  onSelectTeam,
  onCreateRoom,
  onJoinRoom,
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

  const handlePickTeam = (next: TeamId) => {
    setTeam(next);
    onSelectTeam(next);
  };

  const copyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-3 sm:p-4">
      <div className="w-full max-w-xl bg-[#070e1c] border border-[#00D4FF]/45 chamfer-card flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#050b16]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-[#00D4FF]" />
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                غرف اللعب الجماعي (فريق ضد فريق)
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                {status === 'connected' ? (
                  <>
                    <Signal className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300 font-semibold">متصل بـ Firebase</span>
                  </>
                ) : status === 'connecting' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />
                    <span className="text-amber-200 font-semibold">جاري الاتصال...</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-400" />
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
            className="p-2 text-slate-300 hover:text-white border border-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Error Banner */}
          {error && (
            <div className="bg-[#2a0c16] border border-[#FF2E54]/70 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF2E54] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!room ? (
            <div className="space-y-4">
              {/* Team Selection */}
              <div className="bg-[#0b1528] border border-white/10 p-3.5 space-y-2">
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

              {/* Join Room by Code (shown first if initialFocus === 'join') */}
              <div
                className={`bg-[#0b1528] border p-4 space-y-3 ${
                  initialFocus === 'join' ? 'border-[#FF2E54]/60' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <KeyRound className="w-4 h-4 text-[#FF2E54]" />
                  <span>الانضمام إلى غرفة باستخدام رمز</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    autoFocus={initialFocus === 'join'}
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="K7M2"
                    className="flex-1 min-w-0 w-full bg-[#060c18] border border-white/20 px-3 py-2.5 text-center text-lg font-mono-num tracking-[0.35em] uppercase text-white focus:border-[#FF2E54] outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading || joinCode.length !== 4}
                    onClick={() => onJoinRoom(joinCode, team)}
                    className="chamfer-btn px-5 bg-[#FF2E54] hover:bg-[#ff4b6f] disabled:opacity-40 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>انضمام</span>
                  </button>
                </div>
              </div>

              {/* Create Room */}
              <div
                className={`bg-[#0b1528] border p-4 space-y-3 ${
                  initialFocus === 'create' ? 'border-[#00D4FF]/60' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Plus className="w-4 h-4 text-[#00D4FF]" />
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
            <div className="space-y-4">
              {/* Shareable Code Card */}
              <div className="flex items-center justify-between gap-3 bg-[#0b1528] border border-[#00D4FF]/50 px-4 py-3">
                <div>
                  <div className="text-[11px] text-slate-400">رمز الغرفة للمشاركة مع أصدقائك</div>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="font-mono-num text-2xl sm:text-3xl font-bold tracking-[0.28em] text-[#00D4FF]">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="border border-sky-400/35 bg-[#071525] p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-sky-300">
                    <span>الفريق الأزرق</span>
                    <span className="font-mono-num">{bluePlayers.length}/4</span>
                  </div>
                  {bluePlayers.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-slate-100">
                      <span className="truncate flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300">(مضيف)</span>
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
                    <div key={p.id} className="flex items-center justify-between text-slate-100">
                      <span className="truncate flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300">(مضيف)</span>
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
                <div className="bg-amber-500/10 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-100">
                  شارك رمز الغرفة <strong className="font-mono-num">{room.code}</strong> مع صديقك — تبدأ المباراة عند انضمام لاعب حقيقي ثانٍ على الأقل.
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
                    <Play className="w-4 h-4" />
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
                  className="chamfer-btn px-4 py-3 border border-white/20 text-slate-200 hover:border-[#FF2E54] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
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
