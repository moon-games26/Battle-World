import type { GameModeId, HeroId, MapThemeId, TeamSize } from './types';

export type RankTierId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'master'
  | 'grandmaster'
  | 'mythic';

export interface RankTierDef {
  id: RankTierId;
  name: string;
  minRp: number;
  maxRp: number; // Infinity for mythic
  divisions: number; // 3 for III/II/I, 1 for top tiers
  entryFee: number;
  primary: string;
  secondary: string;
  glow: string;
  bgTint: string;
  rewardLabel: string;
}

export interface RankSnapshot {
  tier: RankTierId;
  tierDef: RankTierDef;
  division: 1 | 2 | 3 | 0; // 0 = single division (GM/Mythic)
  divisionRoman: string; // 'III' | 'II' | 'I' | ''
  label: string; // e.g. 'Gold II'
  rp: number;
  divisionStartRp: number;
  divisionEndRp: number;
  progressPct: number; // 0..100 inside current division
  rpToNext: number;
  isMaxTier: boolean;
}

export interface BotDifficultyProfile {
  tier: RankTierId;
  label: string;
  reactionMin: number;
  reactionRange: number;
  baseAimError: number;
  turnRate: number;
  leadX: number;
  leadY: number;
  fireCone: number;
  burstMin: number;
  burstRange: number;
  restMin: number;
  restRange: number;
  sigChancePerSec: number;
  ultChancePerSec: number;
  dashOnHurtChance: number;
  telegraphDodgeChance: number;
  pickupSeekRange: number;
}

export interface RpBreakdown {
  oldRp: number;
  newRp: number;
  delta: number;
  entryFee: number;
  placementRp: number;
  koRp: number;
  damageRp: number;
  objectiveRp: number;
  streakRp: number;
  promoted: boolean;
  demoted: boolean;
  tierChanged: boolean;
  oldRank: RankSnapshot;
  newRank: RankSnapshot;
}

export interface PlayerTitleDef {
  id: string;
  label: string;
  unlockHint: string;
  minRp?: number;
  minWins?: number;
  minKills?: number;
}

export const CURRENT_SEASON = 1;
export const CURRENT_SEASON_NAME = 'SEASON 1: MULTIVERSE CLASH';

export const RANK_TIERS: RankTierDef[] = [
  {
    id: 'bronze',
    name: 'Bronze',
    minRp: 0,
    maxRp: 599,
    divisions: 3,
    entryFee: 0,
    primary: '#cd7f32',
    secondary: '#7c4a1b',
    glow: 'rgba(205, 127, 50, 0.35)',
    bgTint: 'rgba(124, 74, 27, 0.22)',
    rewardLabel: 'Bronze Crest Frame',
  },
  {
    id: 'silver',
    name: 'Silver',
    minRp: 600,
    maxRp: 1399,
    divisions: 3,
    entryFee: 6,
    primary: '#e2e8f0',
    secondary: '#64748b',
    glow: 'rgba(203, 213, 225, 0.35)',
    bgTint: 'rgba(100, 116, 139, 0.22)',
    rewardLabel: 'Steel Trail + Banner',
  },
  {
    id: 'gold',
    name: 'Gold',
    minRp: 1400,
    maxRp: 2399,
    divisions: 3,
    entryFee: 12,
    primary: '#facc15',
    secondary: '#b45309',
    glow: 'rgba(250, 204, 21, 0.42)',
    bgTint: 'rgba(180, 83, 9, 0.22)',
    rewardLabel: 'Gold Aura + Title',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    minRp: 2400,
    maxRp: 3599,
    divisions: 3,
    entryFee: 18,
    primary: '#22d3ee',
    secondary: '#0369a1',
    glow: 'rgba(34, 211, 238, 0.44)',
    bgTint: 'rgba(3, 105, 161, 0.24)',
    rewardLabel: 'Prism Crest + Banner',
  },
  {
    id: 'diamond',
    name: 'Diamond',
    minRp: 3600,
    maxRp: 4999,
    divisions: 3,
    entryFee: 24,
    primary: '#60a5fa',
    secondary: '#1d4ed8',
    glow: 'rgba(96, 165, 250, 0.48)',
    bgTint: 'rgba(29, 78, 216, 0.24)',
    rewardLabel: 'Crystal Wings Emblem',
  },
  {
    id: 'master',
    name: 'Master',
    minRp: 5000,
    maxRp: 6599,
    divisions: 3,
    entryFee: 30,
    primary: '#c084fc',
    secondary: '#7e22ce',
    glow: 'rgba(192, 132, 252, 0.5)',
    bgTint: 'rgba(126, 34, 206, 0.24)',
    rewardLabel: 'Royal Amethyst Title',
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    minRp: 6600,
    maxRp: 8499,
    divisions: 1,
    entryFee: 36,
    primary: '#fb7185',
    secondary: '#be123c',
    glow: 'rgba(251, 113, 133, 0.55)',
    bgTint: 'rgba(190, 18, 60, 0.26)',
    rewardLabel: 'Crimson Flare Halo',
  },
  {
    id: 'mythic',
    name: 'Mythic',
    minRp: 8500,
    maxRp: Number.POSITIVE_INFINITY,
    divisions: 1,
    entryFee: 42,
    primary: '#fde047',
    secondary: '#f97316',
    glow: 'rgba(253, 224, 71, 0.65)',
    bgTint: 'rgba(249, 115, 22, 0.26)',
    rewardLabel: 'Solar Crown Legend',
  },
];

