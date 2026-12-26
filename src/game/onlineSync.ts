import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { getHero } from './heroes';
import { generateRoomCode, getTargetPlayerCount, normalizeRoomCode } from './multiplayer';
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

export interface OnlineSessionState {
  active: boolean;
  room: OnlineRoomDoc | null;
  players: OnlineRoomPlayer[];
  myUid: string;
  connectionMode: 'idle' | 'connecting' | 'p2p' | 'relay';
  p2pCount: number;
  error: string;
  statusText: string;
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

function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  if (cleaned.length >= 3) return cleaned;
  return `Hero${Math.floor(100 + Math.random() * 899)}`;
}

function sanitizeTag(raw: string): string {
  const cleaned = raw.replace(/[^0-9]/g, '').slice(0, 4);
  return cleaned.length === 4 ? cleaned : '1001';
}

export function getMultiplayerFormatLabel(teamSize: TeamSize): string {
  if (teamSize === 'solo') return '1v1';
  if (teamSize === 'duo') return '2v2';
  return 'Squad v Squad';
}

export function getMultiplayerMaxPlayers(mode: GameModeId, teamSize: TeamSize): number {
  return Math.max(2, Math.min(6, getTargetPlayerCount(mode, teamSize)));
}

/**
 * Real cross-device multiplayer coordinator:
 * - Firestore `/rooms/{roomCode}` coordinates room lifecycle, team slots, ready state, and match launch.
 * - WebRTC DataChannels (signaled via `/rooms/{roomCode}/signals`) deliver 20Hz live combat state with 0 Firestore writes!
 * - Automatic throttled (~2.5Hz) Firestore relay fallback ensures friends behind strict mobile NATs can still play together.
 */
export class OnlineRoomManager {
  private roomCode = '';
  private isHost = false;
  private roomDoc: OnlineRoomDoc | null = null;
  private playersMap = new Map<string, OnlineRoomPlayer>();
  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private remoteTracks = new Map<string, RemoteTrack>();
  private processedSignalIds = new Set<string>();
  private unsubs: Unsubscribe[] = [];
  private lastGameLaunchSeed = -1;

