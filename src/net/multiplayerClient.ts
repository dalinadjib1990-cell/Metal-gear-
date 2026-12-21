import {
  ArenaId,
  ConnectionStatus,
  LoadoutMode,
  OnlineDirectoryPlayer,
  OnlineKillFeedItem,
  OnlineMatchMode,
  OnlineRoomState,
  RoomInviteEvent,
  ServerProfilePayload,
  ServerStats,
  TeamId,
  WeaponId,
} from '../types/game';

const PLAYER_TOKEN_KEY = 'wd_player_token';

export interface MatchRewardEntry {
  creditsEarned: number;
  xpEarned: number;
  won: boolean;
}

export interface MpCallbacks {
  onStatus: (status: ConnectionStatus) => void;
  onPing: (pingMs: number) => void;
  onServerStats: (stats: ServerStats) => void;
  onAuthed: (playerId: string, profile: ServerProfilePayload) => void;
  onProfileState: (profile: ServerProfilePayload) => void;
  onJoined: (playerId: string, room: OnlineRoomState) => void;
  onRoomState: (room: OnlineRoomState) => void;
  onLeft: () => void;
  onMatchStarted: (room: OnlineRoomState) => void;
  onRemoteShot: (data: {
    shooterId: string;
    color: string;
    loadout: LoadoutMode;
    weaponId: string;
    end: [number, number, number];
  }) => void;
  onPlayerDamaged: (data: {
    shooterId: string;
    victimId: string;
    damage: number;
    hp: number;
    isCrit: boolean;
  }) => void;
  onPlayerKilled: (data: {
    killerId: string;
    victimId: string;
    feedItem: OnlineKillFeedItem;
    room: OnlineRoomState;
  }) => void;
  onPlayerRespawned: (data: {
    playerId: string;
    x: number;
    y: number;
    z: number;
    hp: number;
  }) => void;
  onMatchEnded: (data: {
    room: OnlineRoomState;
    rewards: Record<string, MatchRewardEntry>;
  }) => void;
  onEmpEvent: (data: {
    playerId: string;
    playerName: string;
    x: number;
    z: number;
  }) => void;
  onOnlinePlayers?: (players: OnlineDirectoryPlayer[]) => void;
  onRoomInvite?: (invite: RoomInviteEvent) => void;
  onInviteSent?: (data: {
    targetName: string;
    roomCode: string;
    relation: 'friend' | 'enemy';
  }) => void;
  onError: (message: string) => void;
}