export const BANNER_ACCENTS = [
  '#facc15',
  '#38bdf8',
  '#ef4444',
  '#22c55e',
  '#c084fc',
  '#f97316',
  '#fb7185',
  '#22d3ee',
];

export const PLAYER_TITLES: PlayerTitleDef[] = [
  { id: 'rookie', label: 'Rookie Brawler', unlockHint: 'Starter Title' },
  { id: 'striker', label: 'Sky Striker', unlockHint: 'Reach Silver (600 RP)', minRp: 600 },
  { id: 'ace', label: 'Arena Ace', unlockHint: 'Reach Gold (1,400 RP)', minRp: 1400 },
  { id: 'champion', label: 'Multiverse Champ', unlockHint: 'Win 5 Matches', minWins: 5 },
  { id: 'hunter', label: 'Bounty Hunter', unlockHint: 'Score 50 KOs', minKills: 50 },
  { id: 'phantom', label: 'Prism Phantom', unlockHint: 'Reach Platinum (2,400 RP)', minRp: 2400 },
  { id: 'titan', label: 'Diamond Titan', unlockHint: 'Reach Diamond (3,600 RP)', minRp: 3600 },
  { id: 'overlord', label: 'Master Overlord', unlockHint: 'Reach Master (5,000 RP)', minRp: 5000 },
  { id: 'mythic', label: 'Mythic Legend', unlockHint: 'Reach Mythic (8,500 RP)', minRp: 8500 },
];

export const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,16}$/;
export const USERNAME_LOWER_REGEX = /^[a-z0-9_-]{3,16}$/;

export function getTierDef(tier: RankTierId): RankTierDef {
  return RANK_TIERS.find((t) => t.id === tier) ?? RANK_TIERS[0];
}

export function getRankFromRp(rawRp: number): RankSnapshot {
  const rp = Math.max(0, Math.floor(Number.isFinite(rawRp) ? rawRp : 0));
  let tierDef = RANK_TIERS[0];
  for (const t of RANK_TIERS) {
    if (rp >= t.minRp) tierDef = t;
  }

  if (tierDef.divisions === 1) {
    const isMaxTier = !Number.isFinite(tierDef.maxRp);
    const span = isMaxTier ? 1500 : tierDef.maxRp - tierDef.minRp + 1;
    const rel = rp - tierDef.minRp;
    const progressPct = isMaxTier
      ? Math.min(100, Math.round(((rel % 1500) / 1500) * 100))
      : Math.min(100, Math.round((rel / span) * 100));
    const rpToNext = isMaxTier ? 0 : Math.max(0, tierDef.maxRp + 1 - rp);
    return {
      tier: tierDef.id,
      tierDef,
      division: 0,
      divisionRoman: '',
      label: tierDef.name,
      rp,
      divisionStartRp: tierDef.minRp,
      divisionEndRp: isMaxTier ? tierDef.minRp + 1500 : tierDef.maxRp + 1,
      progressPct,
      rpToNext,
      isMaxTier,
    };
  }

  const tierSpan = tierDef.maxRp - tierDef.minRp + 1;
  const divSpan = tierSpan / tierDef.divisions;
  const rel = rp - tierDef.minRp;
  const divIdx = Math.min(tierDef.divisions - 1, Math.floor(rel / divSpan)); // 0=III, 1=II, 2=I
  const division = (tierDef.divisions - divIdx) as 1 | 2 | 3;
  const divisionRoman = division === 3 ? 'III' : division === 2 ? 'II' : 'I';
  const divisionStartRp = Math.floor(tierDef.minRp + divIdx * divSpan);
  const divisionEndRp = Math.floor(tierDef.minRp + (divIdx + 1) * divSpan);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((rp - divisionStartRp) / Math.max(1, divisionEndRp - divisionStartRp)) * 100))
  );

  return {
    tier: tierDef.id,
    tierDef,
    division,
    divisionRoman,
    label: `${tierDef.name} ${divisionRoman}`,
    rp,
    divisionStartRp,
    divisionEndRp,
    progressPct,
    rpToNext: Math.max(0, divisionEndRp - rp),
    isMaxTier: false,
  };
}

