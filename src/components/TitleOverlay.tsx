import {
  Camera,
  CameraOff,
  KeyRound,
  Layers,
  LogOut,
  Plus,
  ShoppingBag,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getLevelFromXp, WEAPONS } from '../data/gameData';
import { getRealisticWeapon } from '../data/realisticWeapons';
import { SaveData, TeamId } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  save: SaveData;
  playerName: string;
  playerPhotoURL: string;
  selectedTeam: TeamId;
  cameraActive: boolean;
  cameraNotice: string | null;
  busyAction: boolean;
  onSelectTeam: (team: TeamId) => void;
  onOpenOnlineMultiplayer: () => void;
  onCreateRoomNow: () => void;
  onOpenJoinByCode: () => void;
  onOpenArmory: () => void;
  onOpenMigrationReport: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onSignOut: () => void;
}

export function TitleOverlay({
  save,
  playerName,
  playerPhotoURL,
  selectedTeam,
  cameraActive,
  cameraNotice,
  busyAction,
  onSelectTeam,
  onOpenOnlineMultiplayer,
  onCreateRoomNow,
  onOpenJoinByCode,
  onOpenArmory,
  onOpenMigrationReport,
  onToggleCamera,
  onToggleMute,
  onSignOut,
}: TitleOverlayProps) {
  const lvl = getLevelFromXp(save.xp);
  const isRealistic = save.activeLoadout === 'realistic';
  const activeWeaponName = isRealistic
    ? getRealisticWeapon(save.selectedRealistic).nameAr
    : WEAPONS[save.selectedWeapon].nameAr;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 overflow-y-auto">
      {/* Full-bleed App Cover Artwork (shown only when real AR camera is off) */}
      {!cameraActive && (
        <div className="pointer-events-none fixed inset-0 -z-10">
          <img
            src="/assets/aistudio/file_00000000d0ec81f48876f3447397a3ed_d659e745.png"
            alt="warrior dezerr"
            className="w-full h-full object-cover object-[50%_26%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050912]/96 via-[#050912]/52 to-[#050912]/60" />
        </div>
      )}

      {/* Top Bar: Authenticated Google Player Card + Controls */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="pointer-events-auto hud-panel chamfer-btn px-3 sm:px-4 py-2 flex items-center gap-3 max-w-full">
          {playerPhotoURL ? (
            <img
              src={playerPhotoURL}
              alt={playerName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full border border-[#00D4FF]/65 object-cover shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full border border-[#00D4FF]/65 bg-[#0b1b33] flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5 text-[#00D4FF]" />
            </div>
          )}

          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px] sm:max-w-[180px]">
              {playerName}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="text-[#00D4FF] font-bold">LV {lvl.level}</span>
              <span className="text-white/20">|</span>
              <span className="text-amber-300 font-bold">
                {save.credits.toLocaleString('en-US')} رصيد
              </span>
            </div>
            <div className="h-1 bg-white/10 mt-1 overflow-hidden w-28">
              <div
                className="h-full bg-gradient-to-l from-[#d4a359] to-[#00D4FF]"
                style={{ width: `${Math.round(lvl.progress * 100)}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
            className="p-2 text-slate-400 hover:text-rose-300 border-r border-white/10 pr-2.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={cameraActive ? 'إيقاف كاميرا AR' : 'تشغيل كاميرا AR'}
            className={`chamfer-btn px-3 py-2 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              cameraActive
                ? 'bg-[#00D4FF]/20 border border-[#00D4FF] text-[#00D4FF]'
                : 'hud-panel text-slate-200 hover:border-[#00D4FF]'
            }`}
          >
            {cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{cameraActive ? 'كاميرا AR نشطة' : 'كاميرا AR'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={save.settings.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="hud-panel chamfer-btn p-2 text-slate-200 hover:border-[#00D4FF] cursor-pointer"
          >
            {save.settings.muted ? (
              <VolumeX className="w-4 h-4 text-[#FF2E54]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#00D4FF]" />
            )}
          </button>
        </div>
      </div>

      {/* Camera Notice */}
      {cameraNotice && (
        <div className="pointer-events-auto self-center mt-2 max-w-md hud-panel-red chamfer-btn px-4 py-2 text-xs text-rose-100 text-center">
          {cameraNotice}
        </div>
      )}

      {/* Clean Focused Post-Login Main Menu */}
      <div className="pointer-events-auto w-full max-w-md mx-auto my-auto sm:my-0 sm:mb-2 space-y-3">
        <div className="text-center mb-3">
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-wider text-white drop-shadow-[0_4px_20px_rgba(0,212,255,0.45)]"
            style={{ fontFamily: 'Chakra Petch, sans-serif' }}
          >
            WARRIOR <span className="text-[#00D4FF]">DEZERR</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            اللعب الجماعي عبر الإنترنت — فرق حقيقية فقط
          </p>
        </div>

        {/* Team Selection (Blue or Red) */}
        <div className="hud-panel p-3 space-y-2">
          <div className="text-[11px] text-slate-300 text-center font-semibold">
            اختر فريقك
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSelectTeam('blue')}
              className={`chamfer-btn py-2.5 text-sm font-bold border transition-all cursor-pointer ${
                selectedTeam === 'blue'
                  ? 'bg-sky-500/30 border-sky-400 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.3)]'
                  : 'bg-[#071525]/80 border-white/15 text-slate-400 hover:border-sky-400/50'
              }`}
            >
              الفريق الأزرق
            </button>
            <button
              type="button"
              onClick={() => onSelectTeam('red')}
              className={`chamfer-btn py-2.5 text-sm font-bold border transition-all cursor-pointer ${
                selectedTeam === 'red'
                  ? 'bg-rose-500/30 border-rose-400 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.3)]'
                  : 'bg-[#200b13]/80 border-white/15 text-slate-400 hover:border-rose-400/50'
              }`}
            >
              الفريق الأحمر
            </button>
          </div>
        </div>

        {/* Required Primary Actions ONLY */}
        <button
          type="button"
          disabled={busyAction}
          onClick={onOpenOnlineMultiplayer}
          className="chamfer-btn w-full py-4 bg-[#FF2E54] hover:bg-[#ff476a] disabled:opacity-55 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-[0_0_24px_rgba(255,46,84,0.4)] active:scale-[0.99] transition-all cursor-pointer"
        >
          <Users className="w-5 h-5" />
          <span>اللعب الجماعي عبر الإنترنت</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busyAction}
            onClick={onCreateRoomNow}
            className="chamfer-btn py-3.5 bg-[#00D4FF] hover:bg-[#33ddff] disabled:opacity-55 text-[#050912] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(0,212,255,0.3)] active:scale-[0.99] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء غرفة جديدة</span>
          </button>

          <button
            type="button"
            disabled={busyAction}
            onClick={onOpenJoinByCode}
            className="hud-panel chamfer-btn py-3.5 hover:border-[#00D4FF] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-[#00D4FF]" />
            <span>الانضمام برمز</span>
          </button>
        </div>

        {/* Compact footer row preserving existing shops & AR diagnostics */}
        <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
          <button
            type="button"
            onClick={onOpenArmory}
            className="hud-panel chamfer-btn px-3.5 py-2 text-xs font-semibold text-amber-200 hover:border-amber-400 flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>الأسلحة والمتجر ({activeWeaponName})</span>
          </button>
          <button
            type="button"
            onClick={onOpenMigrationReport}
            className="hud-panel chamfer-btn px-3 py-2 text-xs text-slate-300 hover:border-white/40 flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>تقرير AR</span>
          </button>
        </div>
      </div>

      {/* Bottom spacer for clean framing */}
      <div className="h-1" />
    </div>
  );
}
