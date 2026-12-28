import type { Arena, MapTheme, MapThemeId, Platform } from './types';

export const ARENA_WIDTH = 2200;
export const ARENA_HEIGHT = 1120;

export function getPlatformBaseY(pl: Platform, time: number): number {
  if (pl.kind === 'floating_debris' && pl.swayOffset !== undefined) {
    return pl.y + Math.sin(time * 1.4 + pl.swayOffset) * 10;
  }
  return pl.y;
}

/**
 * Single source of truth for the top walkable/collidable Y coordinate of any platform
 * at world X, supporting flat decks, linear ramps (`slope`), and peaked roofs (`peakHeight`).
 */
export function getPlatformSurfaceY(pl: Platform, x: number, time = 0): number {
  const baseY = getPlatformBaseY(pl, time);
  const t = Math.max(0, Math.min(1, (x - pl.x) / Math.max(1, pl.w)));
  let y = baseY;
  if (pl.slope) {
    y += pl.slope * t;
  }
  if (pl.peakHeight) {
    // Smooth gable ridge (triangle apex slightly eased for natural ninja rooftop feel)
    const distFromCenter = Math.abs(t - 0.5) * 2; // 0 at center, 1 at edges
    y -= pl.peakHeight * (1 - distFromCenter);
  }
  return y;
}

/**
 * Returns the bottom collision/draw Y coordinate of a platform at world X.
 */
export function getPlatformBottomY(pl: Platform, x: number, time = 0): number {
  const baseY = getPlatformBaseY(pl, time);
  const t = Math.max(0, Math.min(1, (x - pl.x) / Math.max(1, pl.w)));
  let topAtSlope = baseY;
  if (pl.slope) {
    topAtSlope += pl.slope * t;
  }
  let extra = 0;
  if (pl.jaggedBottom) {
    // Deeper in center, tapering at left/right edges like a carved rock island or torn debris slab
    const arch = 1 - Math.pow((t - 0.5) * 2, 2);
    const tooth = Math.sin(t * Math.PI * 5 + (pl.swayOffset ?? 0) * 1.7) * 0.14;
    extra = pl.jaggedBottom * Math.max(0.1, arch + tooth);
  }
  return topAtSlope + pl.h + extra;
}

/**
 * Returns local dy/dx slope at world X (useful for shadows, sparks, and slope dust).
 */
export function getPlatformSlopeAt(pl: Platform, x: number): number {
  const w = Math.max(1, pl.w);
  const t = Math.max(0, Math.min(1, (x - pl.x) / w));
  let dydx = pl.slope ? pl.slope / w : 0;
  if (pl.peakHeight) {
    const gableSlope = (2 * pl.peakHeight) / w;
    dydx += t < 0.5 ? -gableSlope : gableSlope;
  }
  return dydx;
}

function surfaceAt(platforms: Platform[], id: string, x: number): number {
  const pl = platforms.find((p) => p.id === id);
  return pl ? Math.round(getPlatformSurfaceY(pl, x, 0)) : 500;
}

function bottomAt(platforms: Platform[], id: string, x: number): number {
  const pl = platforms.find((p) => p.id === id);
  return pl ? Math.round(getPlatformBottomY(pl, x, 0)) : 500;
}

export const MAP_THEMES: Record<MapThemeId, MapTheme> = {
  stark_tower: {
    id: 'stark_tower',
    name: 'Stark Tower Ruins',
    shortName: 'Stark Tower',
    timeOfDay: 'Twilight Skyline',
    tagline: 'Slanted skyscraper girders, shatterable glass skybridges, floating debris slabs, and reactor jump pads.',
    features: ['Sloped Girders', 'Glass Skybridges', 'Reactor Pads'],
    accent: '#f4c842',
    skyStops: ['#0e0817', '#1b334f', '#6d2c3f'],
    farSilhouette: '#120a1d',
    midSilhouette: '#1b1429',
    platformTop: '#355475',
    platformBody: '#141229',
    platformTrim: '#2de2e6',
    hazardColor: '#2de2e6',
    ambientParticle: '#f4c842',
  },
  hyperbolic_wasteland: {
    id: 'hyperbolic_wasteland',
    name: 'Hyperbolic Wasteland',
    shortName: 'Wasteland',
    timeOfDay: 'Cosmic Badlands',
    tagline: 'Sweeping canyon slopes, jagged sky mesas, breakable boulders, and instant teleport energy rifts.',
    features: ['Canyon Slopes', 'Energy Rifts', 'Sky Mesas'],
    accent: '#ff8c6b',
    skyStops: ['#0e0817', '#2d183b', '#6b3a4a'],
    farSilhouette: '#261a36',
    midSilhouette: '#3d2842',
    platformTop: '#b0806e',
    platformBody: '#271b33',
    platformTrim: '#2de2e6',
    hazardColor: '#c084fc',
    ambientParticle: '#f4c842',
  },
  hidden_leaf: {
    id: 'hidden_leaf',
    name: 'Hidden Leaf Rooftops',
    shortName: 'Hidden Leaf',
    timeOfDay: 'Moonlit Village',
    tagline: 'Peaked ninja rooftops, curved eaves, tight alleys, swaying lanterns, and jade wind currents.',
    features: ['Gable Rooftops', 'Wind Currents', 'Swaying Lanterns'],
    accent: '#4de6c5',
    skyStops: ['#0e0817', '#112a3d', '#1d4f5c'],
    farSilhouette: '#110d20',
    midSilhouette: '#1a152b',
    platformTop: '#a3263a',
    platformBody: '#140c21',
    platformTrim: '#f4c842',
    hazardColor: '#4de6c5',
    ambientParticle: '#4de6c5',
  },
};

