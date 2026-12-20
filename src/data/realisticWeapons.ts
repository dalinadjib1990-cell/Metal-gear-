import { ComputedWeaponStats, WeaponUpgradeState } from '../types/game';

export type RealisticCategory =
  | 'pistol'
  | 'revolver'
  | 'smg'
  | 'assault'
  | 'bullpup'
  | 'shotgun'
  | 'sniper';

export interface RealisticWeaponConfig {
  id: string;
  nameAr: string;
  nameEn: string;
  category: RealisticCategory;
  categoryAr: string;
  roleAr: string;
  objUrl: string;
  mtlUrl: string;
  requiredLevel: number;
  cost: number;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  pellets: number;
  spread: number;
  piercing: boolean;
  recoil: number;
  fpsLength: number;
  fpsOffset: [number, number, number];
  muzzleHeightRatio: number;
  flashScale: number;
  soundProfile: 'laser' | 'electric' | 'plasma' | 'boss';
  color: string;
  colorHex: number;
}

export const REALISTIC_CATEGORIES: Array<{ id: RealisticCategory | 'all'; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل (40)' },
  { id: 'pistol', labelAr: 'مسدسات' },
  { id: 'revolver', labelAr: 'دوّارة' },
  { id: 'smg', labelAr: 'رشاش خفيف' },
  { id: 'assault', labelAr: 'بنادق هجومية' },
  { id: 'bullpup', labelAr: 'بولباب' },
  { id: 'shotgun', labelAr: 'شوتغن' },
  { id: 'sniper', labelAr: 'قنص' },
];

const BASE = '/models/realistic';

const raw = (
  id: string,
  nameAr: string,
  nameEn: string,
  category: RealisticCategory,
  categoryAr: string,
  roleAr: string,
  requiredLevel: number,
  cost: number,
  damage: number,
  fireRate: number,
  magSize: number,
  reloadTime: number,
  range: number,
  pellets: number,
  spread: number,
  piercing: boolean,
  recoil: number,
  fpsLength: number,
  muzzleHeightRatio: number,
  flashScale: number,
  soundProfile: 'laser' | 'electric' | 'plasma' | 'boss',
  color: string,
  colorHex: number,
  fpsOffset: [number, number, number] = [0.0, -0.02, -0.02],
): RealisticWeaponConfig => ({
  id,
  nameAr,
  nameEn,
  category,
  categoryAr,
  roleAr,
  objUrl: `${BASE}/${id}.obj`,
  mtlUrl: `${BASE}/${id}.mtl`,
  requiredLevel,
  cost,
  damage,
  fireRate,
  magSize,
  reloadTime,
  range,
  pellets,
  spread,
  piercing,
  recoil,
  fpsLength,
  fpsOffset,
  muzzleHeightRatio,
  flashScale,
  soundProfile,
  color,
  colorHex,
});

/**
 * All 40 realistic weapons from the imported Quaternius Ultimate Gun Pack (OBJ + MTL).
 * Barrel orientation verified across all 40 files: +X rotated by +PI/2 aims down -Z.
 */
