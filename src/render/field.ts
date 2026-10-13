/**
 * Canvas renderer for the asteroid field. Pure drawing — it reads game state
 * but never mutates it. Everything is drawn in world units scaled to fit the
 * canvas, so the field looks identical at any window size.
 */
import { CONFIG } from '../game/config';
import { mulberry32 } from '../game/rng';
import type { GameState, Vec2 } from '../game/types';

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

const STATE_COLORS: Record<string, string> = {
  idle: '#64748b',
  outbound: '#22d3ee',
  mining: '#fbbf24',
  inbound: '#34d399',
  unloading: '#a5b4fc',
  recharging: '#f472b6',
};

export class FieldRenderer {
  private stars: Star[] = [];
  private particles: Particle[] = [];
  private sparkCooldown = 0;

  private ensureStars(): void {
    if (this.stars.length) return;
    const rand = mulberry32(0xc0ffee);
    for (let i = 0; i < 280; i += 1) {
      this.stars.push({
        x: rand() * 2 - 1,
        y: rand() * 2 - 1,
        r: 0.3 + rand() * 1.1,
        a: 0.12 + rand() * 0.65,
      });
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    width: number,
    height: number,
    time: number,
    dt: number,
  ): void {
    this.ensureStars();
    const cx = width / 2;
    const cy = height / 2;
    const scale = Math.min(width, height) / (CONFIG.worldRadius * 2 + 18);
    const toScreen = (p: Vec2): Vec2 => ({ x: cx + p.x * scale, y: cy + p.y * scale });

    this.drawBackground(ctx, width, height, cx, cy);
    this.drawRings(ctx, cx, cy, scale);
    this.drawAsteroids(ctx, state, toScreen, scale);
    this.drawStation(ctx, state, cx, cy, scale, time);
    this.updateParticles(state, dt, toScreen);
    this.drawDrones(ctx, state, toScreen, scale, dt);
    this.drawParticles(ctx);
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cx: number,
    cy: number,
  ): void {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.7);
    grad.addColorStop(0, '#0b1224');
    grad.addColorStop(0.55, '#070b16');
    grad.addColorStop(1, '#03040a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    for (const star of this.stars) {
      const x = cx + star.x * width * 0.5;
      const y = cy + star.y * height * 0.5;
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#cbd5f5';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawRings(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number): void {
    ctx.save();
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(56,189,248,0.12)';
    for (const r of [CONFIG.fieldInnerRadius, CONFIG.worldRadius]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAsteroids(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    toScreen: (p: Vec2) => Vec2,
    scale: number,
  ): void {
    for (const rock of state.asteroids) {
      const p = toScreen(rock.pos);
      const outline = rock.radius * scale;
      if (rock.respawn > 0) {
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = '#475569';
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, outline * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        continue;
      }

      const richness = Math.min(1, rock.ore / rock.oreMax);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rotation);

      ctx.beginPath();
      const n = rock.shape.length;
      for (let i = 0; i < n; i += 1) {
        const angle = (i / n) * Math.PI * 2;
        const r = outline * rock.shape[i];
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const fill = ctx.createLinearGradient(-outline, -outline, outline, outline);
      fill.addColorStop(0, '#4b5563');
      fill.addColorStop(1, '#1f2937');
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Ore veins glow amber; they dim as the rock is worked out.
      ctx.globalAlpha = 0.15 + richness * 0.65;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(outline * 0.15, -outline * 0.1, outline * 0.34 * (0.4 + richness * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  private drawStation(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    cx: number,
    cy: number,
    scale: number,
    time: number,
  ): void {
    const r = CONFIG.stationRadius * scale;
    ctx.save();
    ctx.translate(cx, cy);

    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3.2);
    glow.addColorStop(0, 'rgba(34,211,238,0.35)');
    glow.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 0.25);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const body = ctx.createLinearGradient(-r, -r, r, r);
    body.addColorStop(0, '#0e7490');
    body.addColorStop(1, '#164e63');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#22d3ee';
    ctx.stroke();

    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(165,180,252,0.7)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    void state;
  }

  private drawDrones(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    toScreen: (p: Vec2) => Vec2,
    scale: number,
    dt: number,
  ): void {
    const size = Math.max(3.4, scale * 0.9);
    this.sparkCooldown -= dt;

    for (const drone of state.drones) {
      const p = toScreen(drone.pos);
      const color = STATE_COLORS[drone.state] ?? '#94a3b8';

      // engine trail
      if (drone.trail.length > 1) {
        ctx.beginPath();
        for (let i = 0; i < drone.trail.length; i += 1) {
          const tp = toScreen(drone.trail[i]);
          if (i === 0) ctx.moveTo(tp.x, tp.y);
          else ctx.lineTo(tp.x, tp.y);
        }
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // mining beam
      if (drone.state === 'mining' && drone.target !== null) {
        const rock = state.asteroids.find((a) => a.id === drone.target);
        if (rock) {
          const rp = toScreen(rock.pos);
          ctx.strokeStyle = 'rgba(251,191,36,0.85)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(rp.x, rp.y);
          ctx.stroke();
          if (this.sparkCooldown <= 0) this.spawnSparks(rp.x, rp.y, '#fbbf24');
        }
      }

      // docking beam
      if (drone.state === 'unloading' || drone.state === 'recharging') {
        const center = toScreen({ x: 0, y: 0 });
        ctx.strokeStyle = 'rgba(165,180,252,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(center.x, center.y);
        ctx.stroke();
      }

      // hull
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(drone.heading);
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.7, size * 0.62);
      ctx.lineTo(-size * 0.7, -size * 0.62);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.restore();

      // cargo pip
      if (drone.cargo > 0.5) {
        ctx.fillStyle = 'rgba(251,191,36,0.9)';
        ctx.fillRect(p.x - 2, p.y - size - 5, Math.min(4 + drone.cargo * 0.4, 14), 2);
      }
    }

    if (this.sparkCooldown <= 0) this.sparkCooldown = 0.05;
  }

  private spawnSparks(x: number, y: number, color: string): void {
    for (let i = 0; i < 2; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 12 + Math.random() * 26;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5,
        max: 0.5,
        size: 1 + Math.random() * 1.4,
        color,
      });
    }
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }

  private updateParticles(
    state: GameState,
    dt: number,
    toScreen: (p: Vec2) => Vec2,
  ): void {
    // Drones dumping cargo at the station puff out alloy particles.
    for (const drone of state.drones) {
      if (drone.state === 'unloading' && drone.cargo > 0 && Math.random() < dt * 10) {
        const c = toScreen({ x: 0, y: 0 });
        this.spawnSparks(c.x, c.y, '#a5b4fc');
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
