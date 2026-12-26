import {
  getMapTheme,
  getPlatformBottomY,
  getPlatformSurfaceY,
} from './arena';
import { drawHeroCharacter } from './characterArt';
import { getHero } from './heroes';
import type {
  DestructibleProp,
  Fighter,
  GameState,
  HeroId,
  Platform,
  SimEvent,
} from './types';
import { drawParallaxBackdrop } from './worldArt';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  heroId: HeroId;
  facing: 1 | -1;
  color: string;
  life: number;
  maxLife: number;
  pose: Fighter['pose'];
  isBoss?: boolean;
}

interface RingFx {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface SparkFx {
  x: number;
  y: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  rot: number;
}

interface DamageText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big: boolean;
}

interface WebLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

const MAX_PARTICLES = 460;
const MAX_AFTERIMAGES = 32;

export class CanvasRenderer {
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[];
  private particleCursor = 0;
  private afterimages: Afterimage[];
  private afterimageCursor = 0;
  private rings: RingFx[] = [];
  private sparks: SparkFx[] = [];
  private texts: DamageText[] = [];
  private webLines: WebLine[] = [];

  private cam1: CameraState = { x: 1100, y: 560, zoom: 1 };
  private cam2: CameraState = { x: 1100, y: 560, zoom: 1 };

