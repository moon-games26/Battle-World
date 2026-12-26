/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { LobbyScreen, type LobbyTab } from './components/LobbyScreen';
import { PauseModal, ResultModal } from './components/StatusModal';
import { computeBotInput } from './game/ai';
import { MAP_THEME_IDS } from './game/arena';
import { GameAudio } from './game/audio';
import { PLAYABLE_HERO_IDS } from './game/heroes';
import { InputManager, type InputMode } from './game/input';
import { CanvasRenderer } from './game/renderer';
import {
  buildHudSnapshot,
  buildMatchSnapshot,
  createInitialState,
  FIXED_DT,
  stepSimulation,
} from './game/simulation';
import type {
  GameModeId,
  GameState,
  HudSnapshot,
  MapThemeId,
  MatchSnapshot,
  PlayableHeroId,
  PlayerInput,
} from './game/types';

type ScreenState = 'title' | 'select' | 'playing' | 'paused' | 'gameover';

const STORAGE_HERO_KEY = 'verse_brawl_hero';
const STORAGE_MODE_KEY = 'verse_brawl_mode';
const STORAGE_MAP_KEY = 'verse_brawl_map';
const STORAGE_BEST_KEY = 'verse_brawl_best_kills';

const VALID_MODES: GameModeId[] = ['battle_royale', 'deathmatch', 'king_of_hill'];

function readSavedHero(): PlayableHeroId {
  if (typeof window === 'undefined') return 'ironman';
  const paramHero = new URLSearchParams(window.location.search).get('hero');
  if (paramHero && PLAYABLE_HERO_IDS.includes(paramHero as PlayableHeroId)) {
    return paramHero as PlayableHeroId;
  }
  const saved = window.localStorage.getItem(STORAGE_HERO_KEY);
  return PLAYABLE_HERO_IDS.includes(saved as PlayableHeroId)
    ? (saved as PlayableHeroId)
    : 'ironman';
}

function readSavedMode(): GameModeId {
  if (typeof window === 'undefined') return 'battle_royale';
  const paramMode = new URLSearchParams(window.location.search).get('mode');
  if (paramMode && VALID_MODES.includes(paramMode as GameModeId)) {
    return paramMode as GameModeId;
  }
  const saved = window.localStorage.getItem(STORAGE_MODE_KEY);
  return VALID_MODES.includes(saved as GameModeId) ? (saved as GameModeId) : 'battle_royale';
}

function readSavedMap(): MapThemeId | 'random' {
  if (typeof window === 'undefined') return 'random';
  const paramMap = new URLSearchParams(window.location.search).get('map');
  if (paramMap && MAP_THEME_IDS.includes(paramMap as MapThemeId)) {
    return paramMap as MapThemeId;
  }
  const saved = window.localStorage.getItem(STORAGE_MAP_KEY);
  if (saved === 'random') return 'random';
  return MAP_THEME_IDS.includes(saved as MapThemeId) ? (saved as MapThemeId) : 'random';
}

function resolveMapTheme(choice: MapThemeId | 'random'): MapThemeId {
  if (choice === 'random') {
    return MAP_THEME_IDS[Math.floor(Math.random() * MAP_THEME_IDS.length)];
  }
  return choice;
}

function freshSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

function readBestKills(): number {
  if (typeof window === 'undefined') return 0;
  const val = Number(window.localStorage.getItem(STORAGE_BEST_KEY) || '0');
  return Number.isFinite(val) ? val : 0;
}