export function getBotDifficultyForRp(rawRp: number): BotDifficultyProfile {
  const rank = getRankFromRp(rawRp);
  const idx = RANK_TIERS.findIndex((t) => t.id === rank.tier); // 0..7
  const t = idx / (RANK_TIERS.length - 1); // 0.0 (Bronze) .. 1.0 (Mythic)

  return {
    tier: rank.tier,
    label: rank.label,
    reactionMin: Number((0.56 - t * 0.4).toFixed(3)), // 0.56s .. 0.16s
    reactionRange: Number((0.36 - t * 0.24).toFixed(3)), // 0.36s .. 0.12s
    baseAimError: Number((0.40 - t * 0.28).toFixed(3)), // 0.40 rad .. 0.12 rad
    turnRate: Number((1.55 + t * 1.85).toFixed(2)), // 1.55 rad/s .. 3.40 rad/s
    leadX: Number((0.06 + t * 0.36).toFixed(3)),
    leadY: Number((0.04 + t * 0.28).toFixed(3)),
    fireCone: Number((0.46 - t * 0.14).toFixed(3)),
    burstMin: Number((0.28 + t * 0.42).toFixed(3)),
    burstRange: Number((0.32 + t * 0.30).toFixed(3)),
    restMin: Number((0.85 - t * 0.56).toFixed(3)),
    restRange: Number((0.65 - t * 0.38).toFixed(3)),
    sigChancePerSec: Number((0.18 + t * 0.72).toFixed(2)),
    ultChancePerSec: Number((0.20 + t * 0.65).toFixed(2)),
    dashOnHurtChance: Number((0.10 + t * 0.42).toFixed(2)),
    telegraphDodgeChance: Number((0.14 + t * 0.56).toFixed(2)),
    pickupSeekRange: Math.round(320 + t * 380),
  };
}

export function calculateMatchRp(params: {
  currentRp: number;
  mode: GameModeId;
  phase: 'victory' | 'defeat';
  placement: number;
  kills: number;
  damageDealt: number;
  coreScore: number;
  waveReached: number;
  winStreak: number;
}): RpBreakdown {
  const oldRp = Math.max(0, Math.floor(params.currentRp));
  const oldRank = getRankFromRp(oldRp);
  const entryFee = oldRank.tierDef.entryFee;

  let placementRp = 0;
  if (params.mode === 'ffa') {
    if (params.placement === 1) placementRp = 58;
    else if (params.placement === 2) placementRp = 38;
    else if (params.placement === 3) placementRp = 24;
    else if (params.placement === 4) placementRp = 12;
    else placementRp = 0;
  } else {
    placementRp = params.phase === 'victory' ? 50 : 8;
  }

  const koRp = Math.min(64, Math.max(0, params.kills) * 8);
  const damageRp = Math.min(24, Math.floor(Math.max(0, params.damageDealt) / 100));

  let objectiveRp = 0;
  if (params.mode === 'core') {
    objectiveRp = Math.min(30, Math.floor(Math.max(0, params.coreScore) / 3));
  } else if (params.mode === 'boss') {
    objectiveRp = Math.min(36, Math.max(0, params.waveReached) * 10);
  }

  const streakRp = params.phase === 'victory' ? Math.min(20, Math.max(0, params.winStreak) * 5) : 0;

  const rawDelta = placementRp + koRp + damageRp + objectiveRp + streakRp - entryFee;
  // Minimum RP floor at 0 (never drop below Bronze III 0 RP)
  const newRp = Math.max(0, Math.min(999999, oldRp + rawDelta));
  const delta = newRp - oldRp;
  const newRank = getRankFromRp(newRp);

  const oldTierIdx = RANK_TIERS.findIndex((t) => t.id === oldRank.tier);
  const newTierIdx = RANK_TIERS.findIndex((t) => t.id === newRank.tier);
  const promoted =
    newTierIdx > oldTierIdx ||
    (newTierIdx === oldTierIdx && oldRank.division > 0 && newRank.division < oldRank.division);
  const demoted =
    newTierIdx < oldTierIdx ||
    (newTierIdx === oldTierIdx && oldRank.division > 0 && newRank.division > oldRank.division);

  return {
    oldRp,
    newRp,
    delta,
    entryFee,
    placementRp,
    koRp,
    damageRp,
    objectiveRp,
    streakRp,
    promoted,
    demoted,
    tierChanged: oldTierIdx !== newTierIdx,
    oldRank,
    newRank,
  };
}

