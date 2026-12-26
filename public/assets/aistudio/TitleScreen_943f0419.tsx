import { ArrowRight, Users } from 'lucide-react';
import type { InputMode } from '../game/input';

interface TitleScreenProps {
  onQuickPlay: () => void;
  onOpenSelect: () => void;
  inputMode: InputMode;
}

export function TitleScreen({ onQuickPlay, onOpenSelect, inputMode }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Upper calm negative-space emblem lockup */}
      <div className="flex flex-col items-center justify-center flex-1 gap-7 -mt-6">
        <div className="pointer-events-auto flex flex-col items-center gap-5">
          {/* Bespoke inline SVG comic title emblem */}
          <svg
            viewBox="0 0 640 172"
            className="w-[340px] sm:w-[480px] md:w-[600px] h-auto"
            role="img"
            aria-label="Verse Brawl"
          >
            <defs>
              <polygon id="burst-bg" points="320,8 370,36 458,20 468,66 560,64 522,102 580,142 465,138 422,158 320,136 218,158 175,138 60,142 118,102 80,64 172,66 182,20 270,36" />
            </defs>
            {/* Baked crisp comic offset shadow */}
            <use href="#burst-bg" fill="#0b0f19" transform="translate(0 10)" />
            {/* Graphic impact starburst */}
            <use href="#burst-bg" fill="#facc15" stroke="#0b0f19" strokeWidth="9" strokeLinejoin="round" />
            <use
              href="#burst-bg"
              fill="#f97316"
              stroke="#0b0f19"
              strokeWidth="4"
              strokeLinejoin="round"
              transform="translate(320 84) scale(0.86) translate(-320 -84)"
            />
            {/* Main crisp comic display lettering */}
            <text
              x="320"
              y="88"
              textAnchor="middle"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="94"
              letterSpacing="4"
              fill="#ffffff"
              stroke="#0b0f19"
              strokeWidth="14"
              paintOrder="stroke fill"
              strokeLinejoin="round"
            >
              VERSE
            </text>
            <text
              x="320"
              y="146"
              textAnchor="middle"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="74"
              letterSpacing="10"
              fill="#fef08a"
              stroke="#0b0f19"
              strokeWidth="12"
              paintOrder="stroke fill"
              strokeLinejoin="round"
            >
              BRAWL
            </text>
          </svg>

          {/* Two clear primary actions */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickPlay();
              }}
              className="flex items-center gap-2.5 px-8 py-3.5 bg-[#facc15] hover:bg-[#fde047] active:translate-y-0.5 text-[#0b0f19] font-display font-extrabold italic text-2xl tracking-wider border-[3.5px] border-[#0b0f19] comic-shadow rounded-xl transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              Play Now
              <ArrowRight className="w-6 h-6 stroke-[3]" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSelect();
              }}
              className="flex items-center gap-2 px-6 py-3.5 bg-[#f8fafc] hover:bg-white active:translate-y-0.5 text-[#0b0f19] font-display font-extrabold text-xl tracking-wide border-[3.5px] border-[#0b0f19] comic-shadow rounded-xl transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#facc15]"
            >
              <Users className="w-5 h-5 stroke-[2.6]" />
              Select Fighter
            </button>
          </div>
        </div>
      </div>

      {/* Flat borderless bottom control hint line */}
      <div className="flex items-center justify-center">
        <p className="text-xs sm:text-sm font-bold text-white comic-text-stroke-sm tracking-wide text-center">
          {inputMode === 'gamepad'
            ? 'Left Stick Move · Right Stick Aim · RT Primary · RB Skill 1 · LB Skill 2 · Y Ultimate · Start Pause'
            : 'WASD Move · Space Fly/Jump · Shift Dash · Mouse Aim · LMB Fire · RMB Skill 1 · E Skill 2 · Q Ultimate'}
        </p>
      </div>
    </div>
  );
}