export const REALISTIC_WEAPONS: RealisticWeaponConfig[] = [
  // ---- Pistols (6) ----
  raw('Pistol_1', 'مسدس خدمة M9', 'Service Pistol M9', 'pistol', 'مسدس', 'مسدس أساسي موثوق وخفيف للقتال القريب والمتوسط', 1, 0, 26, 4.8, 15, 1.25, 68, 1, 0, false, 0.032, 0.44, 0.24, 0.26, 'laser', '#D4A359', 0xd4a359, [0.02, -0.01, -0.04]),
  raw('Pistol_2', 'مسدس تكتيكي G17', 'Tactical G17', 'pistol', 'مسدس', 'مخزن أوسع ومعدل إطلاق أسرع للاشتباكات السريعة', 1, 180, 29, 5.4, 18, 1.2, 70, 1, 0, false, 0.03, 0.45, 0.24, 0.26, 'laser', '#D4A359', 0xd4a359, [0.02, -0.01, -0.04]),
  raw('Pistol_3', 'مسدس ثقيل .45', 'Heavy .45 ACP', 'pistol', 'مسدس', 'عيار ثقيل بضرر عالٍ وارتداد متوسط', 2, 320, 40, 4.1, 12, 1.35, 72, 1, 0, false, 0.045, 0.46, 0.24, 0.3, 'laser', '#E0B162', 0xe0b162, [0.02, -0.01, -0.04]),
  raw('Pistol_4', 'مسدس عمليات خاصة', 'SpecOps Pistol', 'pistol', 'مسدس', 'ثبات ممتاز ودقة عالية عند التصويب المباشر', 2, 420, 44, 4.6, 16, 1.25, 78, 1, 0, false, 0.038, 0.48, 0.24, 0.28, 'laser', '#E0B162', 0xe0b162, [0.02, -0.01, -0.04]),
  raw('Pistol_5', 'مسدس مهام سرية', 'Compact Covert', 'pistol', 'مسدس', 'سرعة سحب وتلقيم فائقة للمواجهات المباغتة', 3, 520, 48, 5.2, 17, 1.1, 76, 1, 0, false, 0.036, 0.46, 0.24, 0.28, 'laser', '#E5BC70', 0xe5bc70, [0.02, -0.01, -0.04]),
  raw('Pistol_6', 'مسدس نخبة إيجل', 'Desert Heavy', 'pistol', 'مسدس', 'قوة إيقاف مدمّرة تخترق الدروع الخفيفة', 4, 680, 68, 3.2, 9, 1.45, 82, 1, 0, true, 0.068, 0.52, 0.24, 0.38, 'plasma', '#F59E0B', 0xf59e0b, [0.02, -0.01, -0.04]),

  // ---- Revolvers (5) ----
  raw('Revolver_1', 'مسدس دوّار كلاسيك', 'Classic Revolver', 'revolver', 'دوّار', 'أسطوانة 6 طلقات بضرر مرتفع ودقة ثابتة', 1, 260, 56, 2.1, 6, 1.65, 78, 1, 0, false, 0.062, 0.48, 0.25, 0.36, 'plasma', '#C89D5C', 0xc89d5c, [0.02, -0.01, -0.04]),
  raw('Revolver_2', 'دوّار ماغنوم .357', 'Magnum .357', 'revolver', 'دوّار', 'طلقة قوية توقف الخصوم بضربتين في المتوسط', 2, 420, 66, 2.0, 6, 1.7, 84, 1, 0, false, 0.072, 0.5, 0.25, 0.38, 'plasma', '#D4A359', 0xd4a359, [0.02, -0.01, -0.04]),
  raw('Revolver_3', 'دوّار ماسورة طويلة', 'Long Barrel .44', 'revolver', 'دوّار', 'مدى بعيد واختراق دقيق للأهداف المدرّعة', 3, 590, 78, 1.85, 6, 1.75, 92, 1, 0, true, 0.082, 0.56, 0.25, 0.42, 'boss', '#E5B869', 0xe5b869, [0.02, -0.01, -0.04]),
  raw('Revolver_4', 'دوّار تكتيكي', 'Tactical Revolver', 'revolver', 'دوّار', 'ارتداد متوازن مع سرعة تلقيم محسّنة', 5, 790, 86, 2.25, 6, 1.5, 88, 1, 0, true, 0.076, 0.54, 0.25, 0.42, 'boss', '#F59E0B', 0xf59e0b, [0.02, -0.01, -0.04]),
  raw('Revolver_5', 'دوّار النخبة .500', 'Elite .500 Magnum', 'revolver', 'دوّار', 'أقوى مسدس دوّار بضرر خارق ينسف الأعداء المدرّعين', 7, 1180, 128, 1.65, 5, 1.85, 96, 1, 0, true, 0.105, 0.58, 0.25, 0.48, 'boss', '#FBBF24', 0xfbbf24, [0.02, -0.01, -0.04]),

  // ---- Submachine Guns (5) ----
  raw('SubmachineGun_1', 'رشاش خفيف MP5', 'Compact SMG MP5', 'smg', 'رشاش خفيف', 'سرعة إطلاق عالية للمسافات القريبة والمتوسطة', 2, 390, 22, 8.8, 30, 1.45, 62, 1, 0.012, false, 0.024, 0.62, 0.18, 0.28, 'electric', '#B5C29B', 0xb5c29b),
  raw('SubmachineGun_2', 'رشاش تكتيكي UMP', 'Tactical UMP', 'smg', 'رشاش خفيف', 'ضرر أعلى ومعدل إطلاق متزن بمدى أطول', 2, 510, 28, 7.2, 26, 1.5, 68, 1, 0.01, false, 0.028, 0.64, 0.18, 0.3, 'electric', '#C2CFA8', 0xc2cfa8),
  raw('SubmachineGun_3', 'رشاش سريع UZI', 'Rapid Micro SMG', 'smg', 'رشاش خفيف', 'مطر من الرصاص السريع لتصفية الكشافة فوراً', 3, 640, 21, 10.6, 36, 1.5, 56, 1, 0.02, false, 0.026, 0.52, 0.22, 0.28, 'electric', '#A8B88E', 0xa8b88e),
  raw('SubmachineGun_4', 'رشاش هجومي MP7', 'Assault PDW MP7', 'smg', 'رشاش خفيف', 'اختراق جيد للدروع مع ثبات عالٍ أثناء الحركة', 4, 820, 32, 8.5, 32, 1.4, 72, 1, 0.01, false, 0.025, 0.6, 0.2, 0.3, 'electric', '#D1DDB8', 0xd1ddb8),
  raw('SubmachineGun_5', 'رشاش ثقيل P90-X', 'Heavy Vector SMG', 'smg', 'رشاش خفيف', 'مخزن ضخم وسرعة إطلاق فائقة للموجات الكثيفة', 5, 1040, 35, 9.6, 44, 1.65, 74, 1, 0.012, false, 0.027, 0.66, 0.19, 0.32, 'electric', '#D9E5C0', 0xd9e5c0),

  // ---- Assault Rifles (9) ----
  raw('AssaultRifle_1', 'بندقية هجومية AK-74', 'Assault Rifle AK', 'assault', 'بندقية هجومية', 'كلاسيكية موثوقة بضرر قوي وخشب تكتيكي أصيل', 3, 580, 40, 6.2, 30, 1.6, 92, 1, 0, false, 0.04, 0.82, 0.18, 0.36, 'electric', '#C89D5C', 0xc89d5c),
  raw('AssaultRifle_2', 'بندقية M4 Carbine', 'Carbine M4A1', 'assault', 'بندقية هجومية', 'ثبات ممتاز وسرعة إطلاق متوازنة لجميع المهام', 3, 660, 38, 7.0, 30, 1.5, 94, 1, 0, false, 0.032, 0.8, 0.18, 0.34, 'electric', '#9CA3AF', 0x9ca3af),
  raw('AssaultRifle_3', 'بندقية SCAR-L', 'Tactical SCAR-L', 'assault', 'بندقية هجومية', 'دقة جراحية وضرر متفوق على المدى المتوسط والبعيد', 4, 840, 46, 6.4, 30, 1.55, 98, 1, 0, false, 0.036, 0.82, 0.18, 0.38, 'electric', '#D6B98C', 0xd6b98c),
  raw('AssaultRifle_4', 'بندقية HK416', 'SpecOps HK416', 'assault', 'بندقية هجومية', 'سلاح القوات الخاصة عالي الأداء والثبات', 5, 1020, 50, 7.1, 32, 1.45, 100, 1, 0, false, 0.034, 0.82, 0.18, 0.38, 'electric', '#CBD5E1', 0xcbd5e1),
  raw('AssaultRifle_5', 'بندقية قتالية Mk14', 'Battle Rifle Mk14', 'assault', 'بندقية هجومية', 'عيار ثقيل يمزّق الدروع بسرعة إطلاق قتالية', 5, 1180, 62, 5.4, 24, 1.65, 105, 1, 0, true, 0.048, 0.86, 0.18, 0.42, 'plasma', '#E2B66D', 0xe2b66d),
  raw('AssaultRifle2_1', 'بندقية مطوّرة ACR', 'Modern ACR', 'assault', 'بندقية هجومية', 'جيل حديث منخفض الارتداد وسريع التلقيم', 6, 1340, 56, 7.4, 34, 1.4, 104, 1, 0, false, 0.028, 0.84, 0.18, 0.38, 'electric', '#D4D4D8', 0xd4d4d8),
  raw('AssaultRifle2_2', 'رشاش هجومي ثقيل RPK', 'Heavy AR RPK', 'assault', 'بندقية هجومية', 'قوة نارية مستمرة بمخزن واسع لضربات الموجات', 7, 1520, 58, 7.8, 45, 1.95, 102, 1, 0.008, false, 0.044, 0.88, 0.18, 0.44, 'plasma', '#E59854', 0xe59854),
  raw('AssaultRifle2_3', 'بندقية النخبة SCAR-H', 'Elite SCAR-H', 'assault', 'بندقية هجومية', 'عيار 7.62 خارق للدروع بضرر استثنائي', 8, 1780, 74, 6.0, 28, 1.6, 110, 1, 0, true, 0.046, 0.86, 0.18, 0.44, 'plasma', '#F59E0B', 0xf59e0b),
  raw('AssaultRifle2_4', 'بندقية الصف الأول X-9', 'Elite Tactical X-9', 'assault', 'بندقية هجومية', 'أقوى بندقية هجومية تكتيكية — اختراق ودقة متناهية', 9, 2150, 82, 7.2, 36, 1.45, 115, 1, 0, true, 0.038, 0.88, 0.18, 0.46, 'boss', '#FBBF24', 0xfbbf24),

  // ---- Bullpups (3) ----
  raw('Bullpup_1', 'بولباب AUG A3', 'Bullpup AUG A3', 'bullpup', 'بولباب', 'تصميم مدمج بدقة ممتازة وتوازن مثالي', 4, 780, 44, 6.8, 30, 1.5, 96, 1, 0, false, 0.03, 0.72, 0.18, 0.34, 'electric', '#A3B18A', 0xa3b18a),
  raw('Bullpup_2', 'بولباب FAMAS-X', 'Bullpup FAMAS-X', 'bullpup', 'بولباب', 'سرعة إطلاق عالية للغاية تكتسح الخصوم', 6, 1280, 48, 8.6, 32, 1.55, 98, 1, 0.008, false, 0.032, 0.74, 0.18, 0.36, 'electric', '#B5C49E', 0xb5c49e),
  raw('Bullpup_3', 'بولباب النخبة TAR-21', 'Elite TAR-21', 'bullpup', 'بولباب', 'أحدث بنادق البولباب — خارق للدروع وسريع للغاية', 9, 1980, 72, 7.8, 36, 1.4, 108, 1, 0, true, 0.034, 0.76, 0.18, 0.4, 'boss', '#D9F99D', 0xd9f99d),

  // ---- Shotguns (6) ----
  raw('Shotgun_SawedOff', 'شوتغن مقطوع', 'Sawed-Off Shotgun', 'shotgun', 'شوتغن', '6 شظايا فتاكة في الاشتباكات الملاصقة', 2, 360, 22, 1.3, 2, 1.45, 34, 6, 0.095, false, 0.098, 0.6, 0.2, 0.52, 'plasma', '#E09F3E', 0xe09f3e),
  raw('Shotgun_ShortStock', 'شوتغن مدمج', 'Breacher Shotgun', 'shotgun', 'شوتغن', 'مثالي لاقتحام الغرف والأماكن الضيقة', 3, 520, 23, 1.45, 5, 1.6, 40, 5, 0.075, false, 0.088, 0.7, 0.2, 0.52, 'plasma', '#E09F3E', 0xe09f3e),
  raw('Shotgun_1', 'شوتغن M870 قتالي', 'Pump Shotgun M870', 'shotgun', 'شوتغن', 'قوة إيقاف عالية مع 6 شظايا متماسكة', 4, 720, 26, 1.5, 6, 1.7, 46, 6, 0.068, false, 0.092, 0.82, 0.2, 0.56, 'plasma', '#F59E0B', 0xf59e0b),
  raw('Shotgun_2', 'شوتغن بنيللي نصف آلي', 'Semi-Auto M4', 'shotgun', 'شوتغن', 'إطلاق سريع لـ 6 شظايا متتالية بلا توقف', 5, 960, 28, 2.2, 8, 1.75, 48, 6, 0.064, false, 0.082, 0.84, 0.2, 0.58, 'plasma', '#F59E0B', 0xf59e0b),
  raw('Shotgun_3', 'شوتغن SPAS-12', 'Combat SPAS-12', 'shotgun', 'شوتغن', 'مدى انتشار أوسع وضرر هائل ضد الجنود المدرّعين', 6, 1250, 32, 2.35, 8, 1.7, 50, 7, 0.06, false, 0.086, 0.86, 0.2, 0.62, 'boss', '#FB923C', 0xfb923c),
  raw('Shotgun_4', 'شوتغن ثقيل AA-12', 'Heavy Auto Shotgun', 'shotgun', 'شوتغن', 'مدفع شظايا آلي يطلق 7 شظايا بمعدل مرعب', 8, 1680, 30, 3.0, 12, 1.85, 52, 7, 0.065, false, 0.078, 0.86, 0.2, 0.62, 'boss', '#F97316', 0xf97316),

  // ---- Sniper Rifles (6) ----
  raw('SniperRifle_1', 'بندقية قنص M24', 'Sniper Rifle M24', 'sniper', 'قنص', 'بندقية قنص دقيقة تخترق الأهداف بضرر مضاعف', 6, 1150, 138, 1.0, 5, 1.95, 130, 1, 0, true, 0.105, 0.96, 0.16, 0.48, 'boss', '#A3E635', 0xa3e635),
  raw('SniperRifle_2', 'قناصة SVD نصف آلية', 'Marksman SVD', 'sniper', 'قنص', 'معدل إطلاق أسرع لتصفية أهداف متعددة من بعيد', 7, 1420, 122, 1.55, 8, 1.85, 130, 1, 0, true, 0.088, 0.96, 0.16, 0.46, 'boss', '#84CC16', 0x84cc16),
  raw('SniperRifle_3', 'قناصة AWM ثقيلة', 'Heavy Sniper AWM', 'sniper', 'قنص', 'قوة خارقة تسقط الأهداف المدرّعة بطلقة واحدة', 8, 1750, 178, 0.92, 5, 2.05, 140, 1, 0, true, 0.122, 0.98, 0.16, 0.54, 'boss', '#EAB308', 0xeab308),
  raw('SniperRifle_4', 'قناصة تكتيكية M200', 'Tactical M200', 'sniper', 'قنص', 'ثبات استثنائي ودقة متناهية للمسافات القصوى', 9, 2100, 198, 0.95, 6, 2.0, 145, 1, 0, true, 0.125, 0.98, 0.16, 0.56, 'boss', '#FACC15', 0xfacc15),
  raw('SniperRifle_5', 'قناصة ضد الدروع .50', 'Anti-Material .50', 'sniper', 'قنص', 'عيار .50 BMG يخترق كل الصفوف بضرر مدمّر', 10, 2550, 238, 0.85, 5, 2.15, 150, 1, 0, true, 0.14, 1.02, 0.16, 0.62, 'boss', '#F97316', 0xf97316),
  raw('SniperRifle_6', 'قناصة النخبة الباريت', 'Elite Barrett X', 'sniper', 'قنص', 'سلاح النخبة الأسطوري — طلقة خارقة لا ترحم', 10, 2950, 265, 1.05, 7, 2.0, 155, 1, 0, true, 0.135, 1.02, 0.16, 0.65, 'boss', '#EF4444', 0xef4444),
];

