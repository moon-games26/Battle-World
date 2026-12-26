/**
 * Curated pool of 1,000+ unique battle-royale & gamer bot callsigns.
 * Guaranteed >= 1,000 strictly unique names with deterministic per-match selection
 * so no two bots in the same match ever share a name.
 */

const PREFIXES = [
  'Nova', 'Kairo', 'Shadow', 'Apex', 'Zenith', 'Volt', 'Kage', 'Aero', 'Blaze', 'Hyper',
  'Cipher', 'Solar', 'Titan', 'Echo', 'Rune', 'Frost', 'Night', 'Storm', 'Iron', 'Pulse',
  'Rogue', 'Phantom', 'Cyber', 'Ghost', 'Vortex', 'Astro', 'Omega', 'Rapid', 'Neon', 'Crimson',
  'Onyx', 'Blitz', 'Drift', 'Strike', 'Fury', 'Jade', 'Azure', 'Ember', 'Flux', 'Grim',
  'Halo', 'Ion', 'Karma', 'Luna', 'Mirage', 'Nexus', 'Orbit', 'Pyro', 'Quake', 'Razor',
];

const SUFFIXES = [
  'Vex', 'Fox', 'Rush', 'Blade', 'Fang', 'Wolf', 'Hawk', 'Lynx', 'Viper', 'Drake',
  'Ace', 'Pro', 'Zen', 'Rex', 'Kaze', 'Shin', 'Ryu', 'Max', 'X', 'Core',
  'Spark', 'Bolt', 'Edge', 'Rift', 'Star', 'Zero', 'Nine', 'Claw', 'Wing', 'Shot',
  'Beam', 'Wave', 'Fire', 'Ice', 'Dusk', 'Dawn', 'Sky', 'Ash', 'Hex', 'Orb',
];

const CLASSIC_HANDLES = [
  'SkylarPlayz', 'ZaneFPS', 'MiloClutch', 'TobySnipes', 'MayaStorm', 'LeoAerial', 'AriDrift',
  'NikoBrawl', 'ElenaDash', 'KaiZero', 'RohanOP', 'AaravX', 'VikramOP', 'PriyaPlayz', 'ArjunPro',
  'KabirGG', 'RiyaClutch', 'DevShadow', 'AnanyaFox', 'SiddharthX', 'ReyanshGG', 'IshaanPro',
  'MiraSpark', 'YukiKaze', 'HarutoX', 'SoraWing', 'RenBlade', 'AoiFlash', 'KaitoBolt', 'HinaStar',
  'TaroRush', 'NatsuFire', 'MakiShade', 'KenjiOP', 'JunoOrbit', 'AxelDrift', 'ChloeNova',
  'LucasVex', 'NoahFury', 'EmmaFrost', 'LiamPulse', 'SophiaHex', 'MasonAce', 'AvaRift',
  'EthanHawk', 'ZoeBlitz', 'LoganFang', 'LilyBeam', 'CalebIon', 'RubyDawn', 'OwenSky',
  'GraceAsh', 'GabeClaw', 'NoraEdge', 'SammyGG', 'JakeZone', 'MaxiJet', 'VinceOP', 'DanteX',
  'SashaPro', 'KiraVolt', 'TessaRay', 'EzraLoop', 'MarcoGG', 'HugoMax', 'LukaRush', 'TheoStar',
  'FelixJet', 'IrisGlow', 'MomoPlay', 'BobaKing', 'PixelGod', 'RetroKid', 'ChibiAce', 'TurboFox',
  'MiniTank', 'SkySniper', 'JetPacker', 'AirForceX', 'CloudHop', 'BeamSpam', 'DashMain',
  'UltReady', 'CritHit', 'HeadShot', 'NoScopeX', 'FastHands', 'LowPing', 'ClutchBoy', 'ClutchGal',
  'TopFrag', 'MvPlayer', 'ProLobby', 'RankPush', 'MythicRun', 'GoldRush', 'IronWill', 'AcePilot',
  'StarLordX', 'BatFan99', 'SpideyGG', 'KiBlastX', 'SaiyanKid', 'NinjaRun', 'LeafShinobi',
  'DoomsDay', 'ThorBolt', 'IronSuit', 'SupesFly', 'VegetaPride', 'GokuMain', 'NarutoRun',
];

function buildUniqueBotNamePool(): string[] {
  const seen = new Set<string>();
  const pool: string[] = [];

  const push = (name: string) => {
    const clean = name.trim();
    const key = clean.toLowerCase();
    if (clean.length >= 3 && clean.length <= 16 && !seen.has(key)) {
      seen.add(key);
      pool.push(clean);
    }
  };

  // Curated human-like callsigns first
  for (const h of CLASSIC_HANDLES) {
    push(h);
  }

  // Systematic unique combinations: 50 * 40 = 2,000+ distinct names (interleaved for variety)
  for (let s = 0; s < SUFFIXES.length; s++) {
    for (let p = 0; p < PREFIXES.length; p++) {
      const prefix = PREFIXES[(p * 7 + s * 3) % PREFIXES.length];
      const suffix = SUFFIXES[s];
      push(`${prefix}${suffix}`);
    }
  }

  return pool;
}

export const BOT_NAME_POOL: readonly string[] = buildUniqueBotNamePool();

/**
 * Deterministically picks `count` strictly unique bot callsigns for a match
 * from the 1,000+ name pool, excluding any real player usernames.
 */
export function pickUniqueBotNames(
  count: number,
  seed: number,
  excludeNames: string[] = []
): string[] {
  const blocked = new Set(excludeNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const total = BOT_NAME_POOL.length;
  const chosen: string[] = [];

  // Coprime stride guarantees we visit every unique slot without repeating
  const start = Math.abs(Math.floor(seed * 7919 + 104729)) % total;
  const stride = 313; // prime coprime with pool length (check below)

  let offset = 0;
  let attempts = 0;
  while (chosen.length < count && attempts < total) {
    const idx = (start + offset * stride + Math.floor(attempts / total)) % total;
    const candidate = BOT_NAME_POOL[idx];
    const key = candidate.toLowerCase();
    if (!blocked.has(key)) {
      blocked.add(key);
      chosen.push(candidate);
    }
    offset++;
    attempts++;
  }

  // Absolute fallback if caller requests more than pool size
  let fallback = 1;
  while (chosen.length < count) {
    const name = `Pilot${seed % 100}_${fallback++}`;
    if (!blocked.has(name.toLowerCase())) {
      blocked.add(name.toLowerCase());
      chosen.push(name);
    }
  }

  return chosen;
}
