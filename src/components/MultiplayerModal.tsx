import { useState } from 'react';
import { Check, Copy, LogOut, Play, Shield, Users, X } from 'lucide-react';
import { ARENAS } from '../data/gameData';
import { MpRoomState } from '../net/multiplayerClient';
import { ArenaId, TeamId, TeamRoomState } from '../types/game';

interface MultiplayerModalProps {
  status: 'connecting' | 'connected' | 'disconnected';
  room: MpRoomState | null;
  playerId: string | null;
  error: string | null;
  // Firebase Team vs Team (Blue vs Red)
  teamRoom: TeamRoomState | null;
  teamPlayerId: string | null;
  teamError: string | null;
  teamBusy: boolean;
  defaultArena: ArenaId;
  onClose: () => void;
  onCreateRoom: (name: string, arenaId: ArenaId) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onSetArena: (arenaId: ArenaId) => void;
  onStartMatch: () => void;
  onCreateTeamRoom: (name: string, arenaId: ArenaId, team: TeamId) => void;
  onJoinTeamRoom: (code: string, name: string) => void;
  onLeaveTeamRoom: () => void;
  onSwitchTeam: (team: TeamId) => void;
  onSetTeamArena: (arenaId: ArenaId) => void;
  onStartTeamMatch: () => void;
}

