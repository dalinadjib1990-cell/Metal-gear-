import { useMemo, useState } from 'react';
import { Award, Check, Crosshair, Flame, Lock, Shield, Sparkles, Target } from 'lucide-react';
import { getLevelFromXp } from '../data/gameData';
import {
  computeRealisticStats,
  getRealisticUpgradeCost,
  getRealisticWeapon,
  REALISTIC_CATEGORIES,
  REALISTIC_WEAPONS,
  RealisticCategory,
} from '../data/realisticWeapons';
import { SaveData } from '../types/game';
import { RealisticWeaponPreview3D } from './RealisticWeaponPreview3D';

interface RealisticArmoryPanelProps {
  save: SaveData;
  onBuyWeapon: (weaponId: string) => void;
  onEquipWeapon: (weaponId: string) => void;
  onUpgradeWeapon: (weaponId: string, stat: 'damage' | 'fireRate' | 'mag') => void;
}

const DEFAULT_UPGRADE = { damageLevel: 0, fireRateLevel: 0, magLevel: 0 };

export function RealisticArmoryPanel({
  save,
  onBuyWeapon,
  onEquipWeapon,
  onUpgradeWeapon,
}: RealisticArmoryPanelProps) {
  const [category, setCategory] = useState<RealisticCategory | 'all'>('all');
  const [inspectId, setInspectId] = useState<string>(save.selectedRealistic || 'Pistol_1');

  const lvl = getLevelFromXp(save.xp);
  const w = getRealisticWeapon(inspectId);
  const owned = save.unlockedRealistic.includes(w.id);
  const equipped = save.activeLoadout === 'realistic' && save.selectedRealistic === w.id;
  const up = save.realisticUpgrades[w.id] ?? DEFAULT_UPGRADE;
  const stats = computeRealisticStats(w.id, up);

  const levelUnlocked = lvl.level >= w.requiredLevel;
  const canAfford = save.credits >= w.cost;
  const canBuy = !owned && levelUnlocked && canAfford;

  const dmgCost = getRealisticUpgradeCost(w.id, 'damage', up.damageLevel);
  const rateCost = getRealisticUpgradeCost(w.id, 'fireRate', up.fireRateLevel);
  const magCost = getRealisticUpgradeCost(w.id, 'mag', up.magLevel);

  const filteredWeapons = useMemo(
    () =>
      category === 'all'
        ? REALISTIC_WEAPONS
        : REALISTIC_WEAPONS.filter((item) => item.category === category),
    [category],
  );

  const perkBadges: string[] = [];
  if (stats.pellets > 1) perkBadges.push(`${stats.pellets} شظايا / طلقة`);
  if (stats.piercing) perkBadges.push('اختراق الدروع');
  if (stats.range >= 120) perkBadges.push('مدى قنص بعيد');
  if (stats.fireRate >= 8) perkBadges.push('إطلاق سريع');
  if (perkBadges.length === 0) perkBadges.push('تكتيكي متوازن');

  return (
    <div className="space-y-4">
      {/* Military RPG Level & XP Progression Banner */}
      <div className="bg-[#141b15] border border-[#6b8f55]/45 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 bg-[#222d22] border border-[#d4a359]/60 flex flex-col items-center justify-center shrink-0">
            <Award className="w-4 h-4 text-[#d4a359]" />
            <span className="font-mono-num text-[11px] font-bold text-[#f2e2c4] leading-none">
              LV {lvl.level}
            </span>
          </div>
          <div className="flex-1 min-w-[160px] max-w-sm">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-[#c5d4b6] font-semibold">تقدّم الجندي (XP)</span>
              <span className="font-mono-num text-[#d4a359]">
                {lvl.currentXp.toLocaleString('en-US')} / {lvl.nextLevelXp.toLocaleString('en-US')}
              </span>
            </div>
            <div className="h-2 bg-[#0a0e0b] border border-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-[#d4a359] to-[#6b8f55] transition-[width] duration-300"
                style={{ width: `${Math.round(lvl.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-[#0d120e] border border-[#d4a359]/35 px-3 py-1.5 text-center">
            <div className="text-[10px] text-stone-400">مفتوح</div>
            <div className="font-mono-num text-sm font-bold text-[#c5d4b6]">
              {save.unlockedRealistic.length} / {REALISTIC_WEAPONS.length}
            </div>
          </div>
          <div className="bg-[#0d120e] border border-[#6b8f55]/40 px-3 py-1.5 text-center">
            <div className="text-[10px] text-stone-400">الحالة</div>
            <div className="text-xs font-bold text-[#d4a359]">
              {save.activeLoadout === 'realistic' ? 'عتاد واقعي نشط' : 'عتاد خيال علمي نشط'}
            </div>
          </div>
        </div>
      </div>

      {/* Featured 3D OBJ+MTL Showcase + Details + Buy/Equip/Upgrades */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-[#141b15] border border-[#6b8f55]/35 p-3.5 sm:p-4">
        {/* Live 3D OBJ+MTL Viewer */}
        <div className="lg:col-span-6 flex flex-col gap-2">
          <RealisticWeaponPreview3D weaponId={w.id} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span
              className="px-2 py-0.5 font-bold text-[#0d120e]"
              style={{ backgroundColor: w.color }}
            >
              {w.categoryAr}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {perkBadges.map((badge) => (
                <span
                  key={badge}
                  className="px-2 py-0.5 bg-[#0d120e] border border-[#6b8f55]/30 text-[#d8e0d0]"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Weapon Specs & Actions */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xl font-bold text-[#f4f1ea] flex items-center gap-2">
                  <Target className="w-5 h-5 shrink-0 text-[#d4a359]" />
                  <span>{w.nameAr}</span>
                </h3>
                <div className="font-display text-xs uppercase tracking-wider text-stone-400">
                  {w.nameEn}
                </div>
              </div>
              <div
                className={`px-2.5 py-1 text-xs font-bold border shrink-0 ${
                  equipped
                    ? 'border-[#6b8f55] text-[#c5e0a8] bg-[#6b8f55]/20'
                    : owned
                      ? 'border-[#d4a359]/60 text-[#e8c682] bg-[#d4a359]/10'
                      : !levelUnlocked
                        ? 'border-rose-500/50 text-rose-300 bg-rose-950/40'
                        : 'border-amber-400/50 text-amber-300 bg-amber-400/10'
                }`}
              >
                {equipped
                  ? 'مجهّز الآن'
                  : owned
                    ? 'مملوك'
                    : !levelUnlocked
                      ? `يتطلب مستوى ${w.requiredLevel}`
                      : `${w.cost.toLocaleString('en-US')} رصيد`}
              </div>
            </div>
            <p className="text-xs sm:text-sm text-stone-300 mt-1.5 leading-relaxed">{w.roleAr}</p>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-5 gap-1.5 text-center py-2.5 border-y border-white/10 bg-[#0d120e]/80">
            <div>
              <div className="text-[10px] text-stone-400 flex items-center justify-center gap-0.5">
                <Flame className="w-3 h-3 text-[#e07a3f]" />
                الضرر
              </div>
              <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">
                {stats.pellets > 1 ? `${stats.damage}×${stats.pellets}` : stats.damage}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">سرعة / ث</div>
              <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">{stats.fireRate}</div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">المخزن</div>
              <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">{stats.magSize}</div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">التلقيم</div>
              <div className="font-mono-num text-sm font-bold text-[#f4f1ea]">
                {stats.reloadTime.toFixed(1)}ث
              </div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">المدى</div>
              <div className="font-mono-num text-sm font-bold text-[#d4a359]">{stats.range}م</div>
            </div>
          </div>

          {owned ? (
            <div className="space-y-3">
              {/* 3-Track Military Upgrades */}
              <div className="space-y-2">
                {(
                  [
                    { key: 'damage', label: 'عيار الضرر (+18%)', level: up.damageLevel, cost: dmgCost },
                    { key: 'fireRate', label: 'آلية الإطلاق (+13%)', level: up.fireRateLevel, cost: rateCost },
                    { key: 'mag', label: 'سعة المخزن (+20%)', level: up.magLevel, cost: magCost },
                  ] as const
                ).map((track) => {
                  const maxed = track.level >= 3;
                  const affordable = save.credits >= track.cost;
                  return (
                    <div key={track.key} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="text-stone-200 w-32">{track.label}</span>
                        <div className="flex gap-1">
                          {[0, 1, 2].map((pip) => (
                            <span
                              key={pip}
                              className="w-5 h-2"
                              style={{
                                backgroundColor:
                                  pip < track.level ? '#d4a359' : 'rgba(255,255,255,0.12)',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={maxed || !affordable}
                        onClick={() => onUpgradeWeapon(w.id, track.key)}
                        className={`px-3 py-1 font-mono-num text-[11px] font-bold border transition-colors ${
                          maxed
                            ? 'border-[#6b8f55]/50 text-[#b7d996] cursor-default'
                            : affordable
                              ? 'border-[#d4a359]/70 text-[#f2d08b] hover:bg-[#d4a359]/20 cursor-pointer'
                              : 'border-white/10 text-stone-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'مكتمل' : `تطوير · ${track.cost}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Equip Realistic Weapon in Hands */}
              <button
                type="button"
                onClick={() => onEquipWeapon(w.id)}
                className={`chamfer-btn w-full py-2.5 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-[#6b8f55]/30 text-[#d8f0be] border border-[#6b8f55]'
                    : 'bg-[#d4a359] text-[#0d120e] hover:bg-[#e6ba73]'
                }`}
              >
                {equipped ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>مجهّز حالياً في يدك</span>
                  </>
                ) : (
                  <>
                    <Shield className="w-4 h-4" />
                    <span>تجهيز السلاح الواقعي في المعركة</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-2 mt-auto">
              {!levelUnlocked && (
                <div className="text-[11px] text-rose-300 text-center bg-rose-950/35 border border-rose-500/30 py-1.5 px-2">
                  مقفل — ارفع مستواك إلى <span className="font-mono-num font-bold">LV {w.requiredLevel}</span> (مستواك الحالي LV {lvl.level})
                </div>
              )}
              {levelUnlocked && !canAfford && (
                <div className="text-[11px] text-amber-300 text-center">
                  ينقصك{' '}
                  <span className="font-mono-num font-bold">
                    {(w.cost - save.credits).toLocaleString('en-US')}
                  </span>{' '}
                  رصيد لشراء هذا السلاح
                </div>
              )}
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => onBuyWeapon(w.id)}
                className={`chamfer-btn w-full py-3 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                  canBuy
                    ? 'bg-[#d4a359] text-[#0d120e] hover:bg-[#e6ba73] cursor-pointer'
                    : 'bg-white/5 text-stone-500 border border-white/10 cursor-not-allowed'
                }`}
              >
                {canBuy ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span className="font-mono-num">
                  {!levelUnlocked
                    ? `يتطلب مستوى ${w.requiredLevel}`
                    : `شراء وتجهيز · ${w.cost.toLocaleString('en-US')}`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {REALISTIC_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#d4a359] text-[#0d120e] border-[#d4a359]'
                    : 'bg-[#141b15] text-stone-300 border-white/10 hover:border-[#d4a359]/50'
                }`}
              >
                {cat.labelAr}
              </button>
            );
          })}
        </div>
        <span className="text-[10px] text-stone-400">
          اعرض {filteredWeapons.length} سلاحاً · مفاتيح 1–7 للتبديل أثناء القتال
        </span>
      </div>

      {/* 40 Realistic Weapons Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
        {filteredWeapons.map((item) => {
          const isOwned = save.unlockedRealistic.includes(item.id);
          const isEquipped =
            save.activeLoadout === 'realistic' && save.selectedRealistic === item.id;
          const isSelected = inspectId === item.id;
          const isLvlOk = lvl.level >= item.requiredLevel;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setInspectId(item.id)}
              className={`text-right p-2.5 bg-[#141b15] border transition-colors cursor-pointer flex flex-col gap-1.5 ${
                isSelected
                  ? 'border-[#d4a359] bg-[#1e281f]'
                  : isEquipped
                    ? 'border-[#6b8f55]'
                    : 'border-white/10 hover:border-[#d4a359]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="px-1.5 py-0.5 bg-[#0d120e] text-[#c5d4b6] font-semibold">
                  {item.categoryAr}
                </span>
                <span
                  className={`font-mono-num px-1.5 py-0.5 font-bold ${
                    isEquipped
                      ? 'bg-[#6b8f55] text-[#0d120e]'
                      : isOwned
                        ? 'bg-[#d4a359]/20 text-[#e8c682]'
                        : !isLvlOk
                          ? 'bg-rose-950/70 text-rose-300'
                          : 'bg-black/50 text-amber-300'
                  }`}
                >
                  {isEquipped ? 'مجهّز' : isOwned ? 'مملوك' : `LV ${item.requiredLevel}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 mt-0.5">
                <Crosshair className="w-3.5 h-3.5 shrink-0" style={{ color: item.color }} />
                <div className="text-xs font-bold text-[#f4f1ea] truncate">{item.nameAr}</div>
              </div>

              <div className="text-[10px] font-display uppercase tracking-wide text-stone-400 truncate">
                {item.nameEn}
              </div>

              <div className="mt-auto pt-1 border-t border-white/10 flex items-center justify-between text-[10px] font-mono-num">
                <span className="text-stone-300">
                  DMG {item.pellets > 1 ? `${item.damage}×${item.pellets}` : item.damage}
                </span>
                <span className={isOwned ? 'text-[#9ec57c]' : isLvlOk ? 'text-amber-300' : 'text-rose-300'}>
                  {isOwned ? (
                    'جاهز'
                  ) : (
                    <span className="inline-flex items-center gap-0.5">
                      {!isLvlOk && <Lock className="w-2.5 h-2.5" />}
                      {item.cost.toLocaleString('en-US')}
                    </span>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
