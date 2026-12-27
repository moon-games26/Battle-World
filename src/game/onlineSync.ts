import { authFetch, getCurrentUser } from '../lib/auth';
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

interface RtcSignalRecord {
  id: number;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function clampInt(v: number, min: number, max: number): number {
  return Math.round(clampNum(v, min, max));
}

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // Ignore non-JSON bodies
  }
  return fallback;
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
 * Real cross-device multiplayer coordinator:
 * - Express + Cloud SQL PostgreSQL `/api/rooms/*` coordinates room lifecycle, team slots, ready state, and match launch.
 * - WebRTC DataChannels (signaled via `/api/rooms/:code/signals`) deliver 20Hz live combat state with 0 database writes!
 * - Automatic throttled (~2.5Hz) REST relay fallback ensures friends behind strict mobile NATs can still play together.
 */
export class OnlineRoomManager {
  private roomCode = '';
  private isHost = false;
  private roomDoc: OnlineRoomDoc | null = null;
  private playersMap = new Map<string, OnlineRoomPlayer>();
  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private remoteTracks = new Map<string, RemoteTrack>();
  private processedSignalIds = new Set<number>();
  private lastSignalId = 0;
  private pollTimer: number | null = null;
  private pollInFlight = false;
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
    return Boolean(u && !u.isGuest);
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

