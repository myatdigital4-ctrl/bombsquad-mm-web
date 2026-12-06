import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { BombType, GameMode, MapChoice, OnslaughtPreset } from '../game/constants';

export interface RoomPeer {
  peerId: string;
  name: string;
  charId: string;
  isHost: boolean;
}

export interface RemoteFighterState {
  peerId: string;
  name: string;
  charId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  alive: boolean;
  holding: boolean;
  punching: boolean;
}

export interface RemoteBombThrow {
  peerId: string;
  type: BombType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface RoomStartPayload {
  mode: GameMode;
  preset: OnslaughtPreset;
  mapChoice: MapChoice;
}

export interface MultiplayerCallbacks {
  onPeersChange: (peers: RoomPeer[]) => void;
  onStartMatch: (payload: RoomStartPayload) => void;
  onRemoteState: (state: RemoteFighterState) => void;
  onRemoteBomb: (bomb: RemoteBombThrow) => void;
  onEmote: (name: string, emoji: string) => void;
  onStatus: (msg: string) => void;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class MultiplayerRoomService {
  private channel: RealtimeChannel | null = null;
  private peerId = `p_${Math.random().toString(36).slice(2, 9)}`;
  private roomCode: string | null = null;
  private isHost = false;
  private myName = 'Player';
  private myCharId = 'spaz';
  private peers: RoomPeer[] = [];
  private cb: MultiplayerCallbacks;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  public getPeerId(): string {
    return this.peerId;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public isConnected(): boolean {
    return this.channel !== null && this.roomCode !== null;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getPeers(): RoomPeer[] {
    return this.peers;
  }

  public async createRoom(name: string, charId: string): Promise<string> {
    const code = makeRoomCode();
    await this.joinRoom(code, name, charId, true);
    return code;
  }

  public async joinRoom(
    rawCode: string,
    name: string,
    charId: string,
    asHost = false,
  ): Promise<void> {
    await this.leaveRoom();
    const code = rawCode.trim().toUpperCase().slice(0, 6);
    if (!code) return;

    this.roomCode = code;
    this.myName = name.trim().slice(0, 24) || 'Player';
    this.myCharId = charId;
    this.isHost = asHost;

    const ch = supabase.channel(`bombsquad-room-${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.peerId },
      },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<RoomPeer>();
      const list: RoomPeer[] = [];
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry && entry.peerId) list.push(entry);
        }
      }
      // Sort host first, then alphabetically
      list.sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.peerId.localeCompare(b.peerId));
      // Elect first peer as host if original host left
      if (list.length > 0 && !list.some((p) => p.isHost)) {
        list[0].isHost = true;
        if (list[0].peerId === this.peerId) this.isHost = true;
      }
      this.peers = list;
      this.cb.onPeersChange(list);
    });

    ch.on('broadcast', { event: 'start_match' }, ({ payload }) => {
      if (payload) this.cb.onStartMatch(payload as RoomStartPayload);
    });

    ch.on('broadcast', { event: 'fighter_state' }, ({ payload }) => {
      if (payload) this.cb.onRemoteState(payload as RemoteFighterState);
    });

    ch.on('broadcast', { event: 'bomb_throw' }, ({ payload }) => {
      if (payload) this.cb.onRemoteBomb(payload as RemoteBombThrow);
    });

    ch.on('broadcast', { event: 'emote' }, ({ payload }) => {
      const p = payload as { name?: string; emoji?: string } | null;
      if (p?.emoji) this.cb.onEmote(p.name ?? 'Peer', p.emoji);
    });

    this.channel = ch;

    await new Promise<void>((resolve) => {
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({
            peerId: this.peerId,
            name: this.myName,
            charId: this.myCharId,
            isHost: this.isHost,
          });
          this.cb.onStatus(`Room ${code} connected`);
          resolve();
        }
      });
    });
  }

  public async updateCharacter(charId: string): Promise<void> {
    this.myCharId = charId;
    if (this.channel) {
      await this.channel.track({
        peerId: this.peerId,
        name: this.myName,
        charId: this.myCharId,
        isHost: this.isHost,
      });
    }
  }

  public broadcastStart(payload: RoomStartPayload): void {
    if (!this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'start_match',
      payload,
    });
  }

  public broadcastState(state: Omit<RemoteFighterState, 'peerId' | 'name' | 'charId'>): void {
    if (!this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'fighter_state',
      payload: {
        ...state,
        peerId: this.peerId,
        name: this.myName,
        charId: this.myCharId,
      },
    });
  }

  public broadcastBomb(bomb: Omit<RemoteBombThrow, 'peerId'>): void {
    if (!this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'bomb_throw',
      payload: { ...bomb, peerId: this.peerId },
    });
  }

  public broadcastEmote(emoji: string): void {
    if (!this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'emote',
      payload: { name: this.myName, emoji },
    });
  }

  public async leaveRoom(): Promise<void> {
    if (this.channel) {
      await supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.roomCode = null;
    this.isHost = false;
    this.peers = [];
    this.cb.onPeersChange([]);
  }
}
