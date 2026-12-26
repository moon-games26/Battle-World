export type HeroId =
  | 'ironman'
  | 'superman'
  | 'drdoom'
  | 'thor'
  | 'batman'
  | 'spiderman'
  | 'goku'
  | 'vegeta'
  | 'naruto';

export type PlayableHeroId = HeroId;

export type Universe = 'marvel' | 'dc' | 'anime';

export type GameModeId = 'ffa' | 'tdm' | 'core' | 'boss';

export type TeamSize = 'solo' | 'duo' | 'squad';

export type MapThemeId = 'stark_tower' | 'hyperbolic_wasteland' | 'hidden_leaf';

export type MobilityType = 'free_flight' | 'grapple' | 'web_swing' | 'chakra_jump';

export type TeamId = 0 | 1 | 2; // 0 = FFA/neutral, 1 = Blue, 2 = Red (or Boss/Enemies)

export type RangeTier = 'Short-Mid' | 'Mid' | 'Mid-Long' | 'Long';
export type FlightTier = 'Low (Grapple)' | 'Web-Swing' | 'Chakra Jump' | 'Medium' | 'High' | 'Very High';

export interface HeroPalette {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  hair: string;
  aura: string;
  cape?: string;
}

export interface AbilitySpec {
  name: string;
  shortDesc: string;
  cooldown: number;
}

export interface HeroBudget {
  hpPts: number;
  atkPts: number;
  spdPts: number;
  rngPts: number;
  fltPts: number;
  total: number;
}

export interface HeroDefinition {
  id: HeroId;
  name: string;
  universe: Universe;
  archetypeLabel: string;
  tagline: string;
  mobility: MobilityType;
  mobilityLabel: FlightTier;
  rangeLabel: RangeTier;
  aiRole: 'zoner' | 'bruiser' | 'flanker' | 'tactical';
  palette: HeroPalette;
  stats: {
    hp: number;
    atk: number;
    speed: number; // 1..10 display
    range: number; // 1..10 display
    flight: number; // 1..10 display
    moveSpeed: number; // world px/s
    flightForce: number; // thrust px/s^2
    staminaMax: number;
    staminaDrain: number;
    staminaRegen: number;
    primaryCooldown: number;
    primarySpeed: number;
    primaryRange: number;
  };
  budget: HeroBudget;
  primary: AbilitySpec;
  signature: AbilitySpec;
  ultimate: AbilitySpec;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'oneway' | 'roof' | 'cliff' | 'glass_bridge' | 'floating_debris';
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
  destroyed?: boolean;
  respawnTimer?: number;
  swayOffset?: number;
  slope?: number;
  peakHeight?: number;
  jaggedBottom?: number;
}

export interface JumpPad {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  cooldown: number;
}

export interface WindCurrent {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fx: number;
  fy: number;
}

export interface EnergyRift {
  id: string;
  x: number;
  y: number;
  targetId: string;
  color: string;
}

export interface DestructibleProp {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'boulder' | 'crate' | 'lantern_post' | 'reactor_core';
  hp: number;
  maxHp: number;
  destroyed: boolean;
  respawnTimer: number;
  hitFlash: number;
}

export interface HangingLantern {
  id: string;
  x: number;
  y: number;
  len: number;
  angle: number;
  angVel: number;
  color: string;
}

export interface MapTheme {
  id: MapThemeId;
  name: string;
  shortName: string;
  timeOfDay: string;
  tagline: string;
  features: string[];
  accent: string;
  skyStops: [string, string, string];
  farSilhouette: string;
  midSilhouette: string;
  platformTop: string;
  platformBody: string;
  platformTrim: string;
  hazardColor: string;
  ambientParticle: string;
}

export interface Arena {
  themeId: MapThemeId;
  width: number;
  height: number;
  platforms: Platform[];
  jumpPads: JumpPad[];
  windCurrents: WindCurrent[];
  energyRifts: EnergyRift[];
  props: DestructibleProp[];
  lanterns: HangingLantern[];
  spawnPoints: { x: number; y: number; team?: TeamId }[];
  coreWaypoints: { x: number; y: number }[];
  pickupPoints: { x: number; y: number }[];
}

export type AnimPose = 'idle' | 'run' | 'jump' | 'fly' | 'dash' | 'shoot' | 'ult' | 'hurt';

export interface Fighter {
  id: string;
  name: string;
  heroId: HeroId;
  team: TeamId;
  isPlayer: boolean;
  playerSlot?: 1 | 2;
  isClone?: boolean;
  cloneOwnerId?: string;
  cloneLife?: number;
  isBoss?: boolean;
  isMinion?: boolean;
  isRemote?: boolean;
  remoteUid?: string;
  rankRp?: number;
  rankLabel?: string;

  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  aimAngle: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBuffer: number;
  jumpsRemaining: number;
  isFlying: boolean;