export function validateUsername(raw: string): { ok: boolean; clean: string; error?: string } {
  const clean = raw.trim();
  if (clean.length < 3) {
    return { ok: false, clean, error: 'Username must be at least 3 characters.' };
  }
  if (clean.length > 16) {
    return { ok: false, clean, error: 'Username must be 16 characters or less.' };
  }
  if (!USERNAME_REGEX.test(clean)) {
    return { ok: false, clean, error: 'Use only letters, numbers, _ or - (no spaces).' };
  }
  return { ok: true, clean };
}

export function generatePlayerTag(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function isTitleUnlocked(
  title: PlayerTitleDef,
  stats: { peakRp: number; wins: number; kills: number }
): boolean {
  if (title.minRp !== undefined && stats.peakRp < title.minRp) return false;
  if (title.minWins !== undefined && stats.wins < title.minWins) return false;
  if (title.minKills !== undefined && stats.kills < title.minKills) return false;
  return true;
}

export function getMatchmakingRpBand(targetRp: number, elapsedSec: number): {
  minRp: number;
  maxRp: number;
  bandLabel: string;
  spread: number;
} {
  const spread = elapsedSec < 2 ? 150 : elapsedSec < 4 ? 320 : 520;
  const minRp = Math.max(0, Math.floor(targetRp - spread));
  const maxRp = Math.floor(targetRp + spread);
  const low = getRankFromRp(minRp).label;
  const high = getRankFromRp(maxRp).label;
  return {
    minRp,
    maxRp,
    spread,
    bandLabel: low === high ? low : `${low} – ${high}`,
  };
}

const RANKED_CALLSIGNS = [
  'NovaVex',
  'KairoX',
  'ShadowByte',
  'ApexPulse',
  'ZenithFox',
  'VoltRush',
  'KageStorm',
  'AeroDrift',
  'BlazeRift',
  'HyperZen',
  'CipherAce',
  'SolarFury',
  'TitanVane',
  'EchoBlade',
  'RuneSpark',
  'FrostNova',
];

export function pickRankedBotCallsign(idx: number, seed: number): string {
  return RANKED_CALLSIGNS[Math.abs(idx * 5 + seed) % RANKED_CALLSIGNS.length];
}

export function getHeroDisplayName(heroId: HeroId): string {
  const map: Record<HeroId, string> = {
    ironman: 'Iron Man',
    superman: 'Superman',
    drdoom: 'Dr. Doom',
    thor: 'Thor',
    batman: 'Batman',
    spiderman: 'Spider-Man',
    goku: 'Goku',
    vegeta: 'Vegeta',
    naruto: 'Naruto',
  };
  return map[heroId];
}

export interface LocalMatchHistoryItem {
  id: string;
  mode: GameModeId;
  teamSize: TeamSize;
  mapTheme: MapThemeId;
  heroId: HeroId;
  outcome: 'victory' | 'defeat';
  kills: number;
  deaths: number;
  damageDealt: number;
  placement: number;
  rpDelta: number;
  rpAfter: number;
  tierAfter: RankTierId;
  lobbyRankLabel: string;
  createdAtMs: number;
}
