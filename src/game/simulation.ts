import {
  createArena,
  getMapTheme,
  getPlatformBaseY,
  getPlatformBottomY,
  getPlatformSlopeAt,
  getPlatformSurfaceY,
} from './arena';
import { pickUniqueBotNames } from './botNames';
import { getHero, HERO_IDS } from './heroes';
import { getRankFromRp } from './ranks';
import type {
  Beam,
  Fighter,
  GameModeId,
  GameState,
  HeroId,
  HudFighterSnap,
  HudSnapshot,
  MapThemeId,
  MatchSnapshot,
  PickupKind,
  Platform,
  PlayerInput,
  SimEvent,
  TeamId,
  TeamSize,
} from './types';

export const FIXED_DT = 1 / 60;
export const GRAVITY = 1220;
export const MAX_FALL_SPEED = 860;
export const DASH_SPEED = 820;
export const DASH_DURATION = 0.16;
export const DASH_COOLDOWN = 1.65;

export interface RemotePeerSpawn {
  uid: string;
  username: string;
  heroId: HeroId;
  team: TeamId;
  rp?: number;
}

export interface CreateGameOptions {
  mode: GameModeId;
  teamSize?: TeamSize;
  mapTheme: MapThemeId;
  mapSeed?: number;
  demoMode?: boolean;
  splitScreen?: boolean;
  player2Hero?: HeroId;
  bestScore?: number;
  lobbyRankRp?: number;
  playerUsername?: string;
  localTeam?: TeamId;
  remotePeers?: RemotePeerSpawn[];
  onlineMatch?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function emit(state: GameState, ev: SimEvent): void {
  state.pendingEvents.push(ev);
}

function pushKillFeed(
  state: GameState,
  killerName: string,
  victimName: string,
  method: string,
  color: string
): void {
  state.killFeed.unshift({
    id: state.nextEntityId++,
    killerName,
    victimName,
    method,
    color,
    ttl: 5.5,
  });
  if (state.killFeed.length > 4) state.killFeed.length = 4;
}

function createFighter(
  id: string,
  heroId: HeroId,
  team: TeamId,
  x: number,
  y: number,
  opts: {
    isPlayer?: boolean;
    playerSlot?: 1 | 2;
    name?: string;
    isClone?: boolean;
    cloneOwnerId?: string;
    isBoss?: boolean;
    isMinion?: boolean;
    isRemote?: boolean;
    remoteUid?: string;
    hpScale?: number;
    rankRp?: number;
    rankLabel?: string;
  } = {}
): Fighter {
  const hero = getHero(heroId);
  const hpScale = opts.hpScale ?? 1;
  const maxHp = Math.round(hero.stats.hp * hpScale);
  return {
    id,
    name: opts.name ?? hero.name,
    heroId,
    team,
    isPlayer: Boolean(opts.isPlayer),
    playerSlot: opts.playerSlot,
    isClone: opts.isClone,
    cloneOwnerId: opts.cloneOwnerId,
    cloneLife: opts.isClone ? 9.5 : undefined,
    isBoss: opts.isBoss,
    isMinion: opts.isMinion,
    isRemote: opts.isRemote,
    remoteUid: opts.remoteUid,
    rankRp: opts.rankRp,
    rankLabel: opts.rankLabel,

    x,
    y,
    vx: 0,
    vy: 0,
    w: opts.isBoss ? 52 : opts.isMinion ? 30 : 34,
    h: opts.isBoss ? 72 : opts.isMinion ? 46 : 52,
    facing: x > 1100 ? -1 : 1,
    aimAngle: x > 1100 ? Math.PI : 0,
    grounded: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    jumpsRemaining: 2,
    isFlying: false,

    hp: maxHp,
    displayHp: maxHp,
    maxHp,
    shieldHp: 0,
    shieldTimer: 0,
    reflectActive: false,

    stamina: hero.stats.staminaMax,
    maxStamina: hero.stats.staminaMax,
    staminaDelay: 0,

    ultCharge: 0,
    primaryCd: 0,
    signatureCd: 0,
    signatureMaxCd: hero.signature.cooldown,
    dashCd: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,

    slowTimer: 0,
    empTimer: 0,
    stealthTimer: 0,
    invulnTimer: 1.0,
    hitFlash: 0,
    ultActiveTimer: 0,
    ultChargeUpTimer: 0,
    ultCastType: '',
    ultAngle: 0,
    beamActiveTimer: 0,
    diveActiveTimer: 0,
    maxSpiderTimer: 0,
    riftCooldown: 0,

    scaleX: 1,
    scaleY: 1,
    walkPhase: 0,
    pose: 'idle',
    shootFlash: 0,
    hurtTimer: 0,

    alive: true,
    respawnTimer: 0,
    koTimer: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    coreScore: 0,

    aiStateTimer: 0.4 + Math.random() * 0.6,
    aiGoalX: x,
    aiGoalY: y,
    aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
    aiAttackCooldown: 0.25 + Math.random() * 0.4,
    aiRoleOffset: Math.random() * Math.PI * 2,
    webPullTimer: 0,
  };
}

export function createInitialState(
  playerHero: HeroId,
  options: CreateGameOptions
): GameState {
  const {
    mode,
    mapTheme,
    mapSeed = 42,
    demoMode = false,
    splitScreen = false,
    player2Hero = playerHero === 'goku' ? 'vegeta' : 'goku',
    bestScore = 0,
  } = options;

  const teamSize: TeamSize =
    options.teamSize ?? (mode === 'tdm' ? 'squad' : mode === 'boss' ? 'duo' : 'solo');

  const arena = createArena(mapTheme, mapSeed);
  const fighters: Fighter[] = [];
  const usedHeroes = new Set<HeroId>([playerHero]);
  if (splitScreen) usedHeroes.add(player2Hero);

  const pickBotHero = (idx: number): HeroId => {
    const remaining = HERO_IDS.filter((h) => !usedHeroes.has(h));
    if (remaining.length > 0) {
      const h = remaining[idx % remaining.length];
      usedHeroes.add(h);
      return h;
    }
    return HERO_IDS[idx % HERO_IDS.length];
  };

  const lobbyRankRp = Math.max(0, Math.floor(options.lobbyRankRp ?? 0));
  const lobbyRankLabel = getRankFromRp(lobbyRankRp).label;
  const playerUsername = options.playerUsername?.trim();

  const makeBotRank = (idx: number) => {
    const spread = Math.round(((idx * 67 + mapSeed * 13) % 241) - 120);
    const rp = Math.max(0, lobbyRankRp + spread);
    return { rp, label: getRankFromRp(rp).label };
  };

  const usesTeams = mode === 'tdm' || mode === 'boss' || teamSize !== 'solo';
  const p1Team: TeamId = usesTeams ? (options.localTeam && options.localTeam > 0 ? options.localTeam : 1) : 0;
  const p1Spawn =
    p1Team === 2
      ? (arena.spawnPoints[1] ?? { x: 1940, y: 800 })
      : (arena.spawnPoints[0] ?? { x: 260, y: 800 });
  const player1 = createFighter('p1', playerHero, p1Team, p1Spawn.x, p1Spawn.y, {
    isPlayer: !demoMode,
    playerSlot: 1,
    rankRp: lobbyRankRp,
    rankLabel: lobbyRankLabel,
    name: splitScreen ? `P1 ${getHero(playerHero).name}` : playerUsername || getHero(playerHero).name,
  });
  fighters.push(player1);

  let player2Id: string | undefined;
  let p2Team: TeamId = 0;
  if (splitScreen && !demoMode) {
    player2Id = 'p2';
    // In TDM solo/duo/squad, P2 rivals P1 on Red unless co-op Boss Raid or Duo/Squad FFA/Core
    p2Team = mode === 'tdm' ? 2 : usesTeams ? 1 : 0;
    const p2Spawn = arena.spawnPoints[1] ?? { x: 1940, y: 800 };
    const p2 = createFighter('p2', player2Hero, p2Team, p2Spawn.x, p2Spawn.y, {
      isPlayer: true,
      playerSlot: 2,
      name: `P2 ${getHero(player2Hero).name}`,
    });
    fighters.push(p2);
  }

  // Spawn real online peer friends (if any) before filling open slots with bots
  const remotePeers = !demoMode && options.remotePeers ? options.remotePeers : [];
  const usedNames: string[] = [];
  if (playerUsername) usedNames.push(playerUsername);
  usedNames.push(player1.name);

  let blueSpawnCursor = p1Team === 1 ? 2 : 0;
  let redSpawnCursor = p1Team === 2 ? 3 : 1;
  remotePeers.forEach((peer, idx) => {
    usedHeroes.add(peer.heroId);
    usedNames.push(peer.username);
    const peerTeam: TeamId = usesTeams ? (peer.team === 2 ? 2 : 1) : 0;
    const spIdx =
      peerTeam === 2
        ? (redSpawnCursor += 2) - 2
        : peerTeam === 1
          ? (blueSpawnCursor += 2) - 2
          : idx + 1;
    const sp = arena.spawnPoints[spIdx % arena.spawnPoints.length] ?? {
      x: peerTeam === 2 ? 1860 - idx * 110 : 320 + idx * 110,
      y: 620,
    };
    const peerRp = Math.max(0, Math.floor(peer.rp ?? lobbyRankRp));
    fighters.push(
      createFighter(`peer_${peer.uid}`, peer.heroId, peerTeam, sp.x, sp.y, {
        isPlayer: false,
        isRemote: true,
        remoteUid: peer.uid,
        name: peer.username,
        hpScale: mode === 'boss' ? 1.2 : 1,
        rankRp: peerRp,
        rankLabel: getRankFromRp(peerRp).label,
      })
    );
  });

  // Pre-allocate strictly unique fake names for every bot slot in this match
  const maxBotsPossible = 16;
  const uniqueBotNames = pickUniqueBotNames(maxBotsPossible, mapSeed, usedNames);
  let botNameIdx = 0;
  const nextBotName = () => uniqueBotNames[botNameIdx++] ?? `Rival_${botNameIdx}`;

  if (mode === 'boss') {
    // Co-op Boss Raid: Solo = 0 allies, Duo = 1 ally total (2 heroes), Squad = 2 allies total (3 heroes)
    const desiredBlue = teamSize === 'solo' ? 1 : teamSize === 'duo' ? 2 : 3;
    const currentBlue = fighters.filter((f) => f.team === 1).length;
    const alliesNeeded = Math.max(0, desiredBlue - currentBlue);
    for (let i = 0; i < alliesNeeded; i++) {
      const allyHero = pickBotHero(i);
      const allySp = arena.spawnPoints[(2 + i * 2) % arena.spawnPoints.length] ?? { x: 340 + i * 110, y: 500 };
      const br = makeBotRank(i + 1);
      fighters.push(
        createFighter(`ally_${i + 1}`, allyHero, 1, allySp.x, allySp.y, {
          name: nextBotName(),
          hpScale: 1.2,
          rankRp: br.rp,
          rankLabel: br.label,
        })
      );
    }
  } else if (usesTeams) {
    // Blue vs Red squads: Solo (1v1), Duo (2v2), Squad v Squad (3v3)
    const perTeam = teamSize === 'solo' ? 1 : teamSize === 'duo' ? 2 : 3;
    const currentBlue = fighters.filter((f) => f.team === 1).length;
    const currentRed = fighters.filter((f) => f.team === 2).length;
    const blueNeeded = Math.max(0, perTeam - currentBlue);
    const redNeeded = Math.max(0, perTeam - currentRed);

    for (let i = 0; i < blueNeeded; i++) {
      const h = pickBotHero(i);
      const sp = arena.spawnPoints[(blueSpawnCursor + i * 2) % arena.spawnPoints.length] ?? { x: 300 + i * 120, y: 600 };
      const br = makeBotRank(i + 2);
      fighters.push(
        createFighter(`bot_b_${i}`, h, 1, sp.x, sp.y, {
          name: nextBotName(),
          rankRp: br.rp,
          rankLabel: br.label,
        })
      );
    }
    for (let i = 0; i < redNeeded; i++) {
      const h = pickBotHero(i + 3);
      const sp = arena.spawnPoints[(redSpawnCursor + i * 2) % arena.spawnPoints.length] ?? { x: 1900 - i * 120, y: 600 };
      const br = makeBotRank(i + 5);
      fighters.push(
        createFighter(`bot_r_${i}`, h, 2, sp.x, sp.y, {
          name: nextBotName(),
          rankRp: br.rp,
          rankLabel: br.label,
        })
      );
    }
  } else {
    // Solo FFA or Solo Energy Core: 6 total free-for-all combatants
    const desiredTotal = 6;
    const botSlots = Math.max(0, desiredTotal - fighters.length);
    for (let i = 0; i < botSlots; i++) {
      const h = pickBotHero(i);
      const sp = arena.spawnPoints[(i + fighters.length) % arena.spawnPoints.length];
      const br = makeBotRank(i + 1);
      fighters.push(
        createFighter(`bot_${i}`, h, 0, sp.x, sp.y, {
          name: nextBotName(),
          rankRp: br.rp,
          rankLabel: br.label,
        })
      );
    }
  }

  const timeLimit = mode === 'ffa' ? 180 : mode === 'tdm' ? 180 : mode === 'core' ? 210 : 300;
  const targetScore =
    mode === 'boss'
      ? 3
      : mode === 'core'
        ? 100
        : mode === 'tdm'
          ? teamSize === 'solo'
            ? 10
            : teamSize === 'duo'
              ? 20
              : 25
          : teamSize === 'solo'
            ? 15
            : teamSize === 'duo'
              ? 18
              : 25;

  const firstWp = arena.coreWaypoints[0] ?? { x: arena.width / 2, y: arena.height / 2 };

  const state: GameState = {
    mode,
    teamSize,
    mapTheme,
    mapSeed,
    arena,
    phase: 'playing',
    time: 0,
    timeLimit,
    timeRemaining: timeLimit,
    targetScore,
    finishDelay: 0.65,
    hitstopTimer: 0,
    demoMode,
    splitScreen,
    onlineMatch: Boolean(options.onlineMatch),

    playerId: 'p1',
    player2Id,
    fighters,
    projectiles: [],
    beams: [],
    lightning: [],
    telegraphs: [],
    pickups: [],
    killFeed: [],
    pendingEvents: [],

    teamScores: [0, 0, 0],
    core: {
      active: mode === 'core',
      x: firstWp.x,
      y: firstWp.y,
      radius: 118,
      waypointIdx: 0,
      moveTimer: 22,
      ownerTeam: 0,
      contested: false,
      capturePulse: 0,
    },
    boss: {
      active: mode === 'boss',
      wave: 1,
      maxWaves: 3,
      waveEnemiesRemaining: 0,
      waveBannerTimer: mode === 'boss' ? 2.8 : 0,
      bossSpawned: false,
      bossPhase: 1,
    },

    nextEntityId: 100,
    pickupSpawnTimer: 2.5,
    winnerLabel: '',
    bestScore,
    comboFlashTimer: 0,
    lobbyRankRp,
    lobbyRankLabel,
    playerUsername,
  };

  // Seed 2 initial pickups so arena feels alive immediately
  spawnPickup(state, 'medkit');
  spawnPickup(state, 'energy_orb');

  if (mode === 'boss') {
    spawnBossWave(state, 1);
  }

  return state;
}

export function spawnBossWave(state: GameState, wave: number): void {
  state.boss.wave = wave;
  state.boss.waveBannerTimer = 2.6;
  const arena = state.arena;

  if (wave === 1) {
    const minionHeroes: HeroId[] = ['batman', 'spiderman', 'naruto'];
    for (let i = 0; i < 3; i++) {
      const sp = arena.spawnPoints[(i * 2 + 1) % arena.spawnPoints.length];
      const f = createFighter(`minion_w1_${state.nextEntityId++}`, minionHeroes[i], 2, sp.x, sp.y, {
        name: `Doombot ${getHero(minionHeroes[i]).name}`,
        isMinion: true,
        hpScale: 0.68,
      });
      state.fighters.push(f);
    }
    state.boss.waveEnemiesRemaining = 3;
  } else if (wave === 2) {
    const minionHeroes: HeroId[] = ['vegeta', 'ironman', 'goku', 'thor'];
    for (let i = 0; i < 4; i++) {
      const sp = arena.spawnPoints[(i + 1) % arena.spawnPoints.length];
      const f = createFighter(`minion_w2_${state.nextEntityId++}`, minionHeroes[i], 2, sp.x, sp.y, {
        name: `Enforcer ${getHero(minionHeroes[i]).name}`,
        isMinion: true,
        hpScale: 0.82,
      });
      state.fighters.push(f);
    }
    state.boss.waveEnemiesRemaining = 4;
  } else {
    // Wave 3: Powered-up Dr. Doom Boss + 2 guards!
    const bossSp = arena.spawnPoints[1] ?? { x: 1100, y: 350 };
    const doom = createFighter('boss_doom', 'drdoom', 2, bossSp.x, bossSp.y, {
      name: 'DR. DOOM (OVERLORD)',
      isBoss: true,
      hpScale: 4.1, // ~554 HP boss
    });
    doom.ultCharge = 50;
    state.fighters.push(doom);
    state.boss.bossSpawned = true;
    state.boss.bossId = doom.id;
    state.boss.bossPhase = 1;

    for (let i = 0; i < 2; i++) {
      const sp = arena.spawnPoints[3 + i * 2] ?? { x: 600 + i * 900, y: 400 };
      const g = createFighter(`guard_${state.nextEntityId++}`, i === 0 ? 'ironman' : 'thor', 2, sp.x, sp.y, {
        name: 'Latverian Guard',
        isMinion: true,
        hpScale: 0.65,
      });
      state.fighters.push(g);
    }
    state.boss.waveEnemiesRemaining = 3;
    emit(state, { type: 'sfx', sound: 'ult_activate', intensity: 1 });
    emit(state, { type: 'shake', trauma: 0.6 });
    emit(state, { type: 'flash', color: '#22c55e', alpha: 0.3, duration: 0.35 });
  }
}

export function spawnPickup(state: GameState, forcedKind?: PickupKind): void {
  if (state.pickups.length >= 4) return;
  const pts = state.arena.pickupPoints;
  if (pts.length === 0) return;

  // Choose a point not already occupied
  const free = pts.filter(
    (p) => !state.pickups.some((pk) => dist(pk.x, pk.y, p.x, p.y) < 90)
  );
  const chosen =
    free.length > 0
      ? free[Math.floor(Math.random() * free.length)]
      : pts[Math.floor(Math.random() * pts.length)];

  const roll = Math.random();
  const kind: PickupKind =
    forcedKind ?? (roll < 0.42 ? 'medkit' : roll < 0.78 ? 'energy_orb' : 'overcharge');

  state.pickups.push({
    id: state.nextEntityId++,
    kind,
    x: chosen.x,
    y: chosen.y,
    bobPhase: Math.random() * Math.PI * 2,
    life: 24,
  });
}

function getPlatformY(p: Platform, time: number, x = p.x + p.w * 0.5): number {
  return getPlatformSurfaceY(p, x, time);
}

function isHostile(a: Fighter, b: Fighter, _mode: GameModeId): boolean {
  if (a.id === b.id) return false;
  if (a.cloneOwnerId === b.id || b.cloneOwnerId === a.id) return false;
  if (a.cloneOwnerId && a.cloneOwnerId === b.cloneOwnerId) return false;
  if (a.team > 0 && b.team > 0 && a.team === b.team) return false;
  return true;
}

function isHostileTeam(ownerId: string, ownerTeam: TeamId, target: Fighter, _mode: GameModeId): boolean {
  if (target.id === ownerId) return false;
  if (target.cloneOwnerId === ownerId) return false;
  if (ownerTeam > 0 && target.team > 0 && ownerTeam === target.team) return false;
  return true;
}

export function applyDamage(
  state: GameState,
  target: Fighter,
  rawDamage: number,
  attackerId: string,
  opts: {
    pierceShield?: boolean;
    knockX?: number;
    knockY?: number;
    method?: string;
    color?: string;
    isUlt?: boolean;
    heavy?: boolean;
  } = {}
): void {
  if (!target.alive || target.invulnTimer > 0) return;

  // Boss raid respawn protection during wave transitions
  const attacker = state.fighters.find((f) => f.id === attackerId);
  if (attacker && !isHostile(attacker, target, state.mode)) return;

  let dmg = Math.max(1, Math.round(rawDamage));
  target.lastHitBy = attackerId;
  target.hitFlash = 0.08;
  target.hurtTimer = 0.14;

  // Shield absorption unless pierced (Dr. Doom Arcane-Plasma Bolts pierce!)
  if (target.shieldHp > 0 && !opts.pierceShield) {
    const absorbed = Math.min(target.shieldHp, dmg);
    target.shieldHp -= absorbed;
    dmg -= absorbed;
    emit(state, {
      type: 'particles',
      x: target.x,
      y: target.y,
      count: 6,
      color: '#4ade80',
      speed: 220,
      life: 0.25,
    });
  }

  if (dmg > 0) {
    target.hp = Math.max(0, target.hp - dmg);
    if (attacker && !attacker.isClone) {
      attacker.damageDealt += dmg;
      if (!opts.isUlt) {
        attacker.ultCharge = Math.min(100, attacker.ultCharge + dmg * 0.48);
      }
    } else if (attacker?.cloneOwnerId) {
      const owner = state.fighters.find((f) => f.id === attacker.cloneOwnerId);
      if (owner) {
        owner.damageDealt += dmg;
        owner.ultCharge = Math.min(100, owner.ultCharge + dmg * 0.28);
      }
    }
    // Defender gains a small amount of Ult charge from taking hits
    if (!target.isClone) {
      target.ultCharge = Math.min(100, target.ultCharge + dmg * 0.18);
    }
  }

  // Knockback
  if (opts.knockX) target.vx += opts.knockX * (target.isBoss ? 0.22 : 1);
  if (opts.knockY) target.vy += opts.knockY * (target.isBoss ? 0.22 : 1);

  // Damage number (crisp feedback for shields, crits, and player hits)
  emit(state, {
    type: 'damage_text',
    x: target.x + (Math.random() - 0.5) * 18,
    y: target.y - target.h * 0.65,
    text: dmg > 0 ? `-${dmg}${opts.heavy || dmg >= 28 ? '!' : ''}` : 'BLOCK',
    color: dmg === 0 ? '#4ade80' : opts.isUlt ? '#fde047' : opts.heavy ? '#facc15' : '#ffffff',
    big: Boolean(opts.heavy || dmg >= 26 || opts.isUlt),
  });

  // Crisp directional flash/shake feedback when the local player gets hit
  if (target.isPlayer && dmg > 0 && !state.demoMode) {
    emit(state, {
      type: 'flash',
      color: '#ef4444',
      alpha: Math.min(0.28, 0.08 + dmg * 0.005),
      duration: 0.14,
    });
    emit(state, { type: 'shake', trauma: Math.min(0.32, 0.1 + dmg * 0.005) });
  }

  if (opts.heavy || dmg >= 24) {
    emit(state, { type: 'hitstop', duration: 0.042 });
    emit(state, { type: 'shake', trauma: 0.34 });
    emit(state, { type: 'ring', x: target.x, y: target.y, radius: 38, color: opts.color ?? '#facc15', duration: 0.18 });
    emit(state, { type: 'sfx', sound: 'hit', intensity: 1.0 });
  } else {
    emit(state, { type: 'sfx', sound: 'hit', intensity: 0.55 });
  }

  // Particles
  emit(state, {
    type: 'particles',
    x: target.x,
    y: target.y,
    count: opts.heavy ? 16 : 7,
    color: opts.color ?? getHero(attacker?.heroId ?? 'ironman').palette.aura,
    color2: '#ffffff',
    speed: opts.heavy ? 380 : 230,
    size: opts.heavy ? 6 : 4,
    life: 0.3,
  });

  // Check KO
  if (target.hp <= 0) {
    emit(state, {
      type: 'damage_text',
      x: target.x,
      y: target.y - target.h * 0.9,
      text: target.isBoss ? 'BOSS DOWN!' : 'K.O.!',
      color: '#facc15',
      big: true,
    });
    handleKO(state, target, attacker, opts.method);
  }
}

function handleKO(
  state: GameState,
  victim: Fighter,
  attacker: Fighter | undefined,
  method = 'K.O.'
): void {
  victim.alive = false;
  victim.koTimer = 0.42;
  victim.deaths += 1;
  victim.beamActiveTimer = 0;
  victim.ultActiveTimer = 0;
  victim.ultChargeUpTimer = 0;
  victim.diveActiveTimer = 0;
  victim.maxSpiderTimer = 0;

  // Big KO juice
  emit(state, {
    type: 'particles',
    x: victim.x,
    y: victim.y,
    count: victim.isBoss ? 48 : 22,
    color: getHero(victim.heroId).palette.primary,
    color2: '#facc15',
    speed: victim.isBoss ? 520 : 380,
    size: victim.isBoss ? 8 : 5,
    life: 0.55,
    gravity: 420,
  });
  emit(state, {
    type: 'ring',
    x: victim.x,
    y: victim.y,
    radius: victim.isBoss ? 180 : 95,
    color: '#facc15',
    duration: 0.35,
  });
  emit(state, { type: 'shake', trauma: victim.isBoss ? 0.9 : 0.48 });
  emit(state, { type: 'hitstop', duration: victim.isBoss ? 0.12 : 0.055 });
  emit(state, { type: 'sfx', sound: victim.isBoss ? 'explosion' : 'ko', intensity: 1 });

  // Clones simply puff away without awarding KOs
  if (victim.isClone) {
    victim.respawnTimer = 0;
    return;
  }

  // Credit attacker (or clone's owner)
  const scorer =
    attacker?.cloneOwnerId
      ? state.fighters.find((f) => f.id === attacker.cloneOwnerId)
      : attacker;

  if (scorer && scorer.id !== victim.id) {
    scorer.kills += 1;
    scorer.ultCharge = Math.min(100, scorer.ultCharge + 18);
    if ((state.mode === 'tdm' || (state.mode === 'ffa' && state.teamSize !== 'solo')) && (scorer.team === 1 || scorer.team === 2)) {
      state.teamScores[scorer.team] += 1;
    }
    pushKillFeed(
      state,
      scorer.name,
      victim.name,
      method,
      getHero(scorer.heroId).palette.aura
    );
  } else {
    pushKillFeed(state, 'ARENA', victim.name, 'RING OUT', '#94a3b8');
  }

  // Drop pickup occasionally on KO
  if (Math.random() < 0.45 && state.pickups.length < 4) {
    state.pickups.push({
      id: state.nextEntityId++,
      kind: Math.random() < 0.55 ? 'medkit' : 'energy_orb',
      x: victim.x,
      y: clamp(victim.y - 12, 120, state.arena.height - 160),
      bobPhase: 0,
      life: 16,
    });
  }

  // Respawn handling
  if (state.mode === 'boss' && victim.team === 2) {
    victim.respawnTimer = 0;
    state.boss.waveEnemiesRemaining = Math.max(0, state.boss.waveEnemiesRemaining - 1);
    if (victim.isBoss) {
      // Boss defeated! Victory!
      state.phase = 'victory';
      state.winnerLabel = 'HEROES VICTORY';
      emit(state, { type: 'sfx', sound: 'victory', intensity: 1 });
    }
  } else if (state.mode === 'boss' && victim.team === 1) {
    victim.respawnTimer = 4.2;
    const anyAllyAlive = state.fighters.some((f) => f.team === 1 && !f.isClone && f.alive);
    if (!anyAllyAlive) {
      // Team wipe in Boss Raid!
      state.phase = 'defeat';
      state.winnerLabel = 'DR. DOOM PREVAILS';
      emit(state, { type: 'sfx', sound: 'defeat', intensity: 1 });
    }
  } else {
    victim.respawnTimer = 2.6;
  }

  checkMatchVictory(state);
}

function respawnFighter(state: GameState, f: Fighter): void {
  const spawns = state.arena.spawnPoints;
  const teamSpawns = f.team > 0 ? spawns.filter((s) => s.team === f.team) : spawns;
  const pool = teamSpawns.length > 0 ? teamSpawns : spawns;
  const sp = pool[Math.floor(Math.random() * pool.length)] ?? { x: state.arena.width / 2, y: 400 };

  f.x = sp.x + (Math.random() - 0.5) * 40;
  f.y = sp.y - 20;
  f.vx = 0;
  f.vy = 0;
  f.hp = f.maxHp;
  f.displayHp = f.maxHp;
  f.shieldHp = 0;
  f.shieldTimer = 0;
  f.reflectActive = false;
  f.stamina = f.maxStamina;
  f.slowTimer = 0;
  f.empTimer = 0;
  f.stealthTimer = 0;
  f.invulnTimer = 1.6;
  f.alive = true;
  f.respawnTimer = 0;
  f.pose = 'idle';
  f.aiTargetId = undefined;
  f.aiAimAngle = undefined;
  f.aiAimError = 0;
  f.aiErrorTimer = 0;
  f.aiReactionTimer = 0;
  f.aiBurstTimer = 0;
  f.aiRestTimer = 0;
  emit(state, {
    type: 'ring',
    x: f.x,
    y: f.y,
    radius: 65,
    color: getHero(f.heroId).palette.aura,
    duration: 0.3,
  });
}

function spawnProjectile(
  state: GameState,
  owner: Fighter,
  kind: ProjectileKindOrAny,
  x: number,
  y: number,
  vx: number,
  vy: number,
  cfg: {
    radius: number;
    damage: number;
    life: number;
    color: string;
    glowColor: string;
    pierceShield?: boolean;
    pierceTargets?: boolean;
    splashRadius?: number;
    homing?: boolean;
    returning?: boolean;
    slowAmount?: number;
  }
): void {
  state.projectiles.push({
    id: state.nextEntityId++,
    ownerId: owner.id,
    team: owner.team,
    kind: kind as Fighter['heroId'] extends string ? any : never,
    x,
    y,
    vx,
    vy,
    radius: cfg.radius,
    damage: cfg.damage,
    life: cfg.life,
    maxLife: cfg.life,
    color: cfg.color,
    glowColor: cfg.glowColor,
    pierceShield: cfg.pierceShield,
    pierceTargets: cfg.pierceTargets,
    hitIds: [],
    splashRadius: cfg.splashRadius,
    homing: cfg.homing,
    returning: cfg.returning,
    slowAmount: cfg.slowAmount,
    rotation: Math.atan2(vy, vx),
  });
}

type ProjectileKindOrAny =
  | 'repulsor'
  | 'missile'
  | 'punch_wave'
  | 'doom_bolt'
  | 'mjolnir'
  | 'batarang'
  | 'web_shot'
  | 'ki_blast'
  | 'galick_orb'
  | 'big_bang'
  | 'kunai'
  | 'rasenshuriken'
  | 'shock_ring'
  | 'boss_orb';

function findNearestEnemy(
  state: GameState,
  source: Fighter,
  maxDist = 1100,
  aimAngle?: number
): Fighter | undefined {
  let best: Fighter | undefined;
  let bestScore = Infinity;
  for (const other of state.fighters) {
    if (!other.alive || !isHostile(source, other, state.mode)) continue;
    const d = dist(source.x, source.y, other.x, other.y);
    if (d > maxDist) continue;
    let score = d;
    if (aimAngle !== undefined) {
      const ang = Math.atan2(other.y - source.y, other.x - source.x);
      let diff = Math.abs(ang - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      score += diff * 320;
    }
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

function firePrimary(state: GameState, f: Fighter): void {
  const hero = getHero(f.heroId);
  f.primaryCd = hero.stats.primaryCooldown * (f.isBoss ? 1.15 : f.isClone ? 1.6 : 1);
  f.shootFlash = 0.12;
  const ang = f.aimAngle;
  const mx = f.x + Math.cos(ang) * 24;
  const my = f.y - 6 + Math.sin(ang) * 24;
  const spd = hero.stats.primarySpeed;
  const dmg = f.isClone ? Math.round(hero.stats.atk * 0.45) : f.isBoss ? Math.round(hero.stats.atk * 1.25) : hero.stats.atk;

  switch (f.heroId) {
    case 'ironman':
      spawnProjectile(state, f, 'repulsor', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 8,
        damage: dmg,
        life: 0.9,
        color: '#e0f2fe',
        glowColor: '#38bdf8',
      });
      emit(state, { type: 'sfx', sound: 'laser', intensity: 0.8 });
      break;

    case 'superman':
      // Heavy Punch Combo crescent shockwave
      spawnProjectile(state, f, 'punch_wave', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 20,
        damage: dmg,
        life: 0.42,
        color: '#fef08a',
        glowColor: '#38bdf8',
        pierceTargets: true,
      });
      f.vx += Math.cos(ang) * 140;
      f.vy += Math.sin(ang) * 80;
      emit(state, { type: 'sfx', sound: 'punch', intensity: 0.9 });
      break;

    case 'drdoom':
      if (f.isBoss) {
        // Boss triple arcane fan
        for (let i = -1; i <= 1; i++) {
          const a = ang + i * 0.18;
          spawnProjectile(state, f, 'doom_bolt', mx, my, Math.cos(a) * (spd * 0.85), Math.sin(a) * (spd * 0.85), {
            radius: 12,
            damage: dmg,
            life: 1.35,
            color: '#bbf7d0',
            glowColor: '#22c55e',
            pierceShield: true,
          });
        }
      } else {
        spawnProjectile(state, f, 'doom_bolt', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
          radius: 9,
          damage: dmg,
          life: 0.95,
          color: '#bbf7d0',
          glowColor: '#22c55e',
          pierceShield: true,
        });
      }
      emit(state, { type: 'sfx', sound: 'heavy_laser', intensity: 0.75 });
      break;

    case 'thor':
      spawnProjectile(state, f, 'mjolnir', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 14,
        damage: dmg,
        life: 1.25,
        color: '#cbd5e1',
        glowColor: '#38bdf8',
        pierceTargets: true,
        returning: true,
      });
      emit(state, { type: 'sfx', sound: 'punch', intensity: 0.95 });
      break;

    case 'batman':
      // 3 fast spinning batarangs
      for (let i = -1; i <= 1; i++) {
        const a = ang + i * 0.12;
        spawnProjectile(state, f, 'batarang', mx, my, Math.cos(a) * spd, Math.sin(a) * spd, {
          radius: 8,
          damage: Math.round(dmg * 0.48),
          life: 0.72,
          color: '#facc15',
          glowColor: '#475569',
        });
      }
      emit(state, { type: 'sfx', sound: 'batarang', intensity: 0.8 });
      break;

    case 'spiderman':
      spawnProjectile(state, f, 'web_shot', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 9,
        damage: dmg,
        life: 0.62,
        color: '#ffffff',
        glowColor: '#cbd5e1',
        slowAmount: 2.0,
      });
      emit(state, { type: 'sfx', sound: 'web', intensity: 0.85 });
      break;