  hp: number;
  displayHp: number;
  maxHp: number;
  shieldHp: number;
  shieldTimer: number;
  reflectActive: boolean;

  stamina: number;
  maxStamina: number;
  staminaDelay: number;

  ultCharge: number; // 0..100
  primaryCd: number;
  signatureCd: number;
  signatureMaxCd: number;
  dashCd: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;

  // Status effects
  slowTimer: number;
  empTimer: number;
  stealthTimer: number;
  invulnTimer: number;
  hitFlash: number;
  ultActiveTimer: number;
  ultChargeUpTimer: number;
  ultCastType: string;
  ultAngle: number;
  beamActiveTimer: number;
  diveActiveTimer: number;
  maxSpiderTimer: number;
  maxSpiderTargetId?: string;
  riftCooldown: number;

  // Squash/stretch & animation
  scaleX: number;
  scaleY: number;
  walkPhase: number;
  pose: AnimPose;
  shootFlash: number;
  hurtTimer: number;

  // Life & stats
  alive: boolean;
  respawnTimer: number;
  koTimer: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  coreScore: number;
  lastHitBy?: string;

  // AI state
  aiStateTimer: number;
  aiGoalX: number;
  aiGoalY: number;
  aiStrafeDir: 1 | -1;
  aiAttackCooldown: number;
  aiRoleOffset: number;
  aiTargetId?: string;
  aiAimAngle?: number;
  aiAimError?: number;
  aiErrorTimer?: number;
  aiReactionTimer?: number;
  aiBurstTimer?: number;
  aiRestTimer?: number;
  webAttachX?: number;
  webAttachY?: number;
  webPullTargetId?: string;
  webPullTimer: number;
}

export type ProjectileKind =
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

export interface Projectile {
  id: number;
  ownerId: string;
  team: TeamId;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  glowColor: string;
  pierceShield?: boolean;
  pierceTargets?: boolean;
  hitIds: string[];
  splashRadius?: number;
  homing?: boolean;
  returning?: boolean;
  slowAmount?: number;
  rotation: number;
  vortexTimer?: number;
  exploded?: boolean;
}

export interface Beam {
  id: number;
  ownerId: string;
  team: TeamId;
  kind: 'unibeam' | 'heat_vision' | 'kamehameha' | 'final_flash' | 'bifrost';
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  damagePerSec: number;
  life: number;
  maxLife: number;
  color: string;
  coreColor: string;
  hitTick: number;
}

export interface LightningArc {
  id: number;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface TelegraphZone {
  id: number;
  kind: 'doom_wrath' | 'bifrost' | 'emp' | 'dive' | 'boss_meteor';
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  ownerId: string;
  team: TeamId;
  damage: number;
  color: string;
  triggered: boolean;
}

export type PickupKind = 'medkit' | 'energy_orb' | 'overcharge';

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  bobPhase: number;
  life: number;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  victimName: string;
  method: string;
  color: string;
  ttl: number;
}

export type SoundId =
  | 'ui_click'
  | 'laser'
  | 'heavy_laser'
  | 'missile'
  | 'punch'
  | 'ki_blast'
  | 'ki_charge'
  | 'beam'
  | 'lightning'
  | 'explosion'
  | 'dash'
  | 'jump'
  | 'fly'
  | 'batarang'
  | 'web'
  | 'kunai'
  | 'clone'
  | 'teleport'
  | 'shield'
  | 'reflect'
  | 'emp'
  | 'pickup'
  | 'hit'
  | 'ko'
  | 'ult_activate'
  | 'victory'
  | 'defeat'
  | 'jump_pad'
  | 'shatter';

export type SimEvent =
  | {
      type: 'particles';
      x: number;
      y: number;
      count: number;
      color: string;
      color2?: string;
      speed?: number;
      size?: number;
      life?: number;
      gravity?: number;
      spread?: number;
      dirX?: number;
      dirY?: number;
    }
  | {
      type: 'ring';
      x: number;
      y: number;
      radius: number;
      color: string;
      duration?: number;
    }
  | {
      type: 'damage_text';
      x: number;
      y: number;
      text: string;
      color: string;
      big?: boolean;
    }
  | {
      type: 'shake';
      trauma: number;
    }
  | {
      type: 'hitstop';
      duration: number;
    }
  | {
      type: 'speedlines';
      color: string;
      duration: number;
    }
  | {
      type: 'flash';
      color: string;
      alpha: number;
      duration: number;
    }
  | {
      type: 'sfx';
      sound: SoundId;
      intensity?: number;
    }
  | {
      type: 'web_line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      life: number;
    };