    try {
      const res = await authFetch('/api/rooms', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        this.error = await readApiError(res, 'Could not create online room.');
        this.emit();
        return false;
      }
      const data = (await res.json()) as {
        room: OnlineRoomDoc;
        players: OnlineRoomPlayer[];
      };

      this.roomCode = data.room.roomCode;
      this.roomDoc = data.room;
      this.isHost = true;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      for (const p of data.players) this.playersMap.set(p.uid, p);
      this.statusText = `Room ${this.roomCode} live — share this code with friends on any phone or PC.`;
      this.schedulePoll();
      this.emit();
      return true;
    } catch {
      this.error = 'Could not create online room. Please check your connection and try again.';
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

    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        body: JSON.stringify({
          username: params.username,
          tag: params.tag,
          heroId: params.heroId,
          rp: params.rp,
        }),
      });
      if (!res.ok) {
        this.error = await readApiError(
          res,
          `Room "${code}" was not found. Double-check the code with your host.`
        );
        this.emit();
        return false;
      }

      const data = (await res.json()) as {
        room: OnlineRoomDoc;
        players: OnlineRoomPlayer[];
      };

      const uid = this.getMyUid();
      this.roomCode = data.room.roomCode;
      this.roomDoc = data.room;
      this.isHost = data.room.hostUid === uid;
      this.lastGameLaunchSeed = -1;
      this.playersMap.clear();
      this.applyPlayersSnapshot(data.players, uid);
      this.statusText = `Connected to Room ${this.roomCode}. Establishing P2P link...`;
      this.schedulePoll();
      this.emit();
      return true;
    } catch {
      this.error = 'Could not reach room server. Please retry.';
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
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = (await res.json()) as { room: OnlineRoomDoc };
        this.roomDoc = data.room;
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async updateMyHero(heroId: HeroId): Promise<void> {
    if (!this.roomCode) return;
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}/player`, {
        method: 'PATCH',
        body: JSON.stringify({ heroId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { player: OnlineRoomPlayer };
        this.playersMap.set(data.player.uid, data.player);
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async switchMyTeam(): Promise<void> {
    if (!this.roomCode || !this.roomDoc) return;
    const uid = this.getMyUid();
    const me = this.playersMap.get(uid);
    if (!me) return;
    const nextTeam: TeamId = me.team === 1 ? 2 : 1;
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}/player`, {
        method: 'PATCH',
        body: JSON.stringify({ team: nextTeam }),
      });
      if (res.ok) {
        const data = (await res.json()) as { player: OnlineRoomPlayer };
        this.playersMap.set(data.player.uid, data.player);
        this.syncVoiceSenders();
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async toggleMyReady(): Promise<void> {
    if (!this.roomCode) return;
    const uid = this.getMyUid();
    const me = this.playersMap.get(uid);
    if (!me) return;
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}/player`, {
        method: 'PATCH',
        body: JSON.stringify({ ready: !me.ready }),
      });
      if (res.ok) {
        const data = (await res.json()) as { player: OnlineRoomPlayer };
        this.playersMap.set(data.player.uid, data.player);
        this.emit();
      }
    } catch {
      // Non-fatal
    }
  }

  async startMatchAsHost(): Promise<void> {
    if (!this.roomCode || !this.roomDoc || !this.isHost) return;
    const seed = Math.floor(Math.random() * 900000) + 1000;
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'playing', seed }),
      });
      if (!res.ok) {
        this.error = await readApiError(res, 'Could not start match.');
        this.emit();
        return;
      }
      const data = (await res.json()) as { room: OnlineRoomDoc };
      this.handleRoomUpdate(data.room, this.getMyUid());
    } catch {
      this.error = 'Could not start match.';
      this.emit();
    }
  }

  async returnRoomToLobby(): Promise<void> {
    if (!this.roomCode || !this.isHost) return;
    try {
      const res = await authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'waiting' }),
      });
      if (res.ok) {
        const data = (await res.json()) as { room: OnlineRoomDoc };
        this.roomDoc = data.room;
      }
    } catch {
      // Room may already be closed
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
   * - Falls back to throttled ~2.5Hz server relay when WebRTC isn't open (strict NAT/firewall).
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

      // 1) WebRTC P2P broadcast (20Hz, zero server load!)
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

      // 2) Throttled PostgreSQL relay fallback (~2.5Hz) if any remote peer lacks an open P2P channel
      const remoteCount = state.fighters.filter((f) => f.isRemote).length;
      const openCount = Array.from(this.channels.values()).filter((c) => c.readyState === 'open').length;
      if (remoteCount > openCount && !this.relayInFlight && now - this.lastRelaySendMs >= 400) {
        this.lastRelaySendMs = now;
        this.relayInFlight = true;
        authFetch(`/api/rooms/${encodeURIComponent(this.roomCode)}/player`, {
          method: 'PATCH',
          body: JSON.stringify({
            x: Math.round(packet.x),
            y: Math.round(packet.y),
            vx: Math.round(packet.vx),
            vy: Math.round(packet.vy),
            aimAngle: Number(packet.aimAngle.toFixed(3)),
            facing: packet.facing,
            hp: packet.hp,
            maxHp: packet.maxHp,
            shieldHp: packet.shieldHp,
            alive: packet.alive,
            pose: packet.pose,
            kills: packet.kills,
            deaths: packet.deaths,
            primaryHeld: packet.primaryHeld,
            sigSeq: packet.sigSeq,
            ultSeq: packet.ultSeq,
            dashSeq: packet.dashSeq,
          }),
        })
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
    this.processedSignalIds.clear();
    this.lastSignalId = 0;
    this.roomCode = '';
    this.roomDoc = null;
    this.isHost = false;
    this.lastGameLaunchSeed = -1;
    this.statusText = '';
    this.sigSeq = 0;
    this.ultSeq = 0;
    this.dashSeq = 0;

    if (code && getCurrentUser()) {
      try {
        await authFetch(`/api/rooms/${encodeURIComponent(code)}/leave`, {
          method: 'POST',
        });
      } catch {
        // Safe cleanup if room already closed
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
    const delayMs = needsRelay ? 450 : isPlaying ? 2500 : 1200;

    this.pollTimer = window.setTimeout(() => {
      void this.pollOnce();
    }, delayMs);
  }

  private async pollOnce(): Promise<void> {
    if (!this.roomCode || this.pollInFlight) {
      this.schedulePoll();
      return;
    }
    const code = this.roomCode;
    const myUid = this.getMyUid();
    if (!myUid) return;

    this.pollInFlight = true;
    try {
      const res = await authFetch(
        `/api/rooms/${encodeURIComponent(code)}?afterSignalId=${this.lastSignalId}`
      );
      if (code !== this.roomCode) return;

      if (res.status === 404) {
        this.error = 'The host closed the room.';
        await this.leaveRoom();
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as {
        room: OnlineRoomDoc;
        players: OnlineRoomPlayer[];
        signals: RtcSignalRecord[];
      };

      this.applyPlayersSnapshot(data.players, myUid);
      this.handleRoomUpdate(data.room, myUid);

      for (const sig of data.signals) {
        if (sig.id > this.lastSignalId) this.lastSignalId = sig.id;
        if (this.processedSignalIds.has(sig.id)) continue;
        this.processedSignalIds.add(sig.id);
        void this.handleIncomingSignal(code, myUid, sig.fromUid, sig.kind, sig.payload);
        void authFetch(`/api/rooms/${encodeURIComponent(code)}/signals/${sig.id}`, {
          method: 'DELETE',
        }).catch(() => {});
      }

      this.emit();
    } catch {
      // Transient hiccup; retry on next tick
    } finally {
      this.pollInFlight = false;
      if (this.roomCode === code) this.schedulePoll();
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
      // onnegotiationneeded will fire automatically to send the initial offer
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
    roomCode: string,
    toUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: string
  ): Promise<void> {
    if (payload.length > 11900) return;
    try {
      await authFetch(`/api/rooms/${encodeURIComponent(roomCode)}/signals`, {
        method: 'POST',
        body: JSON.stringify({ toUid, kind, payload }),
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