  private lastP2pSendMs = 0;
  private lastRelaySendMs = 0;
  private relayInFlight = false;
  private sigSeq = 0;
  private ultSeq = 0;
  private dashSeq = 0;
  private error = '';
  private statusText = '';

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
    return auth.currentUser?.uid ?? '';
  }

  isSignedInVerified(): boolean {
    return Boolean(auth.currentUser && auth.currentUser.emailVerified);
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
    };
  }

  private emit(): void {
    this.onState(this.getSessionState());
  }

  private buildInitialPlayerDoc(params: {
    uid: string;
    username: string;
    tag: string;
    heroId: HeroId;
    team: TeamId;
    rp: number;
    ready: boolean;
    isHost: boolean;
  }): OnlineRoomPlayer & { updatedAt: ReturnType<typeof serverTimestamp> } {
    const hero = getHero(params.heroId);
    const maxHp = Math.max(10, Math.round(hero.stats.hp));
    return {
      uid: params.uid,
      username: sanitizeUsername(params.username),
      tag: sanitizeTag(params.tag),
      heroId: params.heroId,
      team: params.team,
      rp: clampInt(params.rp, 0, 999999),
      ready: params.ready,
      isHost: params.isHost,
      x: params.team === 2 ? 1900 : 280,
      y: 620,
      vx: 0,
      vy: 0,
      aimAngle: params.team === 2 ? Math.PI : 0,
      facing: params.team === 2 ? -1 : 1,
      hp: maxHp,
      maxHp,
      shieldHp: 0,
      alive: true,
      pose: 'idle',
      kills: 0,
      deaths: 0,
      primaryHeld: false,
      sigSeq: 0,
      ultSeq: 0,
      dashSeq: 0,
      updatedAt: serverTimestamp(),
    };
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
    if (!this.isSignedInVerified()) {
      this.error = 'Sign in with Google first to play cross-device online rooms with friends.';
      this.emit();
      return false;
    }

    await this.leaveRoom();
    this.error = '';
    const uid = this.getMyUid();
    const roomCode = generateRoomCode();
    const maxPlayers = getMultiplayerMaxPlayers(params.mode, params.teamSize);

    const roomPath = `rooms/${roomCode}`;
    const playerPath = `rooms/${roomCode}/players/${uid}`;
    const roomPayload = {
      roomCode,
      hostUid: uid,
      mode: params.mode,
      teamSize: params.teamSize,
      mapTheme: params.mapTheme,
      status: 'waiting' as const,
      seed: Math.floor(Math.random() * 900000) + 1000,
      maxPlayers,
      playerCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, roomPath), roomPayload);
    } catch (e) {
      this.error = 'Could not create online room. Please check your connection and try again.';
      this.emit();
      handleFirestoreError(e, OperationType.CREATE, roomPath);
    }

    try {
      const playerDoc = this.buildInitialPlayerDoc({
        uid,
        username: params.username,
        tag: params.tag,
        heroId: params.heroId,
        team: 1,
        rp: params.rp,
        ready: true,
        isHost: true,
      });
      await setDoc(doc(db, playerPath), playerDoc);
    } catch (e) {
      this.error = 'Room created, but failed to register your slot.';
      this.emit();
      handleFirestoreError(e, OperationType.CREATE, playerPath);
    }

    this.roomCode = roomCode;
    this.isHost = true;
    this.lastGameLaunchSeed = -1;
    this.statusText = `Room ${roomCode} live — share this code with friends on any phone or PC.`;
    this.subscribeToRoom(roomCode, uid);
    this.emit();
    return true;
  }

  async joinRoom(params: {
    rawCode: string;
    username: string;
    tag: string;
    heroId: HeroId;
    rp: number;
  }): Promise<boolean> {
    if (!this.isSignedInVerified()) {
      this.error = 'Sign in with Google first to join a friend’s online room.';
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
    const uid = this.getMyUid();
    const roomPath = `rooms/${code}`;

    let snap;
    try {
      snap = await getDoc(doc(db, roomPath));
    } catch (e) {
      this.error = 'Could not reach room server.';
      this.emit();
      handleFirestoreError(e, OperationType.GET, roomPath);
    }

    if (!snap || !snap.exists()) {
      this.error = `Room "${code}" was not found. Double-check the code with your host.`;
      this.emit();
      return false;
    }

    const data = snap.data() as OnlineRoomDoc;
    if (data.status === 'finished') {
      this.error = `Room ${code} has already ended.`;
      this.emit();
      return false;
    }

    // Read current players to auto-assign balanced team (Red first in 1v1/2v2/3v3!)
    const playersSnap = await getDocs(query(collection(db, `rooms/${code}/players`), limit(6)));
    const existingPlayers = playersSnap.docs.map((d) => d.data() as OnlineRoomPlayer);
    const alreadyIn = existingPlayers.find((p) => p.uid === uid);

    if (!alreadyIn && existingPlayers.length >= Math.min(6, data.maxPlayers || 6)) {
      this.error = `Room ${code} is full (${existingPlayers.length}/${data.maxPlayers}).`;
      this.emit();
      return false;
    }

    const blueCount = existingPlayers.filter((p) => p.team === 1 && p.uid !== uid).length;
    const redCount = existingPlayers.filter((p) => p.team === 2 && p.uid !== uid).length;
    const usesTeams = data.mode === 'tdm' || data.mode === 'boss' || data.teamSize !== 'solo';
    const assignedTeam: TeamId =
      alreadyIn?.team ??
      (data.mode === 'boss' ? 1 : usesTeams ? (redCount <= blueCount ? 2 : 1) : 0);

    const playerPath = `rooms/${code}/players/${uid}`;
    try {
      const playerDoc = this.buildInitialPlayerDoc({
        uid,
        username: params.username,
        tag: params.tag,
        heroId: params.heroId,
        team: assignedTeam,
        rp: params.rp,
        ready: true,
        isHost: data.hostUid === uid,
      });
      await setDoc(doc(db, playerPath), playerDoc);
      const nextCount = clampInt(existingPlayers.length + (alreadyIn ? 0 : 1), 1, 6);
      await updateDoc(doc(db, roomPath), {
        playerCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      this.error = 'Failed to join room. Please retry.';
      this.emit();
      handleFirestoreError(e, OperationType.WRITE, playerPath);
    }

    this.roomCode = code;
    this.isHost = data.hostUid === uid;
    this.lastGameLaunchSeed = -1;
    this.statusText = `Connected to Room ${code}. Establishing P2P link...`;
    this.subscribeToRoom(code, uid);
    this.emit();
    return true;
  }

  async updateRoomSettings(patch: {
    mode?: GameModeId;
    teamSize?: TeamSize;
    mapTheme?: MapThemeId;
  }): Promise<void> {
    if (!this.roomCode || !this.roomDoc || !this.isHost) return;
    const mode = patch.mode ?? this.roomDoc.mode;
    const teamSize = patch.teamSize ?? this.roomDoc.teamSize;
    const mapTheme = patch.mapTheme ?? this.roomDoc.mapTheme;
    const maxPlayers = getMultiplayerMaxPlayers(mode, teamSize);
    const roomPath = `rooms/${this.roomCode}`;
    try {
      await updateDoc(doc(db, roomPath), {
        mode,
        teamSize,
        mapTheme,
        maxPlayers,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Room settings update skipped:', e);
    }
  }

  async updateMyHero(heroId: HeroId): Promise<void> {
    if (!this.roomCode) return;
    const uid = this.getMyUid();
    const me = this.playersMap.get(uid);
    if (!me) return;
    const hero = getHero(heroId);
    const maxHp = Math.max(10, Math.round(hero.stats.hp));
    const path = `rooms/${this.roomCode}/players/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        heroId,
        hp: maxHp,
        maxHp,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Hero sync skipped:', e);
    }
  }

  async switchMyTeam(): Promise<void> {
    if (!this.roomCode || !this.roomDoc) return;
    const uid = this.getMyUid();
    const me = this.playersMap.get(uid);
    if (!me) return;
    const nextTeam: TeamId = me.team === 1 ? 2 : 1;
    const path = `rooms/${this.roomCode}/players/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        team: nextTeam,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Team switch skipped:', e);
    }
  }

  async toggleMyReady(): Promise<void> {
    if (!this.roomCode) return;
    const uid = this.getMyUid();
    const me = this.playersMap.get(uid);
    if (!me) return;
    const path = `rooms/${this.roomCode}/players/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        ready: !me.ready,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Ready toggle skipped:', e);
    }
  }

  async startMatchAsHost(): Promise<void> {
    if (!this.roomCode || !this.roomDoc || !this.isHost) return;
    const seed = Math.floor(Math.random() * 900000) + 1000;
    const roomPath = `rooms/${this.roomCode}`;
    try {
      await updateDoc(doc(db, roomPath), {
        status: 'playing',
        seed,
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      this.error = 'Could not start match.';
      this.emit();
      handleFirestoreError(e, OperationType.UPDATE, roomPath);
    }
  }

  async returnRoomToLobby(): Promise<void> {
    if (!this.roomCode || !this.isHost) return;
    try {
      await updateDoc(doc(db, `rooms/${this.roomCode}`), {
        status: 'waiting',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Room may already be closed
    }
    this.lastGameLaunchSeed = -1;
  }

  recordLocalAbilityPulse(kind: 'sig' | 'ult' | 'dash'): void {
    if (kind === 'sig') this.sigSeq = (this.sigSeq + 1) % 999999;
    else if (kind === 'ult') this.ultSeq = (this.ultSeq + 1) % 999999;
    else this.dashSeq = (this.dashSeq + 1) % 999999;
  }

  /**
   * Called each frame during an active online match:
   * - Sends local fighter motion/state at 20Hz over open WebRTC DataChannels (0 Firestore writes!).
   * - Falls back to throttled ~2.5Hz Firestore relay when WebRTC isn't open (strict NAT/firewall).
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

      // 1) WebRTC P2P broadcast (20Hz, zero Firestore cost!)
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

      // 2) Throttled Firestore fallback relay (~2.5Hz) if any remote peer lacks an open P2P channel
      const remoteCount = state.fighters.filter((f) => f.isRemote).length;
      const openCount = Array.from(this.channels.values()).filter((c) => c.readyState === 'open').length;
      if (remoteCount > openCount && !this.relayInFlight && now - this.lastRelaySendMs >= 400) {
        this.lastRelaySendMs = now;
        this.relayInFlight = true;
        const path = `rooms/${this.roomCode}/players/${myUid}`;
        updateDoc(doc(db, path), {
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
          updatedAt: serverTimestamp(),
        })
          .catch(() => {
            // Silently skip transient offline writes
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
    const uid = this.getMyUid();
    const wasHost = this.isHost;

    for (const u of this.unsubs) {
      try {
        u();
      } catch {
        // Ignore
      }
    }
    this.unsubs = [];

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
    this.roomCode = '';
    this.roomDoc = null;
    this.isHost = false;
    this.lastGameLaunchSeed = -1;
    this.statusText = '';
    this.sigSeq = 0;
    this.ultSeq = 0;
    this.dashSeq = 0;

    if (code && uid && auth.currentUser) {
      try {
        await deleteDoc(doc(db, `rooms/${code}/players/${uid}`));
        if (wasHost) {
          await deleteDoc(doc(db, `rooms/${code}`));
        } else {
          const snap = await getDocs(query(collection(db, `rooms/${code}/players`), limit(6)));
          if (snap.size > 0) {
            await updateDoc(doc(db, `rooms/${code}`), {
              playerCount: clampInt(snap.size, 1, 6),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // Safe cleanup if room already deleted
      }
    }

    this.emit();
  }

  dispose(): void {
    void this.leaveRoom();
  }

  private subscribeToRoom(roomCode: string, myUid: string): void {
    // 1) Room metadata listener
    const unsubRoom = onSnapshot(
      doc(db, `rooms/${roomCode}`),
      (snap) => {
        if (!snap.exists()) {
          this.error = 'The host closed the room.';
          void this.leaveRoom();
          return;
        }
        const room = snap.data() as OnlineRoomDoc;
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
        this.emit();
      },
      (err) => {
        console.warn('Room listener error:', err);
      }
    );
    this.unsubs.push(unsubRoom);

    // 2) Players subcollection listener (max 6 players per room)
    const playersQ = query(collection(db, `rooms/${roomCode}/players`), limit(6));
    const unsubPlayers = onSnapshot(
      playersQ,
      (snap) => {
        const present = new Set<string>();
        for (const d of snap.docs) {
          const p = d.data() as OnlineRoomPlayer;
          present.add(p.uid);
          this.playersMap.set(p.uid, p);

          if (p.uid !== myUid) {
            // Seed or update fallback relay track if no fresher P2P packet arrived recently
            const existing = this.remoteTracks.get(p.uid);
            const now = performance.now();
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

            // Initiate WebRTC offer deterministically (lower UID initiates)
            if (!this.peers.has(p.uid) && myUid < p.uid && typeof RTCPeerConnection !== 'undefined') {
              void this.initiateWebRtc(roomCode, myUid, p.uid);
            }
          }
        }

        // Remove departed peers
        for (const uid of Array.from(this.playersMap.keys())) {
          if (!present.has(uid)) {
            this.playersMap.delete(uid);
            this.remoteTracks.delete(uid);
            this.channels.get(uid)?.close();
            this.channels.delete(uid);
            this.peers.get(uid)?.close();
            this.peers.delete(uid);
          }
        }
        this.emit();
      },
      (err) => {
        console.warn('Players listener error:', err);
      }
    );
    this.unsubs.push(unsubPlayers);

    // 3) Recipient-scoped WebRTC signals listener (zero composite index!)
    const signalsQ = query(
      collection(db, `rooms/${roomCode}/signals`),
      where('toUid', '==', myUid),
      limit(30)
    );
    const unsubSignals = onSnapshot(
      signalsQ,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const sid = change.doc.id;
          if (this.processedSignalIds.has(sid)) continue;
          this.processedSignalIds.add(sid);
          const data = change.doc.data() as {
            fromUid: string;
            toUid: string;
            kind: 'offer' | 'answer' | 'ice';
            payload: string;
          };
          void this.handleIncomingSignal(roomCode, myUid, data.fromUid, data.kind, data.payload);
          void deleteDoc(change.doc.ref).catch(() => {});
        }
      },
      (err) => {
        console.warn('Signals listener error:', err);
      }
    );
    this.unsubs.push(unsubSignals);
  }

  private createPeerConnection(roomCode: string, myUid: string, remoteUid: string): RTCPeerConnection {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(remoteUid, pc);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      void this.sendSignal(roomCode, myUid, remoteUid, 'ice', JSON.stringify(ev.candidate.toJSON()));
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
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.sendSignal(roomCode, myUid, remoteUid, 'offer', JSON.stringify(offer));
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
      if (kind === 'offer') {
        if (!pc) pc = this.createPeerConnection(roomCode, myUid, fromUid);
        const sdp = JSON.parse(payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(roomCode, myUid, fromUid, 'answer', JSON.stringify(answer));
      } else if (kind === 'answer' && pc) {
        const sdp = JSON.parse(payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      } else if (kind === 'ice' && pc) {
        const cand = JSON.parse(payload) as RTCIceCandidateInit;
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      }
    } catch {
      // Relay fallback stays active seamlessly
    }
  }

  private async sendSignal(
    roomCode: string,
    fromUid: string,
    toUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: string
  ): Promise<void> {
    if (payload.length > 11900) return;
    const sigId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      await setDoc(doc(db, `rooms/${roomCode}/signals/${sigId}`), {
        fromUid,
        toUid,
        kind,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal; Firestore relay fallback continues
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