  private trauma = 0;
  private flashColor = '#ffffff';
  private flashAlpha = 0;
  private flashTimer = 0;
  private speedlineColor = '#facc15';
  private speedlineTimer = 0;
  private time = 0;
  private trailTimer = 0;
  private crosshairRecoil = 0;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#fff',
      life: 0,
      maxLife: 0.2,
      gravity: 0,
    }));
    this.afterimages = Array.from({ length: MAX_AFTERIMAGES }, () => ({
      active: false,
      x: 0,
      y: 0,
      heroId: 'ironman',
      facing: 1,
      color: '#38bdf8',
      life: 0,
      maxLife: 0.22,
      pose: 'dash',
    }));
  }

  getCamera(slot: 1 | 2 = 1): CameraState {
    return slot === 2 ? this.cam2 : this.cam1;
  }

  snapCamera(x: number, y: number, slot: 1 | 2 = 1): void {
    const cam = slot === 2 ? this.cam2 : this.cam1;
    cam.x = x;
    cam.y = y;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number,
    gravity = 0
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.life = life;
    p.maxLife = life;
    p.gravity = gravity;
  }

  handleEvents(events: SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'particles') {
        const count = ev.count;
        const speed = ev.speed ?? 220;
        const size = ev.size ?? 5;
        const life = ev.life ?? 0.35;
        const gravity = ev.gravity ?? 260;
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const mag = speed * (0.35 + Math.random() * 0.78);
          this.spawnParticle(
            ev.x + (Math.random() - 0.5) * 10,
            ev.y + (Math.random() - 0.5) * 10,
            Math.cos(ang) * mag,
            Math.sin(ang) * mag,
            size * (0.7 + Math.random() * 0.7),
            ev.color2 && i % 2 === 1 ? ev.color2 : ev.color,
            life * (0.7 + Math.random() * 0.5),
            gravity
          );
        }
        // Subtle crisp star-flare on big burst impacts
        if (count >= 12) {
          this.sparks.push({
            x: ev.x,
            y: ev.y,
            size: Math.min(44, 18 + count * 0.9),
            color: ev.color2 ?? '#ffffff',
            life: 0.16,
            maxLife: 0.16,
            rot: Math.random() * Math.PI,
          });
        }
      } else if (ev.type === 'ring') {
        this.rings.push({
          x: ev.x,
          y: ev.y,
          radius: ev.radius,
          color: ev.color,
          life: ev.duration ?? 0.3,
          maxLife: ev.duration ?? 0.3,
        });
      } else if (ev.type === 'damage_text') {
        this.texts.push({
          x: ev.x,
          y: ev.y,
          vx: (Math.random() - 0.5) * 42,
          vy: ev.big ? -105 : -78,
          text: ev.text,
          color: ev.color,
          life: ev.big ? 0.92 : 0.72,
          maxLife: ev.big ? 0.92 : 0.72,
          big: Boolean(ev.big),
        });
        if (ev.big) {
          this.crosshairRecoil = Math.min(1, this.crosshairRecoil + 0.45);
        }
      } else if (ev.type === 'shake') {
        this.trauma = Math.min(1, this.trauma + ev.trauma);
      } else if (ev.type === 'flash') {
        this.flashColor = ev.color;
        this.flashAlpha = ev.alpha;
        this.flashTimer = ev.duration;
      } else if (ev.type === 'speedlines') {
        this.speedlineColor = ev.color;
        this.speedlineTimer = Math.max(this.speedlineTimer, ev.duration);
      } else if (ev.type === 'web_line') {
        this.webLines.push({
          x1: ev.x1,
          y1: ev.y1,
          x2: ev.x2,
          y2: ev.y2,
          life: ev.life,
          maxLife: ev.life,
        });
      } else if (ev.type === 'sfx') {
        if (ev.sound === 'laser' || ev.sound === 'ki_blast' || ev.sound === 'missile') {
          this.crosshairRecoil = Math.min(1, this.crosshairRecoil + 0.25);
        }
      }
    }
  }

  updateEffects(dt: number): void {
    this.time += dt;
    this.trailTimer += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.0);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.speedlineTimer = Math.max(0, this.speedlineTimer - dt);
    this.crosshairRecoil = Math.max(0, this.crosshairRecoil - dt * 4.5);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      const a = this.afterimages[i];
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }

    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });

    this.sparks = this.sparks.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });

    this.texts = this.texts.filter((tx) => {
      tx.life -= dt;
      tx.x += tx.vx * dt;
      tx.y += tx.vy * dt;
      tx.vx *= 0.92;
      tx.vy *= 0.91;
      return tx.life > 0;
    });

    this.webLines = this.webLines.filter((wl) => {
      wl.life -= dt;
      return wl.life > 0;
    });
  }

  private sampleLiveTrails(state: GameState): void {
    if (this.trailTimer < 0.042) return;
    this.trailTimer = 0;

    // Ghost afterimages behind dashing, diving, ulting, or very fast flyers
    for (const f of state.fighters) {
      if (!f.alive) continue;
      const spd = Math.hypot(f.vx, f.vy);
      if (f.dashTimer > 0 || f.diveActiveTimer > 0 || f.ultActiveTimer > 0 || spd > 560) {
        const a = this.afterimages[this.afterimageCursor];
        this.afterimageCursor = (this.afterimageCursor + 1) % MAX_AFTERIMAGES;
        a.active = true;
        a.x = f.x;
        a.y = f.y;
        a.heroId = f.heroId;
        a.facing = f.facing;
        a.pose = f.pose;
        a.isBoss = f.isBoss;
        a.color = getHero(f.heroId).palette.aura;
        a.life = 0.2;
        a.maxLife = 0.2;
      } else if (f.isFlying && Math.random() < 0.65) {
        // Subtle flight jet sparks
        this.spawnParticle(
          f.x + (Math.random() - 0.5) * 14,
          f.y + f.h * 0.45,
          (Math.random() - 0.5) * 35,
          45 + Math.random() * 55,
          3 + Math.random() * 2,
          getHero(f.heroId).palette.aura,
          0.22,
          -40
        );
      }
    }

    // Projectile smoke puffs & energy sparks
    for (const p of state.projectiles) {
      if (p.kind === 'missile') {
        this.spawnParticle(
          p.x + (Math.random() - 0.5) * 4,
          p.y + (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20,
          6 + Math.random() * 3,
          Math.random() < 0.35 ? '#fb923c' : '#cbd5e1',
          0.28,
          -25
        );
      } else if (p.kind === 'rasenshuriken' || p.kind === 'galick_orb' || p.kind === 'ki_blast') {
        this.spawnParticle(
          p.x,
          p.y,
          (Math.random() - 0.5) * 40,
          (Math.random() - 0.5) * 40,
          3.5,
          p.glowColor,
          0.18,
          0
        );
      }
    }
  }

  render(
    state: GameState,
    width: number,
    height: number,
    dt: number,
    opts: { mouseX: number; mouseY: number; showCrosshair: boolean; demoPan?: boolean }
  ): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);

    if (!opts.demoPan) {
      this.sampleLiveTrails(state);
    }

    if (state.splitScreen && state.player2Id) {
      const halfW = Math.floor(width / 2);
      const p1 = state.fighters.find((f) => f.id === state.playerId);
      const p2 = state.fighters.find((f) => f.id === state.player2Id);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, halfW, height);
      ctx.clip();
      this.renderViewport(state, 0, halfW, height, dt, p1, this.cam1, 0.78);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(halfW, 0, width - halfW, height);
      ctx.clip();
      this.renderViewport(state, halfW, width - halfW, height, dt, p2, this.cam2, 0.78);
      ctx.restore();

      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(halfW - 3, 0, 6, height);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(halfW - 1, 0, 2, height);
    } else {
      const p1 = state.fighters.find((f) => f.id === state.playerId);
      const targetZoom = width < 700 ? 0.56 : height < 520 ? 0.64 : 0.88;
      this.renderViewport(state, 0, width, height, dt, p1, this.cam1, targetZoom, opts.demoPan);
    }

    if (this.speedlineTimer > 0) {
      this.drawSpeedLines(ctx, width, height);
    }

    // Screen edge flash (Ult / Boss arrival / Player hurt pulse)
    if (this.flashTimer > 0) {
      ctx.save();
      if (this.flashColor === '#ef4444') {
        const grad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.25,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        const a = this.flashAlpha * Math.min(1, this.flashTimer * 7);
        grad.addColorStop(0, 'rgba(239,68,68,0)');
        grad.addColorStop(1, `rgba(239,68,68,${a.toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.fillStyle = this.flashColor;
        ctx.globalAlpha = this.flashAlpha * Math.min(1, this.flashTimer * 4);
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    }

    // Subtle critical HP peripheral vignette
    const p1 = state.fighters.find((f) => f.id === state.playerId);
    if (p1 && p1.alive && p1.hp < p1.maxHp * 0.32 && !state.splitScreen && !opts.demoPan) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.32,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.74
      );
      grad.addColorStop(0, 'rgba(220,38,38,0)');
      grad.addColorStop(1, `rgba(220,38,38,${0.28 + Math.sin(this.time * 11) * 0.1})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    if (opts.showCrosshair && !state.splitScreen && !opts.demoPan) {
      this.drawCrosshair(ctx, opts.mouseX, opts.mouseY, p1);
    }
  }

  private renderViewport(
    state: GameState,
    offsetX: number,
    vw: number,
    vh: number,
    dt: number,
    focus: Fighter | undefined,
    cam: CameraState,
    baseZoom: number,
    demoPan = false
  ): void {
    const ctx = this.ctx;
    const theme = getMapTheme(state.mapTheme);

    let targetX = state.arena.width * 0.5;
    let targetY = state.arena.height * 0.5;
    if (demoPan) {
      targetX = state.arena.width * 0.5 + Math.sin(this.time * 0.25) * 320;
      targetY = 520 + Math.cos(this.time * 0.18) * 60;
    } else if (focus) {
      const lookX = focus.alive ? Math.cos(focus.aimAngle) * 76 : 0;
      const lookY = focus.alive ? Math.sin(focus.aimAngle) * 44 : 0;
      targetX = focus.x + lookX;
      targetY = focus.y + lookY - 12;
    }

    cam.zoom += (baseZoom - cam.zoom) * Math.min(1, dt * 6);
    const halfViewW = vw / (2 * cam.zoom);
    const halfViewH = vh / (2 * cam.zoom);
    const minX = Math.min(state.arena.width / 2, halfViewW - 20);
    const maxX = Math.max(state.arena.width / 2, state.arena.width - halfViewW + 20);
    const minY = Math.min(state.arena.height / 2, halfViewH - 20);
    const maxY = Math.max(state.arena.height / 2, state.arena.height - halfViewH + 20);

    targetX = Math.max(minX, Math.min(maxX, targetX));
    targetY = Math.max(minY, Math.min(maxY, targetY));

    cam.x += (targetX - cam.x) * Math.min(1, dt * 8.5);
    cam.y += (targetY - cam.y) * Math.min(1, dt * 8.5);

    const shakePow = this.trauma * this.trauma;
    const shakeX = (Math.random() - 0.5) * 28 * shakePow;
    const shakeY = (Math.random() - 0.5) * 28 * shakePow;

    ctx.save();
    ctx.translate(offsetX, 0);

    // 1. Multi-layer parallax background
    drawParallaxBackdrop(ctx, vw, vh, theme, state.time, cam.x, cam.y);

    // 2. World-space camera transform
    ctx.save();
    ctx.translate(vw / 2 + shakeX, vh / 2 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    this.drawWorld(ctx, state, theme);

    ctx.restore();

    // 3. Off-screen squad & boss edge pointers
    if (!demoPan) {
      this.drawOffscreenPointers(ctx, state, vw, vh, cam);
    }

    ctx.restore();
  }

  private drawWorld(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ReturnType<typeof getMapTheme>
  ): void {
    const t = state.time;

    // --- Wind Currents (Hidden Leaf Rooftops) ---
    for (const wc of state.arena.windCurrents) {
      ctx.save();
      const isUp = Math.abs(wc.fy) > Math.abs(wc.fx);
      const grad = isUp
        ? ctx.createLinearGradient(wc.x, wc.y + wc.h, wc.x, wc.y)
        : ctx.createLinearGradient(wc.x, wc.y, wc.x + wc.w, wc.y);
      grad.addColorStop(0, 'rgba(34, 197, 94, 0.04)');
      grad.addColorStop(0.5, 'rgba(74, 222, 128, 0.14)');
      grad.addColorStop(1, 'rgba(134, 239, 172, 0.03)');
      ctx.fillStyle = grad;
      ctx.fillRect(wc.x, wc.y, wc.w, wc.h);

      // Soft pulsing border wind rails
      ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
      if (isUp) {
        ctx.fillRect(wc.x, wc.y, 2, wc.h);
        ctx.fillRect(wc.x + wc.w - 2, wc.y, 2, wc.h);
      }

      // Animated wind streak ribbons + drifting jade leaves
      for (let i = 0; i < 9; i++) {
        if (isUp) {
          const sy = wc.y + wc.h - ((t * (250 + (i % 3) * 65) + i * 94) % wc.h);
          const sway = Math.sin(t * 5 + i * 1.4) * 8;
          const sx = wc.x + 14 + (i % 4) * ((wc.w - 28) / 3) + sway;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(167, 243, 208, 0.62)' : 'rgba(74, 222, 128, 0.48)';
          ctx.fillRect(Math.floor(sx), Math.floor(sy), 3, 34);
          if (i % 3 === 0) {
            ctx.fillStyle = '#86efac';
            ctx.fillRect(Math.floor(sx - 5), Math.floor(sy + 14), 6, 4);
          }
        } else {
          const sx = wc.x + ((t * (380 + (i % 3) * 60) + i * 125) % wc.w);
          const sy = wc.y + 18 + (i % 4) * 24 + Math.sin(t * 4 + i) * 5;
          ctx.fillStyle = 'rgba(167, 243, 208, 0.56)';
          ctx.fillRect(Math.floor(sx), Math.floor(sy), 44, 3);
        }
      }
      ctx.restore();
    }

    // --- Energy Rifts (Hyperbolic Wasteland) ---
    for (const rift of state.arena.energyRifts) {
      ctx.save();
      ctx.translate(rift.x, rift.y);
      const pulse = 1 + Math.sin(t * 7) * 0.08;
      // Outer mystic glow halo
      ctx.fillStyle = rift.color;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44 * pulse, 62 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rotating segmented outer rune ring (avoids heavy setLineDash software stalls)
      ctx.globalAlpha = 0.88;
      ctx.strokeStyle = rift.color;
      ctx.lineWidth = 4;
      const segs = 10;
      for (let s = 0; s < segs; s++) {
        const a0 = t * 1.4 + (s / segs) * Math.PI * 2;
        const a1 = a0 + (Math.PI * 2) / segs * 0.62;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 48, 0, a0, a1);
        ctx.stroke();
      }
      // Dark void center core
      ctx.fillStyle = '#090918';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 33, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crisp white inner rim
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + Math.sin(t * 10) * 2, 31, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Orbiting pixel sparkles
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        const a = t * 3.4 + (i * Math.PI) / 2;
        ctx.fillRect(Math.round(Math.cos(a) * 28 - 2), Math.round(Math.sin(a) * 42 - 2), 4, 4);
      }
      ctx.restore();
    }

    // --- True Sloped, Peaked Gable & Jagged Platforms ---
    for (const pl of state.arena.platforms) {
      if (pl.destroyed) continue;
      this.drawPlatform(ctx, pl, theme, t);
    }

    // --- Hanging Sway Lanterns (Hidden Leaf) ---
    for (const lan of state.arena.lanterns) {
      const lx = lan.x + Math.sin(lan.angle) * lan.len;
      const ly = lan.y + Math.cos(lan.angle) * lan.len;

      // Soft warm radial light pool behind lantern
      ctx.save();
      ctx.fillStyle = lan.color;
      ctx.globalAlpha = 0.12 + Math.sin(t * 4 + lan.x) * 0.02;
      ctx.beginPath();
      ctx.arc(lx, ly, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(lx, ly, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Anchor rope
      ctx.strokeStyle = '#0c0b16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lan.x, lan.y);
      ctx.lineTo(lx, ly - 10);
      ctx.stroke();

      // Traditional paper lantern body with dark top/bottom caps & tassel
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(Math.round(lx - 9), Math.round(ly - 11), 18, 22);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(Math.round(lx - 7), Math.round(ly - 10), 14, 3);
      ctx.fillRect(Math.round(lx - 7), Math.round(ly + 7), 14, 3);
      ctx.fillStyle = lan.color;
      ctx.fillRect(Math.round(lx - 7), Math.round(ly - 7), 14, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(lx - 4), Math.round(ly - 4), 8, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(lx - 2), Math.round(ly - 2), 4, 4);
      // Hanging tassel
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(Math.round(lx - 1), Math.round(ly + 10), 2, 6);
    }

    // --- Jump Pads (Animated Arc Launchers) ---
    for (const jp of state.arena.jumpPads) {
      const activePulse = jp.cooldown > 0 ? 1 : 0.65 + Math.sin(t * 9) * 0.35;
      const bounce = jp.cooldown > 0 ? -4 : 0;
      const lift = Math.sin(t * 8) * 3;
      const cx = jp.x + jp.w / 2;

      // Soft fading cyan launch column glow
      ctx.save();
      const colGrad = ctx.createLinearGradient(0, jp.y, 0, jp.y - 44);
      colGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.24 * activePulse).toFixed(3)})`);
      colGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(jp.x + 6, jp.y - 44, jp.w - 12, 44);
      ctx.restore();

      // Trapezoid metallic housing with extended base skirt to seat flush on sloped ledges
      ctx.fillStyle = '#0c0b16';
      ctx.beginPath();
      ctx.moveTo(jp.x - 5, jp.y + jp.h + 7);
      ctx.lineTo(jp.x + 4, jp.y - 3 + bounce);
      ctx.lineTo(jp.x + jp.w - 4, jp.y - 3 + bounce);
      ctx.lineTo(jp.x + jp.w + 5, jp.y + jp.h + 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.fillRect(jp.x + 3, jp.y + 1 + bounce, jp.w - 6, jp.h + 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(jp.x + 8, jp.y - 1 + bounce, jp.w - 16, 5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(jp.x + 14, jp.y - 1 + bounce, jp.w - 28, 2);

      // Rising animated chevrons
      ctx.strokeStyle = jp.cooldown > 0 ? '#facc15' : '#7dd3fc';
      ctx.lineWidth = 3;
      for (let i = 0; i < 2; i++) {
        const cy = jp.y - 12 - i * 11 + lift;
        ctx.globalAlpha = (i === 0 ? 0.85 : 0.45) * activePulse;
        ctx.beginPath();
        ctx.moveTo(cx - 14 + i * 3, cy + 5);
        ctx.lineTo(cx, cy - 2);
        ctx.lineTo(cx + 14 - i * 3, cy + 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // --- Hand-Crafted Destructible Props ---
    for (const pr of state.arena.props) {
      if (pr.destroyed) continue;
      this.drawProp(ctx, pr, t);
    }

    // --- Energy Core Control Zone (King of the Hill) ---
    if (state.core.active) {
      const c = state.core;
      const col = c.contested ? '#ef4444' : c.ownerFighterId ? '#22c55e' : '#facc15';
      ctx.save();
      // Vertical sky beacon beam
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.06;
      ctx.fillRect(c.x - 18, 0, 36, state.arena.height);
      // Capture area fill & rotating segmented ring
      ctx.globalAlpha = 0.1 + Math.sin(c.capturePulse) * 0.04;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.8 + Math.sin(c.capturePulse) * 0.16;
      ctx.setLineDash([16, 10]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Inner subtle compass ring
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();

      // Floating multi-facet Energy Core diamond crystal
      ctx.globalAlpha = 1;
      ctx.translate(c.x, c.y + Math.sin(t * 4) * 7);
      ctx.rotate(t * 1.9);
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(-18, -18, 36, 36);
      ctx.fillStyle = col;
      ctx.fillRect(-14, -14, 28, 28);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = col;
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }

    // --- Pickups with Ground Bob Shadow & Shimmer ---
    for (const pk of state.pickups) {
      const bob = Math.sin(pk.bobPhase) * 6;
      const py = pk.y + bob;
      const col = pk.kind === 'medkit' ? '#22c55e' : pk.kind === 'energy_orb' ? '#facc15' : '#38bdf8';

      ctx.save();
      // Subtle hover contact shadow
      ctx.fillStyle = 'rgba(12, 11, 22, 0.35)';
      ctx.beginPath();
      ctx.ellipse(pk.x, pk.y + 18, Math.max(6, 11 - bob * 0.4), 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft pulsing halo
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.18 + Math.sin(t * 6 + pk.bobPhase) * 0.08;
      ctx.beginPath();
      ctx.arc(pk.x, py, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (pk.kind === 'medkit') {
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(pk.x - 14, py - 12, 28, 24);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(pk.x - 11, py - 9, 22, 18);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(pk.x - 11, py + 5, 22, 4);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(pk.x - 3, py - 7, 6, 14);
        ctx.fillRect(pk.x - 7, py - 3, 14, 6);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(pk.x - 2, py - 6, 2, 10);
      } else if (pk.kind === 'energy_orb') {
        ctx.fillStyle = '#0c0b16';
        ctx.beginPath();
        ctx.arc(pk.x, py, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(pk.x, py, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(pk.x - 2, py - 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pk.x - 3, py - 4, 3, 3);
      } else {
        // Overcharge boost canister
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(pk.x - 10, py - 14, 20, 28);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(pk.x - 7, py - 11, 14, 22);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(pk.x - 5, py - 6, 10, 12);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pk.x - 3, py - 8, 3, 16);
      }
      ctx.restore();
    }

    // --- Telegraph Zones (Boss Meteors / Doom Wrath / Bifrost) ---
    for (const tg of state.telegraphs) {
      const pct = 1 - tg.timer / tg.maxTimer;
      ctx.save();
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = tg.color;
      ctx.globalAlpha = 0.14 + pct * 0.28;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.radius * pct, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.16 + pct * 0.3;
      ctx.fillRect(tg.x - 10 - pct * 8, 0, 20 + pct * 16, tg.y);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = pct * 0.55;
      ctx.fillRect(tg.x - 3, 0, 6, tg.y);
      ctx.restore();
    }

    // --- Web Lines ---
    for (const wl of this.webLines) {
      ctx.save();
      ctx.globalAlpha = wl.life / wl.maxLife;
      ctx.strokeStyle = '#0c0b16';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(wl.x1, wl.y1);
      ctx.lineTo(wl.x2, wl.y2);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // --- Zero-GC Ghost Afterimages behind dashing / fast fighters ---
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      const a = this.afterimages[i];
      if (!a.active) continue;
      const alpha = (a.life / a.maxLife) * 0.42;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = a.color;
      ctx.fillRect(
        Math.round(a.x - (a.isBoss ? 18 : 13)),
        Math.round(a.y - (a.isBoss ? 34 : 24)),
        a.isBoss ? 36 : 26,
        a.isBoss ? 68 : 48
      );
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillRect(Math.round(a.x - 6), Math.round(a.y - 20), 12, 34);
      ctx.restore();
    }

    // --- Fighters with Ground Contact Shadows ---
    const p1Fighter = state.fighters.find((ft) => ft.id === state.playerId);
    const playerTeam = p1Fighter?.team ?? 0;

    for (const f of state.fighters) {
      if (!f.alive) continue;
      const hero = getHero(f.heroId);
      const isMe = f.id === state.playerId;
      const isP2 = f.id === state.player2Id;
      const isAlly = !isMe && !isP2 && playerTeam > 0 && f.team === playerTeam;
      const pulse = 0.88 + Math.sin(t * 7) * 0.12;

      // Ground contact shadow projected straight onto nearest slope surface below!
      let shadowY: number | null = null;
      const footY = f.y + f.h * 0.5;
      for (const pl of state.arena.platforms) {
        if (pl.destroyed) continue;
        if (f.x < pl.x + 2 || f.x > pl.x + pl.w - 2) continue;
        const sy = getPlatformSurfaceY(pl, f.x, t);
        if (sy >= footY - 8 && (shadowY === null || sy < shadowY)) {
          shadowY = sy;
        }
      }
      if (shadowY !== null) {
        const distY = Math.max(0, shadowY - footY);
        if (distY < 260) {
          const factor = 1 - distY / 260;
          ctx.fillStyle = `rgba(12, 11, 22, ${(0.42 * factor).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(f.x, shadowY + 1, (f.isBoss ? 28 : 19) * factor, 4.5 * factor, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp ground halo ring + subtle spotlight aura so YOU & allies pop instantly
      ctx.save();
      if (isMe) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.beginPath();
        ctx.arc(f.x, f.y - 2, 34 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0c0b16';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(f.x, footY, 24 * pulse, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(f.x, footY, 24 * pulse, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.round(f.x - 16), Math.round(footY - 2), 32, 3);
      } else if (isP2 || isAlly) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.11)';
        ctx.beginPath();
        ctx.arc(f.x, f.y - 2, isP2 ? 30 : 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0c0b16';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(f.x, footY, isP2 ? 22 : 20, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(f.x, footY, isP2 ? 22 : 20, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.team > 0 || state.mode === 'boss') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(f.x, footY, 17, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.scaleX, f.scaleY);
      drawHeroCharacter(ctx, f.heroId, {
        x: 0,
        y: 0,
        facing: f.facing,
        aimAngle: f.aimAngle,
        scale: 1.72,
        walkPhase: f.walkPhase,
        isFlying: f.isFlying,
        pose: f.pose,
        time: t,
        hitFlash: f.hitFlash > 0,
        stealth: f.stealthTimer > 0 && !f.isPlayer,
        isClone: f.isClone,
        isBoss: f.isBoss,
        ultGlow: f.ultActiveTimer > 0 || f.ultChargeUpTimer > 0 || f.ultCharge >= 100,
        shieldActive: f.shieldHp > 0,
        reflectActive: f.reflectActive,
        empStunned: f.empTimer > 0,
        slowed: f.slowTimer > 0,
      });
      ctx.restore();

      // Overhead crisp pixel badge + trailing HP bar
      const by = f.y - (f.isBoss ? 72 : 49);
      const bob = Math.round(Math.sin(t * 6) * 2);
      const drawBadge = (label: string, accent: string, bg = '#0c0b16', yPos = by - 14) => {
        ctx.font = 'bold 10px "Silkscreen", monospace';
        const tw = Math.ceil(ctx.measureText(label).width);
        const pw = tw + 10;
        const ph = 14;
        const bx = Math.round(f.x - pw / 2);
        const iy = Math.round(yPos);
        ctx.fillStyle = bg;
        ctx.fillRect(bx, iy, pw, ph);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, iy, pw, ph);
        ctx.textAlign = 'center';
        ctx.fillStyle = accent;
        ctx.fillText(label, Math.round(f.x), iy + 11);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(f.x - 4, iy + ph + 1);
        ctx.lineTo(f.x + 4, iy + ph + 1);
        ctx.lineTo(f.x, iy + ph + 5);
        ctx.closePath();
        ctx.fill();
      };

      const bw = f.isBoss ? 92 : isMe ? 52 : 46;
      const barCol = isMe
        ? '#facc15'
        : isP2 || isAlly
          ? '#38bdf8'
          : f.isBoss
            ? '#22c55e'
            : '#ef4444';

      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(Math.round(f.x - bw / 2 - 2), Math.round(by - 2), bw + 4, isMe ? 9 : 8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(Math.round(f.x - bw / 2), Math.round(by), bw, isMe ? 5 : 4);
      // Ghost trailing damage fill on overhead bars
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(
        Math.round(f.x - bw / 2),
        Math.round(by),
        Math.round(bw * Math.max(0, Math.min(1, f.displayHp / f.maxHp))),
        isMe ? 5 : 4
      );
      ctx.fillStyle = barCol;
      ctx.fillRect(
        Math.round(f.x - bw / 2),
        Math.round(by),
        Math.round(bw * Math.max(0, f.hp / f.maxHp)),
        isMe ? 5 : 4
      );

      const showName = !state.demoMode && !f.isClone;
      const shortName =
        f.name.length > 14 ? `${f.name.slice(0, 13)}…` : f.name;

      if (isMe && !state.demoMode) {
        drawBadge(`YOU · ${shortName}`, '#facc15', '#0c0b16', by - 24 + bob);
      } else if (isP2) {
        drawBadge(`P2 · ${shortName}`, '#38bdf8', '#0c0b16', by - 24 + bob);
      } else if (isAlly) {
        drawBadge(f.isClone ? 'CLONE' : shortName, '#38bdf8', '#0b192c', by - 22);
      } else if (f.isBoss) {
        drawBadge('DOOM BOSS', '#4ade80', '#0c0b16', by - 22);
      } else if (f.isClone) {
        drawBadge('CLONE', '#f87171', '#0c0b16', by - 20);
      } else if (showName) {
        drawBadge(shortName, '#f8fafc', '#1e1b2e', by - 21);
      }

      if (f.ultChargeUpTimer > 0) {
        const ox = f.x + Math.cos(f.ultAngle) * 28;
        const oy = f.y - 8 + Math.sin(f.ultAngle) * 28;
        const r = 18 + Math.sin(t * 45) * 6;
        ctx.save();
        ctx.fillStyle = hero.palette.aura;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(ox, oy, r * 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // --- Beams with Crackling Electric Edge Arcs & Scorch Flare ---
    for (const b of state.beams) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      const pulse = 1 + Math.sin(t * 50) * 0.16;
      const w = b.width * pulse;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.34;
      ctx.fillRect(0, -w * 0.95, b.length, w * 1.9);
      ctx.globalAlpha = 0.92;
      ctx.fillRect(0, -w * 0.52, b.length, w * 1.04);
      ctx.fillStyle = b.coreColor;
      ctx.fillRect(0, -w * 0.24, b.length, w * 0.48);

      // Animated crackling arc ribbon across beam length
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let bx = 18; bx < b.length; bx += 42) {
        const off = Math.sin(t * 60 + bx * 0.15) * w * 0.65;
        if (bx === 18) ctx.moveTo(bx, off);
        else ctx.lineTo(bx, off);
      }
      ctx.stroke();

      // Origin shock flare
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, 0, w * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- Projectiles with Crisp Motion Streaks ---
    for (const p of state.projectiles) {
      // Motion streak tail
      if (p.vortexTimer === undefined && p.kind !== 'mjolnir') {
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > 120) {
          const tailLen = Math.min(44, spd * 0.048);
          const nx = p.vx / spd;
          const ny = p.vy / spd;
          ctx.save();
          ctx.strokeStyle = p.glowColor;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = Math.max(3, p.radius * 0.9);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - nx * tailLen, p.y - ny * tailLen);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));

      if (p.vortexTimer !== undefined) {
        ctx.rotate(p.rotation * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, 145, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.88;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#38bdf8';
          ctx.fillRect(-10, -135, 20, 120);
        }
        ctx.restore();
        continue;
      }

      ctx.fillStyle = p.glowColor;
      ctx.globalAlpha = 0.26;
      const gr = Math.round(p.radius * 1.75);
      ctx.fillRect(-gr, -gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;

      if (p.kind === 'mjolnir') {
        ctx.rotate(p.rotation);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-4, -12, 8, 22);
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(-14, -16, 28, 16);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-11, -13, 22, 10);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-11, -13, 22, 3);
      } else if (p.kind === 'batarang') {
        ctx.rotate(p.rotation * 1.4);
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(-13, -4, 26, 8);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-10, -2, 20, 4);
      } else if (p.kind === 'kunai') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(-13, -4, 26, 8);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-4, -2, 15, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-10, -2, 4, 4);
      } else if (p.kind === 'rasenshuriken') {
        ctx.rotate(p.rotation * 1.8);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(-6, -p.radius * 1.35, 12, p.radius * 1.1);
        }
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'missile') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(-11, -5, 22, 10);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-7, -3, 14, 6);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(5, -3, 4, 6);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-16, -3, 6, 6);
      } else if (p.kind === 'punch_wave') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-4, -24, 15, 48);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(4, -15, 9, 30);
      } else {
        ctx.fillStyle = p.glowColor;
        ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.radius * 0.6, -p.radius * 0.6, p.radius * 1.2, p.radius * 1.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-p.radius * 0.3, -p.radius * 0.3, p.radius * 0.6, p.radius * 0.6);
      }
      ctx.restore();
    }

    // --- Lightning Arcs ---
    for (const l of state.lightning) {
      ctx.save();
      ctx.globalAlpha = l.life / l.maxLife;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width * 2.0;
      ctx.beginPath();
      l.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, l.width * 0.65);
      ctx.stroke();
      ctx.restore();
    }

    // --- Expanding Shock Rings ---
    for (const r of this.rings) {
      const pct = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pct);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(2, 11 * (1 - pct));
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * pct, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- Crisp Impact Star-Flares ---
    for (const sp of this.sparks) {
      const pct = sp.life / sp.maxLife;
      const len = sp.size * (0.65 + (1 - pct) * 0.6);
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot);
      ctx.globalAlpha = pct;
      ctx.fillStyle = sp.color;
      ctx.fillRect(-len, -2.5 * pct, len * 2, 5 * pct);
      ctx.fillRect(-2.5 * pct, -len, 5 * pct, len * 2);
      ctx.restore();
    }

    // --- Zero-GC Pooled Pixel Particles ---
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      const s = Math.max(2, Math.round(p.size));
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;

    // --- Spring-Scale Floating Damage Numbers ---
    ctx.textAlign = 'center';
    for (const tx of this.texts) {
      const pct = tx.life / tx.maxLife;
      const pop = pct > 0.8 ? 1 + (pct - 0.8) * 1.9 : 1;
      ctx.save();
      ctx.translate(Math.round(tx.x), Math.round(tx.y));
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, pct * 1.8);
      ctx.font = tx.big ? 'bold 21px "Silkscreen", monospace' : 'bold 14px "Silkscreen", monospace';
      ctx.fillStyle = '#0c0b16';
      ctx.fillText(tx.text, 2, 2);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Renders true sloped, peaked gable, arched glass, and jagged island pixel-art terrain
   * synced 1-to-1 with `getPlatformSurfaceY` and `getPlatformBottomY`.
   */
  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    pl: Platform,
    theme: ReturnType<typeof getMapTheme>,
    time: number
  ): void {
    const steps = Math.max(6, Math.min(28, Math.ceil(pl.w / 32)));
    const topPts: { x: number; y: number }[] = [];
    const botPts: { x: number; y: number }[] = [];

    for (let i = 0; i <= steps; i++) {
      const x = pl.x + (pl.w * i) / steps;
      topPts.push({ x, y: getPlatformSurfaceY(pl, x, time) });
      botPts.push({ x, y: getPlatformBottomY(pl, x, time) });
    }

    const traceBody = () => {
      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
      for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
      ctx.closePath();
    };

    // --- Glass Skybridge (Stark Tower) ---
    if (pl.kind === 'glass_bridge') {
      ctx.save();
      traceBody();
      ctx.strokeStyle = '#0c0b16';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.fill();

      // Specular glass sheen top line
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4;
      ctx.beginPath();
      topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 1) : ctx.lineTo(pt.x, pt.y + 1)));
      ctx.stroke();

      // Diagonal glass panel glint ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      for (let gx = pl.x + 28; gx < pl.x + pl.w - 22; gx += 52) {
        const ty = getPlatformSurfaceY(pl, gx, time);
        const by = getPlatformBottomY(pl, gx, time);
        ctx.beginPath();
        ctx.moveTo(gx, ty + 3);
        ctx.lineTo(gx - 8, by - 3);
        ctx.stroke();
      }
      // Shatter crack webs when damaged
      if (pl.hp !== undefined && pl.maxHp && pl.hp < pl.maxHp * 0.7) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (const frac of [0.33, 0.66]) {
          const cx = pl.x + pl.w * frac;
          const cy = getPlatformSurfaceY(pl, cx, time);
          ctx.beginPath();
          ctx.moveTo(cx - 10, cy + 1);
          ctx.lineTo(cx + 2, cy + 9);
          ctx.lineTo(cx + 12, cy + pl.h - 2);
          ctx.moveTo(cx + 2, cy + 9);
          ctx.lineTo(cx - 6, cy + pl.h - 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }

    // --- Shinobi Wire Walkway (Hidden Leaf) ---
    if (pl.kind === 'oneway' && pl.h <= 14) {
      ctx.save();
      ctx.strokeStyle = '#0c0b16';
      ctx.lineWidth = 10;
      ctx.beginPath();
      topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 3) : ctx.lineTo(pt.x, pt.y + 3)));
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    ctx.save();
    // 1. Crisp comic ink outer outline & solid body fill
    traceBody();
    ctx.strokeStyle = '#0c0b16';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = theme.platformBody;
    ctx.fill();

    // Clip interior architectural detail cleanly to exact slope polygon
    ctx.save();
    traceBody();
    ctx.clip();

    if (theme.id === 'stark_tower') {
      // Dark steel under-truss cross bracing & riveted panel seams
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.lineWidth = 3;
      const cell = 44;
      for (let rx = pl.x; rx < pl.x + pl.w; rx += cell) {
        const ty = getPlatformSurfaceY(pl, rx, time);
        const by = getPlatformBottomY(pl, rx, time);
        ctx.beginPath();
        ctx.moveTo(rx, ty + 10);
        ctx.lineTo(rx, by);
        ctx.moveTo(rx, ty + 10);
        ctx.lineTo(rx + cell, by);
        ctx.stroke();
        // Rivet highlights
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.fillRect(Math.round(rx + 6), Math.round(ty + 18), 3, 3);
      }
      // Subtle cyan under-lit deck strip on floating girders
      if (pl.h <= 46) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        botPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y - 3) : ctx.lineTo(pt.x, pt.y - 3)));
        ctx.stroke();
      }
    } else if (theme.id === 'hyperbolic_wasteland') {
      // Layered geological sandstone strata bands & shaded rock facets
      const strataCols = ['#a8a29e', '#57534e', '#44403c'];
      strataCols.forEach((sc, sIdx) => {
        ctx.strokeStyle = sc;
        ctx.lineWidth = 6 + sIdx * 2;
        ctx.beginPath();
        topPts.forEach((pt, i) => {
          const sy = pt.y + 17 + sIdx * 20 + Math.sin(i * 1.3 + sIdx) * 3;
          if (i === 0) ctx.moveTo(pt.x, sy);
          else ctx.lineTo(pt.x, sy);
        });
        ctx.stroke();
      });
      // Vertical cliff crack hatching
      ctx.fillStyle = 'rgba(12, 11, 22, 0.25)';
      for (let cx = pl.x + 32; cx < pl.x + pl.w - 16; cx += 54) {
        const ty = getPlatformSurfaceY(pl, cx, time);
        const by = getPlatformBottomY(pl, cx, time);
        ctx.fillRect(Math.round(cx), Math.round(ty + 14), 3, Math.round(by - ty - 18));
      }
    } else {
      // Hidden Leaf dark timber rafters & warm slatted wood siding
      ctx.fillStyle = 'rgba(12, 11, 22, 0.36)';
      for (let tx = pl.x + 20; tx < pl.x + pl.w - 8; tx += 36) {
        const ty = getPlatformSurfaceY(pl, tx, time);
        const by = getPlatformBottomY(pl, tx, time);
        ctx.fillRect(Math.round(tx), Math.round(ty + 14), 4, Math.round(by - ty));
      }
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      botPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y - 3) : ctx.lineTo(pt.x, pt.y - 3)));
      ctx.stroke();
    }

    // Top deck sloped cap stripe following exact surface curve
    ctx.strokeStyle = theme.platformTop;
    ctx.lineWidth = Math.min(18, Math.max(10, pl.h * 0.42));
    ctx.beginPath();
    topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 4) : ctx.lineTo(pt.x, pt.y + 4)));
    ctx.stroke();

    // Crisp specular edge highlight right on the walkable crest
    ctx.strokeStyle =
      theme.id === 'hyperbolic_wasteland'
        ? '#ffffff'
        : theme.id === 'hidden_leaf'
          ? '#fca5a5'
          : '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 1) : ctx.lineTo(pt.x, pt.y + 1)));
    ctx.stroke();

    // Accent trim rail below the top cap
    ctx.strokeStyle = theme.platformTrim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 13) : ctx.lineTo(pt.x, pt.y + 13)));
    ctx.stroke();

    ctx.restore(); // end clip

    // Special architectural flourishes outside clip:
    // 1) Exposed rebar hanging underneath jagged floating debris slabs (Stark Tower)
    if (theme.id === 'stark_tower' && pl.jaggedBottom) {
      ctx.fillStyle = '#f97316';
      for (let i = 1; i < botPts.length; i += 2) {
        const bp = botPts[i];
        ctx.fillRect(Math.round(bp.x - 1), Math.round(bp.y - 2), 3, 12 + (i % 3) * 5);
      }
    }

    // 2) Authentic Japanese upturned curved eaves & golden gable ridge ornament (Hidden Leaf)
    if (pl.kind === 'roof') {
      const lpt = topPts[0];
      const rpt = topPts[topPts.length - 1];
      // Upturned left & right eave horns
      for (const [pt, dir] of [
        [lpt, -1],
        [rpt, 1],
      ] as const) {
        ctx.fillStyle = '#0c0b16';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - 2);
        ctx.lineTo(pt.x + dir * 20, pt.y - 10);
        ctx.lineTo(pt.x + dir * 16, pt.y + 9);
        ctx.lineTo(pt.x, pt.y + 11);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + dir * 15, pt.y - 6);
        ctx.lineTo(pt.x + dir * 12, pt.y + 6);
        ctx.lineTo(pt.x, pt.y + 8);
        ctx.closePath();
        ctx.fill();
      }
      // Golden ridge crest finial on peaked gable roofs
      if (pl.peakHeight && pl.peakHeight > 12) {
        const peakX = pl.x + pl.w * 0.5;
        const peakY = getPlatformSurfaceY(pl, peakX, time);
        ctx.fillStyle = '#0c0b16';
        ctx.fillRect(Math.round(peakX - 9), Math.round(peakY - 12), 18, 12);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(Math.round(peakX - 6), Math.round(peakY - 9), 12, 8);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(Math.round(peakX - 2), Math.round(peakY - 14), 4, 6);
      }
    }

    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, pr: DestructibleProp, t: number): void {
    const cx = pr.x + pr.w / 2;
    const dmgPct = pr.hp / pr.maxHp;

    ctx.save();
    if (pr.hitFlash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4);
      ctx.restore();
      return;
    }

    // Grounding skirt so flat-bottomed props seat flush on sloped roofs & canyon ledges
    ctx.fillStyle = '#0c0b16';
    ctx.fillRect(pr.x + 2, pr.y + pr.h - 2, pr.w - 4, 7);

    if (pr.kind === 'boulder') {
      // Faceted chiseled rock cluster
      ctx.fillStyle = '#0c0b16';
      ctx.beginPath();
      ctx.moveTo(pr.x + 2, pr.y + pr.h);
      ctx.lineTo(pr.x - 2, pr.y + pr.h * 0.48);
      ctx.lineTo(pr.x + pr.w * 0.24, pr.y);
      ctx.lineTo(pr.x + pr.w * 0.78, pr.y + 4);
      ctx.lineTo(pr.x + pr.w + 2, pr.y + pr.h * 0.52);
      ctx.lineTo(pr.x + pr.w - 4, pr.y + pr.h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#78716c';
      ctx.beginPath();
      ctx.moveTo(pr.x + 5, pr.y + pr.h - 3);
      ctx.lineTo(pr.x + 2, pr.y + pr.h * 0.48);
      ctx.lineTo(pr.x + pr.w * 0.26, pr.y + 4);
      ctx.lineTo(pr.x + pr.w * 0.75, pr.y + 7);
      ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.52);
      ctx.lineTo(pr.x + pr.w - 7, pr.y + pr.h - 3);
      ctx.closePath();
      ctx.fill();

      // Sunlit upper facet & deep shadow face
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.moveTo(pr.x + 5, pr.y + pr.h * 0.46);
      ctx.lineTo(pr.x + pr.w * 0.26, pr.y + 4);
      ctx.lineTo(pr.x + pr.w * 0.62, pr.y + 8);
      ctx.lineTo(pr.x + pr.w * 0.4, pr.y + pr.h * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.moveTo(pr.x + pr.w * 0.58, pr.y + pr.h * 0.45);
      ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.52);
      ctx.lineTo(pr.x + pr.w - 7, pr.y + pr.h - 3);
      ctx.lineTo(pr.x + pr.w * 0.48, pr.y + pr.h - 3);
      ctx.closePath();
      ctx.fill();
    } else if (pr.kind === 'reactor_core') {
      // Soft glowing blue aura behind Stark arc reactor pylon
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, pr.y + pr.h * 0.5, pr.w * 0.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
      // Top & bottom metallic coil caps
      ctx.fillStyle = '#64748b';
      ctx.fillRect(pr.x + 2, pr.y + 2, pr.w - 4, 8);
      ctx.fillRect(pr.x + 2, pr.y + pr.h - 10, pr.w - 4, 8);
      // Pulsing energy plasma glass core
      const glow = 0.72 + Math.sin(t * 8) * 0.25;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(pr.x + 8, pr.y + 12, pr.w - 16, pr.h - 24);
      ctx.fillStyle = '#7dd3fc';
      ctx.globalAlpha = glow;
      ctx.fillRect(pr.x + 12, pr.y + 12, pr.w - 24, pr.h - 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pr.x + 16, pr.y + 14, 6, pr.h - 28);
      ctx.globalAlpha = 1;
      // Copper coil rings
      ctx.fillStyle = '#f97316';
      ctx.fillRect(pr.x + 4, pr.y + 22, pr.w - 8, 4);
      ctx.fillRect(pr.x + 4, pr.y + pr.h - 26, pr.w - 8, 4);
    } else if (pr.kind === 'crate') {
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(pr.x - 3, pr.y - 3, pr.w + 6, pr.h + 6);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(pr.x + 5, pr.y + 5, pr.w - 10, pr.h - 10);
      // Diagonal cross-brace slat
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pr.x + 4, pr.y + 4);
      ctx.lineTo(pr.x + pr.w - 4, pr.y + pr.h - 4);
      ctx.moveTo(pr.x + pr.w - 4, pr.y + 4);
      ctx.lineTo(pr.x + 4, pr.y + pr.h - 4);
      ctx.stroke();
      // Iron corner brackets
      ctx.fillStyle = '#334155';
      for (const [bx, by] of [
        [pr.x, pr.y],
        [pr.x + pr.w - 8, pr.y],
        [pr.x, pr.y + pr.h - 8],
        [pr.x + pr.w - 8, pr.y + pr.h - 8],
      ]) {
        ctx.fillRect(bx, by, 8, 8);
      }
    } else if (pr.kind === 'lantern_post') {
      // Warm glowing halo pool
      ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, pr.y + 20, 34, 0, Math.PI * 2);
      ctx.fill();
      // Dark timber shaft
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(cx - 6, pr.y + 18, 12, pr.h - 18);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - 4, pr.y + 20, 8, pr.h - 20);
      // Lantern box
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(pr.x, pr.y + 8, pr.w, 22);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(pr.x + 3, pr.y + 11, pr.w - 6, 16);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(pr.x + 7, pr.y + 14, pr.w - 14, 10);
      // Traditional pitched wooden cap roof
      ctx.fillStyle = '#0c0b16';
      ctx.beginPath();
      ctx.moveTo(pr.x - 8, pr.y + 10);
      ctx.lineTo(cx, pr.y - 4);
      ctx.lineTo(pr.x + pr.w + 8, pr.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(pr.x - 4, pr.y + 9);
      ctx.lineTo(cx, pr.y);
      ctx.lineTo(pr.x + pr.w + 4, pr.y + 9);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp damage crack overlay when prop < 65% HP
    if (dmgPct < 0.65) {
      ctx.strokeStyle = '#0c0b16';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 8, pr.y + 6);
      ctx.lineTo(cx + 2, pr.y + pr.h * 0.45);
      ctx.lineTo(cx - 4, pr.y + pr.h - 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSpeedLines(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    ctx.strokeStyle = this.speedlineColor;
    ctx.globalAlpha = Math.min(0.45, this.speedlineTimer * 0.65);
    const cx = w / 2;
    const cy = h / 2;
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2 + this.time * 6;
      const r0 = Math.min(w, h) * (0.26 + (i % 3) * 0.08);
      const r1 = Math.max(w, h) * 0.85;
      ctx.lineWidth = i % 2 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCrosshair(
    ctx: CanvasRenderingContext2D,
    mx: number,
    my: number,
    player: Fighter | undefined
  ): void {
    const spread = 4 + this.crosshairRecoil * 6;
    const ultPct = player ? Math.min(1, player.ultCharge / 100) : 0;
    const ultReady = ultPct >= 1;
    const col = ultReady ? '#facc15' : '#ffffff';

    ctx.save();
    ctx.translate(Math.round(mx), Math.round(my));

    // Diegetic subtle circular Ult charge arc right around your aim reticle
    if (player && ultPct > 0.05) {
      ctx.strokeStyle = ultReady ? '#facc15' : 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = ultReady ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + ultPct * Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = '#0c0b16';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-(spread + 8), 0);
    ctx.lineTo(-spread, 0);
    ctx.moveTo(spread, 0);
    ctx.lineTo(spread + 8, 0);
    ctx.moveTo(0, -(spread + 8));
    ctx.lineTo(0, -spread);
    ctx.moveTo(0, spread);
    ctx.lineTo(0, spread + 8);
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = ultReady ? '#facc15' : '#ef4444';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }

  private drawOffscreenPointers(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    vw: number,
    vh: number,
    cam: CameraState
  ): void {
    const p1 = state.fighters.find((f) => f.id === state.playerId);
    if (!p1) return;

    const pad = 34;
    for (const f of state.fighters) {
      if (!f.alive || f.isClone || f.id === state.playerId) continue;
      const isAlly = p1.team > 0 && f.team === p1.team;
      const isDangerBoss = Boolean(f.isBoss);
      if (!isAlly && !isDangerBoss) continue;

      const sx = vw / 2 + (f.x - cam.x) * cam.zoom;
      const sy = vh / 2 + (f.y - cam.y) * cam.zoom;
      if (sx >= 16 && sx <= vw - 16 && sy >= 16 && sy <= vh - 16) continue;

      const ang = Math.atan2(sy - vh / 2, sx - vw / 2);
      const ex = Math.max(pad, Math.min(vw - pad, sx));
      const ey = Math.max(pad + 24, Math.min(vh - pad - 24, sy));
      const label = f.id === state.player2Id ? 'P2' : isDangerBoss ? 'BOSS' : 'ALLY';
      const accent = isDangerBoss ? '#ef4444' : '#38bdf8';

      ctx.save();
      ctx.translate(Math.round(ex), Math.round(ey));
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = '#0c0b16';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-7, -9);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-5, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.font = 'bold 9px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0c0b16';
      ctx.fillText(label, 1, 18);
      ctx.fillStyle = accent;
      ctx.fillText(label, 0, 17);
      ctx.restore();
    }
  }
}
