import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBotInput } from './ai';
import { createArena, MAP_THEME_IDS } from './arena';
import { BOT_NAME_POOL, pickUniqueBotNames } from './botNames';
import { HERO_IDS, HERO_REGISTRY } from './heroes';
import {
  generateRoomCode,
  getTargetPlayerCount,
  getTeamSizeLabel,
  normalizeRoomCode,
} from './multiplayer';
import {
  calculateMatchRp,
  getBotDifficultyForRp,
  getMatchmakingRpBand,
  getRankFromRp,
  isTitleUnlocked,
  PLAYER_TITLES,
  validateUsername,
} from './ranks';
import {
  applyDamage,
  buildHudSnapshot,
  createInitialState,
  FIXED_DT,
  spawnBossWave,
  stepSimulation,
} from './simulation';
import type { PlayerInput } from './types';

function emptyInput(aimX = 800, aimY = 500): PlayerInput {
  return {
    moveX: 0,
    moveY: 0,
    jumpHeld: false,
    jumpPressed: false,
    flyHeld: false,
    aimX,
    aimY,
    primaryHeld: false,
    primaryPressed: false,
    signatureHeld: false,
    signaturePressed: false,
    ultPressed: false,
    dashPressed: false,
  };
}

test('all 9 heroes are balanced on a 300-point budget', () => {
  assert.equal(HERO_IDS.length, 9);
  for (const id of HERO_IDS) {
    const h = HERO_REGISTRY[id];
    const sum = h.budget.hpPts + h.budget.atkPts + h.budget.spdPts + h.budget.rngPts + h.budget.fltPts;
    assert.equal(sum, 300, `${id} budget sum ${sum} !== 300`);
    assert.equal(h.budget.total, 300);
    assert.ok(h.stats.hp >= 95 && h.stats.hp <= 150);
    assert.ok(h.stats.atk >= 18 && h.stats.atk <= 26);
  }
});

test('all 3 interactive maps contain unique signature mechanics', () => {
  assert.deepEqual(MAP_THEME_IDS, ['stark_tower', 'hyperbolic_wasteland', 'hidden_leaf']);

  const stark = createArena('stark_tower');
  assert.ok(stark.platforms.some((p) => p.kind === 'glass_bridge' && p.destructible));
  assert.ok(stark.jumpPads.length >= 4);

  const waste = createArena('hyperbolic_wasteland');
  assert.ok(waste.energyRifts.length >= 2);
  assert.ok(waste.props.some((p) => p.kind === 'boulder'));

  const leaf = createArena('hidden_leaf');
  assert.ok(leaf.windCurrents.length >= 2);
  assert.ok(leaf.lanterns.length >= 6);
});

test('FFA, TDM 3v3, Energy Core, and Boss Raid initialize accurately', () => {
  const ffa = createInitialState('ironman', { mode: 'ffa', mapTheme: 'stark_tower' });
  assert.equal(ffa.fighters.length, 6);
  assert.equal(ffa.targetScore, 15);

  const tdm = createInitialState('goku', { mode: 'tdm', mapTheme: 'hyperbolic_wasteland' });
  const blue = tdm.fighters.filter((f) => f.team === 1).length;
  const red = tdm.fighters.filter((f) => f.team === 2).length;
  assert.equal(blue, 3);
  assert.equal(red, 3);

  const core = createInitialState('batman', { mode: 'core', mapTheme: 'hidden_leaf' });
  assert.equal(core.core.active, true);
  assert.equal(core.targetScore, 100);

  const boss = createInitialState('thor', { mode: 'boss', mapTheme: 'stark_tower' });
  assert.equal(boss.boss.active, true);
  assert.equal(boss.boss.wave, 1);
  spawnBossWave(boss, 3);
  const doomBoss = boss.fighters.find((f) => f.isBoss);
  assert.ok(doomBoss);
  assert.ok(doomBoss.maxHp >= 500);
});

test('TDM friendly fire is disabled', () => {
  const tdm = createInitialState('ironman', { mode: 'tdm', mapTheme: 'stark_tower' });
  const p1 = tdm.fighters.find((f) => f.id === 'p1')!;
  const ally = tdm.fighters.find((f) => f.team === 1 && f.id !== 'p1')!;
  ally.invulnTimer = 0;
  const before = ally.hp;
  applyDamage(tdm, ally, 50, p1.id);
  assert.equal(ally.hp, before);
});

