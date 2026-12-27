import { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { HERO_IDS } from '../game/heroes';
import type { FriendRecord, PlayerProfile } from '../game/profileStore';
import {
  BANNER_ACCENTS,
  getRankFromRp,
  isTitleUnlocked,
  PLAYER_TITLES,
  validateUsername,
} from '../game/ranks';
import type { HeroId } from '../game/types';
import { HeroPortrait } from './HeroPortrait';
import { RankBadge } from './RankBadge';

interface FriendsPanelProps {
  profile: PlayerProfile;
  friends: FriendRecord[];
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveIdentity: (updates: {
    username: string;
    avatarHero: HeroId;
    title: string;
    bannerColor: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSearchAndAddFriend: (rawUsername: string) => Promise<{ ok: boolean; message: string }>;
  onAcceptFriend: (friendUid: string) => void;
  onRemoveFriend: (friendUid: string) => void;
  onInviteFriend: (friend: FriendRecord) => void;
}

export function FriendsPanel({
  profile,
  friends,
  authBusy,
  onSignIn,
  onSignOut,
  onSaveIdentity,
  onSearchAndAddFriend,
  onAcceptFriend,
  onRemoveFriend,
  onInviteFriend,
}: FriendsPanelProps) {
  const [draftName, setDraftName] = useState(profile.username);
  const [draftHero, setDraftHero] = useState<HeroId>(profile.avatarHero);
  const [draftTitle, setDraftTitle] = useState(profile.title);
  const [draftColor, setDraftColor] = useState(profile.bannerColor);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const [mobileSection, setMobileSection] = useState<'friends' | 'profile'>('friends');

  const rank = getRankFromRp(profile.rp);
  const incoming = friends.filter((f) => f.status === 'pending_in');
  const accepted = friends.filter((f) => f.status === 'accepted');
  const outgoing = friends.filter((f) => f.status === 'pending_out');

  const handleSave = async () => {
    const check = validateUsername(draftName);
    if (!check.ok) {
      setSaveFeedback({ ok: false, msg: check.error || 'Invalid username.' });
      return;
    }
    setSaving(true);
    setSaveFeedback(null);
    const res = await onSaveIdentity({
      username: draftName,
      avatarHero: draftHero,
      title: draftTitle,
      bannerColor: draftColor,
    });
    setSaving(false);
    setSaveFeedback(
      res.ok ? { ok: true, msg: 'Profile saved!' } : { ok: false, msg: res.error || 'Save failed.' }
    );
  };

  const handleAddFriend = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setFriendFeedback(null);
    const res = await onSearchAndAddFriend(searchQuery);
    setSearching(false);
    setFriendFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) setSearchQuery('');
  };

  const handleCopyTag = () => {
    void navigator.clipboard?.writeText(`${profile.username}#${profile.tag}`);
    setCopiedTag(true);
    setTimeout(() => setCopiedTag(false), 1600);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-3.5 max-w-[1360px] w-full mx-auto overflow-y-auto roster-scroll pb-4">
      {/* Mobile-only clean section switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] rounded-xl shrink-0">
        <button
          type="button"
          onClick={() => setMobileSection('friends')}
          className={`h-9 rounded-lg font-display font-bold uppercase text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileSection === 'friends'
              ? 'bg-[#facc15] text-[#0c0b16]'
              : 'text-slate-300 hover:bg-[#1e293b]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Friends{incoming.length > 0 ? ` (${incoming.length})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('profile')}
          className={`h-9 rounded-lg font-display font-bold uppercase text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileSection === 'profile'
              ? 'bg-sky-400 text-[#0c0b16]'
              : 'text-slate-300 hover:bg-[#1e293b]'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          My Profile
        </button>
      </div>

      {/* LEFT: Player Battle Card, Username Editor & Cloud Account */}
      <section className={`${mobileSection === 'profile' ? 'flex' : 'hidden lg:flex'} lg:col-span-5 flex-col gap-3`}>
        {/* Live Battle Card Preview */}
        <div
          className="relative p-4 bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${draftColor}2e 0%, rgba(11,17,32,0.97) 58%, rgba(2,6,23,0.99) 100%)`,
          }}
        >
          <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: draftColor }} />
          <div className="flex items-center gap-3">
            <div
              className="p-1 rounded-xl border-[3px] border-[#0c0b16] bg-[#020617] shrink-0"
              style={{ boxShadow: `0 0 12px ${draftColor}44` }}
            >
              <HeroPortrait heroId={draftHero} size={62} animated />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-display font-bold uppercase text-xl text-white leading-none truncate">
                  {draftName || 'AceBrawler'}
                </span>
                <span className="font-mono-num text-xs text-slate-300">#{profile.tag}</span>
                <button
                  type="button"
                  onClick={handleCopyTag}
                  aria-label="Copy player tag"
                  className="p-1 bg-[#1e293b] hover:bg-[#334155] border border-[#0c0b16] rounded text-slate-200 cursor-pointer"
                >
                  {copiedTag ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
              <div className="text-[11px] font-bold mt-0.5 truncate" style={{ color: draftColor }}>
                {draftTitle}
              </div>
              <div className="flex items-center gap-2 mt-1.5">
                <RankBadge tier={rank.tier} divisionRoman={rank.divisionRoman} size={24} />
                <span className="font-mono-num text-xs font-bold text-white">
                  {rank.label} · {profile.rp.toLocaleString()} RP
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Username / Avatar / Title Editor */}
        <div className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
            Customize Player Profile
          </div>

          <label className="block text-[10px] font-bold uppercase text-slate-400">
            Username (3–16 chars, unique online)
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value.slice(0, 16))}
              maxLength={16}
              className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded text-sm text-white focus:outline-none focus:border-[#facc15]"
              placeholder="Enter callsign..."
            />
          </label>

          {/* Avatar Hero Picker */}
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Avatar Fighter</div>
            <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
              {HERO_IDS.map((hid) => (
                <button
                  key={hid}
                  type="button"
                  onClick={() => setDraftHero(hid)}
                  aria-label={`Use ${hid} avatar`}
                  className={`p-1 rounded-lg border-2 flex items-center justify-center cursor-pointer ${
                    draftHero === hid ? 'bg-[#1e293b] border-[#facc15]' : 'bg-[#020617] border-[#0c0b16] opacity-75 hover:opacity-100'
                  }`}
                >
                  <HeroPortrait heroId={hid} size={28} />
                </button>
              ))}
            </div>
          </div>

          {/* Unlocked Title Picker */}
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Player Title</div>
            <select
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full h-9 px-2.5 bg-[#020617] border-2 border-[#0c0b16] rounded text-xs font-bold text-white focus:outline-none focus:border-[#facc15]"
            >
              {PLAYER_TITLES.map((t) => {
                const unlocked = isTitleUnlocked(t, profile);
                return (
                  <option key={t.id} value={t.label} disabled={!unlocked}>
                    {unlocked ? t.label : `🔒 ${t.label} (${t.unlockHint})`}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Banner Accent Swatches */}
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Banner Accent</div>
            <div className="flex items-center gap-2 flex-wrap">
              {BANNER_ACCENTS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setDraftColor(col)}
                  aria-label={`Banner color ${col}`}
                  className={`w-6 h-6 rounded border-2 cursor-pointer ${
                    draftColor === col ? 'border-white scale-110' : 'border-[#0c0b16]'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          {saveFeedback && (
            <div
              className={`text-xs font-bold ${
                saveFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {saveFeedback.msg}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="w-full py-2.5 bg-[#facc15] hover:bg-[#fde047] disabled:opacity-60 text-[#0c0b16] font-display font-bold uppercase text-lg border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>

        {/* Account & Cloud Saving Status */}
        <div className="p-3.5 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow-sm rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Cloud className={`w-5 h-5 shrink-0 ${profile.isCloudSynced ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {profile.isCloudSynced ? 'Cloud Saving Active' : 'Local Guest Save'}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {profile.isCloudSynced
                  ? 'Synced across devices & global ranks'
                  : 'Sign in to sync RP, username & friends'}
              </div>
            </div>
          </div>
          {profile.isCloudSynced ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="px-3 py-1.5 bg-[#1e293b] hover:bg-rose-900 border-2 border-[#0c0b16] rounded text-xs font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 border-2 border-[#0c0b16] rounded text-xs font-bold text-[#0c0b16] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              {authBusy ? '...' : 'Google Sign In'}
            </button>
          )}
        </div>
      </section>

      {/* RIGHT: Add Friend, Requests & Friends Roster */}
      <section className={`${mobileSection === 'friends' ? 'flex' : 'hidden lg:flex'} lg:col-span-7 flex-col gap-3`}>
        {/* Search & Add Friend */}
        <div className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display font-bold uppercase text-xl text-white flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-sky-400" />
              Add Friend
            </div>
            <span className="text-[10px] font-bold uppercase text-slate-400">
              Your Tag: {profile.username}#{profile.tag}
            </span>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddFriend();
                }}
                placeholder="Search username (e.g. KairoX)..."
                className="w-full h-10 pl-9 pr-3 bg-[#020617] border-2 border-[#0c0b16] rounded-lg text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleAddFriend()}
              disabled={searching || !searchQuery.trim()}
              className="px-4 h-10 bg-sky-400 hover:bg-sky-300 disabled:opacity-55 text-[#0c0b16] font-display font-bold uppercase text-sm border-[3px] border-[#0c0b16] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {searching ? '...' : 'Add'}
            </button>
          </div>
          {friendFeedback && (
            <div
              className={`text-xs font-bold ${
                friendFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {friendFeedback.msg}
            </div>
          )}
        </div>

        {/* Incoming Friend Requests */}
        {incoming.length > 0 && (
          <div className="p-4 bg-[#0b1120]/94 border-[3px] border-[#facc15] comic-shadow rounded-xl space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#facc15] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              Incoming Requests ({incoming.length})
            </div>
            {incoming.map((f) => {
              const fRank = getRankFromRp(f.rp);
              return (
                <div
                  key={f.friendUid}
                  className="px-3 py-2 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <HeroPortrait heroId={f.avatarHero} size={34} />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">
                        {f.username} <span className="text-slate-400 text-[10px]">#{f.tag}</span>
                      </div>
                      <div className="text-[10px]" style={{ color: fRank.tierDef.primary }}>
                        {fRank.label} · {f.rp.toLocaleString()} RP
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAcceptFriend(f.friendUid)}
                      className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-[#0c0b16] font-bold text-xs rounded border border-[#0c0b16] cursor-pointer flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFriend(f.friendUid)}
                      aria-label="Decline request"
                      className="p-1.5 bg-[#1e293b] hover:bg-rose-900 text-white rounded border border-[#0c0b16] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Friends List Roster */}
        <div className="p-4 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow rounded-xl flex-1 min-h-[240px] flex flex-col">
          <div className="flex items-center justify-between mb-2.5">
            <div className="font-display font-bold uppercase text-lg text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#facc15]" />
              Friends List ({accepted.length})
            </div>
            {outgoing.length > 0 && (
              <span className="text-[10px] font-bold text-amber-300">
                {outgoing.length} Pending Sent
              </span>
            )}
          </div>

          {accepted.length === 0 && outgoing.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 text-xs">
              <Users className="w-8 h-8 text-slate-600 mb-2" />
              No friends added yet. Search a friend&apos;s username above or share your tag{' '}
              <span className="text-[#facc15] font-bold mt-1">
                {profile.username}#{profile.tag}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto roster-scroll max-h-[340px] pr-1">
              {accepted.map((f) => {
                const fRank = getRankFromRp(f.rp);
                return (
                  <div
                    key={f.friendUid}
                    className="px-3 py-2 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HeroPortrait heroId={f.avatarHero} size={36} />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {f.username}{' '}
                          <span className="font-mono-num text-[10px] text-slate-400">#{f.tag}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <RankBadge tier={fRank.tier} divisionRoman={fRank.divisionRoman} size={18} />
                          <span className="text-[10px] font-bold" style={{ color: fRank.tierDef.primary }}>
                            {fRank.label}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono-num">
                            {f.rp.toLocaleString()} RP
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInviteFriend(f)}
                        className="px-2.5 py-1 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-bold text-[11px] uppercase rounded border-2 border-[#0c0b16] cursor-pointer flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> Invite
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFriend(f.friendUid)}
                        aria-label={`Remove ${f.username}`}
                        className="p-1.5 bg-[#1e293b] hover:bg-rose-900 text-slate-300 hover:text-white rounded border border-[#0c0b16] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {outgoing.map((f) => (
                <div
                  key={f.friendUid}
                  className="px-3 py-2 bg-[#020617]/75 border border-slate-700 rounded-lg flex items-center justify-between gap-2 opacity-80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <HeroPortrait heroId={f.avatarHero} size={28} />
                    <span className="text-xs font-bold text-slate-300 truncate">
                      {f.username}#{f.tag}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase text-amber-300">Pending</span>
                    <button
                      type="button"
                      onClick={() => onRemoveFriend(f.friendUid)}
                      aria-label="Cancel friend request"
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