    case 'goku':
      spawnProjectile(
        state,
        f,
        'ki_blast',
        mx + (Math.random() - 0.5) * 6,
        my + (Math.random() - 0.5) * 6,
        Math.cos(ang + (Math.random() - 0.5) * 0.05) * spd,
        Math.sin(ang + (Math.random() - 0.5) * 0.05) * spd,
        {
          radius: 9,
          damage: dmg,
          life: 0.88,
          color: '#fef08a',
          glowColor: '#38bdf8',
        }
      );
      emit(state, { type: 'sfx', sound: 'ki_blast', intensity: 0.75 });
      break;

    case 'vegeta':
      spawnProjectile(state, f, 'galick_orb', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 11,
        damage: dmg,
        life: 0.85,
        color: '#f0abfc',
        glowColor: '#a855f7',
        splashRadius: 58,
      });
      emit(state, { type: 'sfx', sound: 'ki_blast', intensity: 0.9 });
      break;

    case 'naruto':
      spawnProjectile(state, f, 'kunai', mx, my, Math.cos(ang) * spd, Math.sin(ang) * spd, {
        radius: 7,
        damage: dmg,
        life: 0.72,
        color: '#e2e8f0',
        glowColor: '#38bdf8',
      });
      emit(state, { type: 'sfx', sound: 'kunai', intensity: 0.7 });
      break;
  }

  // Slight muzzle spark
  emit(state, {
    type: 'particles',
    x: mx,
    y: my,
    count: 3,
    color: hero.palette.aura,
    speed: 140,
    size: 4,
    life: 0.14,
  });
}

