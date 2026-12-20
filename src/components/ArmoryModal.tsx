import { useState } from 'react';
import { Check, Crosshair, Flame, Lock, Shield, Sparkles, X, Zap } from 'lucide-react';
import { computeWeaponStats, getUpgradeCost, WEAPON_ORDER, WEAPONS } from '../data/gameData';
import { LoadoutMode, SaveData, WeaponId } from '../types/game';
import { RealisticArmoryPanel } from './RealisticArmoryPanel';
import { WeaponPreview3D } from './WeaponPreview3D';

interface ArmoryModalProps {
  save: SaveData;
  initialTab?: LoadoutMode;
  onClose: () => void;
  onBuyWeapon: (wid: WeaponId) => void;
  onEquipWeapon: (wid: WeaponId) => void;
  onUpgradeWeapon: (wid: WeaponId, stat: 'damage' | 'fireRate' | 'mag') => void;
  onBuyRealisticWeapon: (weaponId: string) => void;
  onEquipRealisticWeapon: (weaponId: string) => void;
  onUpgradeRealisticWeapon: (weaponId: string, stat: 'damage' | 'fireRate' | 'mag') => void;
}

export function ArmoryModal({
  save,
  initialTab,
  onClose,
  onBuyWeapon,
  onEquipWeapon,
  onUpgradeWeapon,
  onBuyRealisticWeapon,
  onEquipRealisticWeapon,
  onUpgradeRealisticWeapon,
}: ArmoryModalProps) {
  const [activeTab, setActiveTab] = useState<LoadoutMode>(initialTab ?? save.activeLoadout);
  const [inspectId, setInspectId] = useState<WeaponId>(save.selectedWeapon);

  const w = WEAPONS[inspectId];
  const owned = save.unlockedWeapons.includes(inspectId);
  const equipped = save.activeLoadout === 'scifi' && save.selectedWeapon === inspectId;
  const up = save.upgrades[inspectId];
  const stats = computeWeaponStats(inspectId, up);

  const dmgCost = getUpgradeCost(inspectId, 'damage', up.damageLevel);
  const rateCost = getUpgradeCost(inspectId, 'fireRate', up.fireRateLevel);
  const magCost = getUpgradeCost(inspectId, 'mag', up.magLevel);

  const perkBadges: string[] = [];
  if (stats.pellets > 1) perkBadges.push(`${stats.pellets} شظايا / طلقة`);
  if (stats.piercing) perkBadges.push('اختراق الصفوف');
  if (stats.splashRadius > 0) perkBadges.push(`انفجار ${stats.splashRadius}م`);
  if (stats.chainCount > 0) perkBadges.push(`صعق ${stats.chainCount} أهداف`);
  if (perkBadges.length === 0) perkBadges.push('دقة عالية');

  const isRealistic = activeTab === 'realistic';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-3 sm:p-5">
      <div
        className={`w-full max-w-5xl max-h-[94vh] chamfer-card flex flex-col overflow-hidden border transition-colors ${
          isRealistic
            ? 'bg-[#0d120e] border-[#d4a359]/45'
            : 'bg-[#070e1c] border-[#00D4FF]/35'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-3.5 border-b shrink-0 ${
            isRealistic ? 'border-[#6b8f55]/30' : 'border-white/10'
          }`}
        >
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {isRealistic
                ? 'متجر الأسلحة الواقعية | REALISTIC ARMORY'
                : 'متجر أسلحة الخيال العلمي'}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              {isRealistic
                ? '40 سلاحاً واقعياً من حزمة Quaternius (OBJ + MTL) · نظام مستوى وXP وترقيات مستقل'
                : '7 أسلحة حقيقية بنماذج GLB · اشترِ وجهّز وطوّر ترسانتك (حفظ تلقائي)'}
            </p>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <div
              className={`text-left px-3 py-1 border ${
                isRealistic
                  ? 'bg-[#141b15] border-[#d4a359]/45'
                  : 'bg-[#0b1528] border-amber-400/35'
              }`}
            >
              <div className="text-[10px] text-slate-400">الرصيد المتاح</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-amber-300 leading-tight">
                {save.credits.toLocaleString('en-US')}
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
        </div>

        {/* Two Independent Shop Category Tabs */}
        <div
          className={`grid grid-cols-2 border-b shrink-0 ${
            isRealistic ? 'border-[#6b8f55]/30 bg-[#0a0e0b]' : 'border-white/10 bg-[#050a16]'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('scifi')}
            className={`py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'scifi'
                ? 'bg-[#0b1528] text-[#00D4FF] border-[#00D4FF]'
                : 'text-slate-400 border-transparent hover:text-slate-200'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>متجر أسلحة الخيال العلمي</span>
            <span className="hidden sm:inline text-[10px] font-mono-num opacity-75">
              ({save.unlockedWeapons.length}/7)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('realistic')}
            className={`py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'realistic'
                ? 'bg-[#141b15] text-[#d4a359] border-[#d4a359]'
                : 'text-slate-400 border-transparent hover:text-stone-200'
            }`}
          >
            <Crosshair className="w-4 h-4 shrink-0" />
            <span>متجر الأسلحة الواقعية</span>
            <span className="hidden sm:inline text-[10px] font-mono-num opacity-75">
              ({save.unlockedRealistic.length}/40)
            </span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="sci-scroll overflow-y-auto p-4 sm:p-5 space-y-4">
          {isRealistic ? (
            <RealisticArmoryPanel
              save={save}
              onBuyWeapon={onBuyRealisticWeapon}
              onEquipWeapon={onEquipRealisticWeapon}
              onUpgradeWeapon={onUpgradeRealisticWeapon}
            />
          ) : (
            <>
          {/* Featured 3D Showcase + Stats + Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-[#0b1528] border border-white/10 p-3.5 sm:p-4">
            {/* Live Rotating 3D GLB Preview */}
            <div className="lg:col-span-6 flex flex-col gap-2">
              <WeaponPreview3D weaponId={inspectId} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  className="px-2 py-0.5 font-bold text-[#050912]"
                  style={{ backgroundColor: w.color }}
                >
                  {w.typeAr}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {perkBadges.map((b) => (
                    <span
                      key={b}
                      className="px-2 py-0.5 bg-white/5 border border-white/10 text-slate-200"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Weapon Details + Upgrades + Buy/Equip */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <Zap className="w-5 h-5 shrink-0" style={{ color: w.color }} />
                      <span>{w.nameAr}</span>
                    </h3>
                    <div className="font-display text-xs uppercase tracking-wider text-slate-400">
                      {w.nameEn}
                    </div>
                  </div>
                  <div
                    className={`px-2.5 py-1 text-xs font-bold border ${
                      equipped
                        ? 'border-emerald-400/60 text-emerald-300 bg-emerald-400/10'
                        : owned
                          ? 'border-[#00D4FF]/50 text-[#00D4FF] bg-[#00D4FF]/10'
                          : 'border-amber-400/50 text-amber-300 bg-amber-400/10'
                    }`}
                  >
                    {equipped ? 'مجهّز الآن' : owned ? 'مملوك' : `${w.cost} رصيد`}
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">{w.roleAr}</p>
              </div>

              {/* Numeric Stats Grid */}
              <div className="grid grid-cols-4 gap-2 text-center py-2.5 border-y border-white/10 bg-[#070e1c]/60">
                <div>
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3 text-rose-400" />
                    الضرر
                  </div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white">
                    {stats.pellets > 1 ? `${stats.damage}×${stats.pellets}` : stats.damage}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">الإطلاق / ث</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white">{stats.fireRate}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">الذخيرة</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white">{stats.magSize}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">الشحن</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white">
                    {stats.reloadTime.toFixed(1)}ث
                  </div>
                </div>
              </div>

              {owned ? (
                <div className="space-y-3">
                  {/* Upgrade Tracks */}
                  <div className="space-y-2">
                    {(
                      [
                        { key: 'damage', label: 'قوة الضرر (+20%)', level: up.damageLevel, cost: dmgCost },
                        { key: 'fireRate', label: 'سرعة الإطلاق (+14%)', level: up.fireRateLevel, cost: rateCost },
                        { key: 'mag', label: 'سعة المخزن (+20%)', level: up.magLevel, cost: magCost },
                      ] as const
                    ).map((track) => {
                      const maxed = track.level >= 3;
                      const canAfford = save.credits >= track.cost;
                      return (
                        <div key={track.key} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2.5">
                            <span className="text-slate-200 w-32">{track.label}</span>
                            <div className="flex gap-1">
                              {[0, 1, 2].map((pip) => (
                                <span
                                  key={pip}
                                  className="w-5 h-2"
                                  style={{
                                    backgroundColor:
                                      pip < track.level ? w.color : 'rgba(255,255,255,0.14)',
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={maxed || !canAfford}
                            onClick={() => onUpgradeWeapon(inspectId, track.key)}
                            className={`px-3 py-1 font-mono-num text-[11px] font-bold border transition-colors ${
                              maxed
                                ? 'border-emerald-400/30 text-emerald-300 cursor-default'
                                : canAfford
                                  ? 'border-amber-400/70 text-amber-300 hover:bg-amber-400/20 cursor-pointer'
                                  : 'border-white/10 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {maxed ? 'مكتمل' : `تطوير · ${track.cost}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Equip Action */}
                  <button
                    type="button"
                    onClick={() => onEquipWeapon(inspectId)}
                    className={`chamfer-btn w-full py-2.5 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/60'
                        : 'bg-[#00D4FF] text-[#050912] hover:bg-[#3be0ff]'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>مجهّز حالياً في المعركة</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-4 h-4" />
                        <span>تجهيز السلاح في يدي</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-2 mt-auto">
                  {save.credits < w.cost && (
                    <div className="text-[11px] text-rose-300 text-center">
                      ينقصك{' '}
                      <span className="font-mono-num font-bold">
                        {(w.cost - save.credits).toLocaleString('en-US')}
                      </span>{' '}
                      رصيد لفتح هذا السلاح — أكمل الموجات لجمع الرصيد
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={save.credits < w.cost}
                    onClick={() => onBuyWeapon(inspectId)}
                    className={`chamfer-btn w-full py-3 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                      save.credits >= w.cost
                        ? 'bg-amber-400 text-[#050912] hover:bg-amber-300 cursor-pointer'
                        : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {save.credits >= w.cost ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    <span className="font-mono-num">
                      شراء وتجهيز · {w.cost.toLocaleString('en-US')}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* All 7 Weapons Selector Strip (real pack preview renders for fast browsing) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-300">
                اختر سلاحاً لمعاينة نموذجه ثلاثي الأبعاد ({save.unlockedWeapons.length} / {WEAPON_ORDER.length} مفتوح)
              </h4>
              <span className="text-[10px] text-slate-500">مفاتيح 1–7 للتبديل أثناء اللعب</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {WEAPON_ORDER.map((wid, idx) => {
                const item = WEAPONS[wid];
                const isOwned = save.unlockedWeapons.includes(wid);
                const isEquipped = save.activeLoadout === 'scifi' && save.selectedWeapon === wid;
                const isSelected = inspectId === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => setInspectId(wid)}
                    className={`text-right p-2 bg-[#0b1528] border transition-colors cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'border-white ring-1 ring-white/40'
                        : isEquipped
                          ? 'border-emerald-400/70'
                          : 'border-white/10 hover:border-white/30'
                    }`}
                    style={isSelected ? { borderColor: item.color } : undefined}
                  >
                    <div className="relative aspect-[4/3] w-full bg-[#050912] overflow-hidden border border-white/5">
                      <img
                        src={item.previewUrl}
                        alt={item.nameAr}
                        className={`w-full h-full object-contain ${isOwned ? '' : 'opacity-65 grayscale-[35%]'}`}
                      />
                      <span className="absolute top-1 right-1 px-1 text-[9px] font-mono-num bg-black/75 text-slate-200">
                        {idx + 1}
                      </span>
                      {isEquipped && (
                        <span className="absolute bottom-1 left-1 px-1 text-[9px] font-bold bg-emerald-500 text-[#050912]">
                          مجهّز
                        </span>
                      )}
                      {!isOwned && (
                        <span className="absolute bottom-1 left-1 p-0.5 bg-black/80 text-amber-300">
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-white truncate">{item.nameAr}</div>
                    <div className="text-[10px] font-mono-num text-amber-300">
                      {isOwned ? 'مملوك' : `${item.cost}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
