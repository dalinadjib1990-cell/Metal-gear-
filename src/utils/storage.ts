import { LeaderboardEntry, SaveData, WeaponId } from '../types/game';

const STORAGE_KEY = 'laser_wars_ar_save_v1';

export function createDefaultSave(): SaveData {
  return {
    credits: 200,
    xp: 0,
    unlockedWeapons: ['laser'],
    selectedWeapon: 'laser',
    upgrades: {
      laser: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      plasma: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      electric: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      sniper: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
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
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    return {
      ...defaults,
      ...parsed,
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? (parsed.unlockedWeapons.filter((w): w is WeaponId =>
            w === 'laser' || w === 'plasma' || w === 'electric' || w === 'sniper'
          ))
        : defaults.unlockedWeapons,
      upgrades: {
        ...defaults.upgrades,
        ...(parsed.upgrades ?? {}),
      },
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
