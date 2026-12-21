import { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  CameraOff,
  ClipboardCheck,
  Compass,
  Crosshair,
  Focus,
  Pause,
  Radar,
  Radio,
  RotateCw,
  ShieldAlert,
  Signal,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  Zap,
} from 'lucide-react';
import { WEAPON_ORDER, WEAPONS } from '../data/gameData';
import { getRealisticWeapon } from '../data/realisticWeapons';
import { HudSnapshot, WeaponId } from '../types/game';
import { CrosshairSVG } from './CrosshairSVG';

interface GameHUDProps {
  hud: HudSnapshot;
  unlockedWeapons: WeaponId[];
  unlockedRealistic: string[];
  muted: boolean;
  onFireStart: () => void;
  onFireEnd: () => void;
  onAimChange: (active: boolean) => void;
  onReload: () => void;
  onEmp: () => void;
  onSelectWeapon: (wid: WeaponId) => void;
  onSelectRealistic: (weaponId: string) => void;
  onCycleWeapon: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleGyro: () => void;
  onRecenterAr: () => void;
  onPlaceArAnchor: () => void;
  onMoveInput: (x: number, y: number) => void;
  onDash: () => void;
  onJammer: () => void;
  onScan: () => void;
  onSetProximityRange: (meters: number) => void;
  onOpenDiagnostics: () => void;
}

