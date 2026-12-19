import {
  AchievementDef,
  ArenaConfig,
  ArenaId,
  CampaignStage,
  ComputedWeaponStats,
  DailyChallenge,
  EnemyType,
  WeaponConfig,
  WeaponId,
  WeaponUpgradeState,
} from '../types/game';

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  laser: {
    id: 'laser',
    nameAr: 'مسدس الليزر',
    nameEn: 'Laser Gun',
    roleAr: 'سريع ودقيق — متوازن للمدى المتوسط',
    cost: 0,
    damage: 28,
    fireRate: 5.5,
    magSize: 20,
    reloadTime: 1.25,
    energyPerShot: 0,
    range: 75,
    splashRadius: 0,
    chainCount: 0,
    piercing: false,
    recoil: 0.032,
    color: '#00D4FF',
    colorHex: 0x00d4ff,
  },
  plasma: {
    id: 'plasma',
    nameAr: 'مدفع البلازما',
    nameEn: 'Plasma Gun',
    roleAr: 'قذائف متفجرة تصيب الأعداء القريبين',
    cost: 450,
    damage: 58,
    fireRate: 2.1,
    magSize: 10,
    reloadTime: 1.75,
    energyPerShot: 8,
    range: 65,
    splashRadius: 4.5,
    chainCount: 0,
    piercing: false,
    recoil: 0.075,
    color: '#A855F7',
    colorHex: 0xa855f7,
  },
  electric: {
    id: 'electric',
    nameAr: 'الناسف الكهربائي',
    nameEn: 'Electric Blaster',
    roleAr: 'شرارة متسلسلة تصيب هدفين إضافيين وتبطئهم',
    cost: 750,
    damage: 34,
    fireRate: 3.6,
    magSize: 16,
    reloadTime: 1.55,
    energyPerShot: 10,
    range: 58,
    splashRadius: 0,
    chainCount: 2,
    piercing: false,
    recoil: 0.048,
    color: '#FACC15',
    colorHex: 0xfacc15,
  },
  sniper: {
    id: 'sniper',
    nameAr: 'قناصة الليزر',
    nameEn: 'Sniper Laser',
    roleAr: 'شعاع خارق يخترق الأهداف بضرر مضاعف',
    cost: 1100,
    damage: 135,
    fireRate: 1.05,
    magSize: 6,
    reloadTime: 1.9,
    energyPerShot: 12,
    range: 120,
    splashRadius: 0,
    chainCount: 0,
    piercing: true,
    recoil: 0.11,
    color: '#FF2E54',
    colorHex: 0xff2e54,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['laser', 'plasma', 'electric', 'sniper'];

export function computeWeaponStats(
  weaponId: WeaponId,
  upgrade: WeaponUpgradeState,
): ComputedWeaponStats {
  const base = WEAPONS[weaponId];
  return {
    damage: Math.round(base.damage * (1 + upgrade.damageLevel * 0.2)),
    fireRate: Number((base.fireRate * (1 + upgrade.fireRateLevel * 0.14)).toFixed(2)),
    magSize: base.magSize + upgrade.magLevel * Math.max(2, Math.round(base.magSize * 0.2)),
    reloadTime: Math.max(0.7, base.reloadTime * (1 - upgrade.magLevel * 0.07)),
    energyPerShot: base.energyPerShot,
    range: base.range,
    splashRadius: base.splashRadius,
    chainCount: base.chainCount,
    piercing: base.piercing,
    recoil: base.recoil,
  };
}

export function getUpgradeCost(
  weaponId: WeaponId,
  stat: 'damage' | 'fireRate' | 'mag',
  currentLevel: number,
): number {
  const baseMult = weaponId === 'laser' ? 1 : weaponId === 'plasma' ? 1.3 : weaponId === 'electric' ? 1.5 : 1.8;
  const statBase = stat === 'damage' ? 180 : stat === 'fireRate' ? 150 : 140;
  return Math.round(statBase * baseMult * (currentLevel + 1) * 1.15);
}

export const ENEMY_CONFIG: Record<
  EnemyType,
  {
    nameAr: string;
    baseHp: number;
    speed: number;
    damage: number;
    fireInterval: number;
    windupTime: number;
    score: number;
    credits: number;
    xp: number;
    scale: number;
  }
> = {
  scout: {
    nameAr: 'كشاف سريع',
    baseHp: 56,
    speed: 4.1,
    damage: 7,
    fireInterval: 3.1,
    windupTime: 0.65,
    score: 120,
    credits: 18,
    xp: 22,
    scale: 1,
  },
  assault: {
    nameAr: 'روبوت هجومي',
    baseHp: 135,
    speed: 2.1,
    damage: 14,
    fireInterval: 3.6,
    windupTime: 0.85,
    score: 260,
    credits: 35,
    xp: 45,
    scale: 1.25,
  },
  drone: {
    nameAr: 'طائرة مسيرة',
    baseHp: 82,
    speed: 3.5,
    damage: 10,
    fireInterval: 2.9,
    windupTime: 0.6,
    score: 200,
    credits: 28,
    xp: 35,
    scale: 1.1,
  },
  boss: {
    nameAr: 'الزعيم المدرّع',
    baseHp: 1250,
    speed: 1.45,
    damage: 22,
    fireInterval: 2.5,
    windupTime: 1.0,
    score: 1800,
    credits: 240,
    xp: 320,
    scale: 2.15,
  },
};

export const ARENAS: Record<ArenaId, ArenaConfig> = {
  room: {
    id: 'room',
    nameAr: 'قاعة التدريب الداخلية',
    nameEn: 'Indoor Arena',
    subtitleAr: 'مناسبة لتجربة القتال داخل الغرفة',
    skyTop: '#071226',
    skyBottom: '#0d2240',
    fogColor: 0x081529,
    fogDensity: 0.022,
    keyLightColor: 0xdbeeff,
    keyLightIntensity: 1.9,
    hemiSky: 0x3b82f6,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.9,
    accentColor: 0x00d4ff,
  },
  garden: {
    id: 'garden',
    nameAr: 'الحديقة الليلية',
    nameEn: 'Night Garden',
    subtitleAr: 'ساحة مفتوحة بين الأشجار وأعمدة الإنارة',
    skyTop: '#040a18',
    skyBottom: '#102438',
    fogColor: 0x0a1c2e,
    fogDensity: 0.018,
    keyLightColor: 0xfff0d4,
    keyLightIntensity: 1.65,
    hemiSky: 0x38bdf8,
    hemiGround: 0x132a1e,
    hemiIntensity: 0.85,
    accentColor: 0x22d3ee,
  },
  yard: {
    id: 'yard',
    nameAr: 'الساحة الصناعية',
    nameEn: 'Open Sector',
    subtitleAr: 'مساحة قتال واسعة بحواجز تكتيكية',
    skyTop: '#0a0b1a',
    skyBottom: '#1c1830',
    fogColor: 0x141326,
    fogDensity: 0.016,
    keyLightColor: 0xffe4c4,
    keyLightIntensity: 2.0,
    hemiSky: 0x60a5fa,
    hemiGround: 0x1f1928,
    hemiIntensity: 0.85,
    accentColor: 0xff2e54,
  },
};

export const CAMPAIGN_STAGES: CampaignStage[] = [
  {
    id: 1,
    nameAr: 'المهمة 1: اقتحام القاعة',
    arenaId: 'room',
    waves: 3,
    enemyMultiplier: 0.85,
    hasBoss: false,
    rewardCredits: 180,
    rewardXp: 160,
  },
  {
    id: 2,
    nameAr: 'المهمة 2: هجوم الطائرات',
    arenaId: 'room',
    waves: 3,
    enemyMultiplier: 1.0,
    hasBoss: false,
    rewardCredits: 240,
    rewardXp: 210,
  },
  {
    id: 3,
    nameAr: 'المهمة 3: كمين الحديقة',
    arenaId: 'garden',
    waves: 4,
    enemyMultiplier: 1.15,
    hasBoss: false,
    rewardCredits: 320,
    rewardXp: 280,
  },
  {
    id: 4,
    nameAr: 'المهمة 4: حصار الساحة',
    arenaId: 'yard',
    waves: 4,
    enemyMultiplier: 1.28,
    hasBoss: false,
    rewardCredits: 400,
    rewardXp: 350,
  },
  {
    id: 5,
    nameAr: 'المهمة 5: الزعيم المدرّع',
    arenaId: 'yard',
    waves: 5,
    enemyMultiplier: 1.38,
    hasBoss: true,
    rewardCredits: 650,
    rewardXp: 550,
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_blood',
    titleAr: 'الضربة الأولى',
    descAr: 'تدمير أول روبوت في المعركة',
    rewardCredits: 60,
  },
  {
    id: 'sharpshooter',
    titleAr: 'رامي دقيق',
    descAr: 'إنهاء مواجهة بدقة تصويب 65% أو أكثر',
    rewardCredits: 140,
  },
  {
    id: 'combo_5',
    titleAr: 'سلسلة خاطفة',
    descAr: 'تحقيق سلسلة ضربات متتالية ×5',
    rewardCredits: 120,
  },
  {
    id: 'wave_5',
    titleAr: 'الصامد',
    descAr: 'الوصول إلى الموجة 5 في نمط البقاء',
    rewardCredits: 180,
  },
  {
    id: 'wave_10',
    titleAr: 'أسطورة البقاء',
    descAr: 'الوصول إلى الموجة 10 في نمط البقاء',
    rewardCredits: 350,
  },
  {
    id: 'boss_slayer',
    titleAr: 'قاهر الزعماء',
    descAr: 'هزيمة الزعيم المدرّع في المعركة',
    rewardCredits: 300,
  },
  {
    id: 'arsenal',
    titleAr: 'الترسانة الكاملة',
    descAr: 'امتلاك الأسلحة الأربعة كلها',
    rewardCredits: 250,
  },
  {
    id: 'daily_hero',
    titleAr: 'بطل التحدي اليومي',
    descAr: 'إكمال التحدي اليومي بنجاح',
    rewardCredits: 200,
  },
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyChallenge(dateKey = getTodayDateKey()): DailyChallenge {
  // Simple deterministic seed from date string
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const arenas: ArenaId[] = ['room', 'garden', 'yard'];
  const arenaId = arenas[seed % arenas.length];
  const titles = [
    'موجات الكشافة السريعة',
    'تحدي الدقة العالية',
    'مقاومة السرب الليلي',
    'غارة الروبوتات الهجومية',
  ];
  const titleAr = titles[(seed >> 2) % titles.length];
  const speedBoost = 1.08 + ((seed % 3) * 0.07);
  const hpBoost = 1.05 + (((seed >> 3) % 3) * 0.1);
  return {
    dateKey,
    titleAr,
    descriptionAr: `اصمد أمام 4 موجات متسارعة في ${ARENAS[arenaId].nameAr} مع زيادة سرعة الخصوم بنسبة ${Math.round((speedBoost - 1) * 100)}%`,
    arenaId,
    forcedWeapon: null,
    waves: 4,
    rewardCredits: 320,
    rewardXp: 280,
    enemySpeedBoost: speedBoost,
    enemyHpBoost: hpBoost,
  };
}

export function getLevelFromXp(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
} {
  let level = 1;
  let remaining = Math.max(0, xp);
  let needed = 200;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = Math.round(needed * 1.28);
  }
  return {
    level,
    currentXp: remaining,
    nextLevelXp: needed,
    progress: Math.min(1, remaining / needed),
  };
}
