import { useEffect, useState } from 'react';
import { Award, Cloud, Flame, History, Shield, Swords, Trophy, TrendingUp } from 'lucide-react';
import { getMapTheme } from '../game/arena';
import { getHero } from '../game/heroes';
import type { LeaderboardEntry, PlayerProfile } from '../game/profileStore';
import {
  CURRENT_SEASON_NAME,
  getRankFromRp,
  RANK_TIERS,
  type LocalMatchHistoryItem,
} from '../game/ranks';
import { HeroPortrait } from './HeroPortrait';
import { RankBadge } from './RankBadge';

interface RankPanelProps {
  profile: PlayerProfile;
  matches: LocalMatchHistoryItem[];
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  onRefreshLeaderboard: () => void;
  onSignIn: () => void;
}

const MODE_SHORT: Record<LocalMatchHistoryItem['mode'], string> = {
  ffa: 'FFA',
  tdm: 'TDM',
  core: 'CORE',
  boss: 'RAID',
};

export function RankPanel({
  profile,
  matches,
  leaderboard,
  leaderboardLoading,
  onRefreshLeaderboard,
  onSignIn,
}: RankPanelProps) {
  const [subTab, setSubTab] = useState<'career' | 'leaderboard'>('career');
  const rank = getRankFromRp(profile.rp);
  const peakRank = getRankFromRp(profile.peakRp);
  const winRate = profile.matches > 0 ? Math.round((profile.wins / profile.matches) * 100) : 0;
  const kd = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : String(profile.kills);
  const favHero = getHero(profile.favoriteHero);

  useEffect(() => {
    if (subTab === 'leaderboard' && profile.isCloudSynced) {
      onRefreshLeaderboard();
    }
  }, [subTab, profile.isCloudSynced, onRefreshLeaderboard]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 max-w-[1360px] w-full mx-auto overflow-y-auto roster-scroll pb-4">
      {/* Season Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow-sm rounded-xl shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-[#facc15] shrink-0" />
          <div className="min-w-0">
            <div className="font-display font-bold uppercase text-sm sm:text-lg text-[#facc15] leading-none truncate">
              {CURRENT_SEASON_NAME}
            </div>
            <div className="hidden sm:block [@media(max-height:480px)]:hidden text-[10px] text-slate-300 mt-0.5 truncate">
              Bots &amp; online matchmaking scale automatically with your Rank RP
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-[#020617] border-2 border-[#0c0b16] rounded-lg p-1">
          <button
            type="button"
            onClick={() => setSubTab('career')}
            className={`px-3 py-1 rounded text-xs font-bold uppercase cursor-pointer flex items-center gap-1.5 ${
              subTab === 'career' ? 'bg-[#facc15] text-[#0c0b16]' : 'text-slate-300 hover:bg-[#1e293b]'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            My Rank
          </button>
          <button
            type="button"
            onClick={() => setSubTab('leaderboard')}
            className={`px-3 py-1 rounded text-xs font-bold uppercase cursor-pointer flex items-center gap-1.5 ${
              subTab === 'leaderboard' ? 'bg-sky-400 text-[#0c0b16]' : 'text-slate-300 hover:bg-[#1e293b]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Leaderboard
          </button>
        </div>
      </div>

      {subTab === 'career' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* LEFT: Current Rank Crest + Division Progress + Stats */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <section
              className="relative p-4 sm:p-5 bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl overflow-hidden"
              style={{
                background: `linear-gradient(155deg, ${rank.tierDef.bgTint} 0%, rgba(11,17,32,0.96) 55%, rgba(2,6,23,0.98) 100%)`,
              }}
            >
              <div
                className="absolute top-0 left-0 right-0 h-1.5"
                style={{ backgroundColor: rank.tierDef.primary }}
              />
              <div className="flex items-center gap-4">
                <RankBadge
                  tier={rank.tier}
                  divisionRoman={rank.divisionRoman}
                  size={84}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                    Current Rank
                  </div>
                  <div
                    className="font-display font-bold uppercase text-3xl sm:text-4xl leading-none mt-0.5 comic-text-stroke-sm"
                    style={{ color: rank.tierDef.primary }}
                  >
                    {rank.label}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="font-mono-num text-base font-bold text-white">
                      {profile.rp.toLocaleString()} RP
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-[#020617] border border-slate-700 rounded text-slate-300">
                      Entry: {rank.tierDef.entryFee === 0 ? 'FREE' : `-${rank.tierDef.entryFee} RP`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Division Progress Bar */}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-300">
                    {rank.isMaxTier ? 'Top Tier Active' : `${rank.rpToNext} RP to next division`}
                  </span>
                  <span className="font-mono-num" style={{ color: rank.tierDef.primary }}>
                    {rank.progressPct}%
                  </span>
                </div>
                <div className="h-3.5 bg-[#020617] border-2 border-[#0c0b16] rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.max(4, rank.progressPct)}%`,
                      backgroundColor: rank.tierDef.primary,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                  <span>{rank.divisionStartRp.toLocaleString()} RP</span>
                  <span>Peak: {peakRank.label} ({profile.peakRp.toLocaleString()})</span>
                  <span>{rank.isMaxTier ? 'MAX' : `${rank.divisionEndRp.toLocaleString()} RP`}</span>
                </div>
              </div>
            </section>

            {/* Career Combat Stats Grid */}
            <section className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl">
              <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300 mb-2.5 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-[#facc15]" />
                Season Career Stats
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                {[
                  { label: 'Matches', val: profile.matches, color: '#f8fafc' },
                  { label: 'Wins / Win %', val: `${profile.wins} (${winRate}%)`, color: '#22c55e' },
                  { label: 'Total KOs', val: profile.kills, color: '#facc15' },
                  { label: 'K/D Ratio', val: kd, color: '#38bdf8' },
                  { label: 'Total Damage', val: profile.damageDealt.toLocaleString(), color: '#fb923c' },
                  { label: 'Win Streak', val: `${profile.winStreak} (Best ${profile.bestStreak})`, color: '#c084fc' },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="p-2.5 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg"
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400">{s.label}</div>
                    <div className="font-mono-num text-base font-bold mt-0.5 truncate" style={{ color: s.color }}>
                      {s.val}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 p-2.5 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <HeroPortrait heroId={profile.favoriteHero} size={36} />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Most Played</div>
                    <div className="font-display font-bold text-sm text-white">{favHero.name}</div>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-[#020617] border border-slate-700 text-slate-200 flex items-center gap-1">
                  <Cloud className={`w-3 h-3 ${profile.isCloudSynced ? 'text-emerald-400' : 'text-amber-400'}`} />
                  {profile.isCloudSynced ? 'Cloud Saved' : 'Local Save'}
                </span>
              </div>
            </section>
          </div>

          {/* RIGHT: 8-Tier Rank Ladder + Recent Match History */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Full 8-Tier Rank Ladder */}
            <section className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl">
              <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300 mb-2.5 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-sky-400" />
                Rank Ladder &amp; Bot Scaling
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {RANK_TIERS.map((t) => {
                  const isCurrent = t.id === rank.tier;
                  const unlocked = profile.peakRp >= t.minRp;
                  return (
                    <div
                      key={t.id}
                      className={`p-2 rounded-lg border-[2px] flex flex-col items-center text-center transition-transform ${
                        isCurrent
                          ? 'bg-[#1e293b] border-[#facc15] comic-shadow-sm -translate-y-0.5'
                          : unlocked
                            ? 'bg-[#0f172a] border-slate-600'
                            : 'bg-[#020617]/80 border-[#0c0b16] opacity-70'
                      }`}
                    >
                      <RankBadge tier={t.id} size={40} />
                      <div
                        className="font-display font-bold uppercase text-xs mt-1 leading-none"
                        style={{ color: t.primary }}
                      >
                        {t.name}
                      </div>
                      <div className="font-mono-num text-[9px] text-slate-400 mt-0.5">
                        {t.minRp.toLocaleString()}+ RP
                      </div>
                      <div className="text-[9px] text-slate-300 mt-0.5 truncate w-full">
                        {t.entryFee === 0 ? 'No Fee' : `-${t.entryFee} Fee`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Recent Match History */}
            <section className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl flex-1 min-h-[180px] flex flex-col">
              <div className="flex items-center justify-between mb-2.5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#facc15]" />
                  Recent Match History ({matches.length})
                </div>
                <span className="text-[10px] text-slate-400">Latest 20</span>
              </div>

              {matches.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-6 text-center text-slate-400 text-xs">
                  <Flame className="w-7 h-7 text-slate-600 mb-1.5" />
                  No matches recorded yet. Finish a match to earn RP and build your rank history!
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[260px] overflow-y-auto roster-scroll pr-1">
                  {matches.map((m) => {
                    const isWin = m.outcome === 'victory';
                    const hero = getHero(m.heroId);
                    const map = getMapTheme(m.mapTheme);
                    return (
                      <div
                        key={m.id}
                        className="px-2.5 py-2 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <HeroPortrait heroId={m.heroId} size={32} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  isWin ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {isWin ? 'WIN' : 'LOSS'}
                              </span>
                              <span className="font-display font-bold text-xs text-white truncate">
                                {hero.name} · {MODE_SHORT[m.mode]}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {map.shortName} · #{m.placement} · {m.kills} KO / {m.deaths} D · {m.lobbyRankLabel}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`font-mono-num text-sm font-bold ${
                              m.rpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {m.rpDelta >= 0 ? `+${m.rpDelta}` : m.rpDelta} RP
                          </div>
                          <div className="font-mono-num text-[9px] text-slate-400">
                            {m.rpAfter.toLocaleString()} RP
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* GLOBAL LEADERBOARD */
        <section className="p-4 bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl flex-1 flex flex-col gap-3">
          {!profile.isCloudSynced ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center gap-3">
              <Trophy className="w-10 h-10 text-[#facc15]" />
              <h3 className="font-display font-bold uppercase text-2xl text-white">
                Global Ranked Leaderboard
              </h3>
              <p className="text-xs text-slate-300 max-w-md">
                Sign in with Google to save your RP in the cloud and compete against real Battle-World players worldwide.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-6 py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-display font-bold uppercase text-lg border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer"
              >
                Sign In With Google
              </button>
            </div>
          ) : leaderboardLoading ? (
            <div className="py-12 text-center text-sm font-bold text-slate-300">
              Loading global standings...
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No ranked players synced yet. Be the first on the board!
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto roster-scroll max-h-[500px] pr-1">
              {leaderboard.map((entry, idx) => {
                const pos = idx + 1;
                const entryRank = getRankFromRp(entry.rp);
                return (
                  <div
                    key={entry.uid}
                    className={`px-3 py-2 rounded-lg border-2 flex items-center justify-between gap-2 ${
                      entry.isMe
                        ? 'bg-[#1e293b] border-[#facc15]'
                        : pos <= 3
                          ? 'bg-[#131d33] border-slate-600'
                          : 'bg-[#0f172a] border-[#0c0b16]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 text-center font-mono-num font-bold text-sm shrink-0 ${
                          pos === 1
                            ? 'text-[#facc15]'
                            : pos === 2
                              ? 'text-slate-200'
                              : pos === 3
                                ? 'text-amber-500'
                                : 'text-slate-400'
                        }`}
                      >
                        #{pos}
                      </span>
                      <HeroPortrait heroId={entry.avatarHero} size={34} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {entry.username}
                          </span>
                          <span className="font-mono-num text-[10px] text-slate-400">
                            #{entry.tag}
                          </span>
                          {entry.isMe && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-[#facc15] text-[#0c0b16] rounded">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {entry.title} · {entry.wins}W / {entry.matches}M · {entry.kills} KOs
                        </div>
                      </div>
                    </div>
                    <RankBadge
                      tier={entryRank.tier}
                      divisionRoman={entryRank.divisionRoman}
                      size={32}
                      showLabel
                      rp={entry.rp}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
