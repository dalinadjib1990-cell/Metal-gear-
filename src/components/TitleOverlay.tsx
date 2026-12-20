import {
  Camera,
  CameraOff,
  Crosshair,
  Layers,
  RefreshCw,
  ShoppingBag,
  Signal,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { getLevelFromXp, WEAPONS } from '../data/gameData';
import { getRealisticWeapon } from '../data/realisticWeapons';
import { ConnectionStatus, SaveData, ServerStats } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  save: SaveData;
  cameraActive: boolean;
  webxrSupported: boolean;
  cameraNotice: string | null;
  connectionStatus: ConnectionStatus;
  pingMs: number | null;
  serverStats: ServerStats;
  onQuickMatchTdm: () => void;
  onQuickMatchFfa: () => void;
  onOpenMultiplayer: () => void;
  onOpenArmory: () => void;
  onOpenMigrationReport: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  save,
  cameraActive,
  webxrSupported,
  cameraNotice,
  connectionStatus,
  pingMs,
  serverStats,
  onQuickMatchTdm,
  onQuickMatchFfa,
  onOpenMultiplayer,
  onOpenArmory,
  onOpenMigrationReport,
  onToggleCamera,
  onToggleMute,
}: TitleOverlayProps) {
  const lvl = getLevelFromXp(save.xp);
  const isRealistic = save.activeLoadout === 'realistic';
  const activeWeaponName = isRealistic
    ? getRealisticWeapon(save.selectedRealistic).nameAr
    : WEAPONS[save.selectedWeapon].nameAr;
  const activeWeaponColor = isRealistic
    ? getRealisticWeapon(save.selectedRealistic).color
    : WEAPONS[save.selectedWeapon].color;
  const connected = connectionStatus === 'connected';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8 overflow-hidden">
      {/* Full-bleed App Cover Artwork (shown only when real AR camera is off) */}
      {!cameraActive && (
        <div className="pointer-events-none fixed inset-0 -z-10">
          <img
            src="/assets/aistudio/file_00000000d0ec81f48876f3447397a3ed_d659e745.png"
            alt="warrior dezerr"
            className="w-full h-full object-cover object-[50%_28%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050912]/95 via-[#050912]/35 to-[#050912]/55" />
          <div className="absolute inset-0 bg-gradient-to-l from-[#050912]/65 via-transparent to-transparent" />
        </div>
      )}

      {/* Top Bar: Player Stats + Online Status + Audio/Camera/Install Controls */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="pointer-events-auto hud-panel chamfer-btn px-3 sm:px-4 py-2 flex items-center gap-3 sm:gap-4">
          <img
            src="/pwa-192x192.png"
            alt="warrior dezerr icon"
            className="w-10 h-10 rounded-lg border border-[#00D4FF]/60 object-cover shrink-0 shadow-[0_0_12px_rgba(0,212,255,0.28)]"
          />
          <div className="w-px h-7 bg-white/10" />
          <div className="min-w-[84px]">
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>المستوى</span>
              <span className="font-mono-num text-[#00D4FF]/90">
                {lvl.currentXp}/{lvl.nextLevelXp}
              </span>
            </div>
            <div className="font-mono-num text-lg font-bold text-[#00D4FF] leading-tight">
              LV {lvl.level}
            </div>
            <div className="h-1 bg-white/10 mt-0.5 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-[#d4a359] to-[#00D4FF]"
                style={{ width: `${Math.round(lvl.progress * 100)}%` }}
              />
            </div>
          </div>
          <div className="w-px h-7 bg-white/10" />
          <div>
            <div className="text-[11px] text-slate-400">الرصيد</div>
            <div className="font-mono-num text-lg font-bold text-amber-300 leading-tight">
              {save.credits.toLocaleString('en-US')}
            </div>
          </div>
          <div className="hidden md:block w-px h-7 bg-white/10" />
          <div className="hidden md:block">
            <div className="text-[11px] text-slate-400">الإقصاءات</div>
            <div className="font-mono-num text-lg font-bold text-white leading-tight">
              {save.totalKills}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          {/* Live Server Connection Chip */}
          <div className="hud-panel chamfer-btn px-3 py-2 flex items-center gap-2 text-xs">
            {connectionStatus === 'connected' ? (
              <Signal className="w-3.5 h-3.5 text-emerald-400" />
            ) : connectionStatus === 'disconnected' ? (
              <WifiOff className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin" />
            )}
            <span className={connected ? 'text-emerald-300 font-semibold' : 'text-amber-200 font-semibold'}>
              {connectionStatus === 'connected'
                ? 'أونلاين'
                : connectionStatus === 'reconnecting'
                  ? 'إعادة الاتصال'
                  : connectionStatus === 'connecting'
                    ? 'جاري الاتصال'
                    : 'غير متصل'}
            </span>
            {connected && pingMs !== null && (
              <span className="font-mono-num text-slate-300">{pingMs}ms</span>
            )}
            <span className="w-px h-3.5 bg-white/15" />
            <span className="font-mono-num text-[#00D4FF]">{serverStats.onlinePlayers} متصل</span>
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleCamera}
            className={`chamfer-btn px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              cameraActive
                ? 'bg-[#00D4FF]/20 border border-[#00D4FF] text-[#00D4FF]'
                : 'hud-panel text-slate-200 hover:border-[#00D4FF]'
            }`}
          >
            {cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            <span>{cameraActive ? 'كاميرا AR نشطة' : 'كاميرا AR'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={save.settings.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="hud-panel chamfer-btn p-2.5 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer"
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

      {/* Center-Bottom Title Lockup & Online-Only Action Stack */}
      <div className="flex flex-col items-center sm:items-end text-center sm:text-right gap-4 pb-2">
        <div className="max-w-xl">
          <svg
            viewBox="0 0 560 88"
            className="w-80 sm:w-[490px] h-auto mx-auto sm:mr-0 sm:ml-auto drop-shadow-[0_4px_24px_rgba(0,212,255,0.4)]"
            role="img"
            aria-label="WARRIOR DEZERR AR"
          >
            <defs>
              <linearGradient id="wdGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#00D4FF" />
                <stop offset="68%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#FF2E54" />
              </linearGradient>
            </defs>
            <polygon points="8,14 22,6 552,6 552,10 24,10 12,18" fill="#00D4FF" opacity="0.9" />
            <text
              x="248"
              y="56"
              textAnchor="middle"
              fill="url(#wdGrad)"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="47"
              letterSpacing="2.5"
            >
              WARRIOR DEZERR
            </text>
            <rect x="478" y="21" width="60" height="24" rx="2" fill="#FF2E54" />
            <text
              x="508"
              y="38"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="15"
              letterSpacing="2"
            >
              PvP
            </text>
            <line x1="20" y1="72" x2="540" y2="72" stroke="#FF2E54" strokeWidth="2" opacity="0.8" />
          </svg>
          <p className="text-sm sm:text-base text-slate-200 mt-1">
            معارك PvP جماعية أونلاين مع لاعبين حقيقيين فقط عبر الإنترنت — فرق (TDM) أو الكل ضد الكل (FFA)
          </p>
        </div>

        {/* ONLINE MULTIPLAYER ONLY Actions */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center sm:justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            disabled={!connected}
            onClick={onQuickMatchTdm}
            className="chamfer-btn bg-[#FF2E54] hover:bg-[#ff476a] disabled:opacity-50 text-white font-bold px-6 sm:px-7 py-3.5 text-sm sm:text-base flex items-center gap-2 shadow-[0_0_24px_rgba(255,46,84,0.45)] transition-transform active:scale-95 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Zap className="w-5 h-5" />
            <span>مباراة سريعة — فرق (TDM)</span>
          </button>

          <button
            type="button"
            disabled={!connected}
            onClick={onQuickMatchFfa}
            className="chamfer-btn bg-[#00D4FF] hover:bg-[#33ddff] disabled:opacity-50 text-[#050912] font-bold px-6 py-3.5 text-sm sm:text-base flex items-center gap-2 shadow-[0_0_22px_rgba(0,212,255,0.35)] transition-transform active:scale-95 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-5 h-5" />
            <span>الكل ضد الكل (FFA)</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="hud-panel chamfer-btn hover:border-[#00D4FF] text-white font-bold px-5 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-[#00D4FF]" />
            <span>إنشاء / انضمام لغرفة</span>
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="hud-panel chamfer-btn hover:border-amber-400 text-slate-100 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 text-amber-300" />
            <span>المتجر (متجران)</span>
          </button>

          <button
            type="button"
            onClick={onOpenMigrationReport}
            className="hud-panel chamfer-btn hover:border-amber-400 text-amber-200 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Layers className="w-4 h-4 text-amber-300" />
            <span>تقرير Unity AR</span>
          </button>
        </div>

        {/* Status strip */}
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1 text-xs text-slate-300">
          <span className="flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" style={{ color: activeWeaponColor }} />
            السلاح ({isRealistic ? 'واقعي' : 'خيال علمي'}): {activeWeaponName}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            وضع التتبع:{' '}
            <strong className={webxrSupported ? 'text-emerald-300' : 'text-amber-300'}>
              {webxrSupported ? 'WebXR (تتبع أسطح)' : 'كاميرا خلفية + جيروسكوب'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-sky-300">بدون بوتات · لاعبون حقيقيون فقط</span>
        </div>
      </div>
    </div>
  );
}
