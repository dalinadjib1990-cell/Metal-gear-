import { Camera, CameraOff, Crosshair, Layers, Shield, ShoppingBag, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import { getLevelFromXp, WEAPONS } from '../data/gameData';
import { getRealisticWeapon } from '../data/realisticWeapons';
import { SaveData } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  save: SaveData;
  cameraActive: boolean;
  webxrSupported: boolean;
  cameraNotice: string | null;
  onStartRealAr: () => void;
  onStartWebXr: () => void;
  onQuickPlay: () => void;
  onOpenCampaign: () => void;
  onOpenArmory: () => void;
  onOpenMultiplayer: () => void;
  onOpenMigrationReport: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  save,
  cameraActive,
  webxrSupported,
  cameraNotice,
  onStartRealAr,
  onStartWebXr,
  onQuickPlay,
  onOpenCampaign,
  onOpenArmory,
  onOpenMultiplayer,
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

      {/* Top Bar: Player Stats + Audio/Camera/Install Controls */}
      <div className="flex items-start justify-between gap-4">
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
          <div className="hidden sm:block w-px h-7 bg-white/10" />
          <div className="hidden sm:block">
            <div className="text-[11px] text-slate-400">أعلى نتيجة</div>
            <div className="font-mono-num text-lg font-bold text-white leading-tight">
              {save.bestScore.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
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
            <span>{cameraActive ? 'الكاميرا مفعّلة' : 'تفعيل كاميرا AR'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={save.settings.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="hud-panel chamfer-btn p-2.5 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer"
          >
            {save.settings.muted ? <VolumeX className="w-4 h-4 text-[#FF2E54]" /> : <Volume2 className="w-4 h-4 text-[#00D4FF]" />}
          </button>
        </div>
      </div>

      {/* Camera Notice if permission denied / unavailable */}
      {cameraNotice && (
        <div className="pointer-events-auto self-center mt-2 max-w-md hud-panel-red chamfer-btn px-4 py-2 text-xs text-rose-100 text-center">
          {cameraNotice}
        </div>
      )}

      {/* Center-Bottom Title Lockup & Action Stack (keeps center showcase visible!) */}
      <div className="flex flex-col items-center sm:items-end text-center sm:text-right gap-4 pb-2">
        <div className="max-w-xl">
          {/* Bespoke inline SVG Title Lockup */}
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
              AR
            </text>
            <line x1="20" y1="72" x2="540" y2="72" stroke="#FF2E54" strokeWidth="2" opacity="0.8" />
          </svg>
          <p className="text-sm sm:text-base text-slate-200 mt-1">
            واقع معزز حقيقي بالكاميرا الخلفية — وجّه هاتفك نحو غرفتك وأطلق النار على الروبوتات داخل المشهد الفعلي
          </p>
        </div>

        {/* Primary & Secondary Action Buttons */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center sm:justify-end gap-3">
          {webxrSupported && (
            <button
              type="button"
              onClick={onStartWebXr}
              className="chamfer-btn bg-[#00D4FF] hover:bg-[#33ddff] text-[#050912] font-bold px-7 py-3.5 text-base sm:text-lg flex items-center gap-2.5 shadow-[0_0_24px_rgba(0,212,255,0.45)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Crosshair className="w-5 h-5" />
              <span>تشغيل WebXR (تتبع أسطح)</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStartRealAr}
            className="chamfer-btn bg-[#FF2E54] hover:bg-[#ff476a] text-white font-bold px-7 py-3.5 text-base sm:text-lg flex items-center gap-2.5 shadow-[0_0_24px_rgba(255,46,84,0.45)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="w-5 h-5" />
            <span>{cameraActive ? 'ابدأ القتال بالكاميرا' : 'تشغيل AR بالكاميرا الخلفية'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickPlay}
            className="hud-panel chamfer-btn hover:border-white/50 text-slate-100 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-4 h-4 text-slate-300" />
            <span>معاينة بدون كاميرا</span>
          </button>

          <button
            type="button"
            onClick={onOpenCampaign}
            className="hud-panel chamfer-btn hover:border-[#00D4FF] text-slate-100 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shield className="w-4 h-4 text-[#00D4FF]" />
            <span>الأنماط</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="hud-panel chamfer-btn hover:border-[#00D4FF] text-slate-100 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-[#00D4FF]" />
            <span>جماعي</span>
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="hud-panel chamfer-btn hover:border-amber-400 text-slate-100 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 text-amber-300" />
            <span>المتجر</span>
          </button>

          <button
            type="button"
            onClick={onOpenMigrationReport}
            className="hud-panel chamfer-btn hover:border-amber-400 text-amber-200 font-semibold px-4 py-3 text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Layers className="w-4 h-4 text-amber-300" />
            <span>تقرير Unity APK</span>
          </button>
        </div>

        {/* Honest capability status + concise controls hint */}
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1 text-xs text-slate-300">
          <span className="flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" style={{ color: activeWeaponColor }} />
            السلاح ({isRealistic ? 'واقعي' : 'خيال علمي'}): {activeWeaponName}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            وضع التتبع المتاح:{' '}
            <strong className={webxrSupported ? 'text-emerald-300' : 'text-amber-300'}>
              {webxrSupported ? 'WebXR (تتبع أسطح)' : 'كاميرا خلفية + جيروسكوب (نسخة متصفح)'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>المس العدو للإطلاق · زر AIM للدقة · R شحن</span>
        </div>
      </div>
    </div>
  );
}