test('Dr. Doom arcane bolt pierces shields', () => {
  const state = createInitialState('drdoom', { mode: 'ffa', mapTheme: 'stark_tower' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const enemy = state.fighters.find((f) => f.id !== 'p1')!;
  enemy.invulnTimer = 0;
  enemy.shieldHp = 50;
  const hpBefore = enemy.hp;
  applyDamage(state, enemy, 20, p1.id, { pierceShield: true });
  assert.equal(enemy.hp, hpBefore - 20);
  assert.equal(enemy.shieldHp, 50);
});

test('Naruto Shadow Clone Jutsu spawns 2 allied AI clones', () => {
  const state = createInitialState('naruto', { mode: 'ffa', mapTheme: 'hidden_leaf' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const input = emptyInput(p1.x + 200, p1.y);
  input.signaturePressed = true;
  stepSimulation(state, { p1: input }, FIXED_DT);
  const clones = state.fighters.filter((f) => f.isClone && f.cloneOwnerId === 'p1');
  assert.equal(clones.length, 2);
});

test('Goku flight consumes stamina and Ult charges cleanly to fire Kamehameha', () => {
  const state = createInitialState('goku', { mode: 'ffa', mapTheme: 'hyperbolic_wasteland' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const startStam = p1.stamina;
  const flyInput = emptyInput(p1.x + 200, p1.y - 100);
  flyInput.flyHeld = true;
  flyInput.moveY = -1;
  stepSimulation(state, { p1: flyInput }, FIXED_DT * 4);
  assert.ok(p1.stamina < startStam);

  p1.ultCharge = 100;
  const ultInput = emptyInput(p1.x + 300, p1.y);
  ultInput.ultPressed = true;
  stepSimulation(state, { p1: ultInput }, FIXED_DT);
  assert.equal(p1.ultCharge, 0);
  assert.ok(p1.ultChargeUpTimer > 0);
});

test('room code generator and normalizer format cleanly', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 6);
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.equal(normalizeRoomCode('ab-c 123!'), 'ABC123');
});

test('bots cannot instant-snap 180 degrees onto a target behind them', () => {
  const state = createInitialState('ironman', { mode: 'ffa', mapTheme: 'stark_tower' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const bot = state.fighters.find((f) => f.id !== 'p1')!;

  // Keep only p1 and one bot alive, with p1 directly behind bot
  for (const f of state.fighters) {
    if (f.id !== p1.id && f.id !== bot.id) f.alive = false;
  }
  bot.x = 800;
  bot.y = 500;
  bot.facing = 1;
  bot.aiAimAngle = 0;
  bot.aiTargetId = undefined;

  p1.x = 600;
  p1.y = 500;
  p1.vx = 0;
  p1.vy = 0;

  const input = computeBotInput(state, bot, FIXED_DT);
  const aimAngle = Math.atan2(input.aimY - bot.y, input.aimX - bot.x);
  // Bot started facing 0 rad; in one 60Hz tick it must barely rotate (< 0.1 rad), not snap to PI
  assert.ok(Math.abs(aimAngle) < 0.1, `expected gradual turn, got ${aimAngle.toFixed(3)} rad`);
  assert.equal(input.primaryHeld, false);
});

test('bots respect reaction delay on initial target lock', () => {
  const state = createInitialState('ironman', { mode: 'ffa', mapTheme: 'stark_tower' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const bot = state.fighters.find((f) => f.id !== 'p1')!;

  for (const f of state.fighters) {
    if (f.id !== p1.id && f.id !== bot.id) f.alive = false;
  }
  bot.x = 600;
  bot.y = 500;
  bot.facing = 1;
  bot.aiAimAngle = 0;
  bot.aiTargetId = undefined;

  // Place player directly in front and well within range
  p1.x = 800;
  p1.y = 500;
  p1.vx = 0;
  p1.vy = 0;

  const input = computeBotInput(state, bot, FIXED_DT);
  assert.equal(input.primaryHeld, false);
  assert.equal(input.signaturePressed, false);
  assert.ok((bot.aiReactionTimer ?? 0) > 0);
});

test('bots use burst/rest pacing and aim drift instead of 100% auto-fire', () => {
  const state = createInitialState('ironman', { mode: 'ffa', mapTheme: 'stark_tower' });
  const p1 = state.fighters.find((f) => f.id === 'p1')!;
  const bot = state.fighters.find((f) => f.id !== 'p1')!;

  for (const f of state.fighters) {
    if (f.id !== p1.id && f.id !== bot.id) f.alive = false;
  }
  bot.x = 600;
  bot.y = 500;
  bot.facing = 1;
  bot.aiAimAngle = 0;
  bot.aiTargetId = undefined;

  p1.x = 820;
  p1.y = 500;
  p1.vx = 0;
  p1.vy = 0;

  let firedTicks = 0;
  let pausedTicksAfterLock = 0;
  const aimErrors: number[] = [];

  for (let i = 0; i < 360; i++) {
    const input = computeBotInput(state, bot, FIXED_DT);
    const angle = Math.atan2(input.aimY - bot.y, input.aimX - bot.x);
    aimErrors.push(angle);
    if (input.primaryHeld) {
      firedTicks++;
    } else if ((bot.aiReactionTimer ?? 0) <= 0) {
      pausedTicksAfterLock++;
    }
  }

  assert.ok(firedTicks > 0, 'bot should fire during bursts once locked on');
  assert.ok(pausedTicksAfterLock > 0, 'bot should pause firing during rest cycles');

  const uniqueErrors = new Set(aimErrors.map((a) => a.toFixed(3)));
  assert.ok(uniqueErrors.size > 3, 'bot aim should drift rather than staying locked on 0.000 rad');
});

test('Solo, Duo, and Squad modes spawn expected team sizes across modes', () => {
  const ffaSolo = createInitialState('ironman', { mode: 'ffa', teamSize: 'solo', mapTheme: 'stark_tower' });
  assert.equal(ffaSolo.fighters.length, 6);
  assert.ok(ffaSolo.fighters.every((f) => f.team === 0));

  const ffaDuo = createInitialState('ironman', { mode: 'ffa', teamSize: 'duo', mapTheme: 'stark_tower' });
  assert.equal(ffaDuo.fighters.filter((f) => f.team === 1).length, 2);
  assert.equal(ffaDuo.fighters.filter((f) => f.team === 2).length, 2);

  const ffaSquad = createInitialState('ironman', { mode: 'ffa', teamSize: 'squad', mapTheme: 'stark_tower' });
  assert.equal(ffaSquad.fighters.filter((f) => f.team === 1).length, 3);
  assert.equal(ffaSquad.fighters.filter((f) => f.team === 2).length, 3);

  const tdmSolo = createInitialState('goku', { mode: 'tdm', teamSize: 'solo', mapTheme: 'hyperbolic_wasteland' });
  assert.equal(tdmSolo.fighters.filter((f) => f.team === 1).length, 1);
  assert.equal(tdmSolo.fighters.filter((f) => f.team === 2).length, 1);

  const bossSolo = createInitialState('thor', { mode: 'boss', teamSize: 'solo', mapTheme: 'hidden_leaf' });
  assert.equal(bossSolo.fighters.filter((f) => f.team === 1).length, 1);

  const bossSquad = createInitialState('thor', { mode: 'boss', teamSize: 'squad', mapTheme: 'hidden_leaf' });
  assert.equal(bossSquad.fighters.filter((f) => f.team === 1).length, 3);
});

test('Duo teammates cannot damage each other in FFA or Energy Core', () => {
  const coreDuo = createInitialState('ironman', { mode: 'core', teamSize: 'duo', mapTheme: 'hidden_leaf' });
  const p1 = coreDuo.fighters.find((f) => f.id === 'p1')!;
  const ally = coreDuo.fighters.find((f) => f.team === 1 && f.id !== 'p1')!;
  ally.invulnTimer = 0;
  const before = ally.hp;
  applyDamage(coreDuo, ally, 45, p1.id);
  assert.equal(ally.hp, before);

  // Bot must not lock onto its teammate
  for (const f of coreDuo.fighters) {
    if (f.id !== p1.id && f.id !== ally.id) f.alive = false;
  }
  const botInput = computeBotInput(coreDuo, ally, FIXED_DT);
  assert.equal(botInput.primaryHeld, false);
  assert.equal(ally.aiTargetId, undefined);
});

test('matchmaking target counts and labels match Solo, Duo, and Squad', () => {
  assert.equal(getTargetPlayerCount('ffa', 'solo'), 6);
  assert.equal(getTargetPlayerCount('ffa', 'duo'), 4);
  assert.equal(getTargetPlayerCount('ffa', 'squad'), 6);
  assert.equal(getTargetPlayerCount('tdm', 'solo'), 2);
  assert.equal(getTargetPlayerCount('boss', 'squad'), 3);
  assert.equal(getTeamSizeLabel('tdm', 'duo'), '2v2 Duo');
  assert.equal(getTeamSizeLabel('ffa', 'solo'), '6 FFA');
});

test('8-tier rank snapshots map RP boundaries cleanly from Bronze III to Mythic', () => {
  assert.equal(getRankFromRp(0).label, 'Bronze III');
  assert.equal(getRankFromRp(600).label, 'Silver III');
  assert.equal(getRankFromRp(1400).tier, 'gold');
  assert.equal(getRankFromRp(2400).tier, 'platinum');
  assert.equal(getRankFromRp(3600).tier, 'diamond');
  assert.equal(getRankFromRp(5000).tier, 'master');
  assert.equal(getRankFromRp(6600).label, 'Grandmaster');
  assert.equal(getRankFromRp(8500).label, 'Mythic');
  assert.equal(getRankFromRp(9999).isMaxTier, true);
  assert.equal(getRankFromRp(-50).rp, 0);
});

test('calculateMatchRp handles victory promotion, defeat entry fee, and 0 RP floor', () => {
  const promo = calculateMatchRp({
    currentRp: 580,
    mode: 'ffa',
    phase: 'victory',
    placement: 1,
    kills: 4,
    damageDealt: 600,
    coreScore: 0,
    waveReached: 0,
    winStreak: 2,
  });
  assert.ok(promo.delta > 0);
  assert.equal(promo.promoted, true);
  assert.equal(promo.newRank.tier, 'silver');

  const floorCheck = calculateMatchRp({
    currentRp: -10,
    mode: 'ffa',
    phase: 'defeat',
    placement: 6,
    kills: 0,
    damageDealt: 0,
    coreScore: 0,
    waveReached: 0,
    winStreak: 0,
  });
  assert.equal(floorCheck.newRp, 0);

  const silverLoss = calculateMatchRp({
    currentRp: 605,
    mode: 'ffa',
    phase: 'defeat',
    placement: 6,
    kills: 0,
    damageDealt: 0,
    coreScore: 0,
    waveReached: 0,
    winStreak: 0,
  });
  assert.equal(silverLoss.demoted, true);
  assert.equal(silverLoss.newRp, 599);

  const highLoss = calculateMatchRp({
    currentRp: 5200,
    mode: 'tdm',
    phase: 'defeat',
    placement: 2,
    kills: 0,
    damageDealt: 0,
    coreScore: 0,
    waveReached: 0,
    winStreak: 0,
  });
  assert.ok(highLoss.delta < 0, 'Master defeat with 0 KOs should lose RP due to entry fee');
});

test('bot difficulty scales monotonically from Bronze to Mythic', () => {
  const bronze = getBotDifficultyForRp(100);
  const gold = getBotDifficultyForRp(1600);
  const mythic = getBotDifficultyForRp(9000);

  assert.ok(bronze.reactionMin > gold.reactionMin && gold.reactionMin > mythic.reactionMin);
  assert.ok(bronze.baseAimError > gold.baseAimError && gold.baseAimError > mythic.baseAimError);
  assert.ok(bronze.turnRate < gold.turnRate && gold.turnRate < mythic.turnRate);
  assert.ok(bronze.telegraphDodgeChance < mythic.telegraphDodgeChance);
  assert.ok(bronze.pickupSeekRange < mythic.pickupSeekRange);
});

test('validateUsername, title unlocks, and matchmaking RP bracket behave accurately', () => {
  assert.equal(validateUsername('KairoX_99').ok, true);
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('bad name').ok, false);
  assert.equal(validateUsername('a'.repeat(17)).ok, false);
  assert.equal(validateUsername('No!Symbols').ok, false);

  const mythicTitle = PLAYER_TITLES.find((t) => t.id === 'mythic')!;
  assert.equal(isTitleUnlocked(mythicTitle, { peakRp: 1200, wins: 2, kills: 10 }), false);
  assert.equal(isTitleUnlocked(mythicTitle, { peakRp: 8600, wins: 20, kills: 120 }), true);

  const b0 = getMatchmakingRpBand(1500, 0);
  const b3 = getMatchmakingRpBand(1500, 3);
  const b5 = getMatchmakingRpBand(1500, 5);
  assert.ok(b0.spread < b3.spread && b3.spread < b5.spread);
});

test('ranked match initialization stamps lobby rank and player username into HUD', () => {
  const state = createInitialState('ironman', {
    mode: 'ffa',
    mapTheme: 'stark_tower',
    lobbyRankRp: 2600,
    playerUsername: 'NovaAce',
  });
  const hud = buildHudSnapshot(state);
  assert.equal(hud.lobbyRankLabel, getRankFromRp(2600).label);
  assert.equal(hud.playerUsername, 'NovaAce');
  assert.equal(
    state.fighters.every((f) => Math.abs((f.rankRp ?? 0) - 2600) <= 120),
    true
  );
});

test('BOT_NAME_POOL has 1000+ strictly unique fake names and pickUniqueBotNames excludes real players', () => {
  assert.ok(BOT_NAME_POOL.length >= 1000, `Expected >=1000 bot names, got ${BOT_NAME_POOL.length}`);
  const lowerSet = new Set(BOT_NAME_POOL.map((n) => n.toLowerCase()));
  assert.equal(lowerSet.size, BOT_NAME_POOL.length, 'Bot name pool must not contain case-insensitive duplicates');

  const sampleA = pickUniqueBotNames(16, 42, ['NovaAce', BOT_NAME_POOL[0]]);
  assert.equal(sampleA.length, 16);
  assert.equal(new Set(sampleA.map((n) => n.toLowerCase())).size, 16);
  assert.equal(sampleA.includes('NovaAce'), false);
  assert.equal(sampleA.includes(BOT_NAME_POOL[0]), false);

  const sampleB = pickUniqueBotNames(6, 999, ['NovaAce']);
  assert.equal(new Set(sampleB).size, 6);
  assert.notDeepEqual(sampleA.slice(0, 6), sampleB);
});

test('matches assign unique fake names to bots and spawn remote online friends with real usernames', () => {
  const ffa = createInitialState('ironman', {
    mode: 'ffa',
    teamSize: 'solo',
    mapTheme: 'stark_tower',
    mapSeed: 777,
    playerUsername: 'AcePlayer',
  });
  const names = ffa.fighters.map((f) => f.name.toLowerCase());
  assert.equal(new Set(names).size, ffa.fighters.length);

  const duel = createInitialState('goku', {
    mode: 'tdm',
    teamSize: 'solo',
    mapTheme: 'hyperbolic_wasteland',
    mapSeed: 123,
    playerUsername: 'HostHero',
    localTeam: 1,
    onlineMatch: true,
    remotePeers: [{ uid: 'friend1', username: 'FriendPro', heroId: 'vegeta', team: 2, rp: 1400 }],
  });
  assert.equal(duel.onlineMatch, true);
  assert.equal(duel.fighters.length, 2);
  const friend = duel.fighters.find((f) => f.isRemote);
  assert.ok(friend);
  assert.equal(friend.name, 'FriendPro');
  assert.equal(friend.team, 2);
  assert.equal(friend.remoteUid, 'friend1');

  const squadVsSquad = createInitialState('naruto', {
    mode: 'tdm',
    teamSize: 'squad',
    mapTheme: 'hidden_leaf',
    mapSeed: 555,
    playerUsername: 'LeaderX',
    localTeam: 1,
    onlineMatch: true,
    remotePeers: [{ uid: 'ally1', username: 'MateOne', heroId: 'spiderman', team: 1, rp: 1200 }],
  });
  assert.equal(squadVsSquad.fighters.filter((f) => f.team === 1).length, 3);
  assert.equal(squadVsSquad.fighters.filter((f) => f.team === 2).length, 3);
  assert.equal(new Set(squadVsSquad.fighters.map((f) => f.name.toLowerCase())).size, 6);
});