export interface PlayerInput {
  moveX: number; // -1..1
  moveY: number; // -1..1 (negative = up/fly)
  jumpHeld: boolean;
  jumpPressed: boolean;
  flyHeld: boolean;
  aimX: number; // world coord
  aimY: number; // world coord
  primaryHeld: boolean;
  primaryPressed: boolean;
  signatureHeld: boolean;
  signaturePressed: boolean;
  ultPressed: boolean;
  dashPressed: boolean;
}

export interface CoreZoneState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  waypointIdx: number;
  moveTimer: number;
  ownerTeam: TeamId;
  ownerFighterId?: string;
  contested: boolean;
  capturePulse: number;
}

export interface BossRaidState {
  active: boolean;
  wave: number;
  maxWaves: number;
  waveEnemiesRemaining: number;
  waveBannerTimer: number;
  bossSpawned: boolean;
  bossId?: string;
  bossPhase: 1 | 2 | 3;
}

export interface GameState {
  mode: GameModeId;
  teamSize: TeamSize;
  mapTheme: MapThemeId;
  mapSeed: number;
  arena: Arena;
  phase: 'playing' | 'victory' | 'defeat';
  time: number;
  timeLimit: number;
  timeRemaining: number;
  targetScore: number;
  finishDelay: number;
  hitstopTimer: number;
  demoMode: boolean;
  splitScreen: boolean;
  onlineMatch?: boolean;

  playerId: string;
  player2Id?: string;
  fighters: Fighter[];
  projectiles: Projectile[];
  beams: Beam[];
  lightning: LightningArc[];
  telegraphs: TelegraphZone[];
  pickups: Pickup[];
  killFeed: KillFeedEntry[];
  pendingEvents: SimEvent[];

  teamScores: [number, number, number]; // idx 1 = Blue, 2 = Red
  core: CoreZoneState;
  boss: BossRaidState;

  nextEntityId: number;
  pickupSpawnTimer: number;
  winnerLabel: string;
  bestScore: number;
  comboFlashTimer: number;
  lobbyRankRp: number;
  lobbyRankLabel: string;
  playerUsername?: string;
}

export interface HudFighterSnap {
  id: string;
  name: string;
  heroId: HeroId;
  team: TeamId;
  hp: number;
  displayHp: number;
  maxHp: number;
  shieldHp: number;
  stamina: number;
  maxStamina: number;
  ultCharge: number;
  signatureCd: number;
  signatureMaxCd: number;
  dashCd: number;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  coreScore: number;
  empTimer: number;
  slowTimer: number;
  stealthTimer: number;
  shieldTimer: number;
  pose: AnimPose;
}

export interface HudSnapshot {
  mode: GameModeId;
  teamSize: TeamSize;
  mapTheme: MapThemeId;
  mapName: string;
  timeRemaining: number;
  targetScore: number;
  splitScreen: boolean;
  player: HudFighterSnap | null;
  player2: HudFighterSnap | null;
  allies: { id: string; name: string; heroId: HeroId; hp: number; maxHp: number; alive: boolean }[];
  teamScores: [number, number, number];
  leaderKills: number;
  leaderCoreScore: number;
  coreActive: boolean;
  coreContested: boolean;
  coreOwnerLabel: string;
  coreMoveTimer: number;
  bossActive: boolean;
  bossWave: number;
  bossMaxWaves: number;
  bossEnemiesRemaining: number;
  bossName?: string;
  bossHp?: number;
  bossMaxHp?: number;
  bossPhase?: 1 | 2 | 3;
  waveBannerTimer: number;
  killFeed: KillFeedEntry[];
  playerHurtFlash: number;
  playerStreak: number;
  lobbyRankLabel?: string;
  playerUsername?: string;
  playerRankLabel?: string;
  minimap: {
    w: number;
    h: number;
    platforms: {
      x: number;
      y: number;
      w: number;
      h: number;
      kind?: Platform['kind'];
      slope?: number;
      peakHeight?: number;
      jaggedBottom?: number;
      gone?: boolean;
    }[];
    fighters: {
      x: number;
      y: number;
      team: TeamId;
      isPlayer: boolean;
      isPlayer2?: boolean;
      isAlly?: boolean;
      isBoss?: boolean;
      alive: boolean;
      isClone?: boolean;
    }[];
    pickups: { x: number; y: number; kind: PickupKind }[];
    coreActive: boolean;
    coreX: number;
    coreY: number;
    coreR: number;
  };
}

export interface MatchSnapshot {
  phase: 'victory' | 'defeat';
  mode: GameModeId;
  mapTheme: MapThemeId;
  heroId: HeroId;
  winnerLabel: string;
  kills: number;
  deaths: number;
  damageDealt: number;
  coreScore: number;
  waveReached: number;
  survivalTime: number;
  placement: number;
  totalFighters: number;
  splitScreen: boolean;
  p2HeroId?: HeroId;
  p2Kills?: number;
}