export const REALISTIC_WEAPON_MAP: Record<string, RealisticWeaponConfig> = Object.fromEntries(
  REALISTIC_WEAPONS.map((w) => [w.id, w]),
);

export function getRealisticWeapon(id: string): RealisticWeaponConfig {
  return REALISTIC_WEAPON_MAP[id] ?? REALISTIC_WEAPONS[0];
}

export function computeRealisticStats(
  weaponId: string,
  upgrade: WeaponUpgradeState = { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
): ComputedWeaponStats {
  const base = getRealisticWeapon(weaponId);
  return {
    damage: Math.round(base.damage * (1 + upgrade.damageLevel * 0.18)),
    fireRate: Number((base.fireRate * (1 + upgrade.fireRateLevel * 0.13)).toFixed(2)),
    magSize: base.magSize + upgrade.magLevel * Math.max(1, Math.round(base.magSize * 0.2)),
    reloadTime: Math.max(0.65, base.reloadTime * (1 - upgrade.magLevel * 0.08)),
    energyPerShot: 0, // Realistic ballistic firearms use magazines, not sci-fi energy
    range: base.range,
    pellets: base.pellets,
    spread: base.spread,
    splashRadius: 0,
    chainCount: 0,
    piercing: base.piercing,
    recoil: base.recoil,
  };
}

export function getRealisticUpgradeCost(
  weaponId: string,
  stat: 'damage' | 'fireRate' | 'mag',
  currentLevel: number,
): number {
  const base = getRealisticWeapon(weaponId);
  const tierMult = 1 + base.requiredLevel * 0.16;
  const statBase = stat === 'damage' ? 160 : stat === 'fireRate' ? 140 : 120;
  return Math.round(statBase * tierMult * (currentLevel + 1) * 1.15);
}