export const MAP_THEME_IDS: MapThemeId[] = [
  'stark_tower',
  'hyperbolic_wasteland',
  'hidden_leaf',
];

export function getMapTheme(id: MapThemeId): MapTheme {
  return MAP_THEMES[id] ?? MAP_THEMES.stark_tower;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createArena(themeId: MapThemeId, seed = 42): Arena {
  const rng = mulberry32(seed);

  if (themeId === 'stark_tower') {
    const platforms: Platform[] = [
      // Lower plaza floor segments with sloped outer ramps & center pit gaps
      { id: 'base_l', x: 40, y: 940, w: 320, h: 160, kind: 'solid', slope: 46 },
      { id: 'base_l2', x: 356, y: 986, w: 364, h: 114, kind: 'solid' },
      { id: 'base_m', x: 800, y: 990, w: 600, h: 110, kind: 'solid', peakHeight: 16 },
      { id: 'base_r2', x: 1480, y: 986, w: 364, h: 114, kind: 'solid' },
      { id: 'base_r', x: 1840, y: 986, w: 320, h: 160, kind: 'solid', slope: -46 },

      // Left & Right skyscraper ruins with tilted collapsed steel ramps
      { id: 'tower_l1', x: 110, y: 800, w: 340, h: 36, kind: 'solid', slope: -38 },
      { id: 'tower_l2', x: 96, y: 556, w: 290, h: 34, kind: 'solid', slope: 28 },
      { id: 'tower_l3', x: 170, y: 378, w: 270, h: 28, kind: 'oneway', slope: -24 },

      { id: 'tower_r1', x: 1750, y: 762, w: 340, h: 36, kind: 'solid', slope: 38 },
      { id: 'tower_r2', x: 1814, y: 584, w: 290, h: 34, kind: 'solid', slope: -28 },
      { id: 'tower_r3', x: 1760, y: 354, w: 270, h: 28, kind: 'oneway', slope: 24 },

      // Central Stark Arc Tower decks with armored sloped wing buttresses
      { id: 'core_low', x: 830, y: 768, w: 540, h: 40, kind: 'solid', peakHeight: 22, jaggedBottom: 16 },
      { id: 'core_mid', x: 900, y: 518, w: 400, h: 36, kind: 'solid', peakHeight: 14, jaggedBottom: 12 },
      { id: 'core_top', x: 970, y: 274, w: 260, h: 26, kind: 'oneway', peakHeight: 18 },

      // Destructible glass skybridges (lightly arched/angled)
      { id: 'bridge_l_low', x: 452, y: 766, w: 376, h: 18, kind: 'glass_bridge', slope: 8, destructible: true, hp: 55, maxHp: 55 },
      { id: 'bridge_r_low', x: 1372, y: 774, w: 376, h: 18, kind: 'glass_bridge', slope: -8, destructible: true, hp: 55, maxHp: 55 },
      { id: 'bridge_l_high', x: 392, y: 562, w: 500, h: 18, kind: 'glass_bridge', slope: -36, destructible: true, hp: 50, maxHp: 50 },
      { id: 'bridge_r_high', x: 1308, y: 526, w: 500, h: 18, kind: 'glass_bridge', slope: 36, destructible: true, hp: 50, maxHp: 50 },

      // Tilted floating debris concrete slabs with torn rebar bottoms
      { id: 'deb_1', x: 580 + Math.round((rng() - 0.5) * 40), y: 312, w: 170, h: 22, kind: 'floating_debris', slope: 24, jaggedBottom: 34, swayOffset: 0.4 },
      { id: 'deb_2', x: 1450 + Math.round((rng() - 0.5) * 40), y: 332, w: 170, h: 22, kind: 'floating_debris', slope: -24, jaggedBottom: 34, swayOffset: 2.1 },
    ];

    return {
      themeId,
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      platforms,
      jumpPads: [
        { id: 'jp_l', x: 410, y: surfaceAt(platforms, 'base_l2', 446) - 14, w: 72, h: 14, vx: 80, vy: -960, cooldown: 0 },
        { id: 'jp_ml', x: 860, y: surfaceAt(platforms, 'base_m', 896) - 14, w: 72, h: 14, vx: 120, vy: -1020, cooldown: 0 },
        { id: 'jp_mr', x: 1268, y: surfaceAt(platforms, 'base_m', 1304) - 14, w: 72, h: 14, vx: -120, vy: -1020, cooldown: 0 },
        { id: 'jp_r', x: 1718, y: surfaceAt(platforms, 'base_r2', 1754) - 14, w: 72, h: 14, vx: -80, vy: -960, cooldown: 0 },
        { id: 'jp_core', x: 1064, y: surfaceAt(platforms, 'core_low', 1100) - 14, w: 72, h: 14, vx: 0, vy: -910, cooldown: 0 },
      ],
      windCurrents: [],
      energyRifts: [],
      props: [
        { id: 'st_p1', x: 938, y: surfaceAt(platforms, 'core_low', 961) - 54, w: 46, h: 54, kind: 'reactor_core', hp: 55, maxHp: 55, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'st_p2', x: 1216, y: surfaceAt(platforms, 'core_low', 1239) - 54, w: 46, h: 54, kind: 'reactor_core', hp: 55, maxHp: 55, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'st_p3', x: 240, y: surfaceAt(platforms, 'tower_l1', 264) - 52, w: 48, h: 52, kind: 'crate', hp: 45, maxHp: 45, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'st_p4', x: 1912, y: surfaceAt(platforms, 'tower_r1', 1936) - 52, w: 48, h: 52, kind: 'crate', hp: 45, maxHp: 45, destroyed: false, respawnTimer: 0, hitFlash: 0 },
      ],
      lanterns: [],
      spawnPoints: [
        { x: 240, y: 880, team: 1 },
        { x: 1960, y: 880, team: 2 },
        { x: 220, y: 480, team: 1 },
        { x: 1960, y: 480, team: 2 },
        { x: 1020, y: 890, team: 1 },
        { x: 1180, y: 890, team: 2 },
        { x: 980, y: 430, team: 1 },
        { x: 1220, y: 430, team: 2 },
        { x: 660, y: 240 },
        { x: 1520, y: 240 },
      ],
      coreWaypoints: [
        { x: 1100, y: 430 },
        { x: 1100, y: 675 },
        { x: 260, y: 490 },
        { x: 1940, y: 490 },
        { x: 1100, y: 195 },
      ],
      pickupPoints: [
        { x: 1100, y: surfaceAt(platforms, 'core_mid', 1100) - 24 },
        { x: 1100, y: surfaceAt(platforms, 'base_m', 1100) - 24 },
        { x: 240, y: surfaceAt(platforms, 'tower_l2', 240) - 24 },
        { x: 1960, y: surfaceAt(platforms, 'tower_r2', 1960) - 24 },
        { x: 660, y: 265 },
        { x: 1530, y: 270 },
        { x: 1100, y: surfaceAt(platforms, 'core_low', 1100) - 26 },
      ],
    };
  }

  if (themeId === 'hyperbolic_wasteland') {
    const platforms: Platform[] = [
      // Sweeping sculpted desert canyon bowl floor (sloped dunes & valley center!)
      { id: 'floor_l', x: 20, y: 870, w: 540, h: 250, kind: 'cliff', slope: 100 },
      { id: 'floor_mid', x: 556, y: 970, w: 1088, h: 150, kind: 'cliff', peakHeight: 34 },
      { id: 'floor_r', x: 1640, y: 970, w: 540, h: 250, kind: 'cliff', slope: -100 },

      // Stepped angled cliff ramps & sweeping rocky ledges
      { id: 'cliff_l1', x: 80, y: 740, w: 420, h: 46, kind: 'cliff', slope: 52, jaggedBottom: 56 },
      { id: 'cliff_l2', x: 260, y: 582, w: 280, h: 32, kind: 'cliff', slope: -48, jaggedBottom: 38 },
      { id: 'cliff_r1', x: 1700, y: 792, w: 420, h: 46, kind: 'cliff', slope: -52, jaggedBottom: 56 },
      { id: 'cliff_r2', x: 1660, y: 534, w: 280, h: 32, kind: 'cliff', slope: 48, jaggedBottom: 38 },

      // Central peaked sandstone ridge & natural battle arch
      { id: 'mesa_mid_low', x: 800, y: 798, w: 600, h: 36, kind: 'cliff', peakHeight: 42, jaggedBottom: 44 },
      { id: 'mesa_mid_high', x: 940, y: 470, w: 320, h: 30, kind: 'cliff', peakHeight: 28, jaggedBottom: 38 },

      // Tilted floating sky islands with jagged rocky stalactite undersides
      { id: 'mesa_sky_l', x: 590, y: 318, w: 230, h: 24, kind: 'floating_debris', slope: -32, jaggedBottom: 52, swayOffset: 1.2 },
      { id: 'mesa_sky_r', x: 1380, y: 286, w: 230, h: 24, kind: 'floating_debris', slope: 32, jaggedBottom: 52, swayOffset: 3.4 },
    ];

    return {
      themeId,
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      platforms,
      jumpPads: [
        { id: 'hw_jp_l', x: 590, y: surfaceAt(platforms, 'floor_mid', 626) - 14, w: 72, h: 14, vx: 110, vy: -980, cooldown: 0 },
        { id: 'hw_jp_r', x: 1538, y: surfaceAt(platforms, 'floor_mid', 1574) - 14, w: 72, h: 14, vx: -110, vy: -980, cooldown: 0 },
        { id: 'hw_jp_mid', x: 1064, y: surfaceAt(platforms, 'mesa_mid_low', 1100) - 14, w: 72, h: 14, vx: 0, vy: -940, cooldown: 0 },
      ],
      windCurrents: [],
      energyRifts: [
        { id: 'rift_l', x: 155, y: surfaceAt(platforms, 'cliff_l1', 155) - 62, targetId: 'rift_r', color: '#38bdf8' },
        { id: 'rift_r', x: 2045, y: surfaceAt(platforms, 'cliff_r1', 2045) - 62, targetId: 'rift_l', color: '#c084fc' },
        { id: 'rift_top', x: 1100, y: 196, targetId: 'rift_bot', color: '#facc15' },
        { id: 'rift_bot', x: 1100, y: surfaceAt(platforms, 'floor_mid', 1100) - 62, targetId: 'rift_top', color: '#facc15' },
      ],
      props: [
        { id: 'boulder_1', x: 740, y: surfaceAt(platforms, 'floor_mid', 774) - 70, w: 68, h: 74, kind: 'boulder', hp: 70, maxHp: 70, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'boulder_2', x: 1392, y: surfaceAt(platforms, 'floor_mid', 1426) - 70, w: 68, h: 74, kind: 'boulder', hp: 70, maxHp: 70, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'boulder_3', x: 896, y: surfaceAt(platforms, 'mesa_mid_low', 926) - 68, w: 60, h: 72, kind: 'boulder', hp: 65, maxHp: 65, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'boulder_4', x: 1244, y: surfaceAt(platforms, 'mesa_mid_low', 1274) - 68, w: 60, h: 72, kind: 'boulder', hp: 65, maxHp: 65, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'boulder_5', x: 350, y: surfaceAt(platforms, 'cliff_l2', 379) - 64, w: 58, h: 68, kind: 'boulder', hp: 60, maxHp: 60, destroyed: false, respawnTimer: 0, hitFlash: 0 },
        { id: 'boulder_6', x: 1792, y: surfaceAt(platforms, 'cliff_r2', 1821) - 64, w: 58, h: 68, kind: 'boulder', hp: 60, maxHp: 60, destroyed: false, respawnTimer: 0, hitFlash: 0 },
      ],
      lanterns: [],
      spawnPoints: [
        { x: 240, y: 820, team: 1 },
        { x: 1960, y: 820, team: 2 },
        { x: 380, y: 470, team: 1 },
        { x: 1820, y: 470, team: 2 },
        { x: 940, y: 700, team: 1 },
        { x: 1260, y: 700, team: 2 },
        { x: 700, y: 240, team: 1 },
        { x: 1480, y: 240, team: 2 },
        { x: 1100, y: 375 },
        { x: 1100, y: 870 },
      ],
      coreWaypoints: [
        { x: 1100, y: 370 },
        { x: 1100, y: 690 },
        { x: 390, y: 465 },
        { x: 1810, y: 465 },
        { x: 1100, y: 580 },
      ],
      pickupPoints: [
        { x: 1100, y: surfaceAt(platforms, 'mesa_mid_high', 1100) - 24 },
        { x: 710, y: 255 },
        { x: 1490, y: 255 },
        { x: 270, y: surfaceAt(platforms, 'cliff_l1', 270) - 24 },
        { x: 1930, y: surfaceAt(platforms, 'cliff_r1', 1930) - 24 },
        { x: 1100, y: surfaceAt(platforms, 'floor_mid', 1100) - 24 },
      ],
    };
  }

  // hidden_leaf — peaked gable ninja rooftops, sloped eaves, alley updrafts, swaying lanterns
  const platforms: Platform[] = [
    // Cobblestone village street with arched stone bridge hump in center
    { id: 'hl_street_l', x: 30, y: 982, w: 800, h: 138, kind: 'solid', slope: 10 },
    { id: 'hl_street_c', x: 826, y: 992, w: 548, h: 128, kind: 'solid', peakHeight: 28 },
    { id: 'hl_street_r', x: 1370, y: 992, w: 800, h: 138, kind: 'solid', slope: -10 },

    // West ninja district — authentic peaked gable roofs & angled slopes
    { id: 'roof_1', x: 70, y: 786, w: 320, h: 36, kind: 'roof', peakHeight: 46 },
    { id: 'roof_2', x: 126, y: 560, w: 280, h: 34, kind: 'roof', peakHeight: 38 },
    { id: 'roof_3', x: 460, y: 712, w: 300, h: 34, kind: 'roof', slope: -36 },
    { id: 'roof_4', x: 480, y: 444, w: 280, h: 32, kind: 'roof', peakHeight: 40 },

    // Center Hokage Watchtower tiered pagoda decks
    { id: 'roof_c_low', x: 880, y: 816, w: 440, h: 34, kind: 'roof', peakHeight: 32 },
    { id: 'roof_c_mid', x: 910, y: 576, w: 380, h: 36, kind: 'roof', peakHeight: 44 },
    { id: 'roof_c_top', x: 970, y: 336, w: 260, h: 30, kind: 'roof', peakHeight: 54 },

    // East ninja district — mirrored peaked gable roofs & sloped eaves
    { id: 'roof_5', x: 1440, y: 676, w: 300, h: 34, kind: 'roof', slope: 36 },
    { id: 'roof_6', x: 1440, y: 444, w: 280, h: 32, kind: 'roof', peakHeight: 40 },
    { id: 'roof_7', x: 1810, y: 786, w: 320, h: 36, kind: 'roof', peakHeight: 46 },
    { id: 'roof_8', x: 1794, y: 560, w: 280, h: 34, kind: 'roof', peakHeight: 38 },

    // Sagging ninja shinobi wire walkways between buildings
    { id: 'wire_l', x: 396, y: 556, w: 112, h: 10, kind: 'oneway', peakHeight: -10 },
    { id: 'wire_r', x: 1692, y: 556, w: 112, h: 10, kind: 'oneway', peakHeight: -10 },
  ];

  return {
    themeId,
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    platforms,
    jumpPads: [
      { id: 'hl_jp_c', x: 1064, y: surfaceAt(platforms, 'hl_street_c', 1100) - 14, w: 72, h: 14, vx: 0, vy: -980, cooldown: 0 },
    ],
    windCurrents: [
      // Updraft alleys flanking Hokage Watchtower
      { id: 'wind_l', x: 760, y: 340, w: 120, h: 640, fx: 0, fy: -1120 },
      { id: 'wind_r', x: 1320, y: 340, w: 120, h: 640, fx: 0, fy: -1120 },
      // High rooftop gale stream
      { id: 'wind_top', x: 620, y: 110, w: 960, h: 120, fx: 640, fy: -180 },
    ],
    energyRifts: [],
    props: [
      { id: 'hl_crate_1', x: 586, y: surfaceAt(platforms, 'roof_3', 609) - 52, w: 46, h: 54, kind: 'crate', hp: 40, maxHp: 40, destroyed: false, respawnTimer: 0, hitFlash: 0 },
      { id: 'hl_crate_2', x: 1568, y: surfaceAt(platforms, 'roof_5', 1591) - 52, w: 46, h: 54, kind: 'crate', hp: 40, maxHp: 40, destroyed: false, respawnTimer: 0, hitFlash: 0 },
      { id: 'hl_post_1', x: 938, y: surfaceAt(platforms, 'hl_street_c', 952) - 72, w: 28, h: 74, kind: 'lantern_post', hp: 35, maxHp: 35, destroyed: false, respawnTimer: 0, hitFlash: 0 },
      { id: 'hl_post_2', x: 1234, y: surfaceAt(platforms, 'hl_street_c', 1248) - 72, w: 28, h: 74, kind: 'lantern_post', hp: 35, maxHp: 35, destroyed: false, respawnTimer: 0, hitFlash: 0 },
    ],
    lanterns: [
      { id: 'lan_1', x: 190, y: bottomAt(platforms, 'roof_1', 190) - 4, len: 46, angle: 0.1, angVel: 0, color: '#fb923c' },
      { id: 'lan_2', x: 320, y: bottomAt(platforms, 'roof_1', 320) - 4, len: 52, angle: -0.1, angVel: 0, color: '#ef4444' },
      { id: 'lan_3', x: 540, y: bottomAt(platforms, 'roof_3', 540) - 4, len: 48, angle: 0.05, angVel: 0, color: '#facc15' },
      { id: 'lan_4', x: 675, y: bottomAt(platforms, 'roof_3', 675) - 4, len: 44, angle: -0.12, angVel: 0, color: '#4ade80' },
      { id: 'lan_5', x: 1005, y: bottomAt(platforms, 'roof_c_mid', 1005) - 4, len: 52, angle: 0.08, angVel: 0, color: '#ef4444' },
      { id: 'lan_6', x: 1195, y: bottomAt(platforms, 'roof_c_mid', 1195) - 4, len: 52, angle: -0.08, angVel: 0, color: '#fb923c' },
      { id: 'lan_7', x: 1525, y: bottomAt(platforms, 'roof_5', 1525) - 4, len: 46, angle: 0.1, angVel: 0, color: '#4ade80' },
      { id: 'lan_8', x: 1660, y: bottomAt(platforms, 'roof_5', 1660) - 4, len: 48, angle: -0.05, angVel: 0, color: '#facc15' },
      { id: 'lan_9', x: 1880, y: bottomAt(platforms, 'roof_7', 1880) - 4, len: 50, angle: 0.09, angVel: 0, color: '#ef4444' },
      { id: 'lan_10', x: 2010, y: bottomAt(platforms, 'roof_7', 2010) - 4, len: 44, angle: -0.1, angVel: 0, color: '#fb923c' },
      { id: 'lan_11', x: 1035, y: bottomAt(platforms, 'roof_c_top', 1035) - 4, len: 42, angle: 0.06, angVel: 0, color: '#facc15' },
      { id: 'lan_12', x: 1165, y: bottomAt(platforms, 'roof_c_top', 1165) - 4, len: 42, angle: -0.06, angVel: 0, color: '#ef4444' },
    ],
    spawnPoints: [
      { x: 230, y: 690, team: 1 },
      { x: 1970, y: 690, team: 2 },
      { x: 620, y: 350, team: 1 },
      { x: 1580, y: 350, team: 2 },
      { x: 266, y: 470, team: 1 },
      { x: 1934, y: 470, team: 2 },
      { x: 1020, y: 740, team: 1 },
      { x: 1180, y: 740, team: 2 },
      { x: 1100, y: 230 },
      { x: 1100, y: 910 },
    ],
    coreWaypoints: [
      { x: 1100, y: 470 },
      { x: 1100, y: 225 },
      { x: 620, y: 345 },
      { x: 1580, y: 345 },
      { x: 1100, y: 730 },
    ],
    pickupPoints: [
      { x: 1100, y: surfaceAt(platforms, 'roof_c_mid', 1100) - 24 },
      { x: 1100, y: surfaceAt(platforms, 'roof_c_top', 1100) - 24 },
      { x: 615, y: surfaceAt(platforms, 'roof_3', 615) - 24 },
      { x: 1585, y: surfaceAt(platforms, 'roof_5', 1585) - 24 },
      { x: 266, y: surfaceAt(platforms, 'roof_2', 266) - 24 },
      { x: 1934, y: surfaceAt(platforms, 'roof_8', 1934) - 24 },
      { x: 1100, y: surfaceAt(platforms, 'hl_street_c', 1100) - 24 },
    ],
  };
}
