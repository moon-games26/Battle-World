import { getTierDef, type RankTierId } from '../game/ranks';

interface RankBadgeProps {
  tier: RankTierId;
  divisionRoman?: string;
  size?: number;
  className?: string;
  showLabel?: boolean;
  rp?: number;
}

/**
 * Hand-crafted layered SVG battle-royale rank crest unique to each of the 8 tiers.
 */
export function RankBadge({
  tier,
  divisionRoman,
  size = 44,
  className = '',
  showLabel = false,
  rp,
}: RankBadgeProps) {
  const def = getTierDef(tier);
  const id = `rb_${tier}_${size}`;

  const renderShape = () => {
    switch (tier) {
      case 'bronze':
        return (
          <>
            <path
              d="M24 4L40 12V27L24 43L8 27V12L24 4Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M24 8L36 14V25L24 38L12 25V14L24 8Z"
              fill={def.primary}
            />
            <path d="M16 20L24 27L32 20L29 17L24 21L19 17L16 20Z" fill="#fef3c7" stroke="#0c0b16" strokeWidth="1.5" />
          </>
        );
      case 'silver':
        return (
          <>
            <path d="M4 16L14 14L12 26L4 22Z" fill="#94a3b8" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M44 16L34 14L36 26L44 22Z" fill="#94a3b8" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path
              d="M24 4L39 11L36 29L24 44L12 29L9 11L24 4Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 8L34 13L32 27L24 39L16 27L14 13L24 8Z" fill={def.primary} />
            <path d="M24 13L28 21L24 31L20 21Z" fill="#f8fafc" stroke="#0c0b16" strokeWidth="1.5" />
          </>
        );
      case 'gold':
        return (
          <>
            <path d="M3 13L13 13L11 27L3 21Z" fill="#d97706" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M45 13L35 13L37 27L45 21Z" fill="#d97706" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path
              d="M24 3L39 10L37 29L24 44L11 29L9 10L24 3Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 7L34 12L33 27L24 39L15 27L14 12L24 7Z" fill={def.primary} />
            <path
              d="M16 24L18 15L24 20L30 15L32 24H16Z"
              fill="#fef08a"
              stroke="#0c0b16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </>
        );
      case 'platinum':
        return (
          <>
            <path d="M2 14L14 11L11 29L2 24Z" fill="#0284c7" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M46 14L34 11L37 29L46 24Z" fill="#0284c7" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path
              d="M24 2L38 14L34 32L24 45L14 32L10 14L24 2Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 7L33 15L30 30L24 40L18 30L15 15L24 7Z" fill={def.primary} />
            <path d="M24 12L30 22L24 33L18 22Z" fill="#ecfeff" stroke="#0c0b16" strokeWidth="1.8" />
          </>
        );
      case 'diamond':
        return (
          <>
            <path d="M1 12L13 8L11 20L2 25Z" fill="#2563eb" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M47 12L35 8L37 20L46 25Z" fill="#2563eb" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M4 27L14 23L13 33L6 35Z" fill="#60a5fa" stroke="#0c0b16" strokeWidth="2" strokeLinejoin="round" />
            <path d="M44 27L34 23L35 33L42 35Z" fill="#60a5fa" stroke="#0c0b16" strokeWidth="2" strokeLinejoin="round" />
            <path
              d="M24 2L37 14L34 31L24 45L14 31L11 14L24 2Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 7L33 16L30 29L24 40L18 29L15 16L24 7Z" fill={def.primary} />
            <path d="M24 11L31 20L24 33L17 20Z" fill="#dbeafe" stroke="#0c0b16" strokeWidth="1.8" />
            <circle cx="24" cy="20" r="3" fill="#ffffff" />
          </>
        );
      case 'master':
        return (
          <>
            <path d="M12 4L18 14L11 18Z" fill="#a855f7" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M36 4L30 14L37 18Z" fill="#a855f7" stroke="#0c0b16" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M2 16L13 13L12 31L4 28Z" fill="#7e22ce" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M46 16L35 13L36 31L44 28Z" fill="#7e22ce" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path
              d="M24 5L38 14L35 32L24 45L13 32L10 14L24 5Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 10L33 16L31 30L24 40L17 30L15 16L24 10Z" fill={def.primary} />
            <path d="M24 14L27.5 22L34 23L28 27L29.5 34L24 30L18.5 34L20 27L14 23L20.5 22Z" fill="#fae8ff" stroke="#0c0b16" strokeWidth="1.5" />
          </>
        );
      case 'grandmaster':
        return (
          <>
            <path d="M9 3L17 12L10 19L3 11Z" fill="#e11d48" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M39 3L31 12L38 19L45 11Z" fill="#e11d48" stroke="#0c0b16" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M2 23L13 19L12 34L4 31Z" fill="#fb7185" stroke="#0c0b16" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M46 23L35 19L36 34L44 31Z" fill="#fb7185" stroke="#0c0b16" strokeWidth="2.2" strokeLinejoin="round" />
            <path
              d="M24 2L38 12L36 32L24 46L12 32L10 12L24 2Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 7L34 15L32 30L24 41L16 30L14 15L24 7Z" fill={def.primary} />
            <path d="M24 11L29 21L36 22L28 27L30 35L24 30L18 35L20 27L12 22L19 21Z" fill="#fff1f2" stroke="#0c0b16" strokeWidth="1.6" />
          </>
        );
      case 'mythic':
      default:
        return (
          <>
            <circle cx="24" cy="24" r="21" fill="url(#mythicHalo)" opacity="0.55" />
            <defs>
              <radialGradient id="mythicHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path d="M6 2L16 11L9 20L1 10Z" fill="#f97316" stroke="#0c0b16" strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M42 2L32 11L39 20L47 10Z" fill="#f97316" stroke="#0c0b16" strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M1 22L12 18L11 33L3 30Z" fill="#facc15" stroke="#0c0b16" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M47 22L36 18L37 33L45 30Z" fill="#facc15" stroke="#0c0b16" strokeWidth="2.2" strokeLinejoin="round" />
            <path
              d="M24 1L39 12L36 33L24 46L12 33L9 12L24 1Z"
              fill={def.secondary}
              stroke="#0c0b16"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M24 6L34 14L32 30L24 41L16 30L14 14L24 6Z" fill={def.primary} />
            <path
              d="M14 25L16 14L24 20L32 14L34 25L24 34Z"
              fill="#fefce8"
              stroke="#0c0b16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="24" r="3.5" fill="#f97316" stroke="#0c0b16" strokeWidth="1.2" />
          </>
        );
    }
  };

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className="shrink-0"
        style={{ filter: `drop-shadow(0 0 ${Math.max(4, size * 0.14)}px ${def.glow})` }}
        aria-labelledby={id}
        role="img"
      >
        <title id={id}>
          {def.name}
          {divisionRoman ? ` ${divisionRoman}` : ''}
        </title>
        {renderShape()}
      </svg>
      {showLabel && (
        <div className="leading-tight">
          <div className="font-display font-bold uppercase text-sm" style={{ color: def.primary }}>
            {def.name}
            {divisionRoman ? ` ${divisionRoman}` : ''}
          </div>
          {rp !== undefined && (
            <div className="font-mono-num text-[10px] text-slate-300">{rp.toLocaleString()} RP</div>
          )}
        </div>
      )}
    </div>
  );
}
