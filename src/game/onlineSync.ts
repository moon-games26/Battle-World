import type { RealtimeChannel } from '@supabase/supabase-js';
import { getCurrentUser } from '../lib/auth';
import { isSupabaseConfigured, tryGetSupabase } from '../lib/supabase';
import { HERO_IDS } from './heroes';
import { getTargetPlayerCount, normalizeRoomCode } from './multiplayer';
import type {
  AnimPose,
  GameModeId,
  GameState,
  HeroId,
  MapThemeId,
  PlayerInput,
  TeamId,
  TeamSize,
} from './types';

export interface OnlineRoomDoc {
  roomCode: string;
  hostUid: string;
  mode: GameModeId;
  teamSize: TeamSize;
  mapTheme: MapThemeId;
  status: 'waiting' | 'playing' | 'finished';
  seed: number;
  maxPlayers: number;
  playerCount: number;
}

export interface OnlineRoomPlayer {
  uid: string;
  username: string;
  tag: string;
  heroId: HeroId;
  team: TeamId;
  rp: number;
  ready: boolean;
  isHost: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  shieldHp: number;
  alive: boolean;
  pose: AnimPose;
  kills: number;
  deaths: number;
  primaryHeld: boolean;
  sigSeq: number;
  ultSeq: number;
  dashSeq: number;
}

export interface VoiceState {
  micOn: boolean;
  speakerOn: boolean;
  micBusy: boolean;
  micError: string;
  teammateCount: number;
  connectedVoicePeers: number;
}

export interface OnlineSessionState {
  active: boolean;
  room: OnlineRoomDoc | null;
  players: OnlineRoomPlayer[];
  myUid: string;
  connectionMode: 'idle' | 'connecting' | 'p2p' | 'relay';
  p2pCount: number;
  error: string;
  statusText: string;
  voice: VoiceState;
}

interface NetMotionPacket {
  t: 's';
  uid: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  shieldHp: number;
  alive: boolean;
  pose: AnimPose;
  kills: number;
  deaths: number;
  primaryHeld: boolean;
  sigSeq: number;
  ultSeq: number;
  dashSeq: number;
  ts: number;
}

interface BroadcastSignalPayload {
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
}

interface RoomRow {
  room_code: string;
  host_uid: string;
  mode: string;
  team_size: string;
  map_theme: string;
  status: string;
  seed: number;
  max_players: number;
}

interface RoomPlayerRow {
  room_code: string;
  uid: string;
  username: string;
  tag: string;
  hero_id: string;
  team: number;
  rp: number;
  ready: boolean;
  is_host: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim_angle: number;
  facing: number;
  hp: number;
  max_hp: number;
  shield_hp: number;
  alive: boolean;
  pose: string;
  kills: number;
  deaths: number;
  primary_held: boolean;
  sig_seq: number;
  ult_seq: number;
  dash_seq: number;
}

interface RemoteTrack {
  target: NetMotionPacket;
  lastSigSeq: number;
  lastUltSeq: number;
  lastDashSeq: number;
  lastReceivedMs: number;
}

const VALID_POSES = new Set<AnimPose>([
  'idle',
  'run',
  'jump',
  'fly',
  'dash',
  'shoot',
  'ult',
  'hurt',
]);

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function safeHero(raw: unknown): HeroId {
  return HERO_IDS.includes(raw as HeroId) ? (raw as HeroId) : 'ironman';
}

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function clampInt(v: number, min: number, max: number): number {
  return Math.round(clampNum(v, min, max));
}

function mapRoomRow(row: RoomRow, playerCount: number): OnlineRoomDoc {
  return {
    roomCode: row.room_code,
    hostUid: row.host_uid,
    mode: (row.mode === 'ffa' || row.mode === 'core' || row.mode === 'boss' ? row.mode : 'tdm') as GameModeId,
    teamSize: (row.team_size === 'solo' || row.team_size === 'squad' ? row.team_size : 'duo') as TeamSize,
    mapTheme: (row.map_theme === 'krypton_ruins' || row.map_theme === 'hidden_leaf'
      ? row.map_theme
      : 'stark_tower') as MapThemeId,
    status: (row.status === 'playing' || row.status === 'finished' ? row.status : 'waiting'),
    seed: Number(row.seed) || 1000,
    maxPlayers: Number(row.max_players) || 4,
    playerCount,
  };
}

function mapPlayerRow(row: RoomPlayerRow): OnlineRoomPlayer {
  const poseRaw = row.pose as AnimPose;
  return {
    uid: row.uid,
    username: row.username,
    tag: row.tag,
    heroId: safeHero(row.hero_id),
    team: (row.team === 2 ? 2 : row.team === 0 ? 0 : 1) as TeamId,
    rp: Number(row.rp) || 0,
    ready: Boolean(row.ready),
    isHost: Boolean(row.is_host),
    x: Number(row.x) || 400,
    y: Number(row.y) || 300,
    vx: Number(row.vx) || 0,
    vy: Number(row.vy) || 0,
    aimAngle: Number(row.aim_angle) || 0,
    facing: row.facing === -1 ? -1 : 1,
    hp: Number(row.hp) || 100,
    maxHp: Math.max(1, Number(row.max_hp) || 100),
    shieldHp: Number(row.shield_hp) || 0,
    alive: Boolean(row.alive),
    pose: VALID_POSES.has(poseRaw) ? poseRaw : 'idle',
    kills: Number(row.kills) || 0,
    deaths: Number(row.deaths) || 0,
    primaryHeld: Boolean(row.primary_held),
    sigSeq: Number(row.sig_seq) || 0,
    ultSeq: Number(row.ult_seq) || 0,
    dashSeq: Number(row.dash_seq) || 0,
  };
}

export function getMultiplayerFormatLabel(teamSize: TeamSize): string {
  if (teamSize === 'solo') return '1v1';
  if (teamSize === 'duo') return '2v2';
  return 'Squad v Squad';
}

export function getMultiplayerFormatShort(teamSize: TeamSize): string {
  return getMultiplayerFormatLabel(teamSize);
}

export function getMultiplayerMaxPlayers(mode: GameModeId, teamSize: TeamSize): number {
  return Math.max(2, Math.min(6, getTargetPlayerCount(mode, teamSize)));
}