function fireSignature(state: GameState, f: Fighter): void {
  if (f.empTimer > 0 || f.signatureCd > 0) return;
  const hero = getHero(f.heroId);
  f.signatureCd = hero.signature.cooldown;
  f.shootFlash = 0.2;
  const ang = f.aimAngle;
  const mx = f.x + Math.cos(ang) * 26;
  const my = f.y - 6 + Math.sin(ang) * 26;

  switch (f.heroId) {
    case 'ironman': {
      // Micro-Missile Barrage (4 homing rockets)
      for (let i = 0; i < 4; i++) {
        const spread = (i - 1.5) * 0.28;
        const a = ang + spread;
        spawnProjectile(state, f, 'missile', mx, my, Math.cos(a) * 460, Math.sin(a) * 460, {
          radius: 8,
          damage: 14,
          life: 2.2,
          color: '#facc15',
          glowColor: '#f97316',
          homing: true,
          splashRadius: 56,
        });
      }
      emit(state, { type: 'sfx', sound: 'missile', intensity: 1 });
      break;
    }

    case 'superman': {
      // Heat Vision continuous beam for 1.3s
      f.beamActiveTimer = 1.3;
      const beam: Beam = {
        id: state.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        kind: 'heat_vision',
        x: f.x,
        y: f.y - 16,
        angle: ang,
        length: 620,
        width: 14,
        damagePerSec: 36,
        life: 1.3,
        maxLife: 1.3,
        color: '#ef4444',
        coreColor: '#fef08a',
        hitTick: 0,
      };
      state.beams.push(beam);
      emit(state, { type: 'sfx', sound: 'beam', intensity: 0.9 });
      break;
    }

    case 'drdoom': {
      // Doom Forcefield: 3s shield + reflects projectiles
      f.shieldHp = 65;
      f.shieldTimer = 3.2;
      f.reflectActive = true;
      emit(state, { type: 'ring', x: f.x, y: f.y, radius: 70, color: '#4ade80', duration: 0.35 });
      emit(state, { type: 'sfx', sound: 'shield', intensity: 1 });
      break;
    }

    case 'thor': {
      // Chain Lightning: zaps target & arcs to 2 nearby foes
      const first = findNearestEnemy(state, f, 760, ang);
      if (first) {
        const hitSet = new Set<string>();
        let prevX = f.x;
        let prevY = f.y - 10;
        let curr: Fighter | undefined = first;
        for (let bounce = 0; bounce < 3 && curr; bounce++) {
          hitSet.add(curr.id);
          const dmg = bounce === 0 ? 30 : bounce === 1 ? 22 : 16;
          createLightningArc(state, prevX, prevY, curr.x, curr.y, '#7dd3fc', bounce === 0 ? 6 : 4);
          applyDamage(state, curr, dmg, f.id, {
            method: 'CHAIN LIGHTNING',
            color: '#7dd3fc',
            heavy: bounce === 0,
          });
          prevX = curr.x;
          prevY = curr.y;
          // Find next closest unhit enemy
          let next: Fighter | undefined;
          let nd = 340;
          for (const cand of state.fighters) {
            if (!cand.alive || hitSet.has(cand.id) || !isHostile(f, cand, state.mode)) continue;
            const d = dist(prevX, prevY, cand.x, cand.y);
            if (d < nd) {
              nd = d;
              next = cand;
            }
          }
          curr = next;
        }
      } else {
        // Still fire forward bolt visually
        createLightningArc(state, mx, my, mx + Math.cos(ang) * 320, my + Math.sin(ang) * 320, '#7dd3fc', 5);
      }
      emit(state, { type: 'sfx', sound: 'lightning', intensity: 1 });
      emit(state, { type: 'shake', trauma: 0.25 });
      break;
    }

    case 'batman': {
      // Smoke Bomb & Grapple
      f.stealthTimer = 2.0;
      f.invulnTimer = Math.max(f.invulnTimer, 0.25);
      emit(state, {
        type: 'particles',
        x: f.x,
        y: f.y,
        count: 18,
        color: '#64748b',
        color2: '#1e293b',
        speed: 220,
        size: 10,
        life: 0.7,
        gravity: -40,
      });
      const gx = f.x + Math.cos(ang) * 340;
      const gy = f.y + Math.sin(ang) * 340;
      f.vx = Math.cos(ang) * 840;
      f.vy = Math.sin(ang) * 780 - 120;
      f.stamina = Math.min(f.maxStamina, f.stamina + 35);
      emit(state, { type: 'web_line', x1: f.x, y1: f.y - 8, x2: gx, y2: gy, life: 0.22 });
      emit(state, { type: 'sfx', sound: 'dash', intensity: 1 });
      break;
    }

    case 'spiderman': {
      // Web Pull: yank enemy if near aim line, otherwise zip to wall/aim point
      const target = findNearestEnemy(state, f, 580, ang);
      if (target) {
        const toMeX = f.x - target.x;
        const toMeY = f.y - target.y;
        const d = Math.max(1, Math.hypot(toMeX, toMeY));
        target.vx = (toMeX / d) * 740;
        target.vy = (toMeY / d) * 620 - 180;
        target.slowTimer = 2.2;
        applyDamage(state, target, 14, f.id, { method: 'WEB PULL', color: '#ffffff' });
        emit(state, { type: 'web_line', x1: f.x, y1: f.y - 6, x2: target.x, y2: target.y, life: 0.28 });
      } else {
        f.vx = Math.cos(ang) * 900;
        f.vy = Math.sin(ang) * 820 - 140;
        emit(state, {
          type: 'web_line',
          x1: f.x,
          y1: f.y - 6,
          x2: f.x + Math.cos(ang) * 380,
          y2: f.y + Math.sin(ang) * 380,
          life: 0.25,
        });
      }
      emit(state, { type: 'sfx', sound: 'web', intensity: 1 });
      break;
    }

    case 'goku': {
      // Instant Transmission: teleport directly behind nearest aimed enemy
      const target = findNearestEnemy(state, f, 920, ang);
      emit(state, { type: 'ring', x: f.x, y: f.y, radius: 55, color: '#38bdf8', duration: 0.22 });
      emit(state, { type: 'particles', x: f.x, y: f.y, count: 12, color: '#38bdf8', speed: 240, life: 0.25 });
      if (target) {
        const behindX = target.x - target.facing * 64;
        const behindY = target.y - 6;
        f.x = clamp(behindX, 60, state.arena.width - 60);
        f.y = clamp(behindY, 60, state.arena.height - 140);
        f.facing = target.x >= f.x ? 1 : -1;
        f.aimAngle = Math.atan2(target.y - f.y, target.x - f.x);
      } else {
        f.x = clamp(f.x + Math.cos(ang) * 340, 60, state.arena.width - 60);
        f.y = clamp(f.y + Math.sin(ang) * 280, 60, state.arena.height - 140);
      }
      f.vx = 0;
      f.vy = -80;
      f.invulnTimer = Math.max(f.invulnTimer, 0.22);
      emit(state, { type: 'ring', x: f.x, y: f.y, radius: 60, color: '#fef08a', duration: 0.25 });
      emit(state, { type: 'sfx', sound: 'teleport', intensity: 1 });
      break;
    }

    case 'vegeta': {
      // Big Bang Attack: giant slow orb with huge splash
      spawnProjectile(state, f, 'big_bang', mx, my, Math.cos(ang) * 440, Math.sin(ang) * 440, {
        radius: 26,
        damage: 42,
        life: 2.3,
        color: '#e0f2fe',
        glowColor: '#38bdf8',
        splashRadius: 145,
      });
      emit(state, { type: 'sfx', sound: 'ki_charge', intensity: 1 });
      break;
    }

    case 'naruto': {
      // Shadow Clone Jutsu: spawns 2 AI pixel clones (replace older clones from this owner)
      state.fighters = state.fighters.filter((other) => other.cloneOwnerId !== f.id);
      for (let i = 0; i < 2; i++) {
        const cx = clamp(f.x + (i === 0 ? -52 : 52), 60, state.arena.width - 60);
        const clone = createFighter(`clone_${state.nextEntityId++}`, 'naruto', f.team, cx, f.y - 8, {
          name: 'Shadow Clone',
          isClone: true,
          cloneOwnerId: f.id,
          hpScale: 0.35,
        });
        clone.invulnTimer = 0.2;
        state.fighters.push(clone);
        emit(state, {
          type: 'particles',
          x: cx,
          y: f.y,
          count: 14,
          color: '#f8fafc',
          color2: '#cbd5e1',
          speed: 190,
          size: 8,
          life: 0.45,
          gravity: -50,
        });
      }
      emit(state, { type: 'sfx', sound: 'clone', intensity: 1 });
      break;
    }
  }
}