export default function App() {
  const autoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [screen, setScreen] = useState<ScreenState>(autoStart ? 'playing' : 'title');
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('play');
  const [selectedHero, setSelectedHero] = useState<PlayableHeroId>(readSavedHero);
  const [selectedMode, setSelectedMode] = useState<GameModeId>(readSavedMode);
  const [selectedMap, setSelectedMap] = useState<MapThemeId | 'random'>(readSavedMap);
  const [mapSeed, setMapSeed] = useState<number>(() => freshSeed() % 900000 + 100000);
  const [bestKills, setBestKills] = useState<number>(readBestKills);
  const [muted, setMuted] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('kbm');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<MatchSnapshot | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenRef = useRef<ScreenState>(screen);
  const heroRef = useRef<PlayableHeroId>(selectedHero);
  const modeRef = useRef<GameModeId>(selectedMode);
  const mapRef = useRef<MapThemeId | 'random'>(selectedMap);
  const seedRef = useRef<number>(mapSeed);
  const stateRef = useRef<GameState>(
    createInitialState(selectedHero, {
      mode: autoStart ? selectedMode : 'battle_royale',
      mapTheme: resolveMapTheme(selectedMap),
      mapSeed,
      totalFighters: autoStart ? (selectedMode === 'battle_royale' ? 10 : 8) : 8,
      demoMode: !autoStart,
      bestKills: readBestKills(),
    })
  );
  const rendererRef = useRef<CanvasRenderer | null>(null);
  const audioRef = useRef<GameAudio>(new GameAudio());
  const inputRef = useRef<InputManager | null>(null);
  const sizeRef = useRef({ width: 1280, height: 720, dpr: 1 });

  useEffect(() => {
    screenRef.current = screen;
    document.body.dataset.state =
      screen === 'select' ? 'title' : screen;
  }, [screen]);

  useEffect(() => {
    heroRef.current = selectedHero;
    try {
      window.localStorage.setItem(STORAGE_HERO_KEY, selectedHero);
    } catch {
      // Ignore storage errors
    }
  }, [selectedHero]);

  useEffect(() => {
    modeRef.current = selectedMode;
    try {
      window.localStorage.setItem(STORAGE_MODE_KEY, selectedMode);
    } catch {
      // Ignore storage errors
    }
  }, [selectedMode]);

  useEffect(() => {
    mapRef.current = selectedMap;
    try {
      window.localStorage.setItem(STORAGE_MAP_KEY, selectedMap);
    } catch {
      // Ignore storage errors
    }
  }, [selectedMap]);

  useEffect(() => {
    seedRef.current = mapSeed;
  }, [mapSeed]);

  const startMatch = useCallback((heroId?: PlayableHeroId) => {
    const hero = heroId ?? heroRef.current;
    const mode = modeRef.current;
    const mapTheme = resolveMapTheme(mapRef.current);
    const seed = seedRef.current;
    if (heroId) setSelectedHero(heroId);
    audioRef.current.unlock();
    const fresh = createInitialState(hero, {
      mode,
      mapTheme,
      mapSeed: seed,
      totalFighters: mode === 'battle_royale' ? 10 : 8,
      demoMode: false,
      bestKills: readBestKills(),
    });
    stateRef.current = fresh;
    const player = fresh.fighters.find((f) => f.id === fresh.playerId);
    if (player && rendererRef.current) {
      rendererRef.current.snapCamera(player.x, player.y);
    }
    inputRef.current?.clear();
    setResult(null);
    setHud(buildHudSnapshot(fresh));
    setScreen('playing');
    document.body.dataset.state = 'playing';
  }, []);

  const openLobby = useCallback((nextTab: LobbyTab) => {
    inputRef.current?.clear();
    setResult(null);
    setLobbyTab(nextTab);
    setScreen(nextTab === 'fighters' ? 'select' : 'title');
  }, []);

  const returnToTitle = useCallback(() => {
    openLobby('play');
  }, [openLobby]);

  const handleToggleMute = useCallback(() => {
    audioRef.current.unlock();
    setMuted(audioRef.current.toggleMute());
  }, []);

  // Keyboard shortcuts on Lobby screen (Enter / Space starts unless focused on input/button)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        (screenRef.current === 'title' || screenRef.current === 'select') &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        if (tag === 'BUTTON') return;
        e.preventDefault();
        startMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startMatch]);

  // Mount Canvas2D & fixed-timestep 60Hz loop ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new CanvasRenderer(ctx);
    rendererRef.current = renderer;

    const inputMgr = new InputManager({
      onModeChange: (mode) => setInputMode(mode),
      onUserGesture: () => audioRef.current.unlock(),
    });
    inputRef.current = inputMgr;
    const detachInput = inputMgr.attach(canvas);

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current = { width: w, height: h, dpr };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTimer = 0;

    setHud(buildHudSnapshot(stateRef.current));

    const tickLoop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      // Global mute & pause edge consumption
      if (inputMgr.consumeMute()) {
        setMuted(audioRef.current.toggleMute());
      }
      if (inputMgr.consumePause()) {
        if (screenRef.current === 'playing') {
          inputMgr.clear();
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          inputMgr.clear();
          setScreen('playing');
        }
      }

      const mode = screenRef.current;
      const sim = stateRef.current;

      // Only advance simulation & main canvas rendering while actively playing
      if (mode === 'playing') {
        accumulator += dt;
        while (accumulator >= FIXED_DT) {
          accumulator -= FIXED_DT;
          const inputs: Record<string, PlayerInput> = {};
          const cam = renderer.getCamera();

          for (const f of sim.fighters) {
            if (!f.alive) continue;
            if (f.isPlayer) {
              inputs[f.id] = inputMgr.sample(cam.x, cam.y, cam.zoom, f.x, f.y);
            } else {
              inputs[f.id] = computeBotInput(sim, f, FIXED_DT);
            }
          }

          stepSimulation(sim, inputs, FIXED_DT);

          // Route simulation events to Renderer, Audio & Gamepad Rumble
          if (sim.pendingEvents.length > 0) {
            renderer.handleEvents(sim.pendingEvents);
            for (const ev of sim.pendingEvents) {
              if (ev.type === 'hitstop') {
                sim.hitstopTimer = Math.max(sim.hitstopTimer, ev.duration);
              } else if (ev.type === 'sfx') {
                audioRef.current.play(ev.sound, ev.intensity);
              } else if (ev.type === 'rumble') {
                inputMgr.triggerRumble(ev.weak, ev.strong, ev.duration);
              }
            }
          }

          // Transition cleanly to victory/defeat modal after brief final KO beat
          if (
            !sim.demoMode &&
            (sim.phase === 'victory' || sim.phase === 'defeat') &&
            sim.finishDelay <= 0
          ) {
            const snap = buildMatchSnapshot(sim);
            if (snap.kills > readBestKills()) {
              setBestKills(snap.kills);
              try {
                window.localStorage.setItem(STORAGE_BEST_KEY, String(snap.kills));
              } catch {
                // Ignore storage errors
              }
            }
            setResult(snap);
            setScreen('gameover');
            inputMgr.clear();
            break;
          }
        }

        renderer.updateEffects(dt);
        const { width, height } = sizeRef.current;
        const mouse = inputMgr.getMouseScreenPos();
        renderer.render(sim, width, height, dt, {
          mouseX: mouse.x,
          mouseY: mouse.y,
          showCrosshair: inputMgr.getMode() === 'kbm',
          demoPan: false,
        });
      }

      // Throttled HUD updates (~15Hz) keep React completely decoupled from 60fps loop
      hudTimer += dt;
      if (hudTimer >= 0.065 && mode === 'playing') {
        hudTimer = 0;
        setHud(buildHudSnapshot(sim));
      }

      rafId = requestAnimationFrame(tickLoop);
    };

    rafId = requestAnimationFrame(tickLoop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      detachInput();
    };
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0f3f9c]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className={`block w-full h-full ${screen === 'playing' && inputMode === 'kbm' ? 'cursor-none' : 'cursor-default'}`}
      />

      {(screen === 'title' || screen === 'select') && (
        <LobbyScreen
          tab={lobbyTab}
          selectedHero={selectedHero}
          selectedMode={selectedMode}
          selectedMap={selectedMap}
          mapSeed={mapSeed}
          bestKills={bestKills}
          muted={muted}
          inputMode={inputMode}
          onChangeTab={(next) => {
            setLobbyTab(next);
            setScreen(next === 'fighters' ? 'select' : 'title');
          }}
          onSelectHero={setSelectedHero}
          onSelectMode={setSelectedMode}
          onSelectMap={setSelectedMap}
          onChangeSeed={setMapSeed}
          onRerollSeed={() => {
            // Seed already updated via onChangeSeed
          }}
          onToggleMute={handleToggleMute}
          onPlay={(heroId) => startMatch(heroId)}
        />
      )}

      {screen === 'playing' && hud && (
        <HudOverlay
          hud={hud}
          muted={muted}
          inputMode={inputMode}
          onToggleMute={handleToggleMute}
          onPause={() => {
            inputRef.current?.clear();
            setScreen('paused');
          }}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => {
            inputRef.current?.clear();
            setScreen('playing');
          }}
          onRestart={() => startMatch()}
          onSelectFighter={() => openLobby('fighters')}
          onTitle={returnToTitle}
        />
      )}

      {screen === 'gameover' && result && (
        <ResultModal
          result={result}
          onRematch={() => startMatch()}
          onSelectFighter={() => openLobby('fighters')}
        />
      )}
    </main>
  );
}
