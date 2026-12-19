import { useState } from 'react';
import { Copy, Check, LogOut, Play, Users, X } from 'lucide-react';
import { ARENAS } from '../data/gameData';
import { MpRoomState } from '../net/multiplayerClient';
import { ArenaId } from '../types/game';

interface MultiplayerModalProps {
  status: 'connecting' | 'connected' | 'disconnected';
  room: MpRoomState | null;
  playerId: string | null;
  error: string | null;
  defaultArena: ArenaId;
  onClose: () => void;
  onCreateRoom: (name: string, arenaId: ArenaId) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onSetArena: (arenaId: ArenaId) => void;
  onStartMatch: () => void;
}

export function MultiplayerModal({
  status,
  room,
  playerId,
  error,
  defaultArena,
  onClose,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSetArena,
  onStartMatch,
}: MultiplayerModalProps) {
  const [playerName, setPlayerName] = useState('قائد ليزر');
  const [joinCode, setJoinCode] = useState('');
  const [selectedArena, setSelectedArena] = useState<ArenaId>(defaultArena);
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(room && playerId && room.hostId === playerId);

  const copyCode = () => {
    if (!room) return;
    void navigator.clipboard?.writeText(room.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg bg-[#070e1c] border border-[#00D4FF]/40 chamfer-card flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#00D4FF]" />
            <div>
              <h2 className="text-lg font-bold text-white">اللعب الجماعي المباشر</h2>
              <p className="text-[11px] text-slate-400">
                {status === 'connected'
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

        <div className="p-6 space-y-5">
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
                  className="w-full bg-[#0b1528] border border-white/15 px-3 py-2.5 text-sm text-white focus:border-[#00D4FF] outline-none"
                  placeholder="أدخل اسمك"
                />
              </div>

              {/* Create Room */}
              <div className="bg-[#0b1528] border border-white/10 p-4 space-y-3">
                <div className="text-sm font-bold text-white">إنشاء غرفة جديدة</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedArena(id)}
                      className={`py-2 text-xs font-semibold border cursor-pointer ${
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
                  onClick={() => onCreateRoom(playerName.trim() || 'لاعب', selectedArena)}
                  className="chamfer-btn w-full py-2.5 bg-[#00D4FF] hover:bg-[#3ee1ff] text-[#050912] font-bold text-sm cursor-pointer"
                >
                  إنشاء غرفة ومشاركة الرمز
                </button>
              </div>

              {/* Join Room */}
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
              {/* Room Code Banner */}
              <div className="flex items-center justify-between bg-[#0b1528] border border-[#00D4FF]/45 px-4 py-3">
                <div>
                  <div className="text-[11px] text-slate-400">رمز الغرفة (شاركه مع أصدقائك)</div>
                  <div className="font-mono-num text-2xl font-bold tracking-[0.25em] text-[#00D4FF]">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCode}
                  className="px-3 py-2 border border-white/20 text-xs text-slate-200 hover:border-[#00D4FF] flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>

              {/* Arena Picker (Host only) */}
              {isHost && (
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

              {/* Live Player Roster */}
              <div>
                <div className="text-xs text-slate-400 mb-2">
                  اللاعبون المتصلون ({room.players.length} / 4)
                </div>
                <div className="space-y-1.5">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3.5 py-2.5 bg-[#0b1528] border border-white/10 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-bold text-white">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="text-[10px] text-amber-300">المضيف</span>
                        )}
                      </div>
                      <span className="font-mono-num text-xs text-slate-400">{p.id === playerId ? 'أنت' : 'متصل'}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                {isHost ? (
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
        </div>
      </div>
    </div>
  );
}