function fireUltimate(state: GameState, f: Fighter): void {
  if (f.empTimer > 0 || f.ultCharge < 100) return;
  const hero = getHero(f.heroId);
  f.ultCharge = 0;
  f.ultAngle = f.aimAngle;
  f.ultCastType = f.heroId;
  f.pose = 'ult';

  emit(state, { type: 'speedlines', color: hero.palette.aura, duration: 1.0 });
  emit(state, { type: 'flash', color: hero.palette.aura, alpha: 0.26, duration: 0.25 });
  emit(state, { type: 'sfx', sound: 'ult_activate', intensity: 1 });
  emit(state, { type: 'shake', trauma: 0.45 });

  switch (f.heroId) {
    case 'ironman': {
      // Unibeam Overdrive: sweeping plasma laser across the screen
      f.ultActiveTimer = 1.65;
      state.beams.push({
        id: state.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        kind: 'unibeam',
        x: f.x,
        y: f.y - 8,
        angle: f.aimAngle - 0.38,
        length: 1180,
        width: 44,
        damagePerSec: 72,
        life: 1.6,
        maxLife: 1.6,
        color: '#38bdf8',
        coreColor: '#ffffff',
        hitTick: 0,
      });
      emit(state, { type: 'sfx', sound: 'beam', intensity: 1 });
      break;
    }

    case 'superman': {
      // Solar Flare Dive: invulnerable supersonic slam + massive radial shockwave
      f.diveActiveTimer = 0.72;
      f.invulnTimer = 0.9;
      f.vx = Math.cos(f.aimAngle) * 1080;
      f.vy = Math.sin(f.aimAngle) * 1080;
      f.ultActiveTimer = 0.85;
      emit(state, { type: 'sfx', sound: 'explosion', intensity: 0.9 });
      break;
    }

    case 'drdoom': {
      // Latverian Wrath: emerald lightning strikes targeting all nearby enemies
      const targets = state.fighters.filter(
        (other) => other.alive && isHostile(f, other, state.mode) && dist(f.x, f.y, other.x, other.y) < 1200
      );
      for (const t of targets) {
        state.telegraphs.push({
          id: state.nextEntityId++,
          kind: 'doom_wrath',
          x: t.x,
          y: t.y,
          radius: 92,
          timer: 0.65,
          maxTimer: 0.65,
          ownerId: f.id,
          team: f.team,
          damage: 58,
          color: '#22c55e',
          triggered: false,
        });
      }
      f.ultActiveTimer = 0.8;
      break;
    }

    case 'thor': {
      // Bifrost Slam: massive sky-to-ground lightning pillar
      const tx = f.x + Math.cos(f.aimAngle) * 160;
      state.telegraphs.push({
        id: state.nextEntityId++,
        kind: 'bifrost',
        x: clamp(tx, 100, state.arena.width - 100),
        y: f.y,
        radius: 170,
        timer: 0.45,
        maxTimer: 0.45,
        ownerId: f.id,
        team: f.team,
        damage: 78,
        color: '#38bdf8',
        triggered: false,
      });
      f.ultActiveTimer = 0.9;
      break;
    }

    case 'batman': {
      // EMP Hellbat Strike: disables enemy flight & abilities + burst damage
      const radius = 380;
      emit(state, { type: 'ring', x: f.x, y: f.y, radius, color: '#facc15', duration: 0.55 });
      emit(state, { type: 'particles', x: f.x, y: f.y, count: 32, color: '#facc15', color2: '#38bdf8', speed: 460, life: 0.45 });
      for (const other of state.fighters) {
        if (!other.alive || !isHostile(f, other, state.mode)) continue;
        if (dist(f.x, f.y, other.x, other.y) <= radius) {
          other.empTimer = 4.2;
          other.stamina = Math.min(other.stamina, 10);
          applyDamage(state, other, 52, f.id, {
            method: 'EMP HELLBAT',
            color: '#facc15',
            isUlt: true,
            heavy: true,
          });
        }
      }
      f.invulnTimer = 0.5;
      f.ultActiveTimer = 0.7;
      emit(state, { type: 'sfx', sound: 'emp', intensity: 1 });
      break;
    }

    case 'spiderman': {
      // Maximum Spider: lock-on rapid aerial blitz combo
      f.maxSpiderTimer = 1.15;
      f.invulnTimer = 1.25;
      f.ultActiveTimer = 1.2;
      break;
    }

    case 'goku': {
      // Super Kamehameha: brief charge-up aura then massive piercing blue beam
      f.ultChargeUpTimer = 0.48;
      f.ultActiveTimer = 2.0;
      f.vx *= 0.2;
      f.vy = Math.min(f.vy, 0);
      emit(state, { type: 'sfx', sound: 'ki_charge', intensity: 1 });
      break;
    }

    case 'vegeta': {
      // Final Flash: wide golden beam shredding map & shaking camera
      f.ultChargeUpTimer = 0.38;
      f.ultActiveTimer = 1.85;
      f.vx *= 0.2;
      f.vy = Math.min(f.vy, 0);
      emit(state, { type: 'sfx', sound: 'ki_charge', intensity: 1 });
      break;
    }

    case 'naruto': {
      // Rasenshuriken: massive spinning wind shuriken exploding into vortex
      const ang = f.aimAngle;
      spawnProjectile(state, f, 'rasenshuriken', f.x + Math.cos(ang) * 32, f.y - 8, Math.cos(ang) * 540, Math.sin(ang) * 540, {
        radius: 34,
        damage: 56,
        life: 2.6,
        color: '#e0f2fe',
        glowColor: '#38bdf8',
        pierceTargets: true,
        splashRadius: 180,
      });
      f.ultActiveTimer = 0.7;
      emit(state, { type: 'sfx', sound: 'beam', intensity: 0.9 });
      break;
    }
  }
}

