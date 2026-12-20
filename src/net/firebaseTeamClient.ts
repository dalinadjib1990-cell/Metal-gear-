import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { ArenaId, TeamId, TeamKillFeedItem, TeamPlayerState, TeamRoomState, WeaponId } from '../types/game';
import { getFirebaseDb } from './firebaseConfig';

const ROOMS_COLLECTION = 'lw_team_rooms';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function makePlayerId(): string {
  const existing = window.sessionStorage?.getItem('lw_fb_pid');
  if (existing) return existing;
  const id = `p_${Math.random().toString(36).slice(2, 10)}`;
  try {
    window.sessionStorage?.setItem('lw_fb_pid', id);
  } catch {
    // ignore storage errors
  }
  return id;
}

function formatFirestoreError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'permission-denied') {
    return 'تم رفض الوصول من قواعد أمان Firestore (permission-denied). تأكد من تفعيل Cloud Firestore والسماح بالقراءة/الكتابة لمجموعة lw_team_rooms.';
  }
  if (code === 'not-found') {
    return 'قاعدة بيانات Cloud Firestore غير مفعّلة بعد في مشروع Firebase.';
  }
  if (code === 'unavailable') {
    return 'تعذر الاتصال بخدمة Firebase حالياً — تحقق من الإنترنت.';
  }
  return `خطأ في اتصال Firebase: ${(err as Error)?.message ?? 'غير معروف'}`;
}

export interface FirebaseTeamCallbacks {
  onRoomUpdate: (room: TeamRoomState | null) => void;
  onError: (msg: string) => void;
  onConnected: () => void;
}

export class FirebaseTeamClient {
  public readonly playerId: string;
  private roomCode: string | null = null;
  private unsub: Unsubscribe | null = null;
  private callbacks: FirebaseTeamCallbacks;
  private lastPosePushMs = 0;

  constructor(callbacks: FirebaseTeamCallbacks) {
    this.callbacks = callbacks;
    this.playerId = makePlayerId();
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public async createRoom(
    name: string,
    arenaId: ArenaId,
    weaponId: WeaponId,
    team: TeamId = 'blue',
  ): Promise<string | null> {
    try {
      const db = getFirebaseDb();
      let code = makeCode();
      // Retry once if room code already exists
      const existing = await getDoc(doc(db, ROOMS_COLLECTION, code));
      if (existing.exists()) code = makeCode();

      const player: TeamPlayerState = {
        id: this.playerId,
        name: name.trim().slice(0, 18) || 'لاعب',
        team,
        hp: 100,
        maxHp: 100,
        alive: true,
        kills: 0,
        deaths: 0,
        weaponId,
        x: team === 'blue' ? -4 : 4,
        y: 0,
        z: team === 'blue' ? -7 : -11,
        yaw: 0,
        respawnAt: 0,
        lastSeenMs: Date.now(),
      };

      const room: TeamRoomState = {
        code,
        arenaId,
        hostId: this.playerId,
        phase: 'lobby',
        scoreLimit: 15,
        blueScore: 0,
        redScore: 0,
        winnerTeam: null,
        players: { [this.playerId]: player },
        killFeed: [],
        updatedAt: Date.now(),
      };

      await setDoc(doc(db, ROOMS_COLLECTION, code), room);
      this.subscribeRoom(code);
      this.callbacks.onConnected();
      return code;
    } catch (err) {
      this.callbacks.onError(formatFirestoreError(err));
      return null;
    }
  }

  public async joinRoom(
    rawCode: string,
    name: string,
    weaponId: WeaponId,
  ): Promise<boolean> {
    const code = rawCode.trim().toUpperCase();
    if (code.length < 4) {
      this.callbacks.onError('أدخل رمز غرفة مكون من 4 أحرف.');
      return false;
    }
    try {
      const db = getFirebaseDb();
      const ref = doc(db, ROOMS_COLLECTION, code);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        this.callbacks.onError('لم يتم العثور على الغرفة. تحقق من الرمز.');
        return false;
      }
      const data = snap.data() as TeamRoomState;
      const list = Object.values(data.players || {});
      if (list.length >= 8 && !data.players[this.playerId]) {
        this.callbacks.onError('الغرفة ممتلئة (الحد الأقصى 8 لاعبين).');
        return false;
      }
      // Auto-balance team assignment
      const blueCount = list.filter((p) => p.team === 'blue').length;
      const redCount = list.filter((p) => p.team === 'red').length;
      const assignedTeam: TeamId = blueCount <= redCount ? 'blue' : 'red';
      const spawnIndex = assignedTeam === 'blue' ? blueCount : redCount;
      const spawnX = (assignedTeam === 'blue' ? -4.5 : 4.5) + ((spawnIndex % 2) * 2.2 - 1.1);
      const spawnZ = -7.5 - Math.floor(spawnIndex / 2) * 2.4;

      const player: TeamPlayerState = {
        id: this.playerId,
        name: name.trim().slice(0, 18) || 'لاعب',
        team: assignedTeam,
        hp: 100,
        maxHp: 100,
        alive: true,
        kills: 0,
        deaths: 0,
        weaponId,
        x: spawnX,
        y: 0,
        z: spawnZ,
        yaw: 0,
        respawnAt: 0,
        lastSeenMs: Date.now(),
      };

      await updateDoc(ref, {
        [`players.${this.playerId}`]: player,
        updatedAt: Date.now(),
      });
      this.subscribeRoom(code);
      this.callbacks.onConnected();
      return true;
    } catch (err) {
      this.callbacks.onError(formatFirestoreError(err));
      return false;
    }
  }

