import {
  browserPopupRedirectResolver,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { getUpgradeCost, WEAPONS } from '../data/gameData';
import { getRealisticUpgradeCost, REALISTIC_WEAPON_MAP } from '../data/realisticWeapons';
import { LoadoutMode, WeaponId, WeaponUpgradeState } from '../types/game';
import {
  diagnoseFirebaseError,
  getFirebaseAuth,
  getFirebaseDb,
  getGoogleProvider,
  handleFirestoreError,
  OperationType,
} from './firebaseConfig';

export const USERS_COLLECTION = 'users';

const VALID_SCIFI_IDS = new Set<WeaponId>([
  'laser',
  'shotgun',
  'ion',
  'plasma',
  'electric',
  'rocket',
  'boss',
]);

export interface PlayerCloudProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  credits: number;
  xp: number;
  unlockedWeapons: WeaponId[];
  selectedWeapon: WeaponId;
  upgrades: Record<WeaponId, WeaponUpgradeState>;
  activeLoadout: LoadoutMode;
  unlockedRealistic: string[];
  selectedRealistic: string;
  realisticUpgrades: Record<string, WeaponUpgradeState>;
  totalKills: number;
  totalDeaths: number;
  totalWins: number;
  totalMatches: number;
  totalShotsFired: number;
  totalShotsHit: number;
  bestScore: number;
  achievements: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

function emptyUpgrades(): WeaponUpgradeState {
  return { damageLevel: 0, fireRateLevel: 0, magLevel: 0 };
}

function makeDefaultUpgradesMap(): Record<WeaponId, WeaponUpgradeState> {
  return {
    laser: emptyUpgrades(),
    shotgun: emptyUpgrades(),
    ion: emptyUpgrades(),
    plasma: emptyUpgrades(),
    electric: emptyUpgrades(),
    rocket: emptyUpgrades(),
    boss: emptyUpgrades(),
  };
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().slice(0, 24);
  return cleaned || 'مقاتل';
}

function sanitizePhotoUrl(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  if (raw.startsWith('https://') && raw.length <= 512) return raw;
  return '';
}

function buildInitialProfile(user: User): PlayerCloudProfile {
  return {
    uid: user.uid,
    displayName: sanitizeDisplayName(user.displayName || user.email?.split('@')[0]),
    photoURL: sanitizePhotoUrl(user.photoURL),
    credits: 600,
    xp: 0,
    unlockedWeapons: ['laser'],
    selectedWeapon: 'laser',
    upgrades: makeDefaultUpgradesMap(),
    activeLoadout: 'scifi',
    unlockedRealistic: ['Pistol_1'],
    selectedRealistic: 'Pistol_1',
    realisticUpgrades: {
      Pistol_1: emptyUpgrades(),
    },
    totalKills: 0,
    totalDeaths: 0,
    totalWins: 0,
    totalMatches: 0,
    totalShotsFired: 0,
    totalShotsHit: 0,
    bestScore: 0,
    achievements: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function normalizeProfile(user: User, raw: Partial<PlayerCloudProfile>): PlayerCloudProfile {
  const base = buildInitialProfile(user);
  const unlockedWeapons = Array.isArray(raw.unlockedWeapons)
    ? Array.from(
        new Set(raw.unlockedWeapons.filter((w): w is WeaponId => VALID_SCIFI_IDS.has(w as WeaponId))),
      )
    : base.unlockedWeapons;
  if (!unlockedWeapons.includes('laser')) unlockedWeapons.unshift('laser');

  const selectedWeapon: WeaponId =
    raw.selectedWeapon && unlockedWeapons.includes(raw.selectedWeapon)
      ? raw.selectedWeapon
      : unlockedWeapons[0];

  const upgrades = makeDefaultUpgradesMap();
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const id of VALID_SCIFI_IDS) {
      const up = raw.upgrades[id];
      if (up) {
        upgrades[id] = {
          damageLevel: Math.max(0, Math.min(3, Math.floor(Number(up.damageLevel) || 0))),
          fireRateLevel: Math.max(0, Math.min(3, Math.floor(Number(up.fireRateLevel) || 0))),
          magLevel: Math.max(0, Math.min(3, Math.floor(Number(up.magLevel) || 0))),
        };
      }
    }
  }

  const unlockedRealistic = Array.isArray(raw.unlockedRealistic)
    ? Array.from(
        new Set(
          raw.unlockedRealistic.filter((id): id is string => Boolean(REALISTIC_WEAPON_MAP[id])),
        ),
      )
    : base.unlockedRealistic;
  if (!unlockedRealistic.includes('Pistol_1')) unlockedRealistic.unshift('Pistol_1');

  const selectedRealistic =
    raw.selectedRealistic && unlockedRealistic.includes(raw.selectedRealistic)
      ? raw.selectedRealistic
      : unlockedRealistic[0];

  const realisticUpgrades: Record<string, WeaponUpgradeState> = {
    Pistol_1: emptyUpgrades(),
  };
  if (raw.realisticUpgrades && typeof raw.realisticUpgrades === 'object') {
    for (const [id, up] of Object.entries(raw.realisticUpgrades)) {
      if (REALISTIC_WEAPON_MAP[id] && up) {
        realisticUpgrades[id] = {
          damageLevel: Math.max(0, Math.min(3, Math.floor(Number(up.damageLevel) || 0))),
          fireRateLevel: Math.max(0, Math.min(3, Math.floor(Number(up.fireRateLevel) || 0))),
          magLevel: Math.max(0, Math.min(3, Math.floor(Number(up.magLevel) || 0))),
        };
      }
    }
  }

  return {
    uid: user.uid,
    displayName: sanitizeDisplayName(raw.displayName || user.displayName || user.email?.split('@')[0]),
    photoURL: sanitizePhotoUrl(raw.photoURL || user.photoURL),
    credits: Math.max(0, Math.floor(Number(raw.credits) || 0)),
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    unlockedWeapons,
    selectedWeapon,
    upgrades,
    activeLoadout: raw.activeLoadout === 'realistic' ? 'realistic' : 'scifi',
    unlockedRealistic,
    selectedRealistic,
    realisticUpgrades,
    totalKills: Math.max(0, Math.floor(Number(raw.totalKills) || 0)),
    totalDeaths: Math.max(0, Math.floor(Number(raw.totalDeaths) || 0)),
    totalWins: Math.max(0, Math.floor(Number(raw.totalWins) || 0)),
    totalMatches: Math.max(0, Math.floor(Number(raw.totalMatches) || 0)),
    totalShotsFired: Math.max(0, Math.floor(Number(raw.totalShotsFired) || 0)),
    totalShotsHit: Math.max(0, Math.floor(Number(raw.totalShotsHit) || 0)),
    bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    achievements: Array.isArray(raw.achievements) ? raw.achievements.slice(0, 32) : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleAccount(): Promise<User> {
  const auth = getFirebaseAuth();
  const provider = getGoogleProvider();
  try {
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    return result.user;
  } catch (err) {
    throw new Error(diagnoseFirebaseError(err));
  }
}

export async function signOutAccount(): Promise<void> {
  const auth = getFirebaseAuth();
  await signOut(auth);
}

export async function loadOrCreateCloudProfile(user: User): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const path = `${USERS_COLLECTION}/${user.uid}`;
  const ref = doc(db, USERS_COLLECTION, user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initial = buildInitialProfile(user);
      await setDoc(ref, initial);
      return initial;
    }
    const existing = snap.data() as Partial<PlayerCloudProfile>;
    const normalized = normalizeProfile(user, existing);
    // Keep display name & photo in sync if Google profile changed
    const nextName = sanitizeDisplayName(user.displayName || normalized.displayName);
    const nextPhoto = sanitizePhotoUrl(user.photoURL || normalized.photoURL);
    if (nextName !== existing.displayName || nextPhoto !== existing.photoURL) {
      await updateDoc(ref, {
        displayName: nextName,
        photoURL: nextPhoto,
        updatedAt: serverTimestamp(),
      });
      normalized.displayName = nextName;
      normalized.photoURL = nextPhoto;
    }
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function buyScifiWeaponCloud(
  user: User,
  weaponId: WeaponId,
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    const weapon = WEAPONS[weaponId];
    if (!weapon) throw new Error('سلاح غير صالح');
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (cur.unlockedWeapons.includes(weaponId)) return cur;
      if (cur.credits < weapon.cost) {
        throw new Error('رصيدك غير كافٍ لشراء هذا السلاح.');
      }
      const nextCredits = cur.credits - weapon.cost;
      const nextUnlocked = [...cur.unlockedWeapons, weaponId];
      tx.update(ref, {
        credits: nextCredits,
        unlockedWeapons: nextUnlocked,
        selectedWeapon: weaponId,
        activeLoadout: 'scifi',
        updatedAt: serverTimestamp(),
      });
      return {
        ...cur,
        credits: nextCredits,
        unlockedWeapons: nextUnlocked,
        selectedWeapon: weaponId,
        activeLoadout: 'scifi',
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('رصيدك')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function equipScifiWeaponCloud(
  user: User,
  weaponId: WeaponId,
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (!cur.unlockedWeapons.includes(weaponId)) return cur;
      tx.update(ref, {
        selectedWeapon: weaponId,
        activeLoadout: 'scifi',
        updatedAt: serverTimestamp(),
      });
      return {
        ...cur,
        selectedWeapon: weaponId,
        activeLoadout: 'scifi',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upgradeScifiWeaponCloud(
  user: User,
  weaponId: WeaponId,
  stat: 'damage' | 'fireRate' | 'mag',
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (!cur.unlockedWeapons.includes(weaponId)) return cur;
      const curUp = cur.upgrades[weaponId] ?? emptyUpgrades();
      const key =
        stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
      if (curUp[key] >= 3) return cur;
      const cost = getUpgradeCost(weaponId, stat, curUp[key]);
      if (cur.credits < cost) {
        throw new Error('رصيدك غير كافٍ للترقية.');
      }
      const nextUp: WeaponUpgradeState = { ...curUp, [key]: curUp[key] + 1 };
      const nextUpgrades = { ...cur.upgrades, [weaponId]: nextUp };
      const nextCredits = cur.credits - cost;
      tx.update(ref, {
        credits: nextCredits,
        upgrades: nextUpgrades,
        updatedAt: serverTimestamp(),
      });
      return { ...cur, credits: nextCredits, upgrades: nextUpgrades };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('رصيدك')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function buyRealisticWeaponCloud(
  user: User,
  weaponId: string,
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  const weapon = REALISTIC_WEAPON_MAP[weaponId];
  if (!weapon) throw new Error('سلاح واقعي غير صالح');
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (cur.unlockedRealistic.includes(weaponId)) return cur;
      if (cur.credits < weapon.cost) {
        throw new Error('رصيدك غير كافٍ لشراء هذا السلاح.');
      }
      const nextCredits = cur.credits - weapon.cost;
      const nextUnlocked = [...cur.unlockedRealistic, weaponId];
      const nextUpgrades = {
        ...cur.realisticUpgrades,
        [weaponId]: cur.realisticUpgrades[weaponId] ?? emptyUpgrades(),
      };
      tx.update(ref, {
        credits: nextCredits,
        unlockedRealistic: nextUnlocked,
        selectedRealistic: weaponId,
        realisticUpgrades: nextUpgrades,
        activeLoadout: 'realistic',
        updatedAt: serverTimestamp(),
      });
      return {
        ...cur,
        credits: nextCredits,
        unlockedRealistic: nextUnlocked,
        selectedRealistic: weaponId,
        realisticUpgrades: nextUpgrades,
        activeLoadout: 'realistic',
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('رصيدك')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function equipRealisticWeaponCloud(
  user: User,
  weaponId: string,
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (!cur.unlockedRealistic.includes(weaponId)) return cur;
      tx.update(ref, {
        selectedRealistic: weaponId,
        activeLoadout: 'realistic',
        updatedAt: serverTimestamp(),
      });
      return {
        ...cur,
        selectedRealistic: weaponId,
        activeLoadout: 'realistic',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upgradeRealisticWeaponCloud(
  user: User,
  weaponId: string,
  stat: 'damage' | 'fireRate' | 'mag',
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      if (!cur.unlockedRealistic.includes(weaponId)) return cur;
      const curUp = cur.realisticUpgrades[weaponId] ?? emptyUpgrades();
      const key =
        stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
      if (curUp[key] >= 3) return cur;
      const cost = getRealisticUpgradeCost(weaponId, stat, curUp[key]);
      if (cur.credits < cost) {
        throw new Error('رصيدك غير كافٍ للترقية.');
      }
      const nextUp: WeaponUpgradeState = { ...curUp, [key]: curUp[key] + 1 };
      const nextUpgrades = { ...cur.realisticUpgrades, [weaponId]: nextUp };
      const nextCredits = cur.credits - cost;
      tx.update(ref, {
        credits: nextCredits,
        realisticUpgrades: nextUpgrades,
        updatedAt: serverTimestamp(),
      });
      return { ...cur, credits: nextCredits, realisticUpgrades: nextUpgrades };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('رصيدك')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordMatchRewardsCloud(
  user: User,
  reward: {
    won: boolean;
    kills: number;
    deaths: number;
    score: number;
    shotsFired: number;
    shotsHit: number;
    creditsEarned: number;
    xpEarned: number;
  },
): Promise<PlayerCloudProfile> {
  const db = getFirebaseDb();
  const ref = doc(db, USERS_COLLECTION, user.uid);
  const path = `${USERS_COLLECTION}/${user.uid}`;
  try {
    const safeCredits = Math.max(0, Math.min(2000, Math.floor(reward.creditsEarned)));
    const safeXp = Math.max(0, Math.min(2000, Math.floor(reward.xpEarned)));
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists()
        ? normalizeProfile(user, snap.data() as Partial<PlayerCloudProfile>)
        : buildInitialProfile(user);
      const next: PlayerCloudProfile = {
        ...cur,
        credits: cur.credits + safeCredits,
        xp: cur.xp + safeXp,
        totalKills: cur.totalKills + Math.max(0, Math.floor(reward.kills)),
        totalDeaths: cur.totalDeaths + Math.max(0, Math.floor(reward.deaths)),
        totalWins: cur.totalWins + (reward.won ? 1 : 0),
        totalMatches: cur.totalMatches + 1,
        totalShotsFired: cur.totalShotsFired + Math.max(0, Math.floor(reward.shotsFired)),
        totalShotsHit: cur.totalShotsHit + Math.max(0, Math.floor(reward.shotsHit)),
        bestScore: Math.max(cur.bestScore, Math.floor(reward.score)),
      };
      tx.update(ref, {
        credits: next.credits,
        xp: next.xp,
        totalKills: next.totalKills,
        totalDeaths: next.totalDeaths,
        totalWins: next.totalWins,
        totalMatches: next.totalMatches,
        totalShotsFired: next.totalShotsFired,
        totalShotsHit: next.totalShotsHit,
        bestScore: next.bestScore,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