function createLightningArc(
  state: GameState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 5
): void {
  const segs = 7;
  const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const bx = x1 + (x2 - x1) * t + (Math.random() - 0.5) * 38;
    const by = y1 + (y2 - y1) * t + (Math.random() - 0.5) * 38;
    pts.push({ x: bx, y: by });
  }
  pts.push({ x: x2, y: y2 });
  state.lightning.push({
    id: state.nextEntityId++,
    points: pts,
    color,
    width,
    life: 0.24,
    maxLife: 0.24,
  });
}

function detonateSolarDive(state: GameState, f: Fighter): void {
  f.diveActiveTimer = 0;
  const radius = 210;
  emit(state, { type: 'ring', x: f.x, y: f.y, radius, color: '#facc15', duration: 0.45 });
  emit(state, { type: 'ring', x: f.x, y: f.y, radius: radius * 0.65, color: '#ef4444', duration: 0.35 });
  emit(state, { type: 'particles', x: f.x, y: f.y, count: 36, color: '#facc15', color2: '#ef4444', speed: 520, size: 7, life: 0.5 });
  emit(state, { type: 'shake', trauma: 0.8 });
  emit(state, { type: 'hitstop', duration: 0.08 });
  emit(state, { type: 'sfx', sound: 'explosion', intensity: 1 });

  for (const other of state.fighters) {
    if (!other.alive || !isHostile(f, other, state.mode)) continue;
    const d = dist(f.x, f.y, other.x, other.y);
    if (d <= radius) {
      const ang = Math.atan2(other.y - f.y, other.x - f.x);
      applyDamage(state, other, 74, f.id, {
        knockX: Math.cos(ang) * 480,
        knockY: -360,
        method: 'SOLAR FLARE DIVE',
        color: '#facc15',
        isUlt: true,
        heavy: true,
      });
    }
  }
}

