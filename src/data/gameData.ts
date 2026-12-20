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
    nameAr: 'بندقية الليزر',
    nameEn: 'Laser Rifle',
    roleAr: 'سريعة ودقيقة — خيارك الأول للمدى المتوسط والبعيد',
    typeAr: 'ليزر دقيق',
    glbUrl: '/models/weapons/laser.glb',
    previewUrl: '/models/previews/laser.png',
    cost: 0,
    damage: 32,
    fireRate: 5.4,
    magSize: 22,
    reloadTime: 1.25,
    energyPerShot: 0,
    range: 85,
    pellets: 1,
    spread: 0,
    splashRadius: 0,
    chainCount: 0,
    piercing: false,
    recoil: 0.03,
    color: '#FF4D6D',
    colorHex: 0xff4d6d,
  },
  shotgun: {
    id: 'shotgun',
    nameAr: 'شوتغن قتالي',
    nameEn: 'Combat Shotgun',
    roleAr: 'يطلق 5 شظايا متناثرة بضرر مدمّر في المسافات القريبة',
    typeAr: 'انتشار قريب',
    glbUrl: '/models/weapons/shotgun.glb',
    previewUrl: '/models/previews/shotgun.png',
    cost: 450,
    damage: 24,
    fireRate: 1.45,
    magSize: 8,
    reloadTime: 1.65,
    energyPerShot: 4,
    range: 42,
    pellets: 5,
    spread: 0.068,
    splashRadius: 0,
    chainCount: 0,
    piercing: false,
    recoil: 0.088,
    color: '#FACC15',
    colorHex: 0xfacc15,
  },
  ion: {
    id: 'ion',
    nameAr: 'مدفع الأيون',
    nameEn: 'Ion Cannon',
    roleAr: 'طلقات أيونية خارقة بدقة عالية وسرعة إطلاق متوازنة',
    typeAr: 'طاقة متوازنة',
    glbUrl: '/models/weapons/ion.glb',
    previewUrl: '/models/previews/ion.png',
    cost: 700,
    damage: 64,
    fireRate: 3.1,
    magSize: 16,
    reloadTime: 1.45,
    energyPerShot: 6,
    range: 92,
    pellets: 1,
    spread: 0,
    splashRadius: 0,
    chainCount: 0,
    piercing: true,
    recoil: 0.048,
    color: '#A855F7',
    colorHex: 0xa855f7,
  },
  plasma: {
    id: 'plasma',
    nameAr: 'مدفع البلازما',
    nameEn: 'Plasma Cannon',
    roleAr: 'كرات بلازما متفجرة تدمّر الأعداء في نطاق واسع',
    typeAr: 'انفجار طاقي',
    glbUrl: '/models/weapons/plasma.glb',
    previewUrl: '/models/previews/plasma.png',
    cost: 950,
    damage: 78,
    fireRate: 2.0,
    magSize: 12,
    reloadTime: 1.75,
    energyPerShot: 9,
    range: 72,
    pellets: 1,
    spread: 0,
    splashRadius: 4.8,
    chainCount: 0,
    piercing: false,
    recoil: 0.072,
    color: '#00D4FF',
    colorHex: 0x00d4ff,
  },
  electric: {
    id: 'electric',
    nameAr: 'قاذف تسلا',
    nameEn: 'Tesla Projector',
    roleAr: 'شرارات كهربائية ترتد بين 3 أعداء وتبطئ حركتهم فوراً',
    typeAr: 'صعق متسلسل',
    glbUrl: '/models/weapons/tesla.glb',
    previewUrl: '/models/previews/tesla.png',
    cost: 1250,
    damage: 52,
    fireRate: 3.8,
    magSize: 18,
    reloadTime: 1.5,
    energyPerShot: 10,
    range: 65,
    pellets: 1,
    spread: 0,
    splashRadius: 0,
    chainCount: 3,
    piercing: false,
    recoil: 0.042,
    color: '#7DD3FC',
    colorHex: 0x7dd3fc,
  },
  rocket: {
    id: 'rocket',
    nameAr: 'قاذف الصواريخ',
    nameEn: 'Rocket Launcher',
    roleAr: 'قوة تفجيرية هائلة بنطاق إصابة واسع يربك الموجات الثقيلة',
    typeAr: 'متفجرات ثقيلة',
    glbUrl: '/models/weapons/rocket.glb',
    previewUrl: '/models/previews/rocket.png',
    cost: 1650,
    damage: 145,
    fireRate: 1.05,
    magSize: 6,
    reloadTime: 2.0,
    energyPerShot: 13,
    range: 100,
    pellets: 1,
    spread: 0,
    splashRadius: 6.2,
    chainCount: 0,
    piercing: false,
    recoil: 0.115,
    color: '#FF7A2F',
    colorHex: 0xff7a2f,
  },
  boss: {
    id: 'boss',
    nameAr: 'مدفع الزعيم',
    nameEn: 'Boss Cannon',
    roleAr: 'أقوى سلاح في الترسانة — يخترق الصفوف وينفجر بضرر أسطوري',
    typeAr: 'فئة الزعماء',
    glbUrl: '/models/weapons/boss.glb',
    previewUrl: '/models/previews/boss.png',
    cost: 2400,
    damage: 195,
    fireRate: 1.18,
    magSize: 8,
    reloadTime: 2.1,
    energyPerShot: 16,
    range: 120,
    pellets: 1,
    spread: 0,
    splashRadius: 5.5,
    chainCount: 0,
    piercing: true,
    recoil: 0.125,
    color: '#22C55E',
    colorHex: 0x22c55e,
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'laser',
  'shotgun',
  'ion',
  'plasma',
  'electric',
  'rocket',
  'boss',
];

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
    pellets: base.pellets,
    spread: base.spread,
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
  const multMap: Record<WeaponId, number> = {
    laser: 1.0,
    shotgun: 1.18,
    ion: 1.32,
    plasma: 1.45,
    electric: 1.55,
    rocket: 1.75,
    boss: 2.05,
  };
  const baseMult = multMap[weaponId];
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
    nameAr: 'جندي استطلاع',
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
    nameAr: 'جندي مدرّع',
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
    nameAr: 'طائرة مسيّرة',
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
    nameAr: 'قائد القوات الخاصة',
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
    skyTop: '#cfd8e3',
    skyBottom: '#e6ebf0',
    fogColor: 0xc4ccd6,
    fogDensity: 0.011,
    keyLightColor: 0xfff3e0,
    keyLightIntensity: 1.9,
    hemiSky: 0xffffff,
    hemiGround: 0x7c776e,
    hemiIntensity: 0.95,
    accentColor: 0xffd9a0,
  },
  garden: {
    id: 'garden',
    nameAr: 'الحديقة',
    nameEn: 'Garden',
    subtitleAr: 'ساحة مفتوحة بين الأشجار وأعمدة الإنارة',
    skyTop: '#7fb2e5',
    skyBottom: '#cfe6f7',
    fogColor: 0xbcd7ea,
    fogDensity: 0.011,
    keyLightColor: 0xfff4d6,
    keyLightIntensity: 1.9,
    hemiSky: 0xcfe8ff,
    hemiGround: 0x4b5a3a,
    hemiIntensity: 0.9,
    accentColor: 0xffe0a0,
  },
  yard: {
    id: 'yard',
    nameAr: 'الساحة الصناعية',
    nameEn: 'Open Sector',
    subtitleAr: 'مساحة قتال واسعة بحواجز تكتيكية',
    skyTop: '#a8c4de',
    skyBottom: '#e8dcc8',
    fogColor: 0xcfc6b4,
    fogDensity: 0.012,
    keyLightColor: 0xffe9c8,
    keyLightIntensity: 2.0,
    hemiSky: 0xdbe9f7,
    hemiGround: 0x6b5f50,
    hemiIntensity: 0.9,
    accentColor: 0xffc880,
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
    descAr: 'امتلاك الأسلحة السبعة كلها',
    rewardCredits: 500,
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
