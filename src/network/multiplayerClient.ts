import type {
  AnimState,
  ChatMessage,
  CombatEvent,
  DamageEvent,
  ElementType,
  EnemySnapshot,
  RegionId,
  RemotePlayerSnapshot,
  RoomMember,
  RoomSummary,
} from '../types/game';

export interface ActiveRoomState {
  id: string;
  name: string;
  isPrivate: boolean;
  hasPassword: boolean;
  leaderId: string;
  status: 'lobby' | 'playing';
  members: RoomMember[];
  chat: ChatMessage[];
}

export interface MultiplayerCallbacks {
  onConnected?: (playerId: string) => void;
  onDisconnected?: () => void;
  onRoomsList?: (rooms: RoomSummary[]) => void;
  onRoomState?: (room: ActiveRoomState | null) => void;
  onRoomError?: (message: string) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onWorldStart?: (players: RemotePlayerSnapshot[], enemies: EnemySnapshot[]) => void;
  onWorldTick?: (players: RemotePlayerSnapshot[], enemies: EnemySnapshot[]) => void;
  onCombatVfx?: (event: CombatEvent) => void;
  onDamageEvent?: (event: DamageEvent) => void;
  onEnemyKilled?: (info: {
    enemyId: string;
    enemyName: string;
    region: RegionId;
    isBoss: boolean;
    killerId: string;
    expReward: number;
    shardReward: number;
  }) => void;
  onComboUpdate?: (info: { count: number; multiplier: number; durationMs: number }) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  private reconnectTimer: number | null = null;
  private manualClose = false;
  public playerId: string | null = null;
  public connected = false;

  setCallbacks(cb: MultiplayerCallbacks) {
    this.callbacks = cb;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      if (this.reconnectTimer) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    };

    ws.onmessage = (evt) => {
      let msg: any;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }

      switch (msg.type) {
        case 'welcome':
          this.playerId = msg.playerId;
          this.callbacks.onConnected?.(msg.playerId);
          this.callbacks.onRoomsList?.(msg.rooms || []);
          break;
        case 'rooms:list':
          this.callbacks.onRoomsList?.(msg.rooms || []);
          break;
        case 'room:state':
          this.callbacks.onRoomState?.(msg.room);
          break;
        case 'room:left':
          this.callbacks.onRoomState?.(null);
          break;
        case 'room:error':
          this.callbacks.onRoomError?.(msg.message || 'Room error');
          break;
        case 'room:chat':
          this.callbacks.onChatMessage?.(msg.message);
          break;
        case 'world:start':
          this.callbacks.onWorldStart?.(msg.players || [], msg.enemies || []);
          break;
        case 'world:tick':
          this.callbacks.onWorldTick?.(msg.players || [], msg.enemies || []);
          break;
        case 'combat:vfx':
          this.callbacks.onCombatVfx?.(msg.event);
          break;
        case 'combat:damage':
          this.callbacks.onDamageEvent?.(msg.event);
          break;
        case 'enemy:killed':
          this.callbacks.onEnemyKilled?.(msg);
          break;
        case 'combo:update':
          this.callbacks.onComboUpdate?.({
            count: msg.count ?? 0,
            multiplier: msg.multiplier ?? 1,
            durationMs: msg.durationMs ?? 3000,
          });
          break;
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.callbacks.onDisconnected?.();
      if (!this.manualClose) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
      }
    };
  }

  disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private send(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  fetchRooms() {
    this.send({ type: 'rooms:fetch' });
  }

  updateProfile(name: string, characterId: string, level: number) {
    this.send({ type: 'profile:update', name, characterId, level });
  }

  createRoom(opts: {
    roomName: string;
    isPrivate: boolean;
    password?: string;
    playerName: string;
    characterId: string;
  }) {
    this.send({ type: 'room:create', ...opts });
  }

  joinRoom(opts: {
    roomId: string;
    password?: string;
    playerName: string;
    characterId: string;
  }) {
    this.send({ type: 'room:join', ...opts });
  }

  leaveRoom() {
    this.send({ type: 'room:leave' });
  }

  selectCharacter(characterId: string) {
    this.send({ type: 'room:selectCharacter', characterId });
  }

  toggleReady() {
    this.send({ type: 'room:toggleReady' });
  }

  sendChat(text: string) {
    this.send({ type: 'room:chat', text });
  }

  sendEmote(emote: string) {
    this.send({ type: 'room:emote', emote });
  }

  startAdventure() {
    this.send({ type: 'room:start' });
  }

  sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    animState: AnimState;
    hp: number;
    maxHp: number;
    level: number;
    characterId: string;
  }) {
    this.send({ type: 'player:state', ...state });
  }

  sendCombatAction(action: {
    attackType: CombatEvent['attackType'];
    element: ElementType;
    x: number;
    y: number;
    z: number;
    rotY: number;
    atkPower: number;
  }) {
    this.send({ type: 'combat:action', ...action });
  }
}

export const multiplayerClient = new MultiplayerClient();
