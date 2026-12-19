import { Check, Lock, X, Zap } from 'lucide-react';
import { computeWeaponStats, getUpgradeCost, WEAPON_ORDER, WEAPONS } from '../data/gameData';
import { SaveData, WeaponId } from '../types/game';

interface ArmoryModalProps {
  save: SaveData;
  onClose: () => void;
  onBuyWeapon: (wid: WeaponId) => void;
  onEquipWeapon: (wid: WeaponId) => void;
  onUpgradeWeapon: (wid: WeaponId, stat: 'damage' | 'fireRate' | 'mag') => void;
}

export function ArmoryModal({
  save,
  onClose,
  onBuyWeapon,
  onEquipWeapon,
  onUpgradeWeapon,
}: ArmoryModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#070e1c] border border-[#00D4FF]/35 chamfer-card flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="text-xl font-bold text-white">متجر الأسلحة والتطويرات</h2>
            <p className="text-xs text-slate-400">استخدم الرصيد المكتسب من المعارك لشراء وتطوير الترسانة</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-left">
              <div className="text-[10px] text-slate-400">الرصيد المتاح</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">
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

        {/* Weapons Grid */}
        <div className="sci-scroll overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {WEAPON_ORDER.map((wid) => {
            const w = WEAPONS[wid];
            const owned = save.unlockedWeapons.includes(wid);
            const equipped = save.selectedWeapon === wid;
            const up = save.upgrades[wid];
            const stats = computeWeaponStats(wid, up);

            const dmgCost = getUpgradeCost(wid, 'damage', up.damageLevel);
            const rateCost = getUpgradeCost(wid, 'fireRate', up.fireRateLevel);
            const magCost = getUpgradeCost(wid, 'mag', up.magLevel);

            return (
              <div
                key={wid}
                className="bg-[#0b1528] border border-white/10 p-4 flex flex-col gap-3"
                style={equipped ? { borderColor: w.color } : undefined}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 shrink-0" style={{ color: w.color }} />
                      <h3 className="font-bold text-base text-white">{w.nameAr}</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{w.roleAr}</p>
                  </div>
                  <div className="font-display text-[11px] uppercase tracking-wider text-slate-400">
                    {w.nameEn}
                  </div>
                </div>

                {/* Live Stats */}
                <div className="grid grid-cols-3 gap-2 text-center py-2 border-y border-white/10">
                  <div>
                    <div className="text-[10px] text-slate-400">الضرر</div>
                    <div className="font-mono-num text-sm font-bold text-white">{stats.damage}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الإطلاق / ث</div>
                    <div className="font-mono-num text-sm font-bold text-white">{stats.fireRate}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الذخيرة</div>
                    <div className="font-mono-num text-sm font-bold text-white">{stats.magSize}</div>
                  </div>
                </div>

                {owned ? (
                  <>
                    {/* Upgrade Tracks */}
                    <div className="space-y-2">
                      {(
                        [
                          { key: 'damage', label: 'قوة الضرر', level: up.damageLevel, cost: dmgCost },
                          { key: 'fireRate', label: 'سرعة الإطلاق', level: up.fireRateLevel, cost: rateCost },
                          { key: 'mag', label: 'سعة المخزن', level: up.magLevel, cost: magCost },
                        ] as const
                      ).map((track) => {
                        const maxed = track.level >= 3;
                        const canAfford = save.credits >= track.cost;
                        return (
                          <div key={track.key} className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="text-slate-300 w-24">{track.label}</span>
                              <div className="flex gap-1">
                                {[0, 1, 2].map((pip) => (
                                  <span
                                    key={pip}
                                    className="w-4 h-1.5"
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
                              onClick={() => onUpgradeWeapon(wid, track.key)}
                              className={`px-2.5 py-1 font-mono-num text-[11px] font-bold border transition-colors ${
                                maxed
                                  ? 'border-white/10 text-emerald-300 cursor-default'
                                  : canAfford
                                    ? 'border-amber-400/60 text-amber-300 hover:bg-amber-400/15 cursor-pointer'
                                    : 'border-white/10 text-slate-600 cursor-not-allowed'
                              }`}
                            >
                              {maxed ? 'أقصى حد' : `${track.cost}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onEquipWeapon(wid)}
                      className={`chamfer-btn mt-1 w-full py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        equipped
                          ? 'bg-white/10 text-white border border-white/25'
                          : 'bg-[#00D4FF] text-[#050912] hover:bg-[#3be0ff]'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>مجهّز حالياً</span>
                        </>
                      ) : (
                        <span>تجهيز السلاح</span>
                      )}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={save.credits < w.cost}
                    onClick={() => onBuyWeapon(wid)}
                    className={`chamfer-btn mt-auto w-full py-2.5 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                      save.credits >= w.cost
                        ? 'bg-amber-400 text-[#050912] hover:bg-amber-300 cursor-pointer'
                        : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    <span className="font-mono-num">شراء · {w.cost}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
