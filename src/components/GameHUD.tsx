import { Camera, CameraOff, ChevronLeft, ChevronRight, Compass, Crosshair, Pause, RotateCw, Volume2, VolumeX, Zap } from 'lucide-react';
import { WEAPON_ORDER, WEAPONS } from '../data/gameData';
import { MpPlayerInfo } from '../net/multiplayerClient';
import { HudSnapshot, WeaponId } from '../types/game';
import { CrosshairSVG } from './CrosshairSVG';

interface GameHUDProps {
  hud: HudSnapshot;
  unlockedWeapons: WeaponId[];
  muted: boolean;
  onFireStart: () => void;
  onFireEnd: () => void;
  onReload: () => void;
  onEmp: () => void;
  onSelectWeapon: (wid: WeaponId) => void;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleGyro: () => void;
  onRecenterAr: () => void;
  onStrafe: (dir: number) => void;
  mpPlayers?: MpPlayerInfo[];
  mpRoomCode?: string | null;
}

export function GameHUD({
  hud,
  unlockedWeapons,
  muted,
  onFireStart,
  onFireEnd,
  onReload,
  onEmp,
  onSelectWeapon,
  onPause,
  onToggleMute,
  onToggleCamera,
  onToggleGyro,
  onRecenterAr,
  onStrafe,
  mpPlayers,
  mpRoomCode,
}: GameHUDProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / hud.maxEnergy) * 100));
  const activeWeapon = WEAPONS[hud.weaponId];
  const waveText =
    hud.mode === 'survival' ? `الموجة ${hud.wave}` : `الموجة ${hud.wave} / ${hud.totalWaves}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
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

      {/* Boss Health Bar */}
      {hud.boss && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 w-[min(420px,82vw)] hud-panel-red px-4 py-2">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-bold text-rose-200">{hud.boss.nameAr}</span>
            <span className="font-mono-num text-rose-100">
              {hud.boss.shieldActive ? 'درع نشط · ' : ''}
              {hud.boss.hp} / {hud.boss.maxHp}
            </span>
          </div>
          <div className="w-full h-2.5 bg-black/70 overflow-hidden">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${(hud.boss.hp / hud.boss.maxHp) * 100}%`,
                backgroundColor: hud.boss.shieldActive ? '#00D4FF' : '#FF2E54',
              }}
            />
          </div>
        </div>
      )}

      {/* Top Perimeter Cluster */}
      <div className="fixed top-3 inset-x-3 flex items-start justify-between gap-2">
        {/* Top-Right (RTL start): Wave, Enemies, Score, Combo */}
        <div className="hud-panel chamfer-btn px-3.5 py-2 flex items-center gap-3.5">
          <div>
            <div className="text-[10px] text-slate-400">{waveText}</div>
            <div className="font-mono-num text-base font-bold text-white leading-tight">
              {hud.score.toLocaleString('en-US')}
            </div>
          </div>
          <div className="w-px h-7 bg-white/15" />
          <div>
            <div className="text-[10px] text-slate-400">الأعداء</div>
            <div className="font-mono-num text-base font-bold text-[#FF2E54] leading-tight">
              {hud.enemiesRemaining}
            </div>
          </div>
          {hud.combo > 1 && (
            <>
              <div className="w-px h-7 bg-white/15" />
              <div>
                <div className="text-[10px] text-amber-300">سلسلة</div>
                <div className="font-mono-num text-base font-bold text-amber-300 leading-tight">
                  ×{hud.combo}
                </div>
              </div>
            </>
          )}
          {mpRoomCode && mpPlayers && mpPlayers.length > 0 && (
            <>
              <div className="w-px h-7 bg-white/15 hidden sm:block" />
              <div className="hidden sm:flex items-center gap-2.5 text-[11px]">
                <span className="font-mono-num text-[#00D4FF] font-bold">#{mpRoomCode}</span>
                {mpPlayers.slice(0, 4).map((p) => (
                  <span key={p.id} className="flex items-center gap-1 text-slate-200">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="max-w-[64px] truncate">{p.name}</span>
                    <span className="font-mono-num text-amber-300">{p.score}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Top-Left (RTL end): Mini Tactical Radar + Quick Utility Controls */}
        <div className="flex items-start gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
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
              className="hud-panel p-2 text-slate-200 hover:border-[#00D4FF] transition-colors cursor-pointer"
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

          {/* Relative Radar */}
          <div className="hidden sm:flex relative w-20 h-20 rounded-full hud-panel items-center justify-center overflow-hidden">
            <svg viewBox="-50 -50 100 100" className="w-full h-full">
              <circle cx="0" cy="0" r="46" fill="none" stroke="rgba(0,212,255,0.22)" strokeWidth="1" />
              <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(0,212,255,0.16)" strokeWidth="1" />
              <path d="M0,0 L-22,-40 A46,46 0 0,1 22,-40 Z" fill="rgba(0,212,255,0.12)" />
              <circle cx="0" cy="0" r="3" fill="#00D4FF" />
              {hud.radarBlips.map((b) => {
                const bx = Math.sin(b.angle) * (b.distNorm * 41);
                const by = -Math.cos(b.angle) * (b.distNorm * 41);
                return (
                  <circle
                    key={b.id}
                    cx={bx}
                    cy={by}
                    r={b.type === 'boss' ? 4.8 : 2.8}
                    fill={b.charging ? '#FACC15' : '#FF2E54'}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter Cluster */}
      <div className="fixed bottom-3 inset-x-3 flex items-end justify-between gap-3">
        {/* Bottom-Right (RTL start): Health, Shield, Energy + Mobile Dodge Strafe */}
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={() => onStrafe(1)}
              onPointerUp={() => onStrafe(0)}
              onPointerCancel={() => onStrafe(0)}
              onPointerLeave={() => onStrafe(0)}
              aria-label="تفادي يمين"
              className="hud-panel px-3 py-1.5 text-slate-200 hover:border-[#00D4FF] active:bg-[#00D4FF]/25 cursor-pointer flex items-center gap-1 text-[11px]"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="hidden sm:inline">تفادي</span>
            </button>
            <button
              type="button"
              onPointerDown={() => onStrafe(-1)}
              onPointerUp={() => onStrafe(0)}
              onPointerCancel={() => onStrafe(0)}
              onPointerLeave={() => onStrafe(0)}
              aria-label="تفادي يسار"
              className="hud-panel px-3 py-1.5 text-slate-200 hover:border-[#00D4FF] active:bg-[#00D4FF]/25 cursor-pointer flex items-center gap-1 text-[11px]"
            >
              <span className="hidden sm:inline">تفادي</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
          <div className="hud-panel chamfer-btn p-3 w-48 sm:w-60 space-y-2">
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

        {/* Bottom-Center: Compact Weapon Switcher */}
        <div className="pointer-events-auto hidden md:flex items-center gap-1.5 hud-panel px-2 py-1.5">
          {WEAPON_ORDER.map((wid, idx) => {
            const w = WEAPONS[wid];
            const owned = unlockedWeapons.includes(wid);
            const active = hud.weaponId === wid;
            return (
              <button
                key={wid}
                type="button"
                disabled={!owned}
                onClick={() => onSelectWeapon(wid)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#050912]'
                    : owned
                      ? 'text-slate-200 hover:bg-white/10'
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
          <div className="flex md:hidden items-center gap-1 hud-panel px-1.5 py-1">
            {WEAPON_ORDER.filter((id) => unlockedWeapons.includes(id)).map((wid) => {
              const w = WEAPONS[wid];
              const active = hud.weaponId === wid;
              return (
                <button
                  key={wid}
                  type="button"
                  onClick={() => onSelectWeapon(wid)}
                  className="px-2 py-1 text-[11px] font-bold transition-colors"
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
          <div className="text-[10px] text-slate-300 hidden sm:block">
            {activeWeapon.nameAr}
          </div>
        </div>
      </div>
    </div>
  );
}