function stepFighter(state: GameState, f: Fighter, input: PlayerInput, dt: number): void {
  const hero = getHero(f.heroId);

  // Decay visual timers even if dead
  if (f.koTimer > 0) f.koTimer = Math.max(0, f.koTimer - dt);
  if (!f.alive) {
    if (f.respawnTimer > 0) {
      f.respawnTimer -= dt;
      if (f.respawnTimer <= 0) {
        respawnFighter(state, f);
      }
    }
    return;
  }

  // Clone lifetime decay
  if (f.isClone && f.cloneLife !== undefined) {
    f.cloneLife -= dt;
    if (f.cloneLife <= 0) {
      f.alive = false;
      emit(state, { type: 'particles', x: f.x, y: f.y, count: 12, color: '#e2e8f0', speed: 150, life: 0.35 });
      return;
    }
  }

  // Trailing damage ghost bar smooth decay
  f.displayHp += (f.hp - f.displayHp) * Math.min(1, dt * 6);
  f.hitFlash = Math.max(0, f.hitFlash - dt);
  f.hurtTimer = Math.max(0, f.hurtTimer - dt);
  f.shootFlash = Math.max(0, f.shootFlash - dt);
  f.invulnTimer = Math.max(0, f.invulnTimer - dt);
  f.slowTimer = Math.max(0, f.slowTimer - dt);
  f.empTimer = Math.max(0, f.empTimer - dt);
  f.stealthTimer = Math.max(0, f.stealthTimer - dt);
  f.primaryCd = Math.max(0, f.primaryCd - dt);
  f.signatureCd = Math.max(0, f.signatureCd - dt);
  f.dashCd = Math.max(0, f.dashCd - dt);
  f.riftCooldown = Math.max(0, f.riftCooldown - dt);
  f.ultActiveTimer = Math.max(0, f.ultActiveTimer - dt);
  f.beamActiveTimer = Math.max(0, f.beamActiveTimer - dt);
  if (f.shieldTimer > 0) {
    f.shieldTimer -= dt;
    if (f.shieldTimer <= 0) {
      f.reflectActive = false;
      f.shieldHp = Math.min(f.shieldHp, 0);
    }
  }

  // Passive slow ult trickle for active gameplay flow
  if (!f.isClone) {
    f.ultCharge = Math.min(100, f.ultCharge + dt * 2.2);
  }

  // Aim update
  f.aimAngle = Math.atan2(input.aimY - (f.y - 6), input.aimX - f.x);
  if (Math.abs(input.aimX - f.x) > 8) {
    f.facing = input.aimX >= f.x ? 1 : -1;
  } else if (Math.abs(input.moveX) > 0.1) {
    f.facing = input.moveX >= 0 ? 1 : -1;
  }

  // Charge-up beam ultimates (Goku Kamehameha / Vegeta Final Flash)
  if (f.ultChargeUpTimer > 0) {
    f.ultChargeUpTimer -= dt;
    emit(state, {
      type: 'particles',
      x: f.x + Math.cos(f.ultAngle) * 28,
      y: f.y - 8 + Math.sin(f.ultAngle) * 28,
      count: 2,
      color: hero.palette.aura,
      speed: 80,
      life: 0.18,
    });
    if (f.ultChargeUpTimer <= 0) {
      if (f.ultCastType === 'goku') {
        state.beams.push({
          id: state.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          kind: 'kamehameha',
          x: f.x,
          y: f.y - 8,
          angle: f.ultAngle,
          length: 1280,
          width: 62,
          damagePerSec: 88,
          life: 1.4,
          maxLife: 1.4,
          color: '#38bdf8',
          coreColor: '#ffffff',
          hitTick: 0,
        });
        emit(state, { type: 'shake', trauma: 0.65 });
        emit(state, { type: 'sfx', sound: 'beam', intensity: 1 });
      } else if (f.ultCastType === 'vegeta') {
        state.beams.push({
          id: state.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          kind: 'final_flash',
          x: f.x,
          y: f.y - 8,
          angle: f.ultAngle,
          length: 1320,
          width: 78,
          damagePerSec: 94,
          life: 1.4,
          maxLife: 1.4,
          color: '#facc15',
          coreColor: '#ffffff',
          hitTick: 0,
        });
        emit(state, { type: 'shake', trauma: 0.85 });
        emit(state, { type: 'sfx', sound: 'beam', intensity: 1 });
      }
    }
  }

  // Maximum Spider rapid blitz
  if (f.maxSpiderTimer > 0) {
    f.maxSpiderTimer -= dt;
    if (Math.floor((f.maxSpiderTimer + dt) * 7) !== Math.floor(f.maxSpiderTimer * 7)) {
      const target = findNearestEnemy(state, f, 760);
      if (target) {
        const prevX = f.x;
        const prevY = f.y;
        f.x = clamp(target.x + (Math.random() - 0.5) * 48, 60, state.arena.width - 60);
        f.y = clamp(target.y + (Math.random() - 0.5) * 32, 60, state.arena.height - 140);
        emit(state, { type: 'web_line', x1: prevX, y1: prevY, x2: f.x, y2: f.y, life: 0.25 });
        applyDamage(state, target, 18, f.id, {
          method: 'MAXIMUM SPIDER',
          color: '#ef4444',
          isUlt: true,
          heavy: true,
        });
        emit(state, { type: 'sfx', sound: 'punch', intensity: 0.9 });
      }
    }
  }

  // Solar Flare Dive slam check
  if (f.diveActiveTimer > 0) {
    f.diveActiveTimer -= dt;
    emit(state, { type: 'particles', x: f.x, y: f.y, count: 3, color: '#facc15', color2: '#ef4444', speed: 120, life: 0.2 });
    const hitEnemy = state.fighters.some(
      (other) => other.alive && isHostile(f, other, state.mode) && dist(f.x, f.y, other.x, other.y) < 52
    );
    if (hitEnemy || f.diveActiveTimer <= 0 || f.grounded) {
      detonateSolarDive(state, f);
    }
  }

  // Movement physics
  const slowMult = f.slowTimer > 0 ? 0.58 : 1;
  const maxSpeed = hero.stats.moveSpeed * slowMult * (f.isBoss ? 0.92 : 1);

  // Dash initiation
  if (input.dashPressed && f.dashCd <= 0 && f.empTimer <= 0) {
    const dx = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 ? input.moveX : Math.cos(f.aimAngle);
    const dy = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 ? input.moveY : Math.sin(f.aimAngle);
    const dLen = Math.max(1, Math.hypot(dx, dy));
    f.dashVx = (dx / dLen) * DASH_SPEED;
    f.dashVy = (dy / dLen) * DASH_SPEED;
    f.dashTimer = DASH_DURATION;
    f.dashCd = DASH_COOLDOWN;
    f.invulnTimer = Math.max(f.invulnTimer, 0.16);
    emit(state, { type: 'sfx', sound: 'dash', intensity: 0.8 });
    emit(state, { type: 'particles', x: f.x, y: f.y, count: 8, color: hero.palette.aura, speed: 180, life: 0.25 });
  }

  if (f.dashTimer > 0) {
    f.dashTimer -= dt;
    f.vx = f.dashVx;
    f.vy = f.dashVy;
  } else if (f.diveActiveTimer <= 0) {
    // Horizontal acceleration
    const targetVx = input.moveX * maxSpeed;
    const accel = f.grounded ? 16 : 9;
    f.vx += (targetVx - f.vx) * Math.min(1, accel * dt);

    // Coyote time & jump buffering
    if (f.grounded) {
      f.coyoteTimer = 0.11;
      f.jumpsRemaining = 2;
    } else {
      f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
    }
    if (input.jumpPressed) {
      f.jumpBuffer = 0.12;
    } else {
      f.jumpBuffer = Math.max(0, f.jumpBuffer - dt);
    }

    if (f.jumpBuffer > 0 && (f.coyoteTimer > 0 || f.jumpsRemaining > 0)) {
      const jumpPower = hero.mobility === 'chakra_jump' ? -670 : -610;
      f.vy = jumpPower;
      f.grounded = false;
      f.coyoteTimer = 0;
      f.jumpBuffer = 0;
      f.jumpsRemaining = Math.max(0, f.jumpsRemaining - 1);
      f.scaleX = 0.82;
      f.scaleY = 1.2;
      emit(state, { type: 'sfx', sound: 'jump', intensity: 0.7 });
      emit(state, { type: 'particles', x: f.x, y: f.y + f.h * 0.45, count: 5, color: '#e2e8f0', speed: 110, life: 0.22 });
    }

    // Flight / Boost Jetpack (W/Up or Space held in mid-air)
    const wantsFly = (input.flyHeld || input.moveY < -0.25) && f.empTimer <= 0 && f.stamina > 0;
    f.isFlying = false;
    if (wantsFly && (!f.grounded || input.moveY < -0.4)) {
      const thrustScale = hero.mobility === 'free_flight' ? 1.0 : hero.mobility === 'chakra_jump' ? 0.88 : 0.72;
      f.vy -= hero.stats.flightForce * thrustScale * dt;
      f.vy = Math.max(f.vy, -560);
      f.stamina = Math.max(0, f.stamina - hero.stats.staminaDrain * dt);
      f.staminaDelay = 0.35;
      f.isFlying = true;
      if (Math.random() < 0.45) {
        emit(state, {
          type: 'particles',
          x: f.x - f.facing * 6,
          y: f.y + f.h * 0.35,
          count: 1,
          color: hero.palette.aura,
          color2: '#ffffff',
          speed: 90,
          size: 5,
          life: 0.18,
          gravity: 160,
        });
      }
    } else {
      f.staminaDelay = Math.max(0, f.staminaDelay - dt);
      if (f.staminaDelay <= 0) {
        const regenBoost = f.grounded ? 1.45 : 0.85;
        f.stamina = Math.min(f.maxStamina, f.stamina + hero.stats.staminaRegen * regenBoost * dt);
      }
    }

    // Gravity
    f.vy = Math.min(MAX_FALL_SPEED, f.vy + GRAVITY * dt);
  }

  // Wind currents (Hidden Leaf Rooftops)
  for (const wc of state.arena.windCurrents) {
    if (f.x >= wc.x && f.x <= wc.x + wc.w && f.y >= wc.y && f.y <= wc.y + wc.h) {
      f.vx += wc.fx * dt;
      f.vy += wc.fy * dt;
      f.vy = Math.max(f.vy, -680);
    }
  }

  // Integrate X & resolve walls
  f.x += f.vx * dt;
  f.x = clamp(f.x, 36, state.arena.width - 36);

  // Integrate Y & resolve platforms
  const prevBottom = f.y + f.h * 0.5;
  const wasGrounded = f.grounded;
  f.y += f.vy * dt;
  f.grounded = false;

  for (const pl of state.arena.platforms) {
    if (pl.destroyed) continue;
    const halfW = f.w * 0.44;
    if (f.x + halfW <= pl.x || f.x - halfW >= pl.x + pl.w) continue;
    const py = getPlatformSurfaceY(pl, f.x, state.time);
    const slope = Math.abs(getPlatformSlopeAt(pl, f.x));
    const snapTol = 20 + Math.min(20, slope * 28);

    // Land smoothly on flat, sloped, or peaked gable surfaces
    if (f.vy >= 0 && prevBottom <= py + snapTol && f.y + f.h * 0.5 >= py - (wasGrounded ? 8 : 0)) {
      f.y = py - f.h * 0.5;
      if (!wasGrounded && f.vy > 240) {
        f.scaleX = 1.24;
        f.scaleY = 0.78;
        emit(state, {
          type: 'particles',
          x: f.x,
          y: py,
          count: f.vy > 480 ? 10 : 6,
          color: '#e2e8f0',
          color2: '#94a3b8',
          speed: 145,
          size: 5,
          life: 0.24,
        });
      }
      f.vy = 0;
      f.grounded = true;
      if (f.diveActiveTimer > 0) {
        detonateSolarDive(state, f);
      }
    }
  }

  // Top arena ceiling clamp
  if (f.y < 42) {
    f.y = 42;
    if (f.vy < 0) f.vy = 0;
  }

  // Out-of-bounds bottom pit fall
  if (f.y > state.arena.height + 90) {
    applyDamage(state, f, 999, f.lastHitBy ?? '', { pierceShield: true, method: 'FALL' });
    return;
  }

  // Jump pads
  for (const jp of state.arena.jumpPads) {
    if (jp.cooldown > 0) continue;
    if (
      f.x + f.w * 0.35 >= jp.x &&
      f.x - f.w * 0.35 <= jp.x + jp.w &&
      Math.abs(f.y + f.h * 0.5 - jp.y) < 22
    ) {
      f.vy = jp.vy;
      f.vx += jp.vx;
      f.grounded = false;
      jp.cooldown = 0.22;
      f.scaleX = 0.78;
      f.scaleY = 1.28;
      emit(state, { type: 'sfx', sound: 'jump_pad', intensity: 1 });
      emit(state, { type: 'ring', x: jp.x + jp.w / 2, y: jp.y, radius: 55, color: '#38bdf8', duration: 0.25 });
    }
  }

  // Energy rifts (Hyperbolic Wasteland teleport portals)
  if (f.riftCooldown <= 0) {
    for (const rift of state.arena.energyRifts) {
      if (dist(f.x, f.y, rift.x, rift.y) < 42) {
        const dest = state.arena.energyRifts.find((r) => r.id === rift.targetId);
        if (dest) {
          emit(state, { type: 'ring', x: f.x, y: f.y, radius: 58, color: rift.color, duration: 0.3 });
          f.x = dest.x;
          f.y = dest.y;
          f.riftCooldown = 1.6;
          emit(state, { type: 'ring', x: dest.x, y: dest.y, radius: 64, color: dest.color, duration: 0.3 });
          emit(state, { type: 'sfx', sound: 'teleport', intensity: 0.9 });
          break;
        }
      }
    }
  }

  // Combat inputs
  if (input.ultPressed) {
    fireUltimate(state, f);
  } else if (input.signaturePressed || input.signatureHeld) {
    fireSignature(state, f);
  }
  if ((input.primaryHeld || input.primaryPressed) && f.primaryCd <= 0 && f.ultChargeUpTimer <= 0) {
    firePrimary(state, f);
  }

  // Smooth squash/stretch return
  f.scaleX += (1 - f.scaleX) * Math.min(1, dt * 14);
  f.scaleY += (1 - f.scaleY) * Math.min(1, dt * 14);

  // Sync walk cycle to distance moved
  if (f.grounded && Math.abs(f.vx) > 25) {
    f.walkPhase += Math.abs(f.vx) * dt * 0.045;
  }

  // Determine animation pose
  if (f.ultActiveTimer > 0 || f.ultChargeUpTimer > 0) f.pose = 'ult';
  else if (f.hurtTimer > 0) f.pose = 'hurt';
  else if (f.dashTimer > 0) f.pose = 'dash';
  else if (f.shootFlash > 0) f.pose = 'shoot';
  else if (f.isFlying) f.pose = 'fly';
  else if (!f.grounded) f.pose = 'jump';
  else if (Math.abs(f.vx) > 30) f.pose = 'run';
  else f.pose = 'idle';
}