function getOrCreatePlayerToken(): string {
  try {
    const existing = window.localStorage.getItem(PLAYER_TOKEN_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(16);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const token =
      'wd_' +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    window.localStorage.setItem(PLAYER_TOKEN_KEY, token);
    return token;
  } catch {
    return `wd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MpCallbacks;
  private pendingQueue: string[] = [];
  private disposed = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private playerToken: string;
  private initialSeed: Partial<ServerProfilePayload> | undefined;
  private displayName = '';
  private photoURL = '';
  private authed = false;
  private lastRoomCode: string | null = null;

  constructor(callbacks: MpCallbacks) {
    this.callbacks = callbacks;
    this.playerToken = getOrCreatePlayerToken();
  }

  public getToken(): string {
    return this.playerToken;
  }

  public configureAuth(
    name: string,
    initialSeed?: Partial<ServerProfilePayload>,
    tokenOverride?: string,
    photoURL?: string,
  ): void {
    const cleanedToken = tokenOverride?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const tokenChanged = Boolean(cleanedToken && cleanedToken.length >= 8 && cleanedToken !== this.playerToken);
    if (cleanedToken && cleanedToken.length >= 8) {
      this.playerToken = cleanedToken;
    }
    this.displayName = name;
    this.initialSeed = initialSeed;
    this.photoURL = photoURL && photoURL.startsWith('https://') ? photoURL.slice(0, 512) : '';
    if (this.ws && this.ws.readyState === WebSocket.OPEN && (!this.authed || tokenChanged)) {
      this.sendAuth();
    }
  }

  private sendAuth(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'auth',
        token: this.playerToken,
        name: this.displayName || undefined,
        photoURL: this.photoURL || undefined,
        initialProfile: this.initialSeed,
      }),
    );
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 2500);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(8000, 700 * Math.pow(1.6, Math.min(this.reconnectAttempt, 6)));
    this.callbacks.onStatus('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  public connect(): void {
    if (this.disposed) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.callbacks.onStatus(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.callbacks.onStatus('disconnected');
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.authed = false;
      this.callbacks.onStatus('connected');
      this.sendAuth();
      this.startPingLoop();
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'pong': {
          const sentTs = Number(msg.ts);
          if (Number.isFinite(sentTs) && sentTs > 0) {
            const rtt = Math.max(1, Math.round(Date.now() - sentTs));
            this.callbacks.onPing(rtt);
          }
          break;
        }
        case 'server_stats':
          if (msg.stats) {
            this.callbacks.onServerStats(msg.stats as ServerStats);
          }
          break;
        case 'online_players':
          if (Array.isArray(msg.players)) {
            this.callbacks.onOnlinePlayers?.(msg.players as OnlineDirectoryPlayer[]);
          }
          break;
        case 'room_invite':
          if (msg.invite && typeof msg.invite === 'object') {
            this.callbacks.onRoomInvite?.(msg.invite as RoomInviteEvent);
          }
          break;
        case 'invite_sent':
          this.callbacks.onInviteSent?.({
            targetName: String(msg.targetName || ''),
            roomCode: String(msg.roomCode || ''),
            relation: msg.relation === 'enemy' ? 'enemy' : 'friend',
          });
          break;
        case 'authed':
          this.authed = true;
          this.callbacks.onAuthed(
            String(msg.playerId),
            msg.profile as ServerProfilePayload,
          );
          while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
            ws.send(this.pendingQueue.shift()!);
          }
          break;
        case 'profile_state':
          if (msg.profile) {
            this.callbacks.onProfileState(msg.profile as ServerProfilePayload);
          }
          break;
        case 'joined': {
          const room = msg.room as OnlineRoomState;
          this.lastRoomCode = room.code;
          this.callbacks.onJoined(String(msg.playerId), room);
          break;
        }
        case 'room_state': {
          const room = msg.room as OnlineRoomState;
          this.lastRoomCode = room.code;
          this.callbacks.onRoomState(room);
          break;
        }
        case 'left':
          this.lastRoomCode = null;
          this.callbacks.onLeft();
          break;
        case 'match_started':
          this.callbacks.onMatchStarted(msg.room as OnlineRoomState);
          break;
        case 'remote_shot':
          this.callbacks.onRemoteShot({
            shooterId: String(msg.shooterId),
            color: String(msg.color || '#00D4FF'),
            loadout: msg.loadout === 'realistic' ? 'realistic' : 'scifi',
            weaponId: String(msg.weaponId || 'laser'),
            end: (msg.end as [number, number, number]) ?? [0, 1.5, -10],
          });
          break;
        case 'player_damaged':
          this.callbacks.onPlayerDamaged({
            shooterId: String(msg.shooterId),
            victimId: String(msg.victimId),
            damage: Number(msg.damage) || 0,
            hp: Number(msg.hp) || 0,
            isCrit: Boolean(msg.isCrit),
          });
          break;
        case 'player_killed':
          this.callbacks.onPlayerKilled({
            killerId: String(msg.killerId),
            victimId: String(msg.victimId),
            feedItem: msg.feedItem as OnlineKillFeedItem,
            room: msg.room as OnlineRoomState,
          });
          break;
        case 'player_respawned':
          this.callbacks.onPlayerRespawned({
            playerId: String(msg.playerId),
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 0,
            z: Number(msg.z) || 0,
            hp: Number(msg.hp) || 100,
          });
          break;
        case 'match_ended':
          this.callbacks.onMatchEnded({
            room: msg.room as OnlineRoomState,
            rewards: (msg.rewards as Record<string, MatchRewardEntry>) || {},
          });
          break;
        case 'emp_event':
          this.callbacks.onEmpEvent({
            playerId: String(msg.playerId),
            playerName: String(msg.playerName || ''),
            x: Number(msg.x) || 0,
            z: Number(msg.z) || 0,
          });
          break;
        case 'error':
          this.callbacks.onError(String(msg.message || 'خطأ في الاتصال بالخادم'));
          break;
      }
    };

    ws.onclose = () => {
      this.stopPingLoop();
      this.authed = false;
      this.ws = null;
      if (this.disposed) {
        this.callbacks.onStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      if (!this.disposed) {
        this.callbacks.onStatus('reconnecting');
      }
    };
  }

  public getLastRoomCode(): string | null {
    return this.lastRoomCode;
  }

  private send(payload: unknown): void {
    const raw = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.authed) {
      this.ws.send(raw);
    } else {
      // Avoid queuing stale pose/shot packets while disconnected
      const t = (payload as { type?: string }).type;
      if (t !== 'player_pose' && t !== 'shoot' && t !== 'emp_blast') {
        this.pendingQueue.push(raw);
        if (this.pendingQueue.length > 20) this.pendingQueue.shift();
      }
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        this.connect();
      }
    }
  }

  public updateName(name: string): void {
    this.displayName = name;
    this.send({ type: 'update_name', name });
  }

  // ---- Server-validated shop operations ----
  public buyScifi(weaponId: WeaponId): void {
    this.send({ type: 'shop_buy_scifi', weaponId });
  }

  public equipScifi(weaponId: WeaponId): void {
    this.send({ type: 'shop_equip_scifi', weaponId });
  }

  public upgradeScifi(weaponId: WeaponId, stat: 'damage' | 'fireRate' | 'mag'): void {
    this.send({ type: 'shop_upgrade_scifi', weaponId, stat });
  }

  public buyRealistic(weaponId: string): void {
    this.send({ type: 'shop_buy_realistic', weaponId });
  }

  public equipRealistic(weaponId: string): void {
    this.send({ type: 'shop_equip_realistic', weaponId });
  }

  public upgradeRealistic(weaponId: string, stat: 'damage' | 'fireRate' | 'mag'): void {
    this.send({ type: 'shop_upgrade_realistic', weaponId, stat });
  }

  // ---- Matchmaking & Rooms ----
  public quickMatch(matchMode: OnlineMatchMode, arenaId: ArenaId, name?: string): void {
    if (name) this.displayName = name;
    this.send({ type: 'quick_match', matchMode, arenaId, name });
  }

  public createRoom(
    name: string,
    matchMode: OnlineMatchMode,
    arenaId: ArenaId,
    isPrivate = true,
    team?: TeamId,
  ): void {
    this.displayName = name;
    this.send({ type: 'create_room', name, matchMode, arenaId, isPrivate, team });
  }

  public joinRoom(code: string, name?: string, team?: TeamId): void {
    if (name) this.displayName = name;
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name, team });
  }

  public invitePlayer(
    targetId: string,
    relation: 'friend' | 'enemy',
    arenaId: ArenaId,
    team: TeamId,
  ): void {
    this.send({ type: 'invite_player', targetId, relation, arenaId, team });
  }

  public leaveRoom(): void {
    this.lastRoomCode = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.authed) {
      this.ws.send(JSON.stringify({ type: 'leave_room' }));
    }
  }

  public switchTeam(team: TeamId): void {
    this.send({ type: 'switch_team', team });
  }

  public setArena(arenaId: ArenaId): void {
    this.send({ type: 'set_arena', arenaId });
  }

  public setMode(matchMode: OnlineMatchMode): void {
    this.send({ type: 'set_mode', matchMode });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  // ---- Real-time Combat Events ----
  public sendPose(x: number, z: number, yaw: number, pitch: number, moveSpeed: number): void {
    this.send({ type: 'player_pose', x, z, yaw, pitch, moveSpeed });
  }

  public sendShoot(payload: {
    loadout: LoadoutMode;
    weaponId: string;
    targetPlayerId?: string | null;
    isCrit?: boolean;
    pelletsHit?: number;
    end: [number, number, number];
  }): void {
    this.send({ type: 'shoot', ...payload });
  }

  public sendEmp(): void {
    this.send({ type: 'emp_blast' });
  }

  public sendJammer(durationMs: number): void {
    this.send({ type: 'activate_jammer', durationMs });
  }

  public dispose(): void {
    this.disposed = true;
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.pendingQueue = [];
  }
}
