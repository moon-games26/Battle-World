import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const accounts = pgTable(
  'accounts',
  {
    uid: text('uid').primaryKey(), // Generated server-side account ID (acc_* or gst_*)
    loginNameLower: text('login_name_lower').unique(), // Lowercase username for permanent accounts
    emailLower: text('email_lower').unique(), // Optional lowercase email for permanent accounts
    passwordHash: text('password_hash'), // scrypt salt:hash (null for guest accounts)
    isGuest: boolean('is_guest').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('accounts_guest_created_idx').on(table.isGuest, table.createdAt)]
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    tokenHash: text('token_hash').primaryKey(), // SHA-256 hex of raw Bearer/cookie token
    uid: text('uid')
      .notNull()
      .references(() => accounts.uid, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('auth_sessions_uid_idx').on(table.uid),
    index('auth_sessions_expires_idx').on(table.expiresAt),
  ]
);

export const profiles = pgTable(
  'profiles',
  {
    uid: text('uid').primaryKey(), // Account UID from PostgreSQL accounts table
    username: text('username').notNull(),
    usernameLower: text('username_lower').notNull().unique(),
    tag: text('tag').notNull(),
    avatarHero: text('avatar_hero').notNull().default('ironman'),
    title: text('title').notNull().default('Rookie Brawler'),
    bannerColor: text('banner_color').notNull().default('#facc15'),
    rp: integer('rp').notNull().default(0),
    peakRp: integer('peak_rp').notNull().default(0),
    tier: text('tier').notNull().default('bronze'),
    wins: integer('wins').notNull().default(0),
    matches: integer('matches').notNull().default(0),
    kills: integer('kills').notNull().default(0),
    deaths: integer('deaths').notNull().default(0),
    damageDealt: integer('damage_dealt').notNull().default(0),
    winStreak: integer('win_streak').notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    favoriteHero: text('favorite_hero').notNull().default('ironman'),
    season: integer('season').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_season_rp_idx').on(table.season, table.rp)]
);

export const friends = pgTable(
  'friends',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    friendUid: text('friend_uid')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    status: text('status').notNull(), // 'accepted' | 'pending_out' | 'pending_in'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('friends_owner_friend_uidx').on(table.ownerUid, table.friendUid),
    index('friends_owner_idx').on(table.ownerUid),
  ]
);

export const matchRecords = pgTable(
  'match_records',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    mode: text('mode').notNull(),
    teamSize: text('team_size').notNull(),
    mapTheme: text('map_theme').notNull(),
    heroId: text('hero_id').notNull(),
    outcome: text('outcome').notNull(), // 'victory' | 'defeat'
    kills: integer('kills').notNull().default(0),
    deaths: integer('deaths').notNull().default(0),
    damageDealt: integer('damage_dealt').notNull().default(0),
    placement: integer('placement').notNull().default(1),
    rpDelta: integer('rp_delta').notNull().default(0),
    rpAfter: integer('rp_after').notNull().default(0),
    tierAfter: text('tier_after').notNull().default('bronze'),
    lobbyRankLabel: text('lobby_rank_label').notNull().default('Bronze III'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('match_records_owner_created_idx').on(table.ownerUid, table.createdAt)]
);

export const onlineRooms = pgTable('online_rooms', {
  roomCode: text('room_code').primaryKey(),
  hostUid: text('host_uid').notNull(),
  mode: text('mode').notNull().default('tdm'),
  teamSize: text('team_size').notNull().default('solo'),
  mapTheme: text('map_theme').notNull().default('stark_tower'),
  status: text('status').notNull().default('waiting'), // 'waiting' | 'playing' | 'finished'
  seed: integer('seed').notNull().default(1000),
  maxPlayers: integer('max_players').notNull().default(2),
  playerCount: integer('player_count').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roomPlayers = pgTable(
  'room_players',
  {
    roomCode: text('room_code')
      .notNull()
      .references(() => onlineRooms.roomCode, { onDelete: 'cascade' }),
    uid: text('uid').notNull(),
    username: text('username').notNull(),
    tag: text('tag').notNull(),
    heroId: text('hero_id').notNull().default('ironman'),
    team: integer('team').notNull().default(1),
    rp: integer('rp').notNull().default(0),
    ready: boolean('ready').notNull().default(true),
    isHost: boolean('is_host').notNull().default(false),
    x: doublePrecision('x').notNull().default(280),
    y: doublePrecision('y').notNull().default(620),
    vx: doublePrecision('vx').notNull().default(0),
    vy: doublePrecision('vy').notNull().default(0),
    aimAngle: doublePrecision('aim_angle').notNull().default(0),
    facing: integer('facing').notNull().default(1),
    hp: integer('hp').notNull().default(120),
    maxHp: integer('max_hp').notNull().default(120),
    shieldHp: integer('shield_hp').notNull().default(0),
    alive: boolean('alive').notNull().default(true),
    pose: text('pose').notNull().default('idle'),
    kills: integer('kills').notNull().default(0),
    deaths: integer('deaths').notNull().default(0),
    primaryHeld: boolean('primary_held').notNull().default(false),
    sigSeq: integer('sig_seq').notNull().default(0),
    ultSeq: integer('ult_seq').notNull().default(0),
    dashSeq: integer('dash_seq').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.roomCode, table.uid] })]
);

export const rtcSignals = pgTable(
  'rtc_signals',
  {
    id: serial('id').primaryKey(),
    roomCode: text('room_code')
      .notNull()
      .references(() => onlineRooms.roomCode, { onDelete: 'cascade' }),
    fromUid: text('from_uid').notNull(),
    toUid: text('to_uid').notNull(),
    kind: text('kind').notNull(), // 'offer' | 'answer' | 'ice'
    payload: text('payload').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('rtc_signals_room_to_idx').on(table.roomCode, table.toUid, table.id)]
);
