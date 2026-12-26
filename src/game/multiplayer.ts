import { getMatchmakingRpBand, getRankFromRp } from './ranks';
import type { GameModeId, HeroId, MapThemeId, TeamSize } from './types';

export interface PeerMember {
  id: string;
  name: string;
  tag?: string;
  heroId: HeroId;
  rp?: number;
  rankLabel?: string;
  isHost: boolean;
  ready: boolean;
  lastSeen: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  mode: GameModeId;
  teamSize: TeamSize;
  mapTheme: MapThemeId;
  members: PeerMember[];
  status: 'idle' | 'hosting' | 'joined' | 'matchmaking' | 'error';
  message: string;
  rtcReady: boolean;
  queueElapsed: number;
  queueCountdown: number;
  targetPlayers: number;
  queueStage: string;
  queueBandLabel: string;
  targetRp: number;
}

type ChannelMsg =
  | { type: 'ANNOUNCE'; code: string; member: PeerMember; mode?: GameModeId; teamSize?: TeamSize; mapTheme?: MapThemeId }
  | { type: 'ROOM_SYNC'; code: string; hostId: string; mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId; members: PeerMember[] }
  | { type: 'LEAVE'; code: string; peerId: string }
  | { type: 'START_MATCH'; code: string; mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId; seed: number }
  | { type: 'MATCHMAKE_SEEK'; peer: PeerMember; mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId }
  | { type: 'MATCHMAKE_MATCH'; code: string; hostId: string; mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId; members: PeerMember[]; targetPeerId: string };

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const QUEUE_DURATION_SEC = 5;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function getTargetPlayerCount(mode: GameModeId, teamSize: TeamSize): number {
  if (mode === 'boss') {
    return teamSize === 'solo' ? 1 : teamSize === 'duo' ? 2 : 3;
  }
  if (mode === 'tdm') {
    return teamSize === 'solo' ? 2 : teamSize === 'duo' ? 4 : 6;
  }
  return teamSize === 'solo' ? 6 : teamSize === 'duo' ? 4 : 6;
}

export function getTeamSizeLabel(mode: GameModeId, teamSize: TeamSize): string {
  if (mode === 'boss') {
    return teamSize === 'solo' ? '1P Raid' : teamSize === 'duo' ? '2P Co-op' : '3P Squad';
  }
  if (mode === 'tdm') {
    return teamSize === 'solo' ? '1v1 Duel' : teamSize === 'duo' ? '2v2 Duo' : '3v3 Squad';
  }
  return teamSize === 'solo' ? '6 FFA' : teamSize === 'duo' ? '2v2 Duo' : '3v3 Squad';
}

/**
 * Lightweight P2P Room-Code Lobby & Auto-Matchmaking transport using BroadcastChannel
 * for live same-browser multi-tab discovery and clean WebRTC signaling adapter hooks
 * ready for external STUN/TURN signaling.
 */
export class RoomLobbyClient {
  readonly peerId: string;
  private channel: BroadcastChannel | null = null;
  private queueTimer: ReturnType<typeof setInterval> | null = null;
  private state: RoomState = {
    code: '',
    hostId: '',
    mode: 'ffa',
    teamSize: 'solo',
    mapTheme: 'stark_tower',
    members: [],
    status: 'idle',
    message: '',
    rtcReady: typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined',
    queueElapsed: 0,
    queueCountdown: QUEUE_DURATION_SEC,
    targetPlayers: 6,
    queueStage: '',
    queueBandLabel: 'Bronze III – Silver III',
    targetRp: 0,
  };
  private onUpdate: (state: RoomState) => void;
  private onStartMatch: (payload: { mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId; seed: number }) => void;

