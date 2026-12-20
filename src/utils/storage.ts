import { LeaderboardEntry, LoadoutMode, SaveData, WeaponId, WeaponUpgradeState } from '../types/game';
import { REALISTIC_WEAPON_MAP } from '../data/realisticWeapons';

const STORAGE_KEY = 'laser_wars_ar_save_v1';

const VALID_WEAPON_IDS = new Set<WeaponId>([
  'laser',
  'shotgun',
  'ion',
  'plasma',
  'electric',
  'rocket',
  'boss',
]);

export function createDefaultSave(): SaveData {
  return {
    credits: 600,
    xp: 0,
    unlockedWeapons: ['laser'],
    selectedWeapon: 'laser',
    upgrades: {
      laser: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      shotgun: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      ion: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      plasma: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      electric: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      rocket: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      boss: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    },
    activeLoadout: 'scifi',
    unlockedRealistic: ['Pistol_1'],
    selectedRealistic: 'Pistol_1',
    realisticUpgrades: {
      Pistol_1: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    },
    campaignUnlockedStage: 1,
    completedStages: [],
    dailyCompletedDate: null,
    achievements: [],
    totalKills: 0,
    totalBossKills: 0,
    totalShotsFired: 0,
    totalShotsHit: 0,
    bestSurvivalWave: 0,
    bestScore: 0,
    leaderboard: [],
    settings: {
      muted: false,
      useCamera: false,
      useGyro: false,
      sensitivity: 1.0,
      preferredArena: 'room',
    },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Omit<
      Partial<SaveData>,
      'unlockedWeapons' | 'selectedWeapon' | 'activeLoadout'
    > & {
      unlockedWeapons?: string[];
      selectedWeapon?: string;
      activeLoadout?: string;
    };
    const defaults = createDefaultSave();

    const mappedUnlocked = Array.isArray(parsed.unlockedWeapons)
      ? Array.from(
          new Set(
            parsed.unlockedWeapons
              .map((w) => (w === 'sniper' ? 'ion' : w))
              .filter((w): w is WeaponId => VALID_WEAPON_IDS.has(w as WeaponId)),
          ),
        )
      : defaults.unlockedWeapons;

    const unlockedWeapons: WeaponId[] =
      mappedUnlocked.length > 0 ? mappedUnlocked : defaults.unlockedWeapons;

    const rawSelected = parsed.selectedWeapon === 'sniper' ? 'ion' : parsed.selectedWeapon;
    const selectedWeapon: WeaponId =
      rawSelected && unlockedWeapons.includes(rawSelected as WeaponId)
        ? (rawSelected as WeaponId)
        : unlockedWeapons[0];

    const mergedUpgrades = { ...defaults.upgrades };
    if (parsed.upgrades) {
      for (const id of VALID_WEAPON_IDS) {
        const up = parsed.upgrades[id];
        if (up) {
          mergedUpgrades[id] = {
            damageLevel: Math.max(0, Math.min(3, Number(up.damageLevel) || 0)),
            fireRateLevel: Math.max(0, Math.min(3, Number(up.fireRateLevel) || 0)),
            magLevel: Math.max(0, Math.min(3, Number(up.magLevel) || 0)),
          };
        }
      }
    }

    // Separate Realistic Armory persistence
    const unlockedRealistic = Array.isArray(parsed.unlockedRealistic)
      ? Array.from(
          new Set(
            parsed.unlockedRealistic.filter((id): id is string => Boolean(REALISTIC_WEAPON_MAP[id])),
          ),
        )
      : defaults.unlockedRealistic;
    if (!unlockedRealistic.includes('Pistol_1')) {
      unlockedRealistic.unshift('Pistol_1');
    }
    const selectedRealistic =
      parsed.selectedRealistic && unlockedRealistic.includes(parsed.selectedRealistic)
        ? parsed.selectedRealistic
        : unlockedRealistic[0];

    const realisticUpgrades: Record<string, WeaponUpgradeState> = { ...defaults.realisticUpgrades };
    if (parsed.realisticUpgrades && typeof parsed.realisticUpgrades === 'object') {
      for (const [id, up] of Object.entries(parsed.realisticUpgrades)) {
        if (REALISTIC_WEAPON_MAP[id] && up) {
          realisticUpgrades[id] = {
            damageLevel: Math.max(0, Math.min(3, Number(up.damageLevel) || 0)),
            fireRateLevel: Math.max(0, Math.min(3, Number(up.fireRateLevel) || 0)),
            magLevel: Math.max(0, Math.min(3, Number(up.magLevel) || 0)),
          };
        }
      }
    }

    const activeLoadout: LoadoutMode =
      parsed.activeLoadout === 'realistic' ? 'realistic' : 'scifi';

    return {
      ...defaults,
      ...parsed,
      unlockedWeapons,
      selectedWeapon,
      upgrades: mergedUpgrades,
      activeLoadout,
      unlockedRealistic,
      selectedRealistic,
      realisticUpgrades,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
      leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard.slice(0, 12) : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      completedStages: Array.isArray(parsed.completedStages) ? parsed.completedStages : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function addLeaderboardEntry(
  save: SaveData,
  entry: Omit<LeaderboardEntry, 'id' | 'date'>,
): LeaderboardEntry[] {
  const newEntry: LeaderboardEntry = {
    ...entry,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: new Date().toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' }),
  };
  return [...save.leaderboard, newEntry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}