export function GameHUD({
  hud,
  unlockedWeapons,
  unlockedRealistic,
  muted,
  onFireStart,
  onFireEnd,
  onAimChange,
  onReload,
  onEmp,
  onSelectWeapon,
  onSelectRealistic,
  onCycleWeapon,
  onPause,
  onToggleMute,
  onToggleCamera,
  onToggleGyro,
  onRecenterAr,
  onPlaceArAnchor,
  onMoveInput,
  onDash,
  onJammer,
  onScan,
  onSetProximityRange,
  onOpenDiagnostics,
}: GameHUDProps) {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [showTacSettings, setShowTacSettings] = useState(false);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    // Invert screen Y so dragging up moves forward (+y)
    onMoveInput(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    setJoyActive(false);
    setJoyKnob({ x: 0, y: 0 });
    onMoveInput(0, 0);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / hud.maxEnergy) * 100));
  const isRealistic = hud.activeLoadout === 'realistic';
  const activeWeaponCount = isRealistic ? unlockedRealistic.length : unlockedWeapons.length;
  const realisticStrip = unlockedRealistic.slice(0, 7);
  const pvp = hud.pvpMatch;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Red Camera-View Enemy Threat + Proximity Edge Illumination */}
      {(hud.fovThreatLevel > 0.04 || hud.proximityIntensity > 0.06) && (
        <div
          className="pointer-events-none fixed inset-0 transition-opacity duration-100"
          style={{
            opacity: Math.min(0.76, Math.max(hud.fovThreatLevel * 0.65, hud.proximityIntensity * 0.58)),
            background:
              'radial-gradient(circle at center, transparent 56%, rgba(255,30,60,0.52) 100%)',
            boxShadow: 'inset 0 0 72px rgba(255,30,60,0.6)',
          }}
        />
      )}

      {/* 3D-Projected Virtual Player Aura / Bounding Frames (Red = Enemy, Blue = Ally) */}
      {hud.auraTargets.map((t) => {
        const stroke = t.isEnemy ? '#FF2E54' : '#00B4FF';
        const glow = t.isEnemy ? 'rgba(255,46,84,0.45)' : 'rgba(0,180,255,0.45)';
        return (
          <div
            key={t.id}
            className="pointer-events-none fixed"
            style={{
              left: `${t.xPct}%`,
              top: `${t.yPct}%`,
              width: `${t.wPct}%`,
              height: `${t.hPct}%`,
              boxShadow: `0 0 18px ${glow}, inset 0 0 12px ${glow}`,
              border: `1px solid ${stroke}55`,
            }}
          >
            {/* Corner Tactical Brackets */}
            <div className="absolute -top-0.5 -left-0.5 w-2.5 h-2.5 border-t-2 border-l-2" style={{ borderColor: stroke }} />
            <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 border-t-2 border-r-2" style={{ borderColor: stroke }} />
            <div className="absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 border-b-2 border-l-2" style={{ borderColor: stroke }} />
            <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 border-b-2 border-r-2" style={{ borderColor: stroke }} />
            {/* Distance & HP Mini Tag */}
            <div
              className="absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 text-[9px] font-mono-num font-bold whitespace-nowrap bg-black/75 border"
              style={{ color: stroke, borderColor: `${stroke}77` }}
            >
              {t.distance}m
            </div>
            <div className="absolute -bottom-1.5 inset-x-0 h-1 bg-black/70 overflow-hidden">
              <div className="h-full" style={{ width: `${t.hpPct}%`, backgroundColor: stroke }} />
            </div>
          </div>
        );
      })}

      {/* Automatic English AI Tactical Pilot Voice Caption */}
      {hud.tacticalVoiceCaption && (
        <div
          key={`voice_${hud.tacticalVoiceSeq}`}
          dir="ltr"
          className="pointer-events-none fixed top-[74px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#071324]/88 border border-[#00D4FF]/60 px-3.5 py-1 text-[11px] font-mono-num font-bold tracking-wide text-[#00D4FF] shadow-[0_0_16px_rgba(0,212,255,0.3)]"
        >
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          <span>AI: &ldquo;{hud.tacticalVoiceCaption}&rdquo;</span>
        </div>
      )}

      {/* Proximity Warning Badge */}
      {hud.closestEnemyDist !== null && hud.closestEnemyDist <= hud.proximityRange && (
        <div className="pointer-events-none fixed top-[106px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-[#2a0c16]/90 border border-[#FF2E54]/80 px-3 py-0.5 text-[11px] font-bold text-rose-100">
          <ShieldAlert className="w-3.5 h-3.5 text-[#FF2E54] animate-pulse" />
          <span>
            {hud.enemyBehind
              ? `خطر خلفك! (${hud.closestEnemyDist}م)`
              : `عدو قريب (${hud.closestEnemyDist}م)`}
          </span>
        </div>
      )}

      {/* Damage Vignette Flash */}
      {hud.damageFlashSeq > 0 && (
        <div
          key={`dmg_${hud.damageFlashSeq}`}
          className="animate-damage-flash pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(circle, transparent 48%, rgba(255,46,84,0.68) 100%)',
          }}
        />
      )}

      {/* EMP Shockwave Screen Flash */}
      {hud.empFlashSeq > 0 && (
        <div
          key={`emp_${hud.empFlashSeq}`}
          className="animate-emp-wave pointer-events-none fixed left-1/2 top-1/2 -ml-40 -mt-40 w-80 h-80 rounded-full border-4 border-[#00D4FF]"
        />
      )}

      {/* Floating Damage Numbers */}
      {hud.popups.map((p) => (
        <div
          key={p.id}
          className="animate-float-pop pointer-events-none fixed font-mono-num font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            color: p.color,
            fontSize: p.isCrit ? '22px' : '16px',
          }}
        >
          {p.text}
        </div>
      ))}

      {/* Dynamic Reticle */}
      <CrosshairSVG
        weaponId={hud.weaponId}
        locked={hud.targetLockedType !== null}
        isReloading={hud.isReloading}
        reloadProgress={hud.reloadProgress}
        hitMarker={hud.hitMarker}
        hitMarkerSeq={hud.hitMarkerSeq}
      />

      {/* Target Lock Nameplate under Reticle */}
      {hud.targetLockName && (
        <div className="pointer-events-none fixed left-1/2 top-[calc(50%+44px)] -translate-x-1/2 text-xs font-bold text-[#FF2E54] tracking-wide bg-[#050912]/70 px-2.5 py-0.5 border border-[#FF2E54]/45">
          {hud.targetLockName}
        </div>
      )}

      {/* Wave Announcement Banner */}
      {hud.waveBanner && hud.waveBannerSeq > 0 && (
        <div
          key={`wave_${hud.waveBannerSeq}`}
          className="animate-wave-banner pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 hud-panel chamfer-btn px-6 py-2 text-center"
        >
          <div className="font-bold text-sm sm:text-base text-[#00D4FF] whitespace-nowrap">
            {hud.waveBanner}
          </div>
        </div>
      )}

      {/* WebXR Surface Detection Tap-to-Place Prompt */}
      {hud.arTrackingMode === 'webxr' && !hud.arSurfacePlaced && (
        <div className="pointer-events-auto fixed left-1/2 bottom-36 -translate-x-1/2 flex flex-col items-center gap-2">
          <div className="hud-panel chamfer-btn px-4 py-2 text-xs sm:text-sm font-bold text-[#00D4FF] text-center whitespace-nowrap">
            {hud.arSurfaceFound
              ? 'تم رصد الأرض الحقيقية — اضغط لتثبيت ساحة القتال هنا'
              : 'حرّك الكاميرا نحو الأرض لاكتشاف السطح...'}
          </div>
          {hud.arSurfaceFound && (
            <button
              type="button"
              onClick={onPlaceArAnchor}
              className="chamfer-btn bg-[#00D4FF] text-[#050912] font-bold px-5 py-2 text-xs cursor-pointer"
            >
              تثبيت الساحة الآن
            </button>
          )}
        </div>
      )}

      {/* Authoritative Online PvP Live Scoreboard (TDM Blue vs Red OR FFA Leader) */}
      {pvp && (
        <div className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20">
          <div className="hud-panel chamfer-btn px-4 py-1.5 flex items-center gap-3.5 text-xs sm:text-sm">
            {pvp.matchMode === 'tdm' ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00b4ff]" />
                  <span className="text-sky-200 font-bold">الأزرق</span>
                  <span className="font-mono-num text-base font-bold text-white">{pvp.blueScore}</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono-num">/ {pvp.scoreLimit}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-base font-bold text-white">{pvp.redScore}</span>
                  <span className="text-rose-200 font-bold">الأحمر</span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ff2e54]" />
                </div>
              </>
            ) : (
              <>
                <span className="text-amber-300 font-bold">FFA</span>
                <span className="text-slate-300">
                  المتصدر: <strong className="text-white">{pvp.leaderName || '—'}</strong> ({pvp.leaderKills})
                </span>
                <span className="text-[10px] text-slate-400 font-mono-num">الهدف {pvp.scoreLimit}</span>
              </>
            )}
          </div>
          {pvp.killFeed.length > 0 && (
            <div className="hidden sm:flex flex-col items-center gap-0.5 text-[11px]">
              {pvp.killFeed.slice(-3).map((kf) => (
                <div key={kf.id} className="bg-black/65 border border-white/10 px-2.5 py-0.5 text-slate-200 flex items-center gap-1.5">
                  <span
                    className={
                      kf.killerTeam === 'blue'
                        ? 'text-sky-300 font-bold'
                        : kf.killerTeam === 'red'
                          ? 'text-rose-300 font-bold'
                          : 'text-amber-300 font-bold'
                    }
                  >
                    {kf.killerName}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    [{kf.weaponNameAr}{kf.isCrit ? ' ★' : ''}]
                  </span>
                  <span
                    className={
                      kf.victimTeam === 'blue'
                        ? 'text-sky-300'
                        : kf.victimTeam === 'red'
                          ? 'text-rose-300'
                          : 'text-slate-200'
                    }
                  >
                    {kf.victimName}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Respawn countdown overlay in Online PvP */}
      {pvp && pvp.respawnSec > 0 && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center bg-rose-950/38 z-30">
          <div className="hud-panel-red chamfer-btn px-7 py-4 text-center">
            <div className="text-xl font-bold text-rose-100">تم إقصاؤك</div>
            <div className="font-mono-num text-sm text-white mt-1">
              العودة للمعركة خلال {pvp.respawnSec}ث
            </div>
          </div>
        </div>
      )}

      {/* Top Perimeter Cluster */}
      <div className="fixed top-3 inset-x-3 flex items-start justify-between gap-2">
        {/* Top-Right (RTL start): Room code, K/D, Ping & Players */}
        <div className="hud-panel chamfer-btn px-3 py-2 flex items-center gap-3">
          {pvp && (
            <>
              <div>
                <div className="text-[10px] text-slate-400">الغرفة</div>
                <div className="font-mono-num text-sm font-bold text-[#00D4FF] leading-tight">
                  #{pvp.roomCode}
                </div>
              </div>
              <div className="w-px h-7 bg-white/15" />
            </>
          )}
          <div>
            <div className="text-[10px] text-slate-400">قتل / موت</div>
            <div className="font-mono-num text-sm font-bold text-white leading-tight">
              {pvp ? `${pvp.myKills} / ${pvp.myDeaths}` : `${hud.kills} / 0`}
            </div>
          </div>
          <div className="w-px h-7 bg-white/15" />
          <div>
            <div className="text-[10px] text-slate-400">اللاعبون</div>
            <div className="font-mono-num text-sm font-bold text-emerald-300 leading-tight">
              {hud.matchPlayersCount || hud.onlinePlayersCount}
            </div>
          </div>
          <div className="w-px h-7 bg-white/15 hidden sm:block" />
          <div className="hidden sm:flex items-center gap-1 text-[11px] font-mono-num">
            {hud.connectionStatus === 'connected' ? (
              <Signal className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-rose-400" />
            )}
            <span className="text-slate-200">
              {hud.pingMs !== null ? `${hud.pingMs}ms` : '—'}
            </span>
          </div>
        </div>

        {/* Top-Left (RTL end): Mini Tactical Radar + Quick Utility Controls */}
        <div className="flex items-start gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowTacSettings((v) => !v)}
              title="إعدادات مسافة كشف العدو"
              className={`p-2 border transition-colors cursor-pointer ${
                showTacSettings
                  ? 'bg-[#00D4FF]/25 border-[#00D4FF] text-[#00D4FF]'
                  : 'hud-panel text-slate-200 hover:border-[#00D4FF]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenDiagnostics}
              title="فحص اختبارات الواقع المعزز (TEST 1–7)"
              className="hud-panel p-2 text-amber-300 hover:border-amber-400 transition-colors cursor-pointer hidden sm:flex"
            >
              <ClipboardCheck className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCamera}
              title={hud.cameraActive ? 'إيقاف الكاميرا' : 'تفعيل كاميرا AR'}
              className={`p-2 border transition-colors cursor-pointer ${
                hud.cameraActive
                  ? 'bg-[#00D4FF]/25 border-[#00D4FF] text-[#00D4FF]'
                  : 'hud-panel text-slate-200 hover:border-[#00D4FF]'
              }`}
            >
              {hud.cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleGyro}
              title="التصويب بحركة الهاتف (الجيروسكوب)"
              className={`p-2 border transition-colors cursor-pointer ${
                hud.gyroActive
                  ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                  : 'hud-panel text-slate-200 hover:border-amber-400'
              }`}
            >
              <Compass className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRecenterAr}
              title="تثبيت اتجاه ساحة المعركة"
              className="hud-panel p-2 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer hidden sm:flex"
            >
              <Crosshair className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="الصوت"
              className="hud-panel p-2 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#FF2E54]" /> : <Volume2 className="w-4 h-4 text-[#00D4FF]" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="إيقاف مؤقت"
              className="hud-panel p-2 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Advanced Tactical Radar (visible on BOTH Android phones & desktop!) */}
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full hud-panel flex items-center justify-center overflow-hidden border border-[#00D4FF]/55">
            <svg viewBox="-50 -50 100 100" className="w-full h-full">
              <circle cx="0" cy="0" r="46" fill="rgba(5,12,24,0.6)" stroke="rgba(0,212,255,0.28)" strokeWidth="1" />
              <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(0,212,255,0.18)" strokeWidth="0.9" />
              <line x1="-46" y1="0" x2="46" y2="0" stroke="rgba(0,212,255,0.12)" strokeWidth="0.7" />
              <line x1="0" y1="-46" x2="0" y2="46" stroke="rgba(0,212,255,0.12)" strokeWidth="0.7" />
              <path d="M0,0 L-22,-40 A46,46 0 0,1 22,-40 Z" fill="rgba(0,212,255,0.14)" />
              <circle cx="0" cy="0" r="3" fill="#00D4FF" />
              {!hud.radarJammedByEnemy &&
                hud.radarBlips.map((b) => {
                  const bx = Math.sin(b.angle) * (b.distNorm * 40);
                  const by = -Math.cos(b.angle) * (b.distNorm * 40);
                  const isAlly = b.detectedBy === 'ally';
                  return (
                    <g key={b.id}>
                      {b.charging && !isAlly && (
                        <circle
                          cx={bx}
                          cy={by}
                          r="6.2"
                          fill="none"
                          stroke="#FACC15"
                          strokeWidth="1"
                          opacity="0.85"
                        />
                      )}
                      <circle
                        cx={bx}
                        cy={by}
                        r={isAlly ? 2.8 : 3.4}
                        fill={isAlly ? '#00B4FF' : '#FF2E54'}
                      />
                    </g>
                  );
                })}
            </svg>
            {/* Radar Jamming Interference Overlay */}
            {hud.radarJammedByEnemy && (
              <div className="pointer-events-none absolute inset-0 rounded-full bg-rose-950/65 flex items-center justify-center animate-pulse">
                <span className="text-[8px] font-mono-num font-bold text-amber-200 tracking-wider">
                  JAMMED
                </span>
              </div>
            )}
            <span className="pointer-events-none absolute bottom-1 text-[8px] font-mono-num text-cyan-200/85">
              {hud.radarRange}m · T{hud.radarTier}
            </span>
          </div>
        </div>
      </div>

      {/* Adjustable Proximity Range Popover */}
      {showTacSettings && (
        <div className="pointer-events-auto fixed top-16 left-3 z-40 hud-panel p-3 w-56 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-200 font-bold">
            <span>مسافة كشف العدو</span>
            <span className="font-mono-num text-[#00D4FF]">{hud.proximityRange}m</span>
          </div>
          <input
            type="range"
            min={10}
            max={50}
            step={2}
            value={hud.proximityRange}
            onChange={(e) => onSetProximityRange(Number(e.target.value))}
            className="w-full accent-[#00D4FF] cursor-pointer"
          />
          <div className="text-[10px] text-slate-400">
            ينبهك عند دخول خصم ضمن هذا النطاق الافتراضي داخل اللعبة.
          </div>
        </div>
      )}

      {/* Bottom Perimeter Cluster (physical LTR: left thumb = move, right thumb = fire) */}
      <div dir="ltr" className="fixed bottom-3 inset-x-3 flex items-end justify-between gap-3">
        {/* Bottom-Left: Virtual Movement Joystick + Dash + Health/Shield/Energy */}
        <div className="flex flex-col items-start gap-2.5">
          <div className="pointer-events-auto flex items-end gap-2.5">
            {/* Tactile Dual-Touch Virtual Joystick */}
            <div
              ref={joyBaseRef}
              role="application"
              aria-label="عصا الحركة"
              onPointerDown={(e) => {
                e.stopPropagation();
                joyPointerIdRef.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                setJoyActive(true);
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                resetJoystick();
              }}
              onPointerCancel={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                resetJoystick();
              }}
              className={`relative w-24 h-24 rounded-full select-none touch-none flex items-center justify-center border transition-colors cursor-pointer ${
                joyActive
                  ? 'bg-[#070d19]/85 border-[#00D4FF]'
                  : 'bg-[#070d19]/65 border-[#00D4FF]/45'
              }`}
            >
              {/* Directional ticks */}
              <div className="absolute inset-2 rounded-full border border-dashed border-[#00D4FF]/25 pointer-events-none" />
              <div className="absolute top-1.5 w-1.5 h-1.5 rotate-45 border-t border-l border-[#00D4FF]/60 pointer-events-none" />
              <div className="absolute bottom-1.5 w-1.5 h-1.5 rotate-45 border-b border-r border-[#00D4FF]/60 pointer-events-none" />
              <div className="absolute left-1.5 w-1.5 h-1.5 rotate-45 border-b border-l border-[#00D4FF]/60 pointer-events-none" />
              <div className="absolute right-1.5 w-1.5 h-1.5 rotate-45 border-t border-r border-[#00D4FF]/60 pointer-events-none" />
              {/* Thumb knob */}
              <div
                className={`w-10 h-10 rounded-full border-2 pointer-events-none transition-colors ${
                  joyActive
                    ? 'bg-[#00D4FF]/40 border-[#00D4FF] shadow-[0_0_16px_rgba(0,212,255,0.55)]'
                    : 'bg-[#00D4FF]/20 border-[#00D4FF]/80'
                }`}
                style={{
                  transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
                }}
              />
            </div>

            {/* Quick Dash / Dodge Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDash();
              }}
              aria-label="اندفاع وتفادي"
              className="hud-panel chamfer-btn h-11 px-3 text-[#00D4FF] hover:border-[#00D4FF] active:bg-[#00D4FF]/25 cursor-pointer flex items-center gap-1.5 text-xs font-bold select-none"
            >
              <Wind className="w-4 h-4" />
              <span>اندفاع</span>
            </button>
          </div>
          <div dir="rtl" className="hud-panel chamfer-btn p-3 w-48 sm:w-60 space-y-2">
          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-rose-200 font-semibold">الصحة</span>
              <span className="font-mono-num text-white">{hud.hp}</span>
            </div>
            <div className="h-2 bg-black/65 overflow-hidden">
              <div
                className="h-full bg-[#FF2E54] transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-cyan-200 font-semibold">الدرع</span>
              <span className="font-mono-num text-cyan-100">{hud.shield}</span>
            </div>
            <div className="h-1.5 bg-black/65 overflow-hidden">
              <div
                className="h-full bg-[#00D4FF] transition-[width] duration-150"
                style={{ width: `${shieldPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-amber-200 font-semibold">الطاقة</span>
              <span className="font-mono-num text-amber-100">{hud.energy}</span>
            </div>
            <div className="h-1.5 bg-black/65 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${energyPct}%` }}
              />
            </div>
          </div>
        </div>
        </div>

        {/* Bottom-Center: Compact Weapon Switcher (supports BOTH Sci-Fi and Realistic loadouts) */}
        <div className="pointer-events-auto hidden md:flex items-center gap-1 hud-panel px-1.5 py-1 max-w-[46vw] overflow-x-auto">
          {isRealistic
            ? realisticStrip.map((rid, idx) => {
                const rw = getRealisticWeapon(rid);
                const active = hud.realisticWeaponId === rid;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => onSelectRealistic(rid)}
                    className={`px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'text-[#0d120e]' : 'text-stone-200 hover:bg-white/10'
                    }`}
                    style={active ? { backgroundColor: rw.color } : undefined}
                  >
                    {idx + 1}. {rw.nameAr}
                  </button>
                );
              })
            : WEAPON_ORDER.map((wid, idx) => {
                const w = WEAPONS[wid];
                const owned = unlockedWeapons.includes(wid);
                const active = hud.weaponId === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    disabled={!owned}
                    onClick={() => onSelectWeapon(wid)}
                    className={`px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#050912] cursor-pointer'
                        : owned
                          ? 'text-slate-200 hover:bg-white/10 cursor-pointer'
                          : 'text-slate-600 cursor-not-allowed'
                    }`}
                    style={active ? { backgroundColor: w.color } : undefined}
                  >
                    {idx + 1}. {w.nameAr}
                  </button>
                );
              })}
        </div>

        {/* Bottom-Left (RTL end): Ammo + Action Triggers (FIRE / RELOAD / EMP) */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Mobile weapon switcher strip */}
          <div className="flex md:hidden items-center gap-1 hud-panel px-1.5 py-1 max-w-[66vw] overflow-x-auto">
            {isRealistic
              ? realisticStrip.map((rid) => {
                  const rw = getRealisticWeapon(rid);
                  const active = hud.realisticWeaponId === rid;
                  return (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => onSelectRealistic(rid)}
                      className="px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0"
                      style={
                        active
                          ? { backgroundColor: rw.color, color: '#0d120e' }
                          : { color: '#e5e7eb' }
                      }
                    >
                      {rw.nameEn.split(' ')[0]}
                    </button>
                  );
                })
              : WEAPON_ORDER.filter((id) => unlockedWeapons.includes(id)).map((wid) => {
                  const w = WEAPONS[wid];
                  const active = hud.weaponId === wid;
                  return (
                    <button
                      key={wid}
                      type="button"
                      onClick={() => onSelectWeapon(wid)}
                      className="px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0"
                      style={
                        active
                          ? { backgroundColor: w.color, color: '#050912' }
                          : { color: '#cbd5e1' }
                      }
                    >
                      {w.nameEn.split(' ')[0]}
                    </button>
                  );
                })}
          </div>

          <div className="flex items-end gap-2">
            {/* Radar Jammer Ability (Level-gated) */}
            <button
              type="button"
              onClick={onJammer}
              disabled={!hud.jammerUnlocked || hud.jammerCooldown > 0}
              title={
                hud.jammerUnlocked
                  ? 'إخفاء موقعك عن رادار الخصم مؤقتاً'
                  : `يُفتح عند المستوى LV ${hud.jammerUnlockLevel}`
              }
              className={`chamfer-btn h-12 px-2.5 flex flex-col items-center justify-center text-[10px] font-bold border transition-colors cursor-pointer ${
                hud.jammerActive
                  ? 'bg-purple-500/40 border-purple-300 text-purple-100 animate-pulse'
                  : hud.jammerUnlocked && hud.jammerCooldown <= 0
                    ? 'bg-purple-500/20 border-purple-400 text-purple-200 hover:bg-purple-500/30'
                    : 'hud-panel border-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>
                {!hud.jammerUnlocked
                  ? `LV${hud.jammerUnlockLevel}`
                  : hud.jammerActive
                    ? `${hud.jammerActiveSec}s`
                    : hud.jammerCooldown > 0
                      ? `${hud.jammerCooldown}s`
                      : 'JAM'}
              </span>
            </button>

            {/* Tactical Pulse Scan Ability (Level-gated temporary wall reveal) */}
            <button
              type="button"
              onClick={onScan}
              disabled={!hud.scanUnlocked || hud.scanCooldown > 0}
              title={
                hud.scanUnlocked
                  ? 'مسح تكتيكي مؤقت لكشف الخصوم'
                  : `يُفتح عند المستوى LV ${hud.scanUnlockLevel}`
              }
              className={`chamfer-btn h-12 px-2.5 flex flex-col items-center justify-center text-[10px] font-bold border transition-colors cursor-pointer ${
                hud.scanActive
                  ? 'bg-amber-400/35 border-amber-300 text-amber-100 animate-pulse'
                  : hud.scanUnlocked && hud.scanCooldown <= 0
                    ? 'bg-amber-400/18 border-amber-400/80 text-amber-200 hover:bg-amber-400/28'
                    : 'hud-panel border-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Radar className="w-3.5 h-3.5" />
              <span>
                {!hud.scanUnlocked
                  ? `LV${hud.scanUnlockLevel}`
                  : hud.scanActive
                    ? `${hud.scanActiveSec}s`
                    : hud.scanCooldown > 0
                      ? `${hud.scanCooldown}s`
                      : 'SCAN'}
              </span>
            </button>

            {/* EMP Special */}
            <button
              type="button"
              onClick={onEmp}
              disabled={!hud.empReady}
              className={`chamfer-btn h-12 px-3 flex flex-col items-center justify-center text-[11px] font-bold border transition-colors cursor-pointer ${
                hud.empReady
                  ? 'bg-[#00D4FF]/25 border-[#00D4FF] text-[#00D4FF] hover:bg-[#00D4FF]/35'
                  : 'hud-panel border-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>{hud.empCooldown > 0 ? `${hud.empCooldown}s` : 'EMP'}</span>
            </button>

            {/* Quick Weapon Swap Button */}
            {activeWeaponCount > 1 && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onCycleWeapon();
                }}
                className="hud-panel chamfer-btn h-12 px-2.5 flex flex-col items-center justify-center text-[11px] font-bold text-[#00D4FF] hover:border-[#00D4FF] cursor-pointer select-none"
                title="تبديل السلاح"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>تبديل</span>
              </button>
            )}

            {/* Reload */}
            <button
              type="button"
              onClick={onReload}
              disabled={hud.isReloading}
              className="hud-panel chamfer-btn h-12 px-3 flex flex-col items-center justify-center text-[11px] font-bold text-slate-100 hover:border-[#00D4FF] cursor-pointer"
            >
              <RotateCw className={`w-4 h-4 ${hud.isReloading ? 'animate-spin text-[#00D4FF]' : ''}`} />
              <span>{hud.isReloading ? 'شحن...' : 'شحن'}</span>
            </button>

            {/* AIM Precision Button (smooth ADS zoom & weapon centering) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAimChange(!hud.isAiming);
              }}
              className={`chamfer-btn h-12 px-3 flex flex-col items-center justify-center text-[11px] font-bold border transition-colors cursor-pointer select-none ${
                hud.isAiming
                  ? 'bg-amber-400/30 border-amber-400 text-amber-200'
                  : 'hud-panel border-slate-500/60 text-slate-100 hover:border-amber-400'
              }`}
            >
              <Focus className="w-4 h-4" />
              <span>AIM</span>
            </button>

            {/* FIRE Button + Ammo readout */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onFireStart();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onFireEnd();
              }}
              onPointerCancel={onFireEnd}
              onPointerLeave={onFireEnd}
              className="chamfer-btn h-16 w-24 sm:w-28 bg-[#FF2E54] active:bg-[#ff5675] text-white font-bold flex flex-col items-center justify-center shadow-[0_0_20px_rgba(255,46,84,0.4)] cursor-pointer select-none"
            >
              <span className="font-display text-base tracking-wider leading-none">FIRE</span>
              <span className="font-mono-num text-xs mt-1 text-rose-100">
                {hud.ammo} / {hud.maxAmmo}
              </span>
            </button>
          </div>
          <div className="text-[10px] hidden sm:flex items-center gap-1.5" style={{ color: hud.activeWeaponColor }}>
            <span>{isRealistic ? 'واقعي' : 'خيال علمي'}</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-200">{hud.activeWeaponNameAr}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
