import { useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Signal,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { ARENAS } from '../data/gameData';
import {
  ArenaId,
  ConnectionStatus,
  OnlineMatchMode,
  OnlineRoomState,
  ServerStats,
  TeamId,
} from '../types/game';

interface MultiplayerModalProps {
  status: ConnectionStatus;
  pingMs: number | null;
  stats: ServerStats;
  room: OnlineRoomState | null;
  playerId: string | null;
  defaultName: string;
  defaultArena: ArenaId;
  error: string | null;
  onClose: () => void;
  onUpdateName: (name: string) => void;
  onQuickMatch: (mode: OnlineMatchMode, arenaId: ArenaId, name: string) => void;
  onCreateRoom: (
    name: string,
    mode: OnlineMatchMode,
    arenaId: ArenaId,
    isPrivate: boolean,
    team?: TeamId,
  ) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onSwitchTeam: (team: TeamId) => void;
  onSetArena: (arenaId: ArenaId) => void;
  onSetMode: (mode: OnlineMatchMode) => void;
  onStartMatch: () => void;
}

export function MultiplayerModal({
  status,
  pingMs,
  stats,
  room,
  playerId,
  defaultName,
  defaultArena,
  error,
  onClose,
  onUpdateName,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSwitchTeam,
  onSetArena,
  onSetMode,
  onStartMatch,
}: MultiplayerModalProps) {
  const [playerName, setPlayerName] = useState(defaultName || 'مقاتل');
  const [joinCode, setJoinCode] = useState('');
  const [createMode, setCreateMode] = useState<OnlineMatchMode>('tdm');
  const [selectedArena, setSelectedArena] = useState<ArenaId>(defaultArena);
  const [preferredTeam, setPreferredTeam] = useState<TeamId>('blue');
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(room && playerId && room.hostId === playerId);
  const canStart = Boolean(room && room.players.length >= 2);
  const connected = status === 'connected';

  const copyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const commitName = () => {
    const clean = playerName.trim().slice(0, 18) || 'مقاتل';
    setPlayerName(clean);
    onUpdateName(clean);
    return clean;
  };

  const bluePlayers = room ? room.players.filter((p) => p.team === 'blue') : [];
  const redPlayers = room ? room.players.filter((p) => p.team === 'red') : [];
  const myPlayer = room && playerId ? room.players.find((p) => p.id === playerId) : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#070e1c] border border-[#00D4FF]/45 chamfer-card flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#050b16]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-[#00D4FF]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                ساحة القتال أونلاين (PvP حقيقي)
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] mt-0.5">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    status === 'connected'
                      ? 'text-emerald-400'
                      : status === 'reconnecting' || status === 'connecting'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {status === 'connected' ? (
                    <Signal className="w-3.5 h-3.5" />
                  ) : status === 'disconnected' ? (
                    <WifiOff className="w-3.5 h-3.5" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {status === 'connected'
                    ? 'متصل بالخادم'
                    : status === 'reconnecting'
                      ? 'إعادة الاتصال...'
                      : status === 'connecting'
                        ? 'جاري الاتصال...'
                        : 'غير متصل'}
                </span>
                {pingMs !== null && status === 'connected' && (
                  <span className="font-mono-num text-slate-300">{pingMs} ms</span>
                )}
                <span className="font-mono-num text-[#00D4FF]">
                  {stats.onlinePlayers} لاعب متصل
                </span>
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
          {error && (
            <div className="bg-[#2a0c16] border border-[#FF2E54]/60 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed">
              {error}
            </div>
          )}

          {!room ? (
            <>
              {/* Player Callsign */}
              <div className="bg-[#0b1528] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-end gap-2.5">
                <div className="flex-1">
                  <label htmlFor="mp-callsign" className="block text-[11px] text-slate-400 mb-1">
                    اسمك الظاهر لباقي اللاعبين
                  </label>
                  <input
                    id="mp-callsign"
                    type="text"
                    maxLength={18}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    onBlur={commitName}
                    className="w-full bg-[#060c18] border border-white/15 px-3 py-2 text-sm text-white focus:border-[#00D4FF] outline-none"
                    placeholder="أدخل اسمك القتالي"
                  />
                </div>
                <div className="text-[11px] text-slate-400 sm:text-left sm:pb-2">
                  بدون بوتات — لاعبون حقيقيون فقط
                </div>
              </div>

              {/* QUICK MATCH */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onQuickMatch('tdm', selectedArena, commitName())}
                  className="chamfer-card text-right p-4 bg-[#071a2d] hover:bg-[#0b2742] border border-[#00D4FF]/55 disabled:opacity-45 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#00D4FF]">
                      <Shield className="w-4 h-4" />
                      مباراة سريعة — فرق (TDM)
                    </span>
                    <Zap className="w-4 h-4 text-[#00D4FF]" />
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    الأزرق ضد الأحمر (أول فريق يصل إلى 15 قتلاً). انضمام تلقائي لأقرب غرفة مفتوحة.
                  </p>
                  <div className="mt-2 font-mono-num text-[11px] text-sky-300">
                    في الانتظار الآن: {stats.queueTdm}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onQuickMatch('ffa', selectedArena, commitName())}
                  className="chamfer-card text-right p-4 bg-[#240b16] hover:bg-[#33101f] border border-[#FF2E54]/55 disabled:opacity-45 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-300">
                      <Crosshair className="w-4 h-4" />
                      مباراة سريعة — الكل ضد الكل (FFA)
                    </span>
                    <Zap className="w-4 h-4 text-[#FF2E54]" />
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    كل لاعب يقاتل بمفرده ضد الجميع (أول من يصل إلى 12 قتلاً يفوز بالمباراة).
                  </p>
                  <div className="mt-2 font-mono-num text-[11px] text-rose-300">
                    في الانتظار الآن: {stats.queueFfa}
                  </div>
                </button>
              </div>

              {/* CREATE PRIVATE ROOM & JOIN BY CODE */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Create Room */}
                <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <Plus className="w-4 h-4 text-[#00D4FF]" />
                    <span>إنشاء غرفة خاصة</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setCreateMode('tdm')}
                      className={`py-2 font-bold border cursor-pointer ${
                        createMode === 'tdm'
                          ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                          : 'border-white/10 text-slate-300'
                      }`}
                    >
                      فرق (TDM)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateMode('ffa')}
                      className={`py-2 font-bold border cursor-pointer ${
                        createMode === 'ffa'
                          ? 'bg-[#FF2E54]/20 border-[#FF2E54] text-rose-200'
                          : 'border-white/10 text-slate-300'
                      }`}
                    >
                      فردي (FFA)
                    </button>
                  </div>

                  {createMode === 'tdm' && (
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setPreferredTeam('blue')}
                        className={`py-1.5 font-semibold border cursor-pointer ${
                          preferredTeam === 'blue'
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        الفريق الأزرق
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreferredTeam('red')}
                        className={`py-1.5 font-semibold border cursor-pointer ${
                          preferredTeam === 'red'
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        الفريق الأحمر
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedArena(id)}
                        className={`py-1.5 text-[11px] font-semibold border cursor-pointer ${
                          selectedArena === id
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        {ARENAS[id].nameAr}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() =>
                      onCreateRoom(
                        commitName(),
                        createMode,
                        selectedArena,
                        true,
                        createMode === 'tdm' ? preferredTeam : undefined,
                      )
                    }
                    className="chamfer-btn w-full py-2.5 bg-[#00D4FF] hover:bg-[#3ee1ff] disabled:opacity-40 text-[#050912] font-bold text-xs cursor-pointer"
                  >
                    إنشاء غرفة خاصة برمز
                  </button>
                </div>

                {/* Join Room */}
                <div className="bg-[#0b1528] border border-white/10 p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="text-sm font-bold text-white">الانضمام برمز غرفة</div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      اطلب رمز الغرفة المكوّن من 4 أحرف من صديقك وانضم معه فوراً عبر الإنترنت.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      maxLength={4}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="مثال: K7M2"
                      className="w-full bg-[#060c18] border border-white/20 px-3 py-2.5 text-center text-base font-mono-num tracking-[0.35em] uppercase text-white focus:border-[#FF2E54] outline-none"
                    />
                    <button
                      type="button"
                      disabled={!connected || joinCode.trim().length < 4}
                      onClick={() => onJoinRoom(joinCode.trim().toUpperCase(), commitName())}
                      className="chamfer-btn w-full py-2.5 bg-[#FF2E54] hover:bg-[#ff4b6f] disabled:opacity-40 text-white font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
                    >
                      انضمام إلى الغرفة
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* ACTIVE LOBBY VIEW */
            <div className="space-y-4">
              {/* Shareable code + status */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0b1528] border border-[#00D4FF]/45 px-4 py-3">
                <div>
                  <div className="text-[11px] text-slate-400">
                    {room.isPrivate ? 'غرفة خاصة' : 'غرفة عامة (مباراة سريعة)'} —{' '}
                    {room.matchMode === 'tdm' ? 'فريق ضد فريق (TDM)' : 'الكل ضد الكل (FFA)'}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="font-mono-num text-2xl font-bold tracking-[0.28em] text-[#00D4FF]">
                      {room.code}
                    </span>
                    <span className="font-mono-num text-xs text-slate-300">
                      {room.players.length}/8 لاعبين
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(room.code)}
                  className="px-3.5 py-2 border border-white/20 text-xs text-slate-100 hover:border-[#00D4FF] flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copied ? 'تم النسخ' : 'نسخ الرمز'}</span>
                </button>
              </div>

              {/* Host controls: mode & arena */}
              {isHost && room.phase === 'lobby' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['tdm', 'ffa'] as OnlineMatchMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onSetMode(m)}
                        className={`py-2 text-xs font-bold border cursor-pointer ${
                          room.matchMode === m
                            ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                            : 'bg-[#0b1528] border-white/10 text-slate-300'
                        }`}
                      >
                        {m === 'tdm' ? 'فرق (TDM)' : 'فردي (FFA)'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSetArena(id)}
                        className={`py-2 text-[11px] font-semibold border cursor-pointer ${
                          room.arenaId === id
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-[#0b1528] border-white/10 text-slate-300'
                        }`}
                      >
                        {ARENAS[id].nameAr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Team switchers in TDM lobby */}
              {room.matchMode === 'tdm' && room.phase === 'lobby' && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('blue')}
                    className={`py-2 font-bold border cursor-pointer ${
                      myPlayer?.team === 'blue'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#0b1528] border-white/10 text-slate-400'
                    }`}
                  >
                    الانتقال للأزرق ({bluePlayers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('red')}
                    className={`py-2 font-bold border cursor-pointer ${
                      myPlayer?.team === 'red'
                        ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                        : 'bg-[#0b1528] border-white/10 text-slate-400'
                    }`}
                  >
                    الانتقال للأحمر ({redPlayers.length})
                  </button>
                </div>
              )}

              {/* Rosters */}
              {room.matchMode === 'tdm' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="border border-sky-400/35 bg-[#071525] p-3 space-y-2">
                    <div className="font-bold text-sky-300">الفريق الأزرق</div>
                    {bluePlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-slate-100">
                        <span className="truncate flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                          />
                          {p.name}
                          {p.id === room.hostId && (
                            <span className="text-[10px] text-amber-300">(مضيف)</span>
                          )}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {p.id === playerId ? 'أنت' : p.connected ? 'متصل' : 'يعيد الاتصال'}
                        </span>
                      </div>
                    ))}
                    {bluePlayers.length === 0 && (
                      <div className="text-slate-500">بانتظار لاعب...</div>
                    )}
                  </div>
                  <div className="border border-rose-400/35 bg-[#200b13] p-3 space-y-2">
                    <div className="font-bold text-rose-300">الفريق الأحمر</div>
                    {redPlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-slate-100">
                        <span className="truncate flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                          />
                          {p.name}
                          {p.id === room.hostId && (
                            <span className="text-[10px] text-amber-300">(مضيف)</span>
                          )}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {p.id === playerId ? 'أنت' : p.connected ? 'متصل' : 'يعيد الاتصال'}
                        </span>
                      </div>
                    ))}
                    {redPlayers.length === 0 && (
                      <div className="text-slate-500">بانتظار لاعب...</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="border border-white/15 bg-[#0b1528] p-3 space-y-2 text-xs">
                  <div className="font-bold text-slate-200">اللاعبون المتصلون في الغرفة</div>
                  {room.players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-slate-100">
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-semibold">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300">(مضيف)</span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {p.id === playerId ? 'أنت' : p.connected ? 'متصل' : 'يعيد الاتصال'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Waiting hint when < 2 real players */}
              {!canStart && (
                <div className="bg-amber-500/10 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-100">
                  تم إيقاف البوتات نهائياً. شارك رمز الغرفة <strong className="font-mono-num">{room.code}</strong> مع صديق أو انتظر انضمام لاعب حقيقي ثانٍ لبدء القتال.
                </div>
              )}

              {/* Start / Leave */}
              <div className="flex items-center gap-2 pt-1">
                {isHost ? (
                  <button
                    type="button"
                    disabled={!canStart}
                    onClick={onStartMatch}
                    className="chamfer-btn flex-1 py-3 bg-[#FF2E54] hover:bg-[#ff496b] disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      {canStart
                        ? `بدء المباراة (${room.scoreLimit} قتل)`
                        : 'بانتظار لاعب حقيقي آخر (1/2)'}
                    </span>
                  </button>
                ) : (
                  <div className="flex-1 py-3 text-center text-xs text-slate-300 bg-[#0b1528] border border-white/10">
                    بانتظار المضيف لبدء المباراة...
                  </div>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="chamfer-btn px-4 py-3 border border-white/20 text-slate-200 hover:border-[#FF2E54] cursor-pointer"
                  title="مغادرة الغرفة"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