  private subscribeRoom(code: string): void {
    this.unsub?.();
    this.roomCode = code;
    const db = getFirebaseDb();
    this.unsub = onSnapshot(
      doc(db, ROOMS_COLLECTION, code),
      (snap) => {
        if (!snap.exists()) {
          this.callbacks.onRoomUpdate(null);
          return;
        }
        this.callbacks.onRoomUpdate(snap.data() as TeamRoomState);
      },
      (err) => {
        this.callbacks.onError(formatFirestoreError(err));
      },
    );
  }

  public async switchTeam(team: TeamId): Promise<void> {
    if (!this.roomCode) return;
    try {
      const db = getFirebaseDb();
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        [`players.${this.playerId}.team`]: team,
        updatedAt: Date.now(),
      });
    } catch (err) {
      this.callbacks.onError(formatFirestoreError(err));
    }
  }

  public async setArena(arenaId: ArenaId): Promise<void> {
    if (!this.roomCode) return;
    try {
      const db = getFirebaseDb();
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        arenaId,
        updatedAt: Date.now(),
      });
    } catch (err) {
      this.callbacks.onError(formatFirestoreError(err));
    }
  }

  public async startMatch(): Promise<void> {
    if (!this.roomCode) return;
    try {
      const db = getFirebaseDb();
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        phase: 'playing',
        blueScore: 0,
        redScore: 0,
        winnerTeam: null,
        killFeed: [],
        updatedAt: Date.now(),
      });
    } catch (err) {
      this.callbacks.onError(formatFirestoreError(err));
    }
  }

  public pushPose(x: number, z: number, yaw: number, weaponId: WeaponId): void {
    if (!this.roomCode) return;
    const now = Date.now();
    if (now - this.lastPosePushMs < 190) return;
    this.lastPosePushMs = now;
    const db = getFirebaseDb();
    void updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
      [`players.${this.playerId}.x`]: Number(x.toFixed(2)),
      [`players.${this.playerId}.z`]: Number(z.toFixed(2)),
      [`players.${this.playerId}.yaw`]: Number(yaw.toFixed(2)),
      [`players.${this.playerId}.weaponId`]: weaponId,
      [`players.${this.playerId}.lastSeenMs`]: now,
    }).catch(() => {});
  }

  public async reportHit(victimId: string, damage: number): Promise<void> {
    if (!this.roomCode || victimId === this.playerId) return;
    const db = getFirebaseDb();
    const ref = doc(db, ROOMS_COLLECTION, this.roomCode);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const room = snap.data() as TeamRoomState;
        if (room.phase !== 'playing') return;
        const attacker = room.players[this.playerId];
        const victim = room.players[victimId];
        if (!attacker || !victim || !victim.alive) return;
        if (attacker.team === victim.team) return; // No friendly fire

        const nextHp = Math.max(0, victim.hp - Math.round(damage));
        const updates: Record<string, unknown> = {
          [`players.${victimId}.hp`]: nextHp,
          updatedAt: Date.now(),
        };

        if (nextHp <= 0) {
          const nextBlue = attacker.team === 'blue' ? room.blueScore + 1 : room.blueScore;
          const nextRed = attacker.team === 'red' ? room.redScore + 1 : room.redScore;
          const winner: TeamId | null =
            nextBlue >= room.scoreLimit ? 'blue' : nextRed >= room.scoreLimit ? 'red' : null;
          const feedItem: TeamKillFeedItem = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            killerName: attacker.name,
            killerTeam: attacker.team,
            victimName: victim.name,
            victimTeam: victim.team,
            timestamp: Date.now(),
          };
          updates[`players.${victimId}.alive`] = false;
          updates[`players.${victimId}.deaths`] = (victim.deaths || 0) + 1;
          updates[`players.${victimId}.respawnAt`] = Date.now() + 3000;
          updates[`players.${this.playerId}.kills`] = (attacker.kills || 0) + 1;
          updates.blueScore = nextBlue;
          updates.redScore = nextRed;
          updates.killFeed = [...(room.killFeed || []), feedItem].slice(-6);
          if (winner) {
            updates.phase = 'ended';
            updates.winnerTeam = winner;
          }
        }
        tx.update(ref, updates);
      });
    } catch {
      // Ignore concurrent transaction contention silently during rapid fire
    }
  }

  public async respawnSelf(): Promise<void> {
    if (!this.roomCode) return;
    const db = getFirebaseDb();
    try {
      await updateDoc(doc(db, ROOMS_COLLECTION, this.roomCode), {
        [`players.${this.playerId}.hp`]: 100,
        [`players.${this.playerId}.alive`]: true,
        [`players.${this.playerId}.respawnAt`]: 0,
        updatedAt: Date.now(),
      });
    } catch {
      // ignore transient errors
    }
  }

  public async leaveRoom(): Promise<void> {
    const code = this.roomCode;
    this.unsub?.();
    this.unsub = null;
    this.roomCode = null;
    if (code) {
      try {
        const db = getFirebaseDb();
        const ref = doc(db, ROOMS_COLLECTION, code);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const room = snap.data() as TeamRoomState;
          const nextPlayers = { ...room.players };
          delete nextPlayers[this.playerId];
          const remaining = Object.keys(nextPlayers);
          tx.update(ref, {
            players: nextPlayers,
            hostId: room.hostId === this.playerId ? (remaining[0] ?? '') : room.hostId,
            updatedAt: Date.now(),
          });
        });
      } catch {
        // ignore cleanup error
      }
    }
    this.callbacks.onRoomUpdate(null);
  }

  public dispose(): void {
    this.unsub?.();
    this.unsub = null;
  }
}
