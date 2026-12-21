import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { computeWeaponStats, WEAPONS } from '../data/gameData';
import { computeRealisticStats, getRealisticWeapon } from '../data/realisticWeapons';
import {
  ArenaId,
  LoadoutMode,
  OnlineKillFeedItem,
  OnlinePlayerState,
  OnlineRoomState,
  TeamId,
  WeaponId,
  WeaponUpgradeState,
} from '../types/game';
import {
  diagnoseFirebaseError,
  getFirebaseAuth,
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from './firebaseConfig';

export const ROOMS_COLLECTION = 'lw_team_rooms';
export const MAX_ROOM_PLAYERS = 8;
export const DEFAULT_SCORE_LIMIT = 15;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function getSpawnForTeam(team: TeamId, slotIndex: number): { x: number; z: number; yaw: number } {
  const spread = ((slotIndex % 3) - 1) * 2.8;
  const row = Math.floor(slotIndex / 3) * 2.4;
  if (team === 'blue') {
    return { x: -7.5 + row, z: spread, yaw: -Math.PI / 2 };
  }
  return { x: 7.5 - row, z: spread, yaw: Math.PI / 2 };
}

export interface FirestoreRoomPlayer {
  id: string;
  name: string;
  photoURL: string;
  team: TeamId;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
  loadout: LoadoutMode;
  weaponId: WeaponId;
  realisticWeaponId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  moveSpeed: number;
  respawnAt: number;
  stunUntil: number;
  jammedUntil?: number;
  lastFiredMs?: number;
  lastSeenMs: number;
}

export interface FirestoreShotEvent {
  seq: number;
  shooterId: string;
  color: string;
  loadout: LoadoutMode;
  weaponId: string;
  end: [number, number, number];
  timestamp: number;
}

export interface FirestoreEmpEvent {
  seq: number;
  playerId: string;
  playerName: string;
  x: number;
  z: number;
  timestamp: number;
}

export interface FirestoreTeamRoom {
  code: string;
  arenaId: ArenaId;
  hostId: string;
  phase: 'lobby' | 'playing' | 'ended';
  scoreLimit: number;
  blueScore: number;
  redScore: number;
  winnerTeam: TeamId | null;
  players: Record<string, FirestoreRoomPlayer>;
  playerIds: string[];
  killFeed: OnlineKillFeedItem[];
  lastShot?: FirestoreShotEvent | null;
  lastEmp?: FirestoreEmpEvent | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomPlayerLoadout {
  loadout: LoadoutMode;
  weaponId: WeaponId;
  realisticWeaponId: string;
  upgrades?: Record<WeaponId, WeaponUpgradeState>;
  realisticUpgrades?: Record<string, WeaponUpgradeState>;
}

export interface FirebaseTeamCallbacks {
  onRoomUpdate: (room: OnlineRoomState | null) => void;
  onRemoteShot: (event: FirestoreShotEvent) => void;
  onRemoteEmp: (event: FirestoreEmpEvent) => void;
  onKillEvent: (item: OnlineKillFeedItem, room: OnlineRoomState) => void;
  onError: (msg: string) => void;
  onConnected: () => void;
  onStatusChange: (status: 'connected' | 'connecting' | 'disconnected') => void;
}

function toOnlineRoomState(docData: FirestoreTeamRoom): OnlineRoomState {
  const now = Date.now();
  const playersArr: OnlinePlayerState[] = Object.values(docData.players || {}).map((p) => {
    const isBlue = p.team === 'blue';
    return {
      id: p.id,
      name: p.name,
      color: isBlue ? '#00B4FF' : '#FF2E54',
      team: p.team,
      connected: now - (p.lastSeenMs || 0) < 45000,
      hp: p.hp,
      maxHp: p.maxHp || 100,
      alive: p.alive,
      kills: p.kills || 0,
      deaths: p.deaths || 0,
      score: p.score || 0,
      loadout: p.loadout === 'realistic' ? 'realistic' : 'scifi',
      weaponId: p.weaponId || 'laser',
      realisticWeaponId: p.realisticWeaponId || 'Pistol_1',
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
      z: Number(p.z) || 0,
      yaw: Number(p.yaw) || 0,
      pitch: Number(p.pitch) || 0,
      moveSpeed: Number(p.moveSpeed) || 0,
      respawnAt: Number(p.respawnAt) || 0,
      stunUntil: Number(p.stunUntil) || 0,
      jammedUntil: Number(p.jammedUntil) || 0,
      lastFiredMs: Number(p.lastFiredMs) || 0,
    };
  });

  return {
    code: docData.code,
    matchMode: 'tdm',
    arenaId: docData.arenaId,
    hostId: docData.hostId,
    isPrivate: true,
    phase: docData.phase,
    scoreLimit: docData.scoreLimit || DEFAULT_SCORE_LIMIT,
    blueScore: docData.blueScore || 0,
    redScore: docData.redScore || 0,
    winnerTeam: docData.winnerTeam ?? null,
    winnerPlayerId: null,
    winnerPlayerName: null,
    players: playersArr,
    killFeed: Array.isArray(docData.killFeed) ? docData.killFeed : [],
    updatedAt: Date.now(),
  };
}

export class FirebaseTeamClient {
  private roomCode: string | null = null;
  private unsub: Unsubscribe | null = null;
  private callbacks: FirebaseTeamCallbacks;
  private lastPosePushMs = 0;
  private lastPushedPose = { x: 0, z: 0, yaw: 0, pitch: 0 };
  private lastShotSeqSeen = 0;
  private lastEmpSeqSeen = 0;
  private seenKillIds = new Set<string>();
  private lastRoom: FirestoreTeamRoom | null = null;
  private myLoadout: RoomPlayerLoadout = {
    loadout: 'scifi',
    weaponId: 'laser',
    realisticWeaponId: 'Pistol_1',
  };

  constructor(callbacks: FirebaseTeamCallbacks) {
    this.callbacks = callbacks;
  }

  public getCurrentUserUid(): string | null {
    return getFirebaseAuth().currentUser?.uid ?? null;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public getLastRoomData(): FirestoreTeamRoom | null {
    return this.lastRoom;
  }

  public setLocalLoadout(loadout: RoomPlayerLoadout): void {
    this.myLoadout = loadout;
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const db = getFirebaseDb();
    void updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
      [`players.${uid}.loadout`]: loadout.loadout,
      [`players.${uid}.weaponId`]: loadout.weaponId,
      [`players.${uid}.realisticWeaponId`]: loadout.realisticWeaponId,
      [`players.${uid}.lastSeenMs`]: Date.now(),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // ignore transient loadout update failures
    });
  }

  private requireUser() {
    const user = getFirebaseAuth().currentUser;
    if (!user) {
      throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');
    }
    return user;
  }

  public async createRoom(
    arenaId: ArenaId,
    team: TeamId,
    loadout: RoomPlayerLoadout,
  ): Promise<string | null> {
    this.myLoadout = loadout;
    this.callbacks.onStatusChange('connecting');
    try {
      const user = this.requireUser();
      const db = getFirebaseDb();

      // Generate a unique 4-character room code (retry up to 3 times)
      let code = makeRoomCode();
      for (let i = 0; i < 3; i++) {
        const existing = await getDoc(doc(db, ROOMS_COLLECTION, code));
        if (!existing.exists()) break;
        code = makeRoomCode();
      }

      const spawn = getSpawnForTeam(team, 0);
      const displayName = (user.displayName || user.email?.split('@')[0] || 'مقاتل')
        .trim()
        .slice(0, 20);

      const player: FirestoreRoomPlayer = {
        id: user.uid,
        name: displayName,
        photoURL: user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : '',
        team,
        hp: 100,
        maxHp: 100,
        alive: true,
        kills: 0,
        deaths: 0,
        score: 0,
        loadout: loadout.loadout,
        weaponId: loadout.weaponId,
        realisticWeaponId: loadout.realisticWeaponId,
        x: spawn.x,
        y: 0,
        z: spawn.z,
        yaw: spawn.yaw,
        pitch: 0,
        moveSpeed: 0,
        respawnAt: 0,
        stunUntil: 0,
        jammedUntil: 0,
        lastFiredMs: 0,
        lastSeenMs: Date.now(),
      };

      const room: FirestoreTeamRoom = {
        code,
        arenaId,
        hostId: user.uid,
        phase: 'lobby',
        scoreLimit: DEFAULT_SCORE_LIMIT,
        blueScore: 0,
        redScore: 0,
        winnerTeam: null,
        players: { [user.uid]: player },
        playerIds: [user.uid],
        killFeed: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, ROOMS_COLLECTION, code), room);
      this.seenKillIds.clear();
      this.lastShotSeqSeen = 0;
      this.lastEmpSeqSeen = 0;
      this.subscribeRoom(code);
      this.callbacks.onStatusChange('connected');
      this.callbacks.onConnected();
      return code;
    } catch (err) {
      this.callbacks.onStatusChange('disconnected');
      this.callbacks.onError(diagnoseFirebaseError(err));
      return null;
    }
  }

  public async joinRoom(
    rawCode: string,
    preferredTeam: TeamId | null,
    loadout: RoomPlayerLoadout,
  ): Promise<boolean> {
    this.myLoadout = loadout;
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 4) {
      this.callbacks.onError('أدخل رمز غرفة صحيح مكوّن من 4 أحرف أو أرقام.');
      return false;
    }
    this.callbacks.onStatusChange('connecting');
    try {
      const user = this.requireUser();
      const db = getFirebaseDb();
      const ref = doc(db, ROOMS_COLLECTION, code);
      const displayName = (user.displayName || user.email?.split('@')[0] || 'مقاتل')
        .trim()
        .slice(0, 20);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error('ROOM_NOT_FOUND');
        }
        const data = snap.data() as FirestoreTeamRoom;
        const players = { ...(data.players || {}) };
        const alreadyIn = Boolean(players[user.uid]);
        const list = Object.values(players);

        if (!alreadyIn && list.length >= MAX_ROOM_PLAYERS) {
          throw new Error('ROOM_FULL');
        }

        const blueCount = list.filter((p) => p.team === 'blue').length;
        const redCount = list.filter((p) => p.team === 'red').length;

        let assignedTeam: TeamId;
        if (alreadyIn) {
          assignedTeam = preferredTeam ?? players[user.uid].team;
        } else if (preferredTeam === 'blue' && blueCount < 4) {
          assignedTeam = 'blue';
        } else if (preferredTeam === 'red' && redCount < 4) {
          assignedTeam = 'red';
        } else {
          assignedTeam = blueCount <= redCount ? 'blue' : 'red';
        }

        const spawnIdx = assignedTeam === 'blue' ? blueCount : redCount;
        const spawn = getSpawnForTeam(assignedTeam, spawnIdx);

        players[user.uid] = {
          id: user.uid,
          name: displayName,
          photoURL: user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : '',
          team: assignedTeam,
          hp: alreadyIn ? players[user.uid].hp : 100,
          maxHp: 100,
          alive: alreadyIn ? players[user.uid].alive : true,
          kills: alreadyIn ? players[user.uid].kills : 0,
          deaths: alreadyIn ? players[user.uid].deaths : 0,
          score: alreadyIn ? players[user.uid].score : 0,
          loadout: loadout.loadout,
          weaponId: loadout.weaponId,
          realisticWeaponId: loadout.realisticWeaponId,
          x: alreadyIn ? players[user.uid].x : spawn.x,
          y: 0,
          z: alreadyIn ? players[user.uid].z : spawn.z,
          yaw: alreadyIn ? players[user.uid].yaw : spawn.yaw,
          pitch: alreadyIn ? players[user.uid].pitch : 0,
          moveSpeed: 0,
          respawnAt: alreadyIn ? players[user.uid].respawnAt : 0,
          stunUntil: 0,
          lastSeenMs: Date.now(),
        };

        const playerIds = Object.keys(players);
        tx.update(ref, {
          players,
          playerIds,
          updatedAt: serverTimestamp(),
        });
      });

      this.seenKillIds.clear();
      this.lastShotSeqSeen = 0;
      this.lastEmpSeqSeen = 0;
      this.subscribeRoom(code);
      this.callbacks.onStatusChange('connected');
      this.callbacks.onConnected();
      return true;
    } catch (err) {
      this.callbacks.onStatusChange('disconnected');
      if (err instanceof Error && err.message === 'ROOM_NOT_FOUND') {
        this.callbacks.onError('لم يتم العثور على الغرفة. تحقق من صحة الرمز.');
        return false;
      }
      if (err instanceof Error && err.message === 'ROOM_FULL') {
        this.callbacks.onError(`الغرفة ممتلئة (الحد الأقصى ${MAX_ROOM_PLAYERS} لاعبين).`);
        return false;
      }
      this.callbacks.onError(diagnoseFirebaseError(err));
      return false;
    }
  }

  private subscribeRoom(code: string): void {
    this.unsub?.();
    this.roomCode = code;
    const db = getFirebaseDb();
    const path = `${ROOMS_COLLECTION}/${code}`;
    const ref = doc(db, ROOMS_COLLECTION, code);
    const uid = this.getCurrentUserUid();

    this.unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          this.lastRoom = null;
          this.roomCode = null;
          this.callbacks.onRoomUpdate(null);
          return;
        }
        const raw = snap.data() as FirestoreTeamRoom;
        this.lastRoom = raw;
        const mapped = toOnlineRoomState(raw);
        this.callbacks.onRoomUpdate(mapped);

        // Emit new kill feed items once
        if (Array.isArray(raw.killFeed)) {
          for (const item of raw.killFeed) {
            if (!this.seenKillIds.has(item.id)) {
              this.seenKillIds.add(item.id);
              // Avoid popping old kills on initial room join
              if (Date.now() - item.timestamp < 4500) {
                this.callbacks.onKillEvent(item, mapped);
              }
            }
          }
        }

        // Visual shot sync
        if (
          raw.lastShot &&
          raw.lastShot.seq > this.lastShotSeqSeen &&
          raw.lastShot.shooterId !== uid &&
          Date.now() - raw.lastShot.timestamp < 2500
        ) {
          this.lastShotSeqSeen = raw.lastShot.seq;
          this.callbacks.onRemoteShot(raw.lastShot);
        } else if (raw.lastShot && raw.lastShot.seq > this.lastShotSeqSeen) {
          this.lastShotSeqSeen = raw.lastShot.seq;
        }

        // Visual EMP sync
        if (
          raw.lastEmp &&
          raw.lastEmp.seq > this.lastEmpSeqSeen &&
          raw.lastEmp.playerId !== uid &&
          Date.now() - raw.lastEmp.timestamp < 3000
        ) {
          this.lastEmpSeqSeen = raw.lastEmp.seq;
          this.callbacks.onRemoteEmp(raw.lastEmp);
        } else if (raw.lastEmp && raw.lastEmp.seq > this.lastEmpSeqSeen) {
          this.lastEmpSeqSeen = raw.lastEmp.seq;
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, path);
        } catch (wrapped) {
          this.callbacks.onError(diagnoseFirebaseError(wrapped));
        }
      },
    );
  }

  public async switchTeam(team: TeamId): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    try {
      const db = getFirebaseDb();
      const ref = doc(db, ROOMS_COLLECTION, this.roomCode);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as FirestoreTeamRoom;
        if (!room.players[uid]) return;
        const sameTeamCount = Object.values(room.players).filter(
          (p) => p.team === team && p.id !== uid,
        ).length;
        if (sameTeamCount >= 4) {
          throw new Error('TEAM_FULL');
        }
        const spawn = getSpawnForTeam(team, sameTeamCount);
        tx.update(ref, {
          [`players.${uid}.team`]: team,
          [`players.${uid}.x`]: spawn.x,
          [`players.${uid}.z`]: spawn.z,
          [`players.${uid}.yaw`]: spawn.yaw,
          [`players.${uid}.lastSeenMs`]: Date.now(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TEAM_FULL') {
        this.callbacks.onError('هذا الفريق مكتمل (4 لاعبين كحد أقصى).');
        return;
      }
      this.callbacks.onError(diagnoseFirebaseError(err));
    }
  }

  public async setArena(arenaId: ArenaId): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode || this.lastRoom?.hostId !== uid) return;
    try {
      const db = getFirebaseDb();
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        arenaId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      this.callbacks.onError(diagnoseFirebaseError(err));
    }
  }

  public async startMatch(): Promise<boolean> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return false;
    try {
      const db = getFirebaseDb();
      const ref = doc(db, ROOMS_COLLECTION, this.roomCode);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('ROOM_NOT_FOUND');
        const room = snap.data() as FirestoreTeamRoom;
        if (room.hostId !== uid) throw new Error('NOT_HOST');
        const list = Object.values(room.players || {});
        if (list.length < 2) throw new Error('NEED_MORE_PLAYERS');

        const resetPlayers: Record<string, FirestoreRoomPlayer> = {};
        let bIdx = 0;
        let rIdx = 0;
        for (const p of list) {
          const spawn = getSpawnForTeam(p.team, p.team === 'blue' ? bIdx++ : rIdx++);
          resetPlayers[p.id] = {
            ...p,
            hp: 100,
            maxHp: 100,
            alive: true,
            kills: 0,
            deaths: 0,
            score: 0,
            x: spawn.x,
            y: 0,
            z: spawn.z,
            yaw: spawn.yaw,
            pitch: 0,
            moveSpeed: 0,
            respawnAt: 0,
            stunUntil: 0,
            lastSeenMs: Date.now(),
          };
        }

        tx.update(ref, {
          phase: 'playing',
          blueScore: 0,
          redScore: 0,
          winnerTeam: null,
          killFeed: [],
          players: resetPlayers,
          playerIds: Object.keys(resetPlayers),
          updatedAt: serverTimestamp(),
        });
      });
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === 'NEED_MORE_PLAYERS') {
        this.callbacks.onError('يجب انضمام لاعب حقيقي ثانٍ على الأقل لبدء المباراة.');
        return false;
      }
      if (err instanceof Error && err.message === 'NOT_HOST') {
        this.callbacks.onError('فقط منشئ الغرفة يمكنه بدء المباراة.');
        return false;
      }
      this.callbacks.onError(diagnoseFirebaseError(err));
      return false;
    }
  }

  public pushPose(x: number, z: number, yaw: number, pitch: number, moveSpeed: number): void {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const now = Date.now();
    // Quota guard: throttle writes (>= 280ms) AND skip unchanged idle poses
    if (now - this.lastPosePushMs < 280) return;
    const dx = Math.abs(x - this.lastPushedPose.x);
    const dz = Math.abs(z - this.lastPushedPose.z);
    const dyaw = Math.abs(yaw - this.lastPushedPose.yaw);
    const dpitch = Math.abs(pitch - this.lastPushedPose.pitch);
    if (dx < 0.08 && dz < 0.08 && dyaw < 0.06 && dpitch < 0.06 && now - this.lastPosePushMs < 4000) {
      return;
    }

    this.lastPosePushMs = now;
    this.lastPushedPose = { x, z, yaw, pitch };

    const db = getFirebaseDb();
    void updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
      [`players.${uid}.x`]: Number(x.toFixed(2)),
      [`players.${uid}.z`]: Number(z.toFixed(2)),
      [`players.${uid}.yaw`]: Number(yaw.toFixed(2)),
      [`players.${uid}.pitch`]: Number(pitch.toFixed(2)),
      [`players.${uid}.moveSpeed`]: Number(moveSpeed.toFixed(2)),
      [`players.${uid}.lastSeenMs`]: now,
    }).catch(() => {
      // ignore transient network errors during high-frequency movement sync
    });
  }

  public async sendShot(payload: {
    loadout: LoadoutMode;
    weaponId: string;
    targetPlayerId?: string | null;
    isCrit?: boolean;
    pelletsHit?: number;
    end: [number, number, number];
  }): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const db = getFirebaseDb();
    const ref = doc(db, ROOMS_COLLECTION, this.roomCode);

    const targetPlayerId = payload.targetPlayerId ?? null;
    const pelletsHit = payload.pelletsHit ?? 0;
    const isCrit = Boolean(payload.isCrit);

    const isRealistic = payload.loadout === 'realistic';
    const color = isRealistic
      ? getRealisticWeapon(payload.weaponId).color
      : (WEAPONS[payload.weaponId as WeaponId]?.color ?? '#00D4FF');
    const weaponNameAr = isRealistic
      ? getRealisticWeapon(payload.weaponId).nameAr
      : (WEAPONS[payload.weaponId as WeaponId]?.nameAr ?? 'ليزر');

    const zeroUp: WeaponUpgradeState = { damageLevel: 0, fireRateLevel: 0, magLevel: 0 };
    let perPelletDmg = 24;
    if (isRealistic) {
      const up = this.myLoadout.realisticUpgrades?.[payload.weaponId] ?? zeroUp;
      perPelletDmg = computeRealisticStats(payload.weaponId, up).damage;
    } else {
      const wid = (payload.weaponId as WeaponId) in WEAPONS ? (payload.weaponId as WeaponId) : 'laser';
      const up = this.myLoadout.upgrades?.[wid] ?? zeroUp;
      perPelletDmg = computeWeaponStats(wid, up).damage;
    }
    const rawDamage =
      targetPlayerId && pelletsHit > 0
        ? Math.min(
            120,
            Math.round(perPelletDmg * pelletsHit * (isCrit ? 1.45 : 1)),
          )
        : 0;

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as FirestoreTeamRoom;
        if (room.phase !== 'playing') return;
        const attacker = room.players[uid];
        if (!attacker || !attacker.alive) return;

        const nextShotSeq = (room.lastShot?.seq ?? 0) + 1;
        const nowMs = Date.now();
        const updates: Record<string, unknown> = {
          lastShot: {
            seq: nextShotSeq,
            shooterId: uid,
            color,
            loadout: payload.loadout,
            weaponId: payload.weaponId,
            end: payload.end,
            timestamp: nowMs,
          },
          [`players.${uid}.lastFiredMs`]: nowMs,
          [`players.${uid}.lastSeenMs`]: nowMs,
        };

        if (payload.targetPlayerId && rawDamage > 0 && payload.targetPlayerId !== uid) {
          const victim = room.players[payload.targetPlayerId];
          if (victim && victim.alive && victim.team !== attacker.team) {
            const nextHp = Math.max(0, victim.hp - rawDamage);
            updates[`players.${payload.targetPlayerId}.hp`] = nextHp;
            updates[`players.${uid}.score`] = (attacker.score || 0) + rawDamage;

            if (nextHp <= 0) {
              const nextBlue = attacker.team === 'blue' ? room.blueScore + 1 : room.blueScore;
              const nextRed = attacker.team === 'red' ? room.redScore + 1 : room.redScore;
              const limit = room.scoreLimit || DEFAULT_SCORE_LIMIT;
              const winner: TeamId | null =
                nextBlue >= limit ? 'blue' : nextRed >= limit ? 'red' : null;
              const feedItem: OnlineKillFeedItem = {
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                killerId: uid,
                killerName: attacker.name,
                killerTeam: attacker.team,
                victimId: victim.id,
                victimName: victim.name,
                victimTeam: victim.team,
                weaponNameAr,
                isCrit,
                timestamp: Date.now(),
              };

              updates[`players.${payload.targetPlayerId}.alive`] = false;
              updates[`players.${payload.targetPlayerId}.deaths`] = (victim.deaths || 0) + 1;
              updates[`players.${payload.targetPlayerId}.respawnAt`] = Date.now() + 3000;
              updates[`players.${uid}.kills`] = (attacker.kills || 0) + 1;
              updates[`players.${uid}.score`] = (attacker.score || 0) + rawDamage + 100;
              updates.blueScore = nextBlue;
              updates.redScore = nextRed;
              updates.killFeed = [...(room.killFeed || []), feedItem].slice(-6);
              if (winner) {
                updates.phase = 'ended';
                updates.winnerTeam = winner;
              }
            }
          }
        }

        updates.updatedAt = serverTimestamp();
        tx.update(ref, updates);
      });
    } catch {
      // Rapid-fire concurrent transactions can contend; retry/next shot continues cleanly
    }
  }

  public async sendEmp(x: number, z: number): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const db = getFirebaseDb();
    const ref = doc(db, ROOMS_COLLECTION, this.roomCode);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as FirestoreTeamRoom;
        if (room.phase !== 'playing') return;
        const attacker = room.players[uid];
        if (!attacker || !attacker.alive) return;

        const updates: Record<string, unknown> = {
          lastEmp: {
            seq: (room.lastEmp?.seq ?? 0) + 1,
            playerId: uid,
            playerName: attacker.name,
            x: Number(x.toFixed(2)),
            z: Number(z.toFixed(2)),
            timestamp: Date.now(),
          },
          updatedAt: serverTimestamp(),
        };

        const stunUntil = Date.now() + 2000;
        for (const p of Object.values(room.players)) {
          if (p.id !== uid && p.team !== attacker.team && p.alive) {
            const dist = Math.hypot((p.x || 0) - x, (p.z || 0) - z);
            if (dist <= 9) {
              updates[`players.${p.id}.stunUntil`] = stunUntil;
            }
          }
        }
        tx.update(ref, updates);
      });
    } catch {
      // ignore transient EMP sync failure
    }
  }

  public async activateJammer(durationMs: number): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const db = getFirebaseDb();
    const safeDuration = Math.max(2000, Math.min(10000, Math.round(durationMs)));
    const now = Date.now();
    try {
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        [`players.${uid}.jammedUntil`]: now + safeDuration,
        [`players.${uid}.lastSeenMs`]: now,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore transient jammer sync error
    }
  }

  public async respawnSelf(): Promise<void> {
    const uid = this.getCurrentUserUid();
    if (!uid || !this.roomCode) return;
    const db = getFirebaseDb();
    const ref = doc(db, ROOMS_COLLECTION, this.roomCode);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as FirestoreTeamRoom;
        const me = room.players[uid];
        if (!me || me.alive) return;
        const spawn = getSpawnForTeam(me.team, Math.floor(Math.random() * 3));
        tx.update(ref, {
          [`players.${uid}.hp`]: 100,
          [`players.${uid}.alive`]: true,
          [`players.${uid}.x`]: spawn.x,
          [`players.${uid}.z`]: spawn.z,
          [`players.${uid}.yaw`]: spawn.yaw,
          [`players.${uid}.respawnAt`]: 0,
          [`players.${uid}.stunUntil`]: 0,
          [`players.${uid}.lastSeenMs`]: Date.now(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch {
      // ignore transient respawn error
    }
  }

  public async leaveRoom(): Promise<void> {
    const uid = this.getCurrentUserUid();
    const code = this.roomCode;
    this.unsub?.();
    this.unsub = null;
    this.roomCode = null;
    this.lastRoom = null;
    this.seenKillIds.clear();

    if (code && uid) {
      try {
        const db = getFirebaseDb();
        const ref = doc(db, ROOMS_COLLECTION, code);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const room = snap.data() as FirestoreTeamRoom;
          const nextPlayers = { ...(room.players || {}) };
          delete nextPlayers[uid];
          const remaining = Object.keys(nextPlayers);
          if (remaining.length === 0) {
            tx.delete(ref);
          } else {
            tx.update(ref, {
              players: nextPlayers,
              playerIds: remaining,
              hostId: room.hostId === uid ? remaining[0] : room.hostId,
              updatedAt: serverTimestamp(),
            });
          }
        });
      } catch {
        // Fallback cleanup if transaction failed on single-player room
        try {
          const db = getFirebaseDb();
          await deleteDoc(doc(db, ROOMS_COLLECTION, code));
        } catch {
          // ignore
        }
      }
    }
    this.callbacks.onRoomUpdate(null);
  }

  public dispose(): void {
    this.unsub?.();
    this.unsub = null;
  }
}