/**
 * Direct Supabase + WebRTC P2P multiplayer coordinator:
 * - Supabase Postgres (`online_rooms` + `room_players`) enforces RLS & atomic room join/leave RPCs.
 * - Supabase Realtime Broadcast (`room:${roomCode}`) delivers instant lobby updates & zero-write WebRTC SDP/ICE signaling.
 * - WebRTC DataChannels carry 20Hz combat state + teammate-only audio tracks (Mic / Speaker toggles).
 * - Automatic throttled (~2.5Hz) Postgres relay fallback keeps matches playable behind strict mobile NATs.
 */
export class OnlineRoomManager {
  private roomCode = '';
  private isHost = false;
  private isLocalMode = false;
  private roomDoc: OnlineRoomDoc | null = null;
  private playersMap = new Map<string, OnlineRoomPlayer>();
  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private remoteTracks = new Map<string, RemoteTrack>();
  private realtimeChannel: RealtimeChannel | null = null;
  private localChannel: BroadcastChannel | null = null;
  private pollTimer: number | null = null;
  private refreshInFlight = false;
  private lastGameLaunchSeed = -1;

  private lastP2pSendMs = 0;
  private lastRelaySendMs = 0;
  private relayInFlight = false;
  private sigSeq = 0;
  private ultSeq = 0;
  private dashSeq = 0;
  private error = '';
  private statusText = '';

  // Teammate-only WebRTC voice chat state
  private micOn = false;
  private speakerOn = true;
  private micBusy = false;
  private micError = '';
  private localStream: MediaStream | null = null;
  private audioSenders = new Map<string, RTCRtpSender>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private makingOffer = new Map<string, boolean>();
  private ignoreOffer = new Map<string, boolean>();

  private onState: (state: OnlineSessionState) => void;
  private onMatchStart: (payload: {
    roomCode: string;
    mode: GameModeId;
    teamSize: TeamSize;
    mapTheme: MapThemeId;
    seed: number;
    localTeam: TeamId;
    players: OnlineRoomPlayer[];
  }) => void;

  constructor(
    onState: (state: OnlineSessionState) => void,
    onMatchStart: (payload: {
      roomCode: string;
      mode: GameModeId;
      teamSize: TeamSize;
      mapTheme: MapThemeId;
      seed: number;
      localTeam: TeamId;
      players: OnlineRoomPlayer[];
    }) => void
  ) {
    this.onState = onState;
    this.onMatchStart = onMatchStart;
  }

  getMyUid(): string {
    return getCurrentUser()?.uid ?? '';
  }

  isSignedInForRooms(): boolean {
    return Boolean(getCurrentUser());
  }

  isSignedInVerified(): boolean {
    const u = getCurrentUser();
    return Boolean(isSupabaseConfigured && u && !u.isGuest);
  }

  isGuestSession(): boolean {
    const u = getCurrentUser();
    return Boolean(u && u.isGuest);
  }

  private isTeammate(remoteUid: string): boolean {
    const myUid = this.getMyUid();
    if (!myUid || !remoteUid || remoteUid === myUid) return false;
    const me = this.playersMap.get(myUid);
    const other = this.playersMap.get(remoteUid);
    if (!me || !other) return false;
    if (this.roomDoc?.mode === 'boss') return true;
    if (this.roomDoc?.teamSize === 'solo') return false;
    return me.team !== 0 && me.team === other.team;
  }

  private countTeammates(): number {
    const myUid = this.getMyUid();
    let count = 0;
    for (const p of this.playersMap.values()) {
      if (p.uid !== myUid && this.isTeammate(p.uid)) count += 1;
    }
    return count;
  }

  private countConnectedVoicePeers(): number {
    let count = 0;
    for (const [uid, el] of this.remoteAudioEls) {
      if (this.isTeammate(uid) && el.srcObject) count += 1;
    }
    return count;
  }