function stepProjectiles(state: GameState, dt: number): void {
  const keep: typeof state.projectiles = [];

  for (const p of state.projectiles) {
    p.life -= dt;
    p.rotation += dt * 14;

    // Vortex behavior for exploded Rasenshuriken
    if (p.vortexTimer !== undefined) {
      p.vortexTimer -= dt;
      for (const f of state.fighters) {
        if (!f.alive || !isHostileTeam(p.ownerId, p.team, f, state.mode)) continue;
        const d = dist(p.x, p.y, f.x, f.y);
        if (d < 170) {
          const ang = Math.atan2(p.y - f.y, p.x - f.x);
          f.vx += Math.cos(ang) * 480 * dt;
          f.vy += Math.sin(ang) * 320 * dt;
          if (Math.floor((p.vortexTimer + dt) * 4) !== Math.floor(p.vortexTimer * 4)) {
            applyDamage(state, f, 10, p.ownerId, { method: 'RASENSHURIKEN', color: '#38bdf8', isUlt: true });
          }
        }
      }
      if (p.vortexTimer > 0) keep.push(p);
      continue;
    }

    // Homing missiles
    if (p.homing) {
      const owner = state.fighters.find((f) => f.id === p.ownerId);
      if (owner) {
        const tgt = findNearestEnemy(state, owner, 900);
        if (tgt) {
          const desired = Math.atan2(tgt.y - p.y, tgt.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const next = cur + clamp(diff, -5.2 * dt, 5.2 * dt);
          const spd = Math.hypot(p.vx, p.vy) + 120 * dt;
          p.vx = Math.cos(next) * Math.min(720, spd);
          p.vy = Math.sin(next) * Math.min(720, spd);
        }
      }
    }

    // Boomerang Mjolnir return
    if (p.returning && p.life < p.maxLife * 0.55) {
      const owner = state.fighters.find((f) => f.id === p.ownerId);
      if (owner && owner.alive) {
        const ang = Math.atan2(owner.y - p.y, owner.x - p.x);
        p.vx = Math.cos(ang) * 920;
        p.vy = Math.sin(ang) * 920;
        if (dist(p.x, p.y, owner.x, owner.y) < 36) {
          continue;
        }
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    let hitSomething = false;

    // Check destructible props
    for (const prop of state.arena.props) {
      if (prop.destroyed) continue;
      if (
        p.x + p.radius >= prop.x &&
        p.x - p.radius <= prop.x + prop.w &&
        p.y + p.radius >= prop.y &&
        p.y - p.radius <= prop.y + prop.h
      ) {
        prop.hp -= p.damage;
        prop.hitFlash = 0.08;
        hitSomething = true;
        emit(state, {
          type: 'particles',
          x: p.x,
          y: p.y,
          count: 8,
          color: prop.kind === 'boulder' ? '#a8a29e' : prop.kind === 'reactor_core' ? '#38bdf8' : '#fbbf24',
          speed: 220,
          life: 0.35,
        });
        if (prop.hp <= 0) {
          prop.destroyed = true;
          prop.respawnTimer = 18;
          emit(state, { type: 'sfx', sound: 'shatter', intensity: 1 });
          emit(state, { type: 'shake', trauma: 0.35 });
          // Shattered props can drop an energy orb
          if (state.pickups.length < 4) {
            state.pickups.push({
              id: state.nextEntityId++,
              kind: 'energy_orb',
              x: prop.x + prop.w / 2,
              y: prop.y + prop.h / 2,
              bobPhase: 0,
              life: 16,
            });
          }
        }
        break;
      }
    }

    // Check destructible glass skybridges
    if (!hitSomething) {
      for (const pl of state.arena.platforms) {
        if (pl.destroyed) continue;
        if (p.x + p.radius < pl.x || p.x - p.radius > pl.x + pl.w) continue;
        const py = getPlatformSurfaceY(pl, p.x, state.time);
        const pb = getPlatformBottomY(pl, p.x, state.time);
        if (p.y + p.radius >= py && p.y - p.radius <= pb) {
          if (pl.destructible && pl.hp !== undefined) {
            pl.hp -= p.damage * 0.7;
            if (pl.hp <= 0) {
              pl.destroyed = true;
              pl.respawnTimer = 16;
              emit(state, {
                type: 'particles',
                x: pl.x + pl.w / 2,
                y: py,
                count: 24,
                color: '#7dd3fc',
                color2: '#e0f2fe',
                speed: 320,
                life: 0.55,
                gravity: 480,
              });
              emit(state, { type: 'sfx', sound: 'shatter', intensity: 1 });
            }
          }
          if (!p.returning && p.kind !== 'punch_wave' && p.kind !== 'rasenshuriken') {
            hitSomething = true;
          }
          break;
        }
      }
    }

    // Check fighters
    if (!hitSomething) {
      for (const target of state.fighters) {
        if (!target.alive || !isHostileTeam(p.ownerId, p.team, target, state.mode)) continue;
        if (p.hitIds.includes(target.id)) continue;

        const d = dist(p.x, p.y, target.x, target.y);
        if (d < p.radius + 22) {
          // Dr. Doom Forcefield reflection!
          if (target.reflectActive && !p.pierceShield && p.kind !== 'rasenshuriken') {
            p.ownerId = target.id;
            p.team = target.team;
            p.vx = -p.vx * 1.15;
            p.vy = -p.vy * 1.15;
            p.color = '#4ade80';
            p.glowColor = '#22c55e';
            p.hitIds = [];
            emit(state, { type: 'sfx', sound: 'reflect', intensity: 1 });
            emit(state, { type: 'ring', x: target.x, y: target.y, radius: 52, color: '#4ade80', duration: 0.2 });
            continue;
          }

          p.hitIds.push(target.id);
          if (p.slowAmount) {
            target.slowTimer = Math.max(target.slowTimer, p.slowAmount);
          }

          if (p.kind === 'rasenshuriken' && !p.exploded) {
            p.exploded = true;
            p.vortexTimer = 1.8;
            p.vx = 0;
            p.vy = 0;
            emit(state, { type: 'ring', x: p.x, y: p.y, radius: 180, color: '#38bdf8', duration: 0.5 });
            emit(state, { type: 'shake', trauma: 0.7 });
            emit(state, { type: 'sfx', sound: 'explosion', intensity: 1 });
            applyDamage(state, target, p.damage, p.ownerId, {
              method: 'RASENSHURIKEN',
              color: '#38bdf8',
              isUlt: true,
              heavy: true,
            });
          } else {
            applyDamage(state, target, p.damage, p.ownerId, {
              pierceShield: p.pierceShield,
              knockX: Math.sign(p.vx) * 140,
              knockY: -90,
              method: p.kind.toUpperCase().replace('_', ' '),
              color: p.glowColor,
              heavy: p.damage >= 25,
            });
            if (!p.pierceTargets && !p.returning) {
              hitSomething = true;
              break;
            }
          }
        }
      }
    }

    // Splash detonation
    if ((hitSomething || p.life <= 0) && p.splashRadius) {
      emit(state, { type: 'ring', x: p.x, y: p.y, radius: p.splashRadius, color: p.glowColor, duration: 0.3 });
      emit(state, { type: 'particles', x: p.x, y: p.y, count: 16, color: p.color, color2: p.glowColor, speed: 340, life: 0.4 });
      emit(state, { type: 'sfx', sound: 'explosion', intensity: 0.85 });
      for (const other of state.fighters) {
        if (!other.alive || !isHostileTeam(p.ownerId, p.team, other, state.mode)) continue;
        if (p.hitIds.includes(other.id)) continue;
        if (dist(p.x, p.y, other.x, other.y) <= p.splashRadius) {
          applyDamage(state, other, Math.round(p.damage * 0.7), p.ownerId, {
            method: p.kind.toUpperCase(),
            color: p.glowColor,
            heavy: p.splashRadius > 90,
          });
        }
      }
    }

    if (
      p.life > 0 &&
      !hitSomething &&
      p.x > -100 &&
      p.x < state.arena.width + 100 &&
      p.y > -160 &&
      p.y < state.arena.height + 160
    ) {
      keep.push(p);
    }
  }

  state.projectiles = keep;
}

function stepBeams(state: GameState, dt: number): void {
  const keep: Beam[] = [];
  for (const b of state.beams) {
    b.life -= dt;
    b.hitTick -= dt;
    const owner = state.fighters.find((f) => f.id === b.ownerId);
    if (!owner || !owner.alive) continue;

    b.x = owner.x;
    b.y = b.kind === 'heat_vision' ? owner.y - 16 : owner.y - 8;

    if (b.kind === 'unibeam') {
      // Sweeps gracefully across the screen!
      b.angle += 0.5 * dt;
    } else if (b.kind === 'heat_vision') {
      b.angle = owner.aimAngle;
    }

    if (b.hitTick <= 0) {
      b.hitTick = 0.08;
      const ex = b.x + Math.cos(b.angle) * b.length;
      const ey = b.y + Math.sin(b.angle) * b.length;
      const dx = ex - b.x;
      const dy = ey - b.y;
      const lenSq = dx * dx + dy * dy;

      for (const target of state.fighters) {
        if (!target.alive || !isHostileTeam(b.ownerId, b.team, target, state.mode)) continue;
        const t = clamp(((target.x - b.x) * dx + (target.y - b.y) * dy) / lenSq, 0, 1);
        const cx = b.x + t * dx;
        const cy = b.y + t * dy;
        if (dist(target.x, target.y, cx, cy) <= b.width * 0.6 + 22) {
          applyDamage(state, target, Math.max(4, Math.round(b.damagePerSec * 0.08)), b.ownerId, {
            method: b.kind.toUpperCase().replace('_', ' '),
            color: b.color,
            isUlt: b.kind !== 'heat_vision',
            heavy: b.kind !== 'heat_vision',
          });
        }
      }
    }

    if (b.life > 0) keep.push(b);
  }
  state.beams = keep;
}

function stepTelegraphs(state: GameState, dt: number): void {
  const keep: typeof state.telegraphs = [];
  for (const tg of state.telegraphs) {
    tg.timer -= dt;
    if (tg.timer <= 0 && !tg.triggered) {
      tg.triggered = true;
      createLightningArc(state, tg.x, 0, tg.x, tg.y + 40, tg.color, tg.kind === 'bifrost' ? 18 : 10);
      emit(state, { type: 'ring', x: tg.x, y: tg.y, radius: tg.radius, color: tg.color, duration: 0.4 });
      emit(state, { type: 'particles', x: tg.x, y: tg.y, count: 28, color: tg.color, color2: '#ffffff', speed: 460, life: 0.5 });
      emit(state, { type: 'shake', trauma: tg.kind === 'bifrost' ? 0.78 : 0.45 });
      emit(state, { type: 'sfx', sound: 'lightning', intensity: 1 });

      for (const f of state.fighters) {
        if (!f.alive || !isHostileTeam(tg.ownerId, tg.team, f, state.mode)) continue;
        if (dist(tg.x, tg.y, f.x, f.y) <= tg.radius) {
          applyDamage(state, f, tg.damage, tg.ownerId, {
            knockY: -360,
            method: tg.kind.toUpperCase().replace('_', ' '),
            color: tg.color,
            isUlt: true,
            heavy: true,
          });
        }
      }
      continue;
    }
    keep.push(tg);
  }
  state.telegraphs = keep;
}

function stepPickups(state: GameState, dt: number): void {
  state.pickupSpawnTimer -= dt;
  if (state.pickupSpawnTimer <= 0) {
    state.pickupSpawnTimer = 7.5;
    spawnPickup(state);
  }

  const keep: typeof state.pickups = [];
  for (const pk of state.pickups) {
    pk.life -= dt;
    pk.bobPhase += dt * 3.5;
    let collected = false;
    for (const f of state.fighters) {
      if (!f.alive || f.isClone) continue;
      if (dist(f.x, f.y, pk.x, pk.y) < 38) {
        collected = true;
        if (pk.kind === 'medkit') {
          f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.42));
          emit(state, { type: 'damage_text', x: f.x, y: f.y - 34, text: '+HP', color: '#4ade80' });
        } else if (pk.kind === 'energy_orb') {
          f.ultCharge = Math.min(100, f.ultCharge + 35);
          f.stamina = f.maxStamina;
          emit(state, { type: 'damage_text', x: f.x, y: f.y - 34, text: '+35% ULT', color: '#facc15' });
        } else {
          f.shieldHp = Math.max(f.shieldHp, 50);
          f.shieldTimer = Math.max(f.shieldTimer, 8);
          emit(state, { type: 'damage_text', x: f.x, y: f.y - 34, text: '+SHIELD', color: '#38bdf8' });
        }
        emit(state, { type: 'sfx', sound: 'pickup', intensity: 0.9 });
        emit(state, { type: 'ring', x: pk.x, y: pk.y, radius: 42, color: pk.kind === 'medkit' ? '#4ade80' : pk.kind === 'energy_orb' ? '#facc15' : '#38bdf8', duration: 0.25 });
        break;
      }
    }
    if (!collected && pk.life > 0) keep.push(pk);
  }
  state.pickups = keep;
}

function stepEnergyCore(state: GameState, dt: number): void {
  const c = state.core;
  if (!c.active) return;

  c.capturePulse += dt * 4;
  c.moveTimer -= dt;
  if (c.moveTimer <= 0) {
    c.moveTimer = 22;
    c.waypointIdx = (c.waypointIdx + 1) % state.arena.coreWaypoints.length;
  }
  const wp = state.arena.coreWaypoints[c.waypointIdx];
  if (wp) {
    c.x += (wp.x - c.x) * Math.min(1, dt * 1.4);
    c.y += (wp.y - c.y) * Math.min(1, dt * 1.4);
  }

  const inside = state.fighters.filter(
    (f) => f.alive && !f.isClone && dist(f.x, f.y, c.x, c.y) <= c.radius
  );

  if (inside.length === 1) {
    const holder = inside[0];
    c.contested = false;
    c.ownerFighterId = holder.id;
    c.ownerTeam = holder.team;
    holder.coreScore = Math.min(state.targetScore, holder.coreScore + dt * 5.2);
    if (holder.team === 1 || holder.team === 2) {
      state.teamScores[holder.team] = Math.min(state.targetScore, state.teamScores[holder.team] + dt * 5.2);
    }
  } else if (inside.length > 1) {
    const teams = new Set(inside.map((f) => f.team));
    if (teams.size === 1 && inside[0].team > 0) {
      const team = inside[0].team;
      c.contested = false;
      c.ownerFighterId = inside[0].id;
      c.ownerTeam = team;
      state.teamScores[team] = Math.min(state.targetScore, state.teamScores[team] + dt * 5.2);
      for (const f of inside) {
        f.coreScore = Math.min(state.targetScore, f.coreScore + dt * 5.2);
      }
    } else {
      c.contested = true;
      c.ownerFighterId = undefined;
      c.ownerTeam = 0;
    }
  } else {
    c.contested = false;
    c.ownerFighterId = undefined;
    c.ownerTeam = 0;
  }
}

function stepBossRaid(state: GameState, dt: number): void {
  const br = state.boss;
  if (!br.active) return;

  br.waveBannerTimer = Math.max(0, br.waveBannerTimer - dt);

  // Check wave advance
  const enemiesAlive = state.fighters.filter((f) => f.alive && f.team === 2).length;
  if (enemiesAlive === 0 && !br.bossSpawned && br.wave < br.maxWaves) {
    spawnBossWave(state, br.wave + 1);
  }

  // Dr. Doom Boss multi-phase emerald meteor telegraph attacks!
  if (br.bossSpawned && br.bossId) {
    const boss = state.fighters.find((f) => f.id === br.bossId && f.alive);
    if (boss) {
      const pct = boss.hp / boss.maxHp;
      br.bossPhase = pct > 0.66 ? 1 : pct > 0.33 ? 2 : 3;
      if (Math.random() < dt * (br.bossPhase === 3 ? 0.8 : br.bossPhase === 2 ? 0.5 : 0.25)) {
        const target = state.fighters.find((f) => f.alive && f.team === 1 && !f.isClone);
        if (target) {
          state.telegraphs.push({
            id: state.nextEntityId++,
            kind: 'boss_meteor',
            x: target.x + (Math.random() - 0.5) * 40,
            y: target.y,
            radius: 82,
            timer: 0.72,
            maxTimer: 0.72,
            ownerId: boss.id,
            team: 2,
            damage: 24,
            color: '#22c55e',
            triggered: false,
          });
        }
      }
    }
  }
}

function checkMatchVictory(state: GameState): void {
  if (state.phase !== 'playing' || state.demoMode) return;
  const p1 = state.fighters.find((f) => f.id === state.playerId);

  const isTeamMatch = state.mode === 'tdm' || (state.teamSize !== 'solo' && state.mode !== 'boss');
  const sizeLabel = state.teamSize === 'duo' ? 'DUO' : state.teamSize === 'squad' ? 'SQUAD' : 'TEAM';

  if (state.mode === 'ffa' && !isTeamMatch) {
    const leader = [...state.fighters]
      .filter((f) => !f.isClone)
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0];
    if (leader && (leader.kills >= state.targetScore || state.timeRemaining <= 0)) {
      const playerWon = leader.isPlayer;
      state.phase = playerWon ? 'victory' : 'defeat';
      state.winnerLabel = `${leader.name} WINS`;
      emit(state, { type: 'sfx', sound: playerWon ? 'victory' : 'defeat', intensity: 1 });
    }
  } else if (isTeamMatch) {
    if (
      state.teamScores[1] >= state.targetScore ||
      state.teamScores[2] >= state.targetScore ||
      state.timeRemaining <= 0
    ) {
      const blueWins = state.teamScores[1] >= state.teamScores[2];
      state.phase = blueWins ? 'victory' : 'defeat';
      state.winnerLabel = blueWins
        ? `BLUE ${sizeLabel} WINS`
        : `RED ${sizeLabel} WINS`;
      emit(state, { type: 'sfx', sound: blueWins ? 'victory' : 'defeat', intensity: 1 });
    }
  } else if (state.mode === 'core') {
    const leader = [...state.fighters]
      .filter((f) => !f.isClone)
      .sort((a, b) => b.coreScore - a.coreScore)[0];
    if (leader && (leader.coreScore >= state.targetScore || state.timeRemaining <= 0)) {
      const playerWon = Boolean(leader.isPlayer || (p1 && p1.coreScore >= state.targetScore));
      state.phase = playerWon ? 'victory' : 'defeat';
      state.winnerLabel = `${leader.name} HOLDS CORE`;
      emit(state, { type: 'sfx', sound: playerWon ? 'victory' : 'defeat', intensity: 1 });
    }
  }
}