  constructor(
    onUpdate: (state: RoomState) => void,
    onStartMatch: (payload: { mode: GameModeId; teamSize: TeamSize; mapTheme: MapThemeId; seed: number }) => void
  ) {
    this.peerId = `peer_${Math.random().toString(36).slice(2, 9)}`;
    this.onUpdate = onUpdate;
    this.onStartMatch = onStartMatch;
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('battle_world_p2p_lobby');
      this.channel.onmessage = (ev: MessageEvent<ChannelMsg>) => this.handleMessage(ev.data);
    }
  }

  getState(): RoomState {
    return this.state;
  }

  hostRoom(
    name: string,
    heroId: HeroId,
    mode: GameModeId,
    mapTheme: MapThemeId,
    teamSize: TeamSize = 'solo',
    playerRp = 0,
    playerTag?: string
  ): void {
    this.stopQueueTimer();
    const code = generateRoomCode();
    const me: PeerMember = {
      id: this.peerId,
      name: name.trim() || 'Player 1',
      tag: playerTag,
      heroId,
      rp: Math.max(0, Math.floor(playerRp)),
      rankLabel: getRankFromRp(playerRp).label,
      isHost: true,
      ready: true,
      lastSeen: Date.now(),
    };
    this.state = {
      code,
      hostId: this.peerId,
      mode,
      teamSize,
      mapTheme,
      members: [me],
      status: 'hosting',
      message: `Room ${code} active (${getTeamSizeLabel(mode, teamSize)}). Share this code or open a second tab to join.`,
      rtcReady: this.state.rtcReady,
      queueElapsed: 0,
      queueCountdown: QUEUE_DURATION_SEC,
      targetPlayers: getTargetPlayerCount(mode, teamSize),
      queueStage: '',
      queueBandLabel: getRankFromRp(playerRp).label,
      targetRp: Math.max(0, Math.floor(playerRp)),
    };
    this.emitUpdate();
    this.channel?.postMessage({ type: 'ROOM_SYNC', code, hostId: this.peerId, mode, teamSize, mapTheme, members: [me] });
  }

  joinRoom(rawCode: string, name: string, heroId: HeroId, playerRp = 0, playerTag?: string): void {
    this.stopQueueTimer();
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      this.state = {
        ...this.state,
        status: 'error',
        message: 'Enter a valid 4–6 character room code.',
      };
      this.emitUpdate();
      return;
    }
    const me: PeerMember = {
      id: this.peerId,
      name: name.trim() || 'Challenger',
      tag: playerTag,
      heroId,
      rp: Math.max(0, Math.floor(playerRp)),
      rankLabel: getRankFromRp(playerRp).label,
      isHost: false,
      ready: true,
      lastSeen: Date.now(),
    };
    this.state = {
      ...this.state,
      code,
      members: [me],
      status: 'joined',
      message: `Connected to signaling lobby ${code}. Waiting for host or start solo with bots.`,
    };
    this.emitUpdate();
    this.channel?.postMessage({ type: 'ANNOUNCE', code, member: me });
  }

  startMatchmaking(
    name: string,
    heroId: HeroId,
    mode: GameModeId,
    mapTheme: MapThemeId,
    teamSize: TeamSize,
    playerRp = 0,
    playerTag?: string
  ): void {
    this.stopQueueTimer();
    const code = generateRoomCode();
    const safeRp = Math.max(0, Math.floor(playerRp));
    const rank = getRankFromRp(safeRp);
    const band = getMatchmakingRpBand(safeRp, 0);
    const targetPlayers = getTargetPlayerCount(mode, teamSize);
    const me: PeerMember = {
      id: this.peerId,
      name: name.trim() || 'Ace',
      tag: playerTag,
      heroId,
      rp: safeRp,
      rankLabel: rank.label,
      isHost: true,
      ready: true,
      lastSeen: Date.now(),
    };
    this.state = {
      code,
      hostId: this.peerId,
      mode,
      teamSize,
      mapTheme,
      members: [me],
      status: 'matchmaking',
      message: `Searching ${band.bandLabel} (${getTeamSizeLabel(mode, teamSize)})...`,
      rtcReady: this.state.rtcReady,
      queueElapsed: 0,
      queueCountdown: QUEUE_DURATION_SEC,
      targetPlayers,
      queueStage: `Searching ${band.bandLabel} (±${band.spread} RP)...`,
      queueBandLabel: band.bandLabel,
      targetRp: safeRp,
    };
    this.emitUpdate();
    this.broadcastSeek(me);

    this.queueTimer = setInterval(() => {
      if (this.state.status !== 'matchmaking') {
        this.stopQueueTimer();
        return;
      }
      const nextElapsed = this.state.queueElapsed + 1;
      const nextCountdown = Math.max(0, QUEUE_DURATION_SEC - nextElapsed);
      const nextBand = getMatchmakingRpBand(safeRp, nextElapsed);
      const nextStage =
        nextCountdown <= 1
          ? `Locking ${rank.label} lobby & launching...`
          : this.state.members.length > 1
            ? `Found ${this.state.members.length} ranked peer${this.state.members.length === 1 ? '' : 's'} — balancing slots...`
            : nextElapsed >= 2
              ? `Expanding range to ${nextBand.bandLabel} (±${nextBand.spread} RP)...`
              : `Searching ${nextBand.bandLabel} (±${nextBand.spread} RP)...`;

      this.state = {
        ...this.state,
        queueElapsed: nextElapsed,
        queueCountdown: nextCountdown,
        queueStage: nextStage,
        queueBandLabel: nextBand.bandLabel,
        message:
          nextCountdown > 0
            ? `${nextStage} (${nextCountdown}s)`
            : 'Match found! Dropping into ranked arena...',
      };
      this.emitUpdate();

      const self = this.state.members.find((m) => m.id === this.peerId);
      if (self && nextCountdown > 0) {
        this.broadcastSeek(self);
      }

      if (nextCountdown <= 0) {
        this.launchMatchNow();
      }
    }, 1000);
  }

  cancelMatchmaking(): void {
    this.stopQueueTimer();
    this.leaveRoom();
  }

  launchMatchNow(): void {
    this.stopQueueTimer();
    const seed = Math.floor(Math.random() * 99999);
    const { mode, teamSize, mapTheme, code } = this.state;
    if (code) {
      this.channel?.postMessage({ type: 'START_MATCH', code, mode, teamSize, mapTheme, seed });
    }
    this.state = {
      ...this.state,
      status: 'idle',
      code: '',
      hostId: '',
      members: [],
      message: '',
      queueElapsed: 0,
      queueCountdown: QUEUE_DURATION_SEC,
      queueStage: '',
    };
    this.emitUpdate();
    this.onStartMatch({ mode, teamSize, mapTheme, seed });
  }

  syncHero(heroId: HeroId): void {
    if (!this.state.code) return;
    this.state = {
      ...this.state,
      members: this.state.members.map((m) => (m.id === this.peerId ? { ...m, heroId, lastSeen: Date.now() } : m)),
    };
    const me = this.state.members.find((m) => m.id === this.peerId);
    if (me) {
      this.channel?.postMessage({ type: 'ANNOUNCE', code: this.state.code, member: me });
    }
    this.emitUpdate();
  }

  broadcastStart(mode: GameModeId, mapTheme: MapThemeId, seed: number, teamSize: TeamSize = this.state.teamSize): void {
    if (this.state.code) {
      this.channel?.postMessage({ type: 'START_MATCH', code: this.state.code, mode, teamSize, mapTheme, seed });
    }
  }

  leaveRoom(): void {
    this.stopQueueTimer();
    if (this.state.code) {
      this.channel?.postMessage({ type: 'LEAVE', code: this.state.code, peerId: this.peerId });
    }
    this.state = {
      ...this.state,
      code: '',
      hostId: '',
      members: [],
      status: 'idle',
      message: '',
      queueElapsed: 0,
      queueCountdown: QUEUE_DURATION_SEC,
      queueStage: '',
    };
    this.emitUpdate();
  }

  dispose(): void {
    this.stopQueueTimer();
    this.leaveRoom();
    this.channel?.close();
    this.channel = null;
  }

  private stopQueueTimer(): void {
    if (this.queueTimer !== null) {
      clearInterval(this.queueTimer);
      this.queueTimer = null;
    }
  }

  private broadcastSeek(peer: PeerMember): void {
    this.channel?.postMessage({
      type: 'MATCHMAKE_SEEK',
      peer,
      mode: this.state.mode,
      teamSize: this.state.teamSize,
      mapTheme: this.state.mapTheme,
    });
  }

  private handleMessage(msg: ChannelMsg): void {
    if (!msg) return;

    // Live cross-tab Auto Matchmaking pairing
    if (msg.type === 'MATCHMAKE_SEEK') {
      if (
        this.state.status !== 'matchmaking' ||
        msg.peer.id === this.peerId ||
        msg.mode !== this.state.mode ||
        msg.teamSize !== this.state.teamSize
      ) {
        return;
      }
      // Match peers within the expanding RP matchmaking bracket
      const band = getMatchmakingRpBand(this.state.targetRp, this.state.queueElapsed);
      const peerRp = msg.peer.rp ?? this.state.targetRp;
      if (peerRp < band.minRp || peerRp > band.maxRp) {
        return;
      }
      if (this.peerId < msg.peer.id && this.state.members.length < this.state.targetPlayers) {
        const exists = this.state.members.some((m) => m.id === msg.peer.id);
        const members = exists
          ? this.state.members.map((m) => (m.id === msg.peer.id ? msg.peer : m))
          : [...this.state.members, msg.peer];
        this.state = {
          ...this.state,
          members,
          queueStage: `Matched ${members.length}/${this.state.targetPlayers} players!`,
          message: `${msg.peer.name} joined your matchmaking lobby.`,
        };
        this.channel?.postMessage({
          type: 'MATCHMAKE_MATCH',
          code: this.state.code,
          hostId: this.peerId,
          mode: this.state.mode,
          teamSize: this.state.teamSize,
          mapTheme: this.state.mapTheme,
          members,
          targetPeerId: msg.peer.id,
        });
        this.emitUpdate();
      }
      return;
    }

    if (msg.type === 'MATCHMAKE_MATCH' && msg.targetPeerId === this.peerId) {
      this.stopQueueTimer();
      this.state = {
        ...this.state,
        code: msg.code,
        hostId: msg.hostId,
        mode: msg.mode,
        teamSize: msg.teamSize,
        mapTheme: msg.mapTheme,
        members: msg.members,
        status: 'matchmaking',
        queueStage: `Paired into room ${msg.code}!`,
        message: `Connected with host (${msg.members.length} players found). Waiting for drop-in...`,
      };
      this.emitUpdate();
      return;
    }

    if (!this.state.code || msg.code !== this.state.code) return;

    if (msg.type === 'ANNOUNCE') {
      const exists = this.state.members.some((m) => m.id === msg.member.id);
      const members = exists
        ? this.state.members.map((m) => (m.id === msg.member.id ? msg.member : m))
        : [...this.state.members, msg.member];
      this.state = { ...this.state, members };
      if (this.state.hostId === this.peerId) {
        this.channel?.postMessage({
          type: 'ROOM_SYNC',
          code: this.state.code,
          hostId: this.peerId,
          mode: this.state.mode,
          teamSize: this.state.teamSize,
          mapTheme: this.state.mapTheme,
          members,
        });
      }
      this.emitUpdate();
    } else if (msg.type === 'ROOM_SYNC' && msg.hostId !== this.peerId) {
      this.state = {
        ...this.state,
        hostId: msg.hostId,
        mode: msg.mode,
        teamSize: msg.teamSize,
        mapTheme: msg.mapTheme,
        members: msg.members,
        status: 'joined',
        message: `Synced with host in room ${msg.code} (${msg.members.length} player${msg.members.length === 1 ? '' : 's'}).`,
      };
      this.emitUpdate();
    } else if (msg.type === 'LEAVE') {
      this.state = {
        ...this.state,
        members: this.state.members.filter((m) => m.id !== msg.peerId),
      };
      this.emitUpdate();
    } else if (msg.type === 'START_MATCH') {
      this.stopQueueTimer();
      this.onStartMatch({
        mode: msg.mode,
        teamSize: msg.teamSize,
        mapTheme: msg.mapTheme,
        seed: msg.seed,
      });
    }
  }

  private emitUpdate(): void {
    this.onUpdate({ ...this.state, members: [...this.state.members] });
  }
}