  getSessionState(): OnlineSessionState {
    const myUid = this.getMyUid();
    const players = Array.from(this.playersMap.values()).sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      if (a.team !== b.team) return a.team - b.team;
      return a.username.localeCompare(b.username);
    });
    const openChannels = Array.from(this.channels.values()).filter((c) => c.readyState === 'open').length;
    const remotePlayerCount = players.filter((p) => p.uid !== myUid).length;

    let connectionMode: OnlineSessionState['connectionMode'] = 'idle';
    if (this.roomCode) {
      if (openChannels > 0) connectionMode = 'p2p';
      else if (remotePlayerCount > 0) connectionMode = 'relay';
      else connectionMode = 'connecting';
    }

    return {
      active: Boolean(this.roomCode && this.roomDoc),
      room: this.roomDoc,
      players,
      myUid,
      connectionMode,
      p2pCount: openChannels,
      error: this.error,
      statusText: this.statusText,
      voice: {
        micOn: this.micOn,
        speakerOn: this.speakerOn,
        micBusy: this.micBusy,
        micError: this.micError,
        teammateCount: this.countTeammates(),
        connectedVoicePeers: this.countConnectedVoicePeers(),
      },
    };
  }

  async toggleMic(): Promise<void> {
    if (this.micBusy) return;
    this.micError = '';

    if (this.micOn) {
      this.stopLocalMic();
      this.emit();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micError = 'Voice mic is not supported on this browser.';
      this.emit();
      return;
    }

    this.micBusy = true;
    this.emit();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.micOn = true;
      this.syncVoiceSenders();
      if (this.countTeammates() === 0 && this.roomDoc?.teamSize === 'solo' && this.roomDoc?.mode !== 'boss') {
        this.micError = 'Mic ready — switch to 2v2 or Squad v Squad to talk with teammates.';
      }
    } catch (err) {
      const name = (err as { name?: string })?.name ?? '';
      this.micError =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission blocked. Allow mic access in browser settings.'
          : 'Could not access microphone on this device.';
      this.micOn = false;
    } finally {
      this.micBusy = false;
      this.emit();
    }
  }

  toggleSpeaker(): void {
    this.speakerOn = !this.speakerOn;
    this.applySpeakerMuteState();
    this.emit();
  }

  private applySpeakerMuteState(): void {
    for (const [uid, el] of this.remoteAudioEls) {
      const shouldHear = this.speakerOn && this.isTeammate(uid);
      el.muted = !shouldHear;
      if (shouldHear) {
        void el.play().catch(() => {
          // Will unlock on next user gesture
        });
      }
    }
  }

  private stopLocalMic(): void {
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      this.localStream = null;
    }
    for (const [uid, sender] of this.audioSenders) {
      const pc = this.peers.get(uid);
      if (pc && pc.signalingState !== 'closed') {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore
        }
      }
    }
    this.audioSenders.clear();
    this.micOn = false;
  }

  private syncVoiceSenders(): void {
    const audioTrack = this.micOn ? this.localStream?.getAudioTracks()[0] ?? null : null;
    for (const [uid, pc] of this.peers) {
      if (pc.signalingState === 'closed') continue;
      const shouldSend = Boolean(audioTrack && this.isTeammate(uid));
      const existing = this.audioSenders.get(uid);
      if (shouldSend && audioTrack && !existing) {
        try {
          const sender = pc.addTrack(audioTrack, this.localStream!);
          this.audioSenders.set(uid, sender);
        } catch {
          // Non-fatal
        }
      } else if (!shouldSend && existing) {
        try {
          pc.removeTrack(existing);
        } catch {
          // Non-fatal
        }
        this.audioSenders.delete(uid);
      }
    }
    this.applySpeakerMuteState();
  }

  private removeRemoteAudio(uid: string): void {
    const el = this.remoteAudioEls.get(uid);
    if (el) {
      try {
        el.srcObject = null;
        el.remove();
      } catch {
        // Ignore
      }
      this.remoteAudioEls.delete(uid);
    }
  }

  private emit(): void {
    this.onState(this.getSessionState());
  }

  private subscribeRealtime(code: string): void {
    const supabase = tryGetSupabase();
    if (!supabase) return;

    this.detachRealtime();
    const channel = supabase.channel(`room:${code}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'room_changed' }, () => {
        void this.refreshRoomState();
      })
      .on('broadcast', { event: 'signal' }, ({ payload }) => {
        const myUid = this.getMyUid();
        if (!myUid || !payload || typeof payload !== 'object') return;
        const msg = payload as BroadcastSignalPayload;
        if (msg.toUid !== myUid || !msg.fromUid || !msg.kind || typeof msg.payload !== 'string') {
          return;
        }
        void this.handleIncomingSignal(code, myUid, msg.fromUid, msg.kind, msg.payload);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'online_rooms', filter: `room_code=eq.${code}` },
        () => {
          void this.refreshRoomState();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_players', filter: `room_code=eq.${code}` },
        () => {
          void this.refreshRoomState();
        }
      )
      .subscribe();

    this.realtimeChannel = channel;
  }

  private detachRealtime(): void {
    const ch = this.realtimeChannel;
    this.realtimeChannel = null;
    if (ch) {
      const supabase = tryGetSupabase();
      if (supabase) {
        void supabase.removeChannel(ch);
      }
    }
  }

  private notifyRoomChanged(): void {
    if (this.isLocalMode) {
      try {
        this.localChannel?.postMessage({ type: 'room_changed', roomCode: this.roomCode, ts: Date.now() });
      } catch {
        // Ignore
      }
      return;
    }
    if (!this.realtimeChannel) return;
    void this.realtimeChannel.send({
      type: 'broadcast',
      event: 'room_changed',
      payload: { ts: Date.now() },
    });
  }

  private readLocalRooms(): Record<string, { room: OnlineRoomDoc; players: OnlineRoomPlayer[] }> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('bw_local_rooms_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private writeLocalRooms(map: Record<string, { room: OnlineRoomDoc; players: OnlineRoomPlayer[] }>): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('bw_local_rooms_v1', JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }

  private attachLocalChannel(code: string): void {
    this.detachLocalChannel();
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel('bw_local_rooms_v1');
    bc.onmessage = (ev) => {
      if (ev.data?.roomCode === code) {
        const snap = this.readLocalRooms()[code];
        const myUid = this.getMyUid();
        if (!snap) {
          this.error = 'The host closed the room.';
          void this.leaveRoom();
          return;
        }
        if (myUid) {
          this.applyPlayersSnapshot(snap.players, myUid);
          this.handleRoomUpdate(snap.room, myUid);
          this.emit();
        }
      }
    };
    this.localChannel = bc;
  }

  private detachLocalChannel(): void {
    if (this.localChannel) {
      try {
        this.localChannel.close();
      } catch {
        // Ignore
      }
      this.localChannel = null;
    }
  }

  private async fetchRoomSnapshot(
    code: string
  ): Promise<{ room: OnlineRoomDoc; players: OnlineRoomPlayer[] } | null> {
    if (this.isLocalMode) {
      return this.readLocalRooms()[code] ?? null;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return null;

    const [{ data: roomRow, error: roomErr }, { data: playerRows, error: playerErr }] =
      await Promise.all([
        supabase.from('online_rooms').select('*').eq('room_code', code).maybeSingle(),
        supabase.from('room_players').select('*').eq('room_code', code),
      ]);

    if (roomErr) throw new Error(roomErr.message);
    if (!roomRow) return null;
    if (playerErr) throw new Error(playerErr.message);

    const players = (playerRows ?? []).map((r) => mapPlayerRow(r as RoomPlayerRow));
    const room = mapRoomRow(roomRow as RoomRow, players.length);
    return { room, players };
  }

  async createRoom(params: {
    username: string;
    tag: string;
    heroId: HeroId;
    mode: GameModeId;
    teamSize: TeamSize;
    mapTheme: MapThemeId;
    rp: number;
  }): Promise<boolean> {
    if (!this.isSignedInForRooms()) {
      this.error = 'Tap "Play as Guest" or sign in to host an online room.';
      this.emit();
      return false;
    }

    await this.leaveRoom();
    this.error = '';

    const myUid = this.getMyUid();
    const maxPlayers = getMultiplayerMaxPlayers(params.mode, params.teamSize);
    const seed = Math.floor(Math.random() * 900000) + 1000;
    const cleanName = params.username.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'Player';
    const cleanTag = /^\d{4}$/.test(params.tag) ? params.tag : '1000';

    const supabase = tryGetSupabase();
    if (!supabase) {
      const code = generateRoomCode();
      const room: OnlineRoomDoc = {
        roomCode: code,
        hostUid: myUid,
        mode: params.mode,
        teamSize: params.teamSize,
        mapTheme: params.mapTheme,
        status: 'waiting',
        seed,
        maxPlayers,
        playerCount: 1,
      };
      const hostPlayer: OnlineRoomPlayer = {
        uid: myUid,
        username: cleanName,
        tag: cleanTag,
        heroId: safeHero(params.heroId),
        team: 1,
        rp: Math.max(0, Math.min(999999, Math.round(params.rp || 0))),
        ready: true,
        isHost: true,
        x: 400,
        y: 300,
        vx: 0,
        vy: 0,
        aimAngle: 0,
        facing: 1,
        hp: 100,
        maxHp: 100,
        shieldHp: 0,
        alive: true,
        pose: 'idle',
        kills: 0,
        deaths: 0,
        primaryHeld: false,
        sigSeq: 0,
        ultSeq: 0,
        dashSeq: 0,
      };
      const allRooms = this.readLocalRooms();
      allRooms[code] = { room, players: [hostPlayer] };
      this.writeLocalRooms(allRooms);

      this.isLocalMode = true;
      this.roomCode = code;
      this.roomDoc = room;
      this.isHost = true;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      this.playersMap.set(hostPlayer.uid, hostPlayer);
      this.attachLocalChannel(code);
      this.statusText = `Local Room ${code} live (same-browser tabs). Add Supabase env vars for cross-device online play.`;
      this.emit();
      return true;
    }

    try {
      let createdCode = '';
      for (let attempt = 0; attempt < 4; attempt++) {
        const candidate = generateRoomCode();
        const { error: insertErr } = await supabase.from('online_rooms').insert({
          room_code: candidate,
          host_uid: myUid,
          mode: params.mode,
          team_size: params.teamSize,
          map_theme: params.mapTheme,
          status: 'waiting',
          seed,
          max_players: maxPlayers,
        });
        if (!insertErr) {
          createdCode = candidate;
          break;
        }
        if (insertErr.code !== '23505') {
          throw new Error(insertErr.message);
        }
      }

      if (!createdCode) {
        this.error = 'Could not generate a unique room code. Please retry.';
        this.emit();
        return false;
      }

      const { error: slotErr } = await supabase.from('room_players').insert({
        room_code: createdCode,
        uid: myUid,
        username: cleanName,
        tag: cleanTag,
        hero_id: safeHero(params.heroId),
        team: 1,
        rp: Math.max(0, Math.min(999999, Math.round(params.rp || 0))),
        ready: true,
        is_host: true,
      });
      if (slotErr) throw new Error(slotErr.message);

      const snapshot = await this.fetchRoomSnapshot(createdCode);
      if (!snapshot) throw new Error('Room could not be opened.');

      this.roomCode = createdCode;
      this.roomDoc = snapshot.room;
      this.isHost = true;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      for (const p of snapshot.players) this.playersMap.set(p.uid, p);
      this.statusText = `Room ${this.roomCode} live — share this code with friends on any phone or PC.`;
      this.subscribeRealtime(createdCode);
      this.schedulePoll();
      this.emit();
      return true;
    } catch (err) {
      this.error =
        err instanceof Error && err.message
          ? err.message
          : 'Could not create online room. Please check your connection and try again.';
      this.emit();
      return false;
    }
  }

  async joinRoom(params: {
    rawCode: string;
    username: string;
    tag: string;
    heroId: HeroId;
    rp: number;
  }): Promise<boolean> {
    if (!this.isSignedInForRooms()) {
      this.error = 'Tap "Play as Guest" or sign in to join a friend’s room.';
      this.emit();
      return false;
    }

    const code = normalizeRoomCode(params.rawCode);
    if (code.length < 4) {
      this.error = 'Enter a valid 4–6 character room code.';
      this.emit();
      return false;
    }

    await this.leaveRoom();
    this.error = '';

    const supabase = tryGetSupabase();
    if (!supabase) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[code];
      if (!entry) {
        this.error = `Local room "${code}" was not found. Host a room in another tab first, or connect Supabase for cross-device rooms.`;
        this.emit();
        return false;
      }
      const myUid = this.getMyUid();
      const cleanName = params.username.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'Player';
      const cleanTag = /^\d{4}$/.test(params.tag) ? params.tag : '1000';
      const existingIdx = entry.players.findIndex((p) => p.uid === myUid);
      if (existingIdx < 0 && entry.players.length >= entry.room.maxPlayers) {
        this.error = `Room "${code}" is full (${entry.players.length}/${entry.room.maxPlayers}).`;
        this.emit();
        return false;
      }
      const t1 = entry.players.filter((p) => p.team === 1).length;
      const t2 = entry.players.filter((p) => p.team === 2).length;
      const nextTeam: TeamId = entry.room.mode === 'boss' || t1 <= t2 ? 1 : 2;
      const playerObj: OnlineRoomPlayer = {
        uid: myUid,
        username: cleanName,
        tag: cleanTag,
        heroId: safeHero(params.heroId),
        team: existingIdx >= 0 ? entry.players[existingIdx].team : nextTeam,
        rp: Math.max(0, Math.min(999999, Math.round(params.rp || 0))),
        ready: false,
        isHost: entry.room.hostUid === myUid,
        x: 400,
        y: 300,
        vx: 0,
        vy: 0,
        aimAngle: 0,
        facing: 1,
        hp: 100,
        maxHp: 100,
        shieldHp: 0,
        alive: true,
        pose: 'idle',
        kills: 0,
        deaths: 0,
        primaryHeld: false,
        sigSeq: 0,
        ultSeq: 0,
        dashSeq: 0,
      };
      if (existingIdx >= 0) entry.players[existingIdx] = playerObj;
      else entry.players.push(playerObj);
      entry.room.playerCount = entry.players.length;
      this.writeLocalRooms(allRooms);

      this.isLocalMode = true;
      this.roomCode = code;
      this.roomDoc = entry.room;
      this.isHost = entry.room.hostUid === myUid;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      this.attachLocalChannel(code);
      this.applyPlayersSnapshot(entry.players, myUid);
      this.notifyRoomChanged();
      this.statusText = `Connected to Local Room ${code} (same-browser mode).`;
      this.emit();
      return true;
    }

    try {
      const { error: rpcErr } = await supabase.rpc('join_online_room', {
        p_room_code: code,
        p_username: params.username,
        p_tag: params.tag,
        p_hero_id: safeHero(params.heroId),
        p_rp: Math.max(0, Math.min(999999, Math.round(params.rp || 0))),
      });
      if (rpcErr) {
        this.error = rpcErr.message || `Room "${code}" was not found.`;
        this.emit();
        return false;
      }

      const snapshot = await this.fetchRoomSnapshot(code);
      if (!snapshot) {
        this.error = `Room "${code}" was not found. Double-check the code with your host.`;
        this.emit();
        return false;
      }

      const uid = this.getMyUid();
      this.roomCode = snapshot.room.roomCode;
      this.roomDoc = snapshot.room;
      this.isHost = snapshot.room.hostUid === uid;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      this.subscribeRealtime(this.roomCode);
      this.applyPlayersSnapshot(snapshot.players, uid);
      this.notifyRoomChanged();
      this.statusText = `Connected to Room ${this.roomCode}. Establishing P2P link...`;
      this.schedulePoll();
      this.emit();
      return true;
    } catch (err) {
      this.error =
        err instanceof Error && err.message
          ? err.message
          : 'Could not reach room service. Please retry.';
      this.emit();
      return false;
    }
  }

  async updateRoomSettings(patch: {
    mode?: GameModeId;
    teamSize?: TeamSize;
    mapTheme?: MapThemeId;
  }): Promise<void> {
    if (!this.roomCode || !this.roomDoc || !this.isHost) return;
    const nextMode = patch.mode ?? this.roomDoc.mode;
    const nextTeamSize = patch.teamSize ?? this.roomDoc.teamSize;
    const nextMap = patch.mapTheme ?? this.roomDoc.mapTheme;
    const maxPlayers = getMultiplayerMaxPlayers(nextMode, nextTeamSize);

    if (this.isLocalMode) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[this.roomCode];
      if (!entry) return;
      entry.room = {
        ...entry.room,
        mode: nextMode,
        teamSize: nextTeamSize,
        mapTheme: nextMap,
        maxPlayers,
      };
      this.writeLocalRooms(allRooms);
      this.roomDoc = entry.room;
      this.notifyRoomChanged();
      this.emit();
      return;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return;

    try {
      const { data, error } = await supabase
        .from('online_rooms')
        .update({
          mode: nextMode,
          team_size: nextTeamSize,
          map_theme: nextMap,
          max_players: maxPlayers,
          updated_at: new Date().toISOString(),
        })
        .eq('room_code', this.roomCode)
        .select('*')
        .single();
      if (!error && data) {
        this.roomDoc = mapRoomRow(data as RoomRow, this.playersMap.size);
        this.notifyRoomChanged();
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async updateMyHero(heroId: HeroId): Promise<void> {
    const uid = this.getMyUid();
    if (!this.roomCode || !uid) return;
    if (this.isLocalMode) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[this.roomCode];
      const pl = entry?.players.find((p) => p.uid === uid);
      if (pl && entry) {
        pl.heroId = safeHero(heroId);
        this.writeLocalRooms(allRooms);
        this.playersMap.set(pl.uid, { ...pl });
        this.notifyRoomChanged();
        this.emit();
      }
      return;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('room_players')
        .update({ hero_id: safeHero(heroId), updated_at: new Date().toISOString() })
        .eq('room_code', this.roomCode)
        .eq('uid', uid)
        .select('*')
        .single();
      if (!error && data) {
        const mapped = mapPlayerRow(data as RoomPlayerRow);
        this.playersMap.set(mapped.uid, mapped);
        this.notifyRoomChanged();
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async switchMyTeam(): Promise<void> {
    const uid = this.getMyUid();
    if (!this.roomCode || !this.roomDoc || !uid) return;
    const me = this.playersMap.get(uid);
    if (!me) return;
    const nextTeam: TeamId = me.team === 1 ? 2 : 1;
    if (this.isLocalMode) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[this.roomCode];
      const pl = entry?.players.find((p) => p.uid === uid);
      if (pl && entry) {
        pl.team = nextTeam;
        this.writeLocalRooms(allRooms);
        this.playersMap.set(pl.uid, { ...pl });
        this.syncVoiceSenders();
        this.notifyRoomChanged();
        this.emit();
      }
      return;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('room_players')
        .update({ team: nextTeam, updated_at: new Date().toISOString() })
        .eq('room_code', this.roomCode)
        .eq('uid', uid)
        .select('*')
        .single();
      if (!error && data) {
        const mapped = mapPlayerRow(data as RoomPlayerRow);
        this.playersMap.set(mapped.uid, mapped);
        this.syncVoiceSenders();
        this.notifyRoomChanged();
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async toggleMyReady(): Promise<void> {
    const uid = this.getMyUid();
    if (!this.roomCode || !uid) return;
    const me = this.playersMap.get(uid);
    if (!me) return;
    if (this.isLocalMode) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[this.roomCode];
      const pl = entry?.players.find((p) => p.uid === uid);
      if (pl && entry) {
        pl.ready = !me.ready;
        this.writeLocalRooms(allRooms);
        this.playersMap.set(pl.uid, { ...pl });
        this.notifyRoomChanged();
        this.emit();
      }
      return;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('room_players')
        .update({ ready: !me.ready, updated_at: new Date().toISOString() })
        .eq('room_code', this.roomCode)
        .eq('uid', uid)
        .select('*')
        .single();
      if (!error && data) {
        const mapped = mapPlayerRow(data as RoomPlayerRow);
        this.playersMap.set(mapped.uid, mapped);
        this.notifyRoomChanged();
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async startMatchAsHost(): Promise<void> {
    if (!this.roomCode || !this.roomDoc || !this.isHost) return;
    const seed = Math.floor(Math.random() * 900000) + 1000;
    if (this.isLocalMode) {
      const allRooms = this.readLocalRooms();
      const entry = allRooms[this.roomCode];
      if (!entry) return;
      entry.room = { ...entry.room, status: 'playing', seed };
      this.writeLocalRooms(allRooms);
      this.notifyRoomChanged();
      this.handleRoomUpdate(entry.room, this.getMyUid());
      return;
    }
    const supabase = tryGetSupabase();
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('online_rooms')
        .update({
          status: 'playing',
          seed,
          updated_at: new Date().toISOString(),
        })
        .eq('room_code', this.roomCode)
        .select('*')
        .single();
      if (error || !data) {
        this.error = error?.message || 'Could not start match.';
        this.emit();
        return;
      }
      this.notifyRoomChanged();
      this.handleRoomUpdate(mapRoomRow(data as RoomRow, this.playersMap.size), this.getMyUid());
    } catch {
      this.error = 'Could not start match.';
      this.emit();
    }
  }

  async returnRoomToLobby(): Promise<void> {
    const supabase = tryGetSupabase();
    if (supabase && this.roomCode && this.isHost) {
      try {
        const { data } = await supabase
          .from('online_rooms')
          .update({ status: 'waiting', updated_at: new Date().toISOString() })
          .eq('room_code', this.roomCode)
          .select('*')
          .single();
        if (data) {
          this.roomDoc = mapRoomRow(data as RoomRow, this.playersMap.size);
          this.notifyRoomChanged();
        }
      } catch {
        // Room may already be closed
      }
    }
    this.lastGameLaunchSeed = -1;
    this.emit();
  }

  recordLocalAbilityPulse(kind: 'sig' | 'ult' | 'dash'): void {
    if (kind === 'sig') this.sigSeq = (this.sigSeq + 1) % 999999;
    else if (kind === 'ult') this.ultSeq = (this.ultSeq + 1) % 999999;
    else this.dashSeq = (this.dashSeq + 1) % 999999;
  }

  /**
   * Called each frame during an active online match:
   * - Sends local fighter motion/state at 20Hz over open WebRTC DataChannels (0 DB writes!).
   * - Falls back to throttled ~2.5Hz Supabase relay when WebRTC isn't open (strict NAT/firewall).
   * - Returns synthesized PlayerInput triggers for remote human friends.
   */
  syncGameTick(state: GameState, primaryHeld: boolean, dt: number): Record<string, PlayerInput> {
    const outInputs: Record<string, PlayerInput> = {};
    if (!this.roomCode || !state.onlineMatch) return outInputs;

    const myUid = this.getMyUid();
    const me = state.fighters.find((f) => f.id === state.playerId);
    const now = performance.now();

    if (me) {
      const safePose: AnimPose = VALID_POSES.has(me.pose) ? me.pose : 'idle';
      const packet: NetMotionPacket = {
        t: 's',
        uid: myUid,
        x: clampNum(me.x, -400, 3800),
        y: clampNum(me.y, -400, 2800),
        vx: clampNum(me.vx, -2400, 2400),
        vy: clampNum(me.vy, -2400, 2400),
        aimAngle: clampNum(me.aimAngle, -6.5, 6.5),
        facing: me.facing === -1 ? -1 : 1,
        hp: clampInt(me.hp, 0, 5000),
        maxHp: clampInt(me.maxHp, 1, 5000),
        shieldHp: clampInt(me.shieldHp, 0, 2000),
        alive: Boolean(me.alive),
        pose: safePose,
        kills: clampInt(me.kills, 0, 500),
        deaths: clampInt(me.deaths, 0, 500),
        primaryHeld: Boolean(primaryHeld),
        sigSeq: this.sigSeq,
        ultSeq: this.ultSeq,
        dashSeq: this.dashSeq,
        ts: now,
      };

      // 1) WebRTC P2P broadcast (20Hz, zero database writes!)
      if (now - this.lastP2pSendMs >= 50) {
        this.lastP2pSendMs = now;
        const encoded = JSON.stringify(packet);
        for (const ch of this.channels.values()) {
          if (ch.readyState === 'open') {
            try {
              ch.send(encoded);
            } catch {
              // Channel closing
            }
          }
        }
      }

      // 2) Throttled Supabase Postgres relay fallback (~2.5Hz) if any remote peer lacks open P2P
      const remoteCount = state.fighters.filter((f) => f.isRemote).length;
      const openCount = Array.from(this.channels.values()).filter((c) => c.readyState === 'open').length;
      const supabase = tryGetSupabase();
      if (
        supabase &&
        myUid &&
        remoteCount > openCount &&
        !this.relayInFlight &&
        now - this.lastRelaySendMs >= 400
      ) {
        this.lastRelaySendMs = now;
        this.relayInFlight = true;
        void Promise.resolve(
          supabase
            .from('room_players')
            .update({
              x: Math.round(packet.x),
              y: Math.round(packet.y),
              vx: Math.round(packet.vx),
              vy: Math.round(packet.vy),
              aim_angle: Number(packet.aimAngle.toFixed(3)),
              facing: packet.facing,
              hp: packet.hp,
              max_hp: packet.maxHp,
              shield_hp: packet.shieldHp,
              alive: packet.alive,
              pose: packet.pose,
              kills: packet.kills,
              deaths: packet.deaths,
              primary_held: packet.primaryHeld,
              sig_seq: packet.sigSeq,
              ult_seq: packet.ultSeq,
              dash_seq: packet.dashSeq,
              updated_at: new Date().toISOString(),
            })
            .eq('room_code', this.roomCode)
            .eq('uid', myUid)
        )
          .catch(() => {
            // Silently skip transient network errors
          })
          .finally(() => {
            this.relayInFlight = false;
          });
      }
    }

    // 3) Apply received remote state snapshots with smooth interpolation
    const lerp = Math.min(1, dt * 16);
    for (const f of state.fighters) {
      if (!f.isRemote || !f.remoteUid) continue;
      const track = this.remoteTracks.get(f.remoteUid);
      if (!track) continue;

      const t = track.target;
      const jumpDist = Math.hypot(t.x - f.x, t.y - f.y);
      if (jumpDist > 260) {
        f.x = t.x;
        f.y = t.y;
      } else {
        f.x += (t.x - f.x) * lerp;
        f.y += (t.y - f.y) * lerp;
      }
      f.vx = t.vx;
      f.vy = t.vy;
      f.aimAngle = t.aimAngle;
      f.facing = t.facing;
      f.hp = t.hp;
      f.maxHp = t.maxHp;
      f.shieldHp = t.shieldHp;
      f.alive = t.alive;
      f.pose = t.pose;
      f.kills = t.kills;
      f.deaths = t.deaths;

      const sigPressed = t.sigSeq > track.lastSigSeq;
      const ultPressed = t.ultSeq > track.lastUltSeq;
      const dashPressed = t.dashSeq > track.lastDashSeq;
      track.lastSigSeq = t.sigSeq;
      track.lastUltSeq = t.ultSeq;
      track.lastDashSeq = t.dashSeq;

      outInputs[f.id] = {
        moveX: clampNum(t.vx / 260, -1, 1),
        moveY: clampNum(t.vy / 260, -1, 1),
        jumpHeld: t.vy < -120,
        jumpPressed: false,
        flyHeld: t.pose === 'fly',
        aimX: f.x + Math.cos(t.aimAngle) * 320,
        aimY: f.y + Math.sin(t.aimAngle) * 320,
        primaryHeld: Boolean(t.primaryHeld),
        primaryPressed: Boolean(t.primaryHeld),
        signatureHeld: sigPressed,
        signaturePressed: sigPressed,
        ultPressed,
        dashPressed,
      };
    }

    return outInputs;
  }

  async leaveRoom(): Promise<void> {
    const code = this.roomCode;
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }

    const wasLocal = this.isLocalMode;
    this.notifyRoomChanged();
    this.detachRealtime();
    this.detachLocalChannel();

    this.stopLocalMic();
    this.micError = '';
    for (const uid of Array.from(this.remoteAudioEls.keys())) {
      this.removeRemoteAudio(uid);
    }
    this.makingOffer.clear();
    this.ignoreOffer.clear();

    for (const ch of this.channels.values()) {
      try {
        ch.close();
      } catch {
        // Ignore
      }
    }
    this.channels.clear();

    for (const pc of this.peers.values()) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
    }
    this.peers.clear();

    this.playersMap.clear();
    this.remoteTracks.clear();
    this.roomCode = '';
    this.roomDoc = null;
    this.isHost = false;
    this.isLocalMode = false;
    this.lastGameLaunchSeed = -1;
    this.statusText = '';
    this.sigSeq = 0;
    this.ultSeq = 0;
    this.dashSeq = 0;

    if (code && wasLocal) {
      const uid = getCurrentUser()?.uid;
      const allRooms = this.readLocalRooms();
      const entry = allRooms[code];
      if (entry && uid) {
        entry.players = entry.players.filter((p) => p.uid !== uid);
        if (entry.players.length === 0) {
          delete allRooms[code];
        } else {
          entry.room.hostUid = entry.players[0].uid;
          entry.room.playerCount = entry.players.length;
          entry.players.forEach((p, idx) => {
            p.isHost = idx === 0;
          });
        }
        this.writeLocalRooms(allRooms);
      }
    } else {
      const supabase = tryGetSupabase();
      if (code && supabase && getCurrentUser()) {
        try {
          await supabase.rpc('leave_online_room', { p_room_code: code });
        } catch {
          // Safe cleanup if room already closed
        }
      }
    }

    this.emit();
  }

  dispose(): void {
    void this.leaveRoom();
  }

  private schedulePoll(): void {
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (!this.roomCode) return;

    const myUid = this.getMyUid();
    const remoteCount = Array.from(this.playersMap.values()).filter((p) => p.uid !== myUid).length;
    const openCount = Array.from(this.channels.values()).filter((c) => c.readyState === 'open').length;
    const isPlaying = this.roomDoc?.status === 'playing';
    const needsRelay = isPlaying && remoteCount > openCount;
    const delayMs = needsRelay ? 600 : isPlaying ? 3500 : 2500;

    this.pollTimer = window.setTimeout(() => {
      void this.refreshRoomState().finally(() => {
        if (this.roomCode) this.schedulePoll();
      });
    }, delayMs);
  }

  private async refreshRoomState(): Promise<void> {
    if (!this.roomCode || this.refreshInFlight) return;
    const code = this.roomCode;
    const myUid = this.getMyUid();
    if (!myUid) return;

    this.refreshInFlight = true;
    try {
      const snapshot = await this.fetchRoomSnapshot(code);
      if (code !== this.roomCode) return;

      if (!snapshot) {
        this.error = 'The host closed the room.';
        await this.leaveRoom();
        return;
      }

      this.applyPlayersSnapshot(snapshot.players, myUid);
      this.handleRoomUpdate(snapshot.room, myUid);
      this.emit();
    } catch {
      // Transient hiccup; Realtime or next poll retries cleanly
    } finally {
      this.refreshInFlight = false;
    }
  }

  private handleRoomUpdate(room: OnlineRoomDoc, myUid: string): void {
    this.roomDoc = room;
    this.isHost = room.hostUid === myUid;

    if (room.status === 'playing' && room.seed !== this.lastGameLaunchSeed) {
      this.lastGameLaunchSeed = room.seed;
      const allPlayers = Array.from(this.playersMap.values());
      const me = allPlayers.find((p) => p.uid === myUid);
      this.onMatchStart({
        roomCode: room.roomCode,
        mode: room.mode,
        teamSize: room.teamSize,
        mapTheme: room.mapTheme,
        seed: room.seed,
        localTeam: me?.team ?? 1,
        players: allPlayers,
      });
    }
  }

  private applyPlayersSnapshot(players: OnlineRoomPlayer[], myUid: string): void {
    const present = new Set<string>();
    const now = performance.now();

    for (const p of players) {
      present.add(p.uid);
      this.playersMap.set(p.uid, p);

      if (p.uid !== myUid) {
        const existing = this.remoteTracks.get(p.uid);
        const ch = this.channels.get(p.uid);
        const p2pFresh = ch?.readyState === 'open' && existing && now - existing.lastReceivedMs < 800;
        if (!p2pFresh) {
          this.ingestMotionPacket({
            t: 's',
            uid: p.uid,
            x: p.x,
            y: p.y,
            vx: p.vx,
            vy: p.vy,
            aimAngle: p.aimAngle,
            facing: p.facing === -1 ? -1 : 1,
            hp: p.hp,
            maxHp: p.maxHp,
            shieldHp: p.shieldHp,
            alive: p.alive,
            pose: VALID_POSES.has(p.pose) ? p.pose : 'idle',
            kills: p.kills,
            deaths: p.deaths,
            primaryHeld: Boolean(p.primaryHeld),
            sigSeq: p.sigSeq,
            ultSeq: p.ultSeq,
            dashSeq: p.dashSeq,
            ts: now,
          });
        }

        // Deterministic WebRTC initiator (lower UID sends offer)
        if (!this.peers.has(p.uid) && myUid < p.uid && typeof RTCPeerConnection !== 'undefined') {
          void this.initiateWebRtc(this.roomCode, myUid, p.uid);
        }
      }
    }

    for (const uid of Array.from(this.playersMap.keys())) {
      if (!present.has(uid)) {
        this.playersMap.delete(uid);
        this.remoteTracks.delete(uid);
        this.removeRemoteAudio(uid);
        this.audioSenders.delete(uid);
        this.makingOffer.delete(uid);
        this.ignoreOffer.delete(uid);
        this.channels.get(uid)?.close();
        this.channels.delete(uid);
        this.peers.get(uid)?.close();
        this.peers.delete(uid);
      }
    }
    this.syncVoiceSenders();
  }

  private createPeerConnection(roomCode: string, myUid: string, remoteUid: string): RTCPeerConnection {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(remoteUid, pc);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      void this.sendSignal(roomCode, remoteUid, 'ice', JSON.stringify(ev.candidate.toJSON()));
    };

    pc.onnegotiationneeded = async () => {
      try {
        if (this.makingOffer.get(remoteUid)) return;
        this.makingOffer.set(remoteUid, true);
        await pc.setLocalDescription();
        if (pc.localDescription) {
          await this.sendSignal(roomCode, remoteUid, 'offer', JSON.stringify(pc.localDescription));
        }
      } catch {
        // Non-fatal; polite peer pattern recovers cleanly
      } finally {
        this.makingOffer.set(remoteUid, false);
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream || ev.track.kind !== 'audio') return;
      if (typeof document === 'undefined') return;
      let el = this.remoteAudioEls.get(remoteUid);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        el.setAttribute('playsinline', 'true');
        el.style.display = 'none';
        document.body.appendChild(el);
        this.remoteAudioEls.set(remoteUid, el);
      }
      el.srcObject = stream;
      el.muted = !this.speakerOn || !this.isTeammate(remoteUid);
      if (!el.muted) {
        void el.play().catch(() => {
          // Will play on next user gesture
        });
      }
      this.emit();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.statusText = `Room ${roomCode} · Direct P2P connected!`;
        this.emit();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.statusText = `Room ${roomCode} · Using cloud relay fallback.`;
        this.emit();
      }
    };

    pc.ondatachannel = (ev) => {
      this.attachDataChannel(remoteUid, ev.channel);
    };

    // Attach mic immediately if already enabled & remote is a teammate
    if (this.micOn && this.localStream && this.isTeammate(remoteUid)) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        try {
          const sender = pc.addTrack(track, this.localStream);
          this.audioSenders.set(remoteUid, sender);
        } catch {
          // Ignore
        }
      }
    }

    return pc;
  }

  private attachDataChannel(remoteUid: string, channel: RTCDataChannel): void {
    this.channels.set(remoteUid, channel);
    channel.onopen = () => {
      this.statusText = `Room ${this.roomCode} · Direct P2P active!`;
      this.emit();
    };
    channel.onclose = () => {
      this.channels.delete(remoteUid);
      this.emit();
    };
    channel.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      try {
        const parsed = JSON.parse(ev.data) as NetMotionPacket;
        if (parsed && parsed.t === 's' && parsed.uid === remoteUid) {
          this.ingestMotionPacket(parsed);
        }
      } catch {
        // Ignore malformed packets
      }
    };
  }

  private async initiateWebRtc(roomCode: string, myUid: string, remoteUid: string): Promise<void> {
    try {
      const pc = this.createPeerConnection(roomCode, myUid, remoteUid);
      const dc = pc.createDataChannel('bw_state', { ordered: false, maxRetransmits: 0 });
      this.attachDataChannel(remoteUid, dc);
      // onnegotiationneeded fires automatically to send the initial offer
    } catch {
      // Relay fallback remains active automatically
    }
  }

  private async handleIncomingSignal(
    roomCode: string,
    myUid: string,
    fromUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: string
  ): Promise<void> {
    try {
      let pc = this.peers.get(fromUid);
      const polite = myUid > fromUid;
      if (kind === 'offer') {
        if (!pc) pc = this.createPeerConnection(roomCode, myUid, fromUid);
        const sdp = JSON.parse(payload) as RTCSessionDescriptionInit;
        const offerCollision = Boolean(this.makingOffer.get(fromUid)) || pc.signalingState !== 'stable';
        const ignore = !polite && offerCollision;
        this.ignoreOffer.set(fromUid, ignore);
        if (ignore) return;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(roomCode, fromUid, 'answer', JSON.stringify(answer));
      } else if (kind === 'answer' && pc) {
        const sdp = JSON.parse(payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      } else if (kind === 'ice' && pc) {
        const cand = JSON.parse(payload) as RTCIceCandidateInit;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (iceErr) {
          if (!this.ignoreOffer.get(fromUid)) throw iceErr;
        }
      }
    } catch {
      // Relay fallback stays active seamlessly
    }
  }

  private async sendSignal(
    _roomCode: string,
    toUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: string
  ): Promise<void> {
    if (payload.length > 16000 || !this.realtimeChannel) return;
    const fromUid = this.getMyUid();
    if (!fromUid) return;
    try {
      await this.realtimeChannel.send({
        type: 'broadcast',
        event: 'signal',
        payload: { fromUid, toUid, kind, payload } satisfies BroadcastSignalPayload,
      });
    } catch {
      // Non-fatal; relay fallback continues
    }
  }

  private ingestMotionPacket(pkt: NetMotionPacket): void {
    const existing = this.remoteTracks.get(pkt.uid);
    const now = performance.now();
    if (!existing) {
      this.remoteTracks.set(pkt.uid, {
        target: pkt,
        lastSigSeq: pkt.sigSeq,
        lastUltSeq: pkt.ultSeq,
        lastDashSeq: pkt.dashSeq,
        lastReceivedMs: now,
      });
    } else {
      existing.target = pkt;
      existing.lastReceivedMs = now;
    }
  }
}