export function MultiplayerModal({
  status,
  room,
  playerId,
  error,
  teamRoom,
  teamPlayerId,
  teamError,
  teamBusy,
  defaultArena,
  onClose,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSetArena,
  onStartMatch,
  onCreateTeamRoom,
  onJoinTeamRoom,
  onLeaveTeamRoom,
  onSwitchTeam,
  onSetTeamArena,
  onStartTeamMatch,
}: MultiplayerModalProps) {
  const [tab, setTab] = useState<'team' | 'coop'>('team');
  const [playerName, setPlayerName] = useState('قناص');
  const [joinCode, setJoinCode] = useState('');
  const [selectedArena, setSelectedArena] = useState<ArenaId>(defaultArena);
  const [preferredTeam, setPreferredTeam] = useState<TeamId>('blue');
  const [copied, setCopied] = useState(false);

  const isCoopHost = Boolean(room && playerId && room.hostId === playerId);
  const isTeamHost = Boolean(teamRoom && teamPlayerId && teamRoom.hostId === teamPlayerId);

  const copyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const teamPlayers = teamRoom ? Object.values(teamRoom.players || {}) : [];
  const bluePlayers = teamPlayers.filter((p) => p.team === 'blue');
  const redPlayers = teamPlayers.filter((p) => p.team === 'red');
  const myTeamPlayer = teamRoom && teamPlayerId ? teamRoom.players[teamPlayerId] : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4">
      <div className="w-full max-w-xl bg-[#070e1c] border border-[#00D4FF]/40 chamfer-card flex flex-col overflow-hidden max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#00D4FF]" />
            <div>
              <h2 className="text-lg font-bold text-white">اللعب الجماعي المباشر</h2>
              <p className="text-[11px] text-slate-400">
                {tab === 'team'
                  ? 'فريق ضد فريق عبر Firebase Cloud Firestore'
                  : status === 'connected'
                    ? 'متصل بالخادم الفعلي (WebSocket)'
                    : status === 'connecting'
                      ? 'جاري الاتصال بالخادم...'
                      : 'غير متصل بالخادم'}
              </p>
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

        {/* Mode Tabs: Firebase Team vs Team OR WebSocket Co-op */}
        <div className="grid grid-cols-2 border-b border-white/10 bg-[#050912]">
          <button
            type="button"
            onClick={() => setTab('team')}
            className={`py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border-b-2 cursor-pointer transition-colors ${
              tab === 'team'
                ? 'border-[#00b4ff] text-[#00b4ff] bg-[#0b1528]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>فريق ضد فريق (Firebase)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('coop')}
            className={`py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border-b-2 cursor-pointer transition-colors ${
              tab === 'coop'
                ? 'border-[#FF2E54] text-rose-300 bg-[#0b1528]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>تعاوني ضد الروبوتات</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'team' ? (
            <>
              {teamError && (
                <div className="bg-[#2a0c16] border border-[#FF2E54]/60 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed">
                  {teamError}
                </div>
              )}

              {!teamRoom ? (
                <>
                  <div>
                    <label htmlFor="mp-name-team" className="block text-xs text-slate-300 mb-1.5">
                      اسمك في الفريق
                    </label>
                    <input
                      id="mp-name-team"
                      type="text"
                      maxLength={18}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="w-full bg-[#0b1528] border border-white/15 px-3 py-2 text-sm text-white focus:border-[#00b4ff] outline-none"
                      placeholder="أدخل اسمك"
                    />
                  </div>

                  {/* Create Team Room */}
                  <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                    <div className="text-sm font-bold text-white">إنشاء غرفة فرق جديدة</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPreferredTeam('blue')}
                        className={`py-2 text-xs font-bold border cursor-pointer ${
                          preferredTeam === 'blue'
                            ? 'bg-[#00b4ff]/20 border-[#00b4ff] text-sky-200'
                            : 'border-white/10 text-slate-300'
                        }`}
                      >
                        الفريق الأزرق
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreferredTeam('red')}
                        className={`py-2 text-xs font-bold border cursor-pointer ${
                          preferredTeam === 'red'
                            ? 'bg-[#ff2e54]/20 border-[#ff2e54] text-rose-200'
                            : 'border-white/10 text-slate-300'
                        }`}
                      >
                        الفريق الأحمر
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedArena(id)}
                          className={`py-1.5 text-xs font-semibold border cursor-pointer ${
                            selectedArena === id
                              ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                              : 'border-white/10 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {ARENAS[id].nameEn}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={teamBusy}
                      onClick={() =>
                        onCreateTeamRoom(playerName.trim() || 'لاعب', selectedArena, preferredTeam)
                      }
                      className="chamfer-btn w-full py-2.5 bg-[#00b4ff] hover:bg-[#3cc7ff] disabled:opacity-50 text-[#050912] font-bold text-sm cursor-pointer"
                    >
                      {teamBusy ? 'جاري الإنشاء...' : 'إنشاء غرفة فرق (Firebase)'}
                    </button>
                  </div>

                  {/* Join Team Room */}
                  <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                    <div className="text-sm font-bold text-white">الانضمام لغرفة فرق بالرمز</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="مثال: B7X2"
                        className="flex-1 bg-[#060c18] border border-white/15 px-3 py-2 text-sm font-mono-num tracking-widest uppercase text-white focus:border-[#FF2E54] outline-none"
                      />
                      <button
                        type="button"
                        disabled={joinCode.trim().length < 4 || teamBusy}
                        onClick={() => onJoinTeamRoom(joinCode, playerName.trim() || 'لاعب')}
                        className="chamfer-btn px-5 py-2 bg-[#FF2E54] hover:bg-[#ff4b6f] disabled:opacity-40 text-white font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
                      >
                        انضمام
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {/* Room Code */}
                  <div className="flex items-center justify-between bg-[#0b1528] border border-[#00b4ff]/45 px-4 py-3">
                    <div>
                      <div className="text-[11px] text-slate-400">رمز غرفة الفرق (Firebase)</div>
                      <div className="font-mono-num text-2xl font-bold tracking-[0.25em] text-[#00b4ff]">
                        {teamRoom.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCode(teamRoom.code)}
                      className="px-3 py-2 border border-white/20 text-xs text-slate-200 hover:border-[#00b4ff] flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>

                  {/* Team Switch Buttons */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onSwitchTeam('blue')}
                      className={`flex-1 py-2 font-bold border cursor-pointer ${
                        myTeamPlayer?.team === 'blue'
                          ? 'bg-[#00b4ff]/25 border-[#00b4ff] text-sky-100'
                          : 'bg-[#0b1528] border-white/10 text-slate-400'
                      }`}
                    >
                      انضمام للأزرق ({bluePlayers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchTeam('red')}
                      className={`flex-1 py-2 font-bold border cursor-pointer ${
                        myTeamPlayer?.team === 'red'
                          ? 'bg-[#ff2e54]/25 border-[#ff2e54] text-rose-100'
                          : 'bg-[#0b1528] border-white/10 text-slate-400'
                      }`}
                    >
                      انضمام للأحمر ({redPlayers.length})
                    </button>
                  </div>

                  {/* Two-column rosters */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="border border-[#00b4ff]/35 bg-[#071525] p-3 space-y-1.5">
                      <div className="font-bold text-sky-300">الفريق الأزرق</div>
                      {bluePlayers.map((p) => (
                        <div key={p.id} className="flex justify-between text-slate-100">
                          <span className="truncate">{p.name}</span>
                          {p.id === teamPlayerId && <span className="text-sky-300">أنت</span>}
                        </div>
                      ))}
                      {bluePlayers.length === 0 && <div className="text-slate-500">لا يوجد لاعبون</div>}
                    </div>
                    <div className="border border-[#ff2e54]/35 bg-[#200b13] p-3 space-y-1.5">
                      <div className="font-bold text-rose-300">الفريق الأحمر</div>
                      {redPlayers.map((p) => (
                        <div key={p.id} className="flex justify-between text-slate-100">
                          <span className="truncate">{p.name}</span>
                          {p.id === teamPlayerId && <span className="text-rose-300">أنت</span>}
                        </div>
                      ))}
                      {redPlayers.length === 0 && <div className="text-slate-500">لا يوجد لاعبون</div>}
                    </div>
                  </div>

                  {isTeamHost && (
                    <div className="grid grid-cols-3 gap-2">
                      {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSetTeamArena(id)}
                          className={`py-1.5 text-xs font-semibold border cursor-pointer ${
                            teamRoom.arenaId === id
                              ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                              : 'bg-[#0b1528] border-white/10 text-slate-300'
                          }`}
                        >
                          {ARENAS[id].nameAr}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {isTeamHost ? (
                      <button
                        type="button"
                        onClick={onStartTeamMatch}
                        className="chamfer-btn flex-1 py-3 bg-[#FF2E54] hover:bg-[#ff496b] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                        <span>بدء مباراة الفرق ({teamRoom.scoreLimit} هدف)</span>
                      </button>
                    ) : (
                      <div className="flex-1 py-3 text-center text-xs text-slate-300 bg-[#0b1528] border border-white/10">
                        بانتظار المضيف لبدء مباراة الفرق...
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={onLeaveTeamRoom}
                      className="chamfer-btn px-4 py-3 border border-white/20 text-slate-200 hover:border-[#FF2E54] cursor-pointer"
                      title="مغادرة الغرفة"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {error && (
                <div className="bg-[#2a0c16] border border-[#FF2E54]/60 px-3.5 py-2 text-xs text-rose-100">
                  {error}
                </div>
              )}
              {!room ? (
                <>
                  <div>
                    <label htmlFor="mp-name" className="block text-xs text-slate-300 mb-1.5">
                      اسمك في الغرفة
                    </label>
                    <input
                      id="mp-name"
                      type="text"
                      maxLength={18}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="w-full bg-[#0b1528] border border-white/15 px-3 py-2 text-sm text-white focus:border-[#00D4FF] outline-none"
                      placeholder="أدخل اسمك"
                    />
                  </div>
                  <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                    <div className="text-sm font-bold text-white">إنشاء غرفة تعاونية</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedArena(id)}
                          className={`py-2 text-xs font-semibold border cursor-pointer ${
                            selectedArena === id
                              ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                              : 'border-white/10 text-slate-300'
                          }`}
                        >
                          {ARENAS[id].nameEn}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onCreateRoom(playerName.trim() || 'لاعب', selectedArena)}
                      className="chamfer-btn w-full py-2.5 bg-[#00D4FF] hover:bg-[#3ee1ff] text-[#050912] font-bold text-sm cursor-pointer"
                    >
                      إنشاء غرفة ومشاركة الرمز
                    </button>
                  </div>
                  <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                    <div className="text-sm font-bold text-white">الانضمام برمز غرفة</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="مثال: A4K9"
                        className="flex-1 bg-[#060c18] border border-white/15 px-3 py-2 text-sm font-mono-num tracking-widest uppercase text-white focus:border-[#FF2E54] outline-none"
                      />
                      <button
                        type="button"
                        disabled={joinCode.trim().length < 4}
                        onClick={() => onJoinRoom(joinCode, playerName.trim() || 'لاعب')}
                        className="chamfer-btn px-5 py-2 bg-[#FF2E54] hover:bg-[#ff4b6f] disabled:opacity-40 text-white font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
                      >
                        انضمام
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-[#0b1528] border border-[#00D4FF]/45 px-4 py-3">
                    <div>
                      <div className="text-[11px] text-slate-400">رمز الغرفة (شاركه مع أصدقائك)</div>
                      <div className="font-mono-num text-2xl font-bold tracking-[0.25em] text-[#00D4FF]">
                        {room.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCode(room.code)}
                      className="px-3 py-2 border border-white/20 text-xs text-slate-200 hover:border-[#00D4FF] flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                  {isCoopHost && (
                    <div className="grid grid-cols-3 gap-2">
                      {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSetArena(id)}
                          className={`py-2 text-xs font-semibold border cursor-pointer ${
                            room.arenaId === id
                              ? 'bg-[#00D4FF]/20 border-[#00D4FF] text-[#00D4FF]'
                              : 'bg-[#0b1528] border-white/10 text-slate-300'
                          }`}
                        >
                          {ARENAS[id].nameAr}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {room.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3.5 py-2.5 bg-[#0b1528] border border-white/10 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                          <span className="font-bold text-white">{p.name}</span>
                          {p.id === room.hostId && <span className="text-[10px] text-amber-300">المضيف</span>}
                        </div>
                        <span className="font-mono-num text-xs text-slate-400">
                          {p.id === playerId ? 'أنت' : 'متصل'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    {isCoopHost ? (
                      <button
                        type="button"
                        onClick={onStartMatch}
                        className="chamfer-btn flex-1 py-3 bg-[#FF2E54] hover:bg-[#ff496b] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                        <span>بدء المعركة الجماعية</span>
                      </button>
                    ) : (
                      <div className="flex-1 py-3 text-center text-xs text-slate-300 bg-[#0b1528] border border-white/10">
                        بانتظار المضيف لبدء المعركة...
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