export function stepSimulation(
  state: GameState,
  inputs: Record<string, PlayerInput>,
  dt: number
): void {
  state.pendingEvents = [];

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.time += dt;
  if (state.phase === 'playing') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  } else {
    state.finishDelay = Math.max(0, state.finishDelay - dt);
  }

  // Decay kill feed
  state.killFeed = state.killFeed.filter((k) => {
    k.ttl -= dt;
    return k.ttl > 0;
  });

  // Update hanging lanterns physics sway
  for (const lan of state.arena.lanterns) {
    const wind = Math.sin(state.time * 2.2 + lan.x * 0.01) * 0.4;
    lan.angVel += (-Math.sin(lan.angle) * 6.5 + wind - lan.angVel * 1.4) * dt;
    lan.angle += lan.angVel * dt;
  }

  // Jump pad cooldowns
  for (const jp of state.arena.jumpPads) {
    jp.cooldown = Math.max(0, jp.cooldown - dt);
  }

  // Respawn destroyed glass skybridges & props
  for (const pl of state.arena.platforms) {
    if (pl.destroyed && pl.respawnTimer !== undefined) {
      pl.respawnTimer -= dt;
      if (pl.respawnTimer <= 0) {
        pl.destroyed = false;
        pl.hp = pl.maxHp;
      }
    }
  }
  for (const pr of state.arena.props) {
    pr.hitFlash = Math.max(0, pr.hitFlash - dt);
    if (pr.destroyed) {
      pr.respawnTimer -= dt;
      if (pr.respawnTimer <= 0) {
        pr.destroyed = false;
        pr.hp = pr.maxHp;
      }
    }
  }

  // Step lightning arc fade
  state.lightning = state.lightning.filter((l) => {
    l.life -= dt;
    return l.life > 0;
  });

  // Step all fighters
  const fallbackInput: PlayerInput = {
    moveX: 0,
    moveY: 0,
    jumpHeld: false,
    jumpPressed: false,
    flyHeld: false,
    aimX: 1100,
    aimY: 500,
    primaryHeld: false,
    primaryPressed: false,
    signatureHeld: false,
    signaturePressed: false,
    ultPressed: false,
    dashPressed: false,
  };

  for (const f of [...state.fighters]) {
    stepFighter(state, f, inputs[f.id] ?? fallbackInput, dt);
  }

  // Clean expired dead clones
  state.fighters = state.fighters.filter((f) => !(f.isClone && !f.alive));

  stepProjectiles(state, dt);
  stepBeams(state, dt);
  stepTelegraphs(state, dt);
  stepPickups(state, dt);
  stepEnergyCore(state, dt);
  stepBossRaid(state, dt);
  checkMatchVictory(state);
}

function toHudFighter(f: Fighter | undefined): HudFighterSnap | null {
  if (!f) return null;
  return {
    id: f.id,
    name: f.name,
    heroId: f.heroId,
    team: f.team,
    hp: Math.ceil(f.hp),
    displayHp: f.displayHp,
    maxHp: f.maxHp,
    shieldHp: Math.ceil(f.shieldHp),
    stamina: f.stamina,
    maxStamina: f.maxStamina,
    ultCharge: Math.floor(f.ultCharge),
    signatureCd: f.signatureCd,
    signatureMaxCd: f.signatureMaxCd,
    dashCd: f.dashCd,
    alive: f.alive,
    respawnTimer: f.respawnTimer,
    kills: f.kills,
    deaths: f.deaths,
    coreScore: Math.floor(f.coreScore),
    empTimer: f.empTimer,
    slowTimer: f.slowTimer,
    stealthTimer: f.stealthTimer,
    shieldTimer: f.shieldTimer,
    pose: f.pose,
  };
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  const p1 = state.fighters.find((f) => f.id === state.playerId);
  const p2 = state.player2Id ? state.fighters.find((f) => f.id === state.player2Id) : undefined;
  const boss = state.boss.bossId ? state.fighters.find((f) => f.id === state.boss.bossId) : undefined;

  const combatants = state.fighters.filter((f) => !f.isClone);
  const leaderKills = Math.max(0, ...combatants.map((f) => f.kills));
  const leaderCoreScore = Math.floor(Math.max(0, ...combatants.map((f) => f.coreScore)));
  const ownerFighter = state.core.ownerFighterId
    ? state.fighters.find((f) => f.id === state.core.ownerFighterId)
    : undefined;

  const playerTeam = p1?.team ?? 0;
  const allies =
    playerTeam > 0
      ? state.fighters
          .filter(
            (f) =>
              !f.isClone &&
              f.id !== state.playerId &&
              f.team === playerTeam
          )
          .map((f) => ({
            id: f.id,
            name: f.name,
            heroId: f.heroId,
            hp: Math.max(0, Math.ceil(f.hp)),
            maxHp: f.maxHp,
            alive: f.alive,
          }))
      : [];

  return {
    mode: state.mode,
    teamSize: state.teamSize,
    mapTheme: state.mapTheme,
    mapName: getMapTheme(state.mapTheme).name,
    timeRemaining: state.timeRemaining,
    targetScore: state.targetScore,
    splitScreen: state.splitScreen,
    player: toHudFighter(p1),
    player2: toHudFighter(p2),
    allies,
    teamScores: [
      Math.floor(state.teamScores[0]),
      Math.floor(state.teamScores[1]),
      Math.floor(state.teamScores[2]),
    ] as [number, number, number],
    leaderKills,
    leaderCoreScore,
    coreActive: state.core.active,
    coreContested: state.core.contested,
    coreOwnerLabel: state.core.contested
      ? 'CONTESTED'
      : state.core.ownerTeam === 1
        ? 'BLUE HOLD'
        : state.core.ownerTeam === 2
          ? 'RED HOLD'
          : ownerFighter
            ? ownerFighter.name.toUpperCase()
            : 'NEUTRAL',
    coreMoveTimer: state.core.moveTimer,
    bossActive: state.boss.active,
    bossWave: state.boss.wave,
    bossMaxWaves: state.boss.maxWaves,
    bossEnemiesRemaining: state.fighters.filter((f) => f.alive && f.team === 2).length,
    bossName: boss?.name,
    bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : undefined,
    bossMaxHp: boss?.maxHp,
    bossPhase: state.boss.bossPhase,
    waveBannerTimer: state.boss.waveBannerTimer,
    killFeed: state.killFeed,
    playerHurtFlash: p1 ? Math.max(0, Math.min(1, p1.hurtTimer / 0.14)) : 0,
    playerStreak: p1?.kills ?? 0,
    lobbyRankLabel: state.lobbyRankLabel,
    playerUsername: state.playerUsername ?? p1?.name,
    playerRankLabel: p1?.rankLabel ?? state.lobbyRankLabel,
    minimap: {
      w: state.arena.width,
      h: state.arena.height,
      platforms: state.arena.platforms.map((pl) => ({
        x: pl.x,
        y: getPlatformBaseY(pl, state.time),
        w: pl.w,
        h: pl.h,
        kind: pl.kind,
        slope: pl.slope,
        peakHeight: pl.peakHeight,
        jaggedBottom: pl.jaggedBottom,
        gone: pl.destroyed,
      })),
      fighters: state.fighters.map((f) => ({
        x: f.x,
        y: f.y,
        team: f.team,
        isPlayer: f.id === state.playerId,
        isPlayer2: f.id === state.player2Id,
        isAlly:
          playerTeam > 0 &&
          f.team === playerTeam &&
          f.id !== state.playerId &&
          f.id !== state.player2Id,
        isBoss: f.isBoss,
        alive: f.alive,
        isClone: f.isClone,
      })),
      pickups: state.pickups.map((pk) => ({ x: pk.x, y: pk.y, kind: pk.kind })),
      coreActive: state.core.active,
      coreX: state.core.x,
      coreY: state.core.y,
      coreR: state.core.radius,
    },
  };
}

export function buildMatchSnapshot(state: GameState): MatchSnapshot {
  const p1 = state.fighters.find((f) => f.id === state.playerId) ?? state.fighters[0];
  const p2 = state.player2Id ? state.fighters.find((f) => f.id === state.player2Id) : undefined;
  const ranked = state.fighters
    .filter((f) => !f.isClone)
    .sort((a, b) =>
      state.mode === 'core'
        ? b.coreScore - a.coreScore
        : b.kills - a.kills || a.deaths - b.deaths
    );
  const placement = Math.max(1, ranked.findIndex((f) => f.id === p1.id) + 1);

  return {
    phase: state.phase === 'victory' ? 'victory' : 'defeat',
    mode: state.mode,
    mapTheme: state.mapTheme,
    heroId: p1.heroId,
    winnerLabel: state.winnerLabel || (state.phase === 'victory' ? 'VICTORY' : 'DEFEAT'),
    kills: p1.kills,
    deaths: p1.deaths,
    damageDealt: Math.round(p1.damageDealt),
    coreScore: Math.floor(p1.coreScore),
    waveReached: state.boss.wave,
    survivalTime: Math.round(state.time),
    placement,
    totalFighters: ranked.length,
    splitScreen: state.splitScreen,
    p2HeroId: p2?.heroId,
    p2Kills: p2?.kills,
  };
}
