import { ArenaId, EnemyType, WeaponId } from '../types/game';

export interface MpPlayerInfo {
  id: string;
  name: string;
  color: string;
  score: number;
  kills: number;
  hp: number;
  alive: boolean;
  weaponId: WeaponId;
}

export interface MpEnemyInfo {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  angle: number;
  radius: number;
  y: number;
  stunned: boolean;
}

export interface MpRoomState {
  code: string;
  arenaId: ArenaId;
  hostId: string;
  phase: 'lobby' | 'playing' | 'victory' | 'defeat';
  wave: number;
  totalWaves: number;
  remainingCount: number;
  players: MpPlayerInfo[];
  enemies: MpEnemyInfo[];
}

export interface MpCallbacks {
  onStatus: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onJoined: (playerId: string, room: MpRoomState) => void;
  onRoomState: (room: MpRoomState) => void;
  onLeft: () => void;
  onRemoteFire: (data: {
    playerId: string;
    color: string;
    weaponId: WeaponId;
    end: [number, number, number];
  }) => void;
  onEnemyKilled: (data: {
    enemyId: number;
    killerId: string;
    killerName: string;
    scoreValue: number;
    enemyType: EnemyType;
  }) => void;
  onEmpEvent: (data: { playerId: string; playerName: string }) => void;
  onWaveStarted: (wave: number) => void;
  onWaveCleared: (wave: number) => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MpCallbacks;
  private pendingQueue: string[] = [];

  constructor(callbacks: MpCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.callbacks.onStatus('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onStatus('connected');
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        ws.send(this.pendingQueue.shift()!);
      }
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'joined':
          this.callbacks.onJoined(String(msg.playerId), msg.room as MpRoomState);
          break;
        case 'room_state':
          this.callbacks.onRoomState(msg.room as MpRoomState);
          break;
        case 'left':
          this.callbacks.onLeft();
          break;
        case 'remote_fire':
          this.callbacks.onRemoteFire({
            playerId: String(msg.playerId),
            color: String(msg.color),
            weaponId: msg.weaponId as WeaponId,
            end: (msg.end as [number, number, number]) ?? [0, 1.5, -10],
          });
          break;
        case 'enemy_killed':
          this.callbacks.onEnemyKilled({
            enemyId: Number(msg.enemyId),
            killerId: String(msg.killerId),
            killerName: String(msg.killerName),
            scoreValue: Number(msg.scoreValue),
            enemyType: msg.enemyType as EnemyType,
          });
          break;
        case 'emp_event':
          this.callbacks.onEmpEvent({
            playerId: String(msg.playerId),
            playerName: String(msg.playerName),
          });
          break;
        case 'wave_started':
          this.callbacks.onWaveStarted(Number(msg.wave));
          break;
        case 'wave_cleared':
          this.callbacks.onWaveCleared(Number(msg.wave));
          break;
        case 'error':
          this.callbacks.onError(String(msg.message || 'خطأ في الاتصال بالغرفة'));
          break;
      }
    };

    ws.onclose = () => {
      this.callbacks.onStatus('disconnected');
      this.ws = null;
    };

    ws.onerror = () => {
      this.callbacks.onError('تعذر الاتصال بخادم اللعب الجماعي.');
    };
  }

  private send(payload: unknown): void {
    const raw = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      this.pendingQueue.push(raw);
      this.connect();
    }
  }

  public createRoom(name: string, arenaId: ArenaId, weaponId: WeaponId): void {
    this.send({ type: 'create_room', name, arenaId, weaponId });
  }

  public joinRoom(code: string, name: string, weaponId: WeaponId): void {
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name, weaponId });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room' }));
    }
  }

  public setArena(arenaId: ArenaId): void {
    this.send({ type: 'set_arena', arenaId });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public restartMatch(): void {
    this.send({ type: 'restart_match' });
  }

  public sendFireVisual(weaponId: WeaponId, end: [number, number, number]): void {
    this.send({ type: 'fire_visual', weaponId, end });
  }

  public sendHitEnemy(enemyId: number, damage: number, isCrit: boolean): void {
    this.send({ type: 'hit_enemy', enemyId, damage, isCrit });
  }

  public sendEmpBlast(): void {
    this.send({ type: 'emp_blast' });
  }

  public sendPlayerHurt(hp: number): void {
    this.send({ type: 'player_hurt', hp });
  }

  public dispose(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.pendingQueue = [];
  }
}
