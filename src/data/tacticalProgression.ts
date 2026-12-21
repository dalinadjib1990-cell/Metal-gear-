export interface TacticalAbilitiesConfig {
  level: number;
  radarTier: number;
  radarRangeMeters: number;
  jammerUnlocked: boolean;
  jammerUnlockLevel: number;
  jammerDurationSec: number;
  jammerCooldownSec: number;
  scanUnlocked: boolean;
  scanUnlockLevel: number;
  scanDurationSec: number;
  scanCooldownSec: number;
  auraBracketsEnabled: boolean;
}

export const JAMMER_UNLOCK_LEVEL = 3;
export const SCAN_UNLOCK_LEVEL = 4;
export const DEFAULT_PROXIMITY_RANGE_M = 30;
export const MIN_PROXIMITY_RANGE_M = 10;
export const MAX_PROXIMITY_RANGE_M = 50;

/**
 * Balanced level-gated tactical progression.
 * Higher-level players gain tactical utility (wider radar, Jammer, brief Pulse Scan),
 * NOT unfair weapon/HP advantages.
 */
export function getTacticalAbilitiesForLevel(level: number): TacticalAbilitiesConfig {
  const lv = Math.max(1, Math.floor(level || 1));

  // Radar range scales modestly with level (22m -> 30m -> 38m max)
  const radarTier = lv >= 5 ? 3 : lv >= 2 ? 2 : 1;
  const radarRangeMeters = radarTier === 3 ? 38 : radarTier === 2 ? 30 : 22;

  // Radar Jammer: unlocked at LV 3, gently upgraded at LV 5+
  const jammerUnlocked = lv >= JAMMER_UNLOCK_LEVEL;
  const jammerBonus = jammerUnlocked ? Math.min(2, Math.floor((lv - JAMMER_UNLOCK_LEVEL) / 2)) : 0;
  const jammerDurationSec = 6 + jammerBonus; // 6s -> 8s max
  const jammerCooldownSec = 22 - jammerBonus * 2; // 22s -> 18s min

  // Tactical Pulse Scan (temporary wall-reveal): unlocked at LV 4, gently upgraded at LV 6+
  const scanUnlocked = lv >= SCAN_UNLOCK_LEVEL;
  const scanBonus = scanUnlocked ? Math.min(2, Math.floor((lv - SCAN_UNLOCK_LEVEL) / 2)) : 0;
  const scanDurationSec = 3.5 + scanBonus * 0.5; // 3.5s -> 4.5s max
  const scanCooldownSec = 26 - scanBonus * 2; // 26s -> 22s min

  return {
    level: lv,
    radarTier,
    radarRangeMeters,
    jammerUnlocked,
    jammerUnlockLevel: JAMMER_UNLOCK_LEVEL,
    jammerDurationSec,
    jammerCooldownSec,
    scanUnlocked,
    scanUnlockLevel: SCAN_UNLOCK_LEVEL,
    scanDurationSec,
    scanCooldownSec,
    auraBracketsEnabled: true, // Always active for fair FOV enemy/ally readability
  };
}
