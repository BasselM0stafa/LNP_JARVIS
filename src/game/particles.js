/**
 * Cartoon 2D particle FX system for Jarvis: LNP Dash.
 * Includes glossy fluid trail bubbles, jump/landing splash rings,
 * syringe launch LNP droplet puffs, squishy lipid-burst droplets on absorption,
 * and floating microscope bokeh dust motes.
 */

const MAX_TRAIL = 48;
const MAX_PARTICLES = 135;

export class ParticleSystem {
  constructor() {
    this.trail = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.trailTimer = 0;
  }

  reset() {
    this.trail.length = 0;
    this.particles.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;
    this.trailTimer = 0;
  }

  spawnPopup(x, y, text, color = '#fde047', scale = 1) {
    if (this.popups.length >= 14) this.popups.shift();
    this.popups.push({
      x,
      y,
      text,
      color,
      scale,
      life: 0,
      maxLife: 0.78,
    });
  }

  spawnSplashRing(x, y, maxRadius = 28, color = '#67e8f9') {
    if (this.rings.length >= 16) this.rings.shift();
    this.rings.push({
      x,
      y,
      radius: 4,
      maxRadius,
      life: 0,
      maxLife: 0.34,
      color,
    });
  }

  spawnTrailPoint(x, y, size, surgeFactor, dt, skin, shielded = false) {
    this.trailTimer += dt;
    const interval = surgeFactor > 0.35 ? 0.015 : 0.022;
    if (this.trailTimer < interval) return;
    this.trailTimer = 0;

    if (this.trail.length >= MAX_TRAIL) {
      this.trail.shift();
    }

    const jitter = (Math.random() - 0.5) * 10;
    this.trail.push({
      x: x + size * 0.3,
      y: y + size * 0.5 + jitter,
      vx: -46 - surgeFactor * 95,
      vy: jitter * 2.1,
      life: 0,
      maxLife: 0.32 + surgeFactor * 0.16,
      radius: 3 + Math.random() * 3.2,
      bright: surgeFactor > 0.25 || shielded,
      rgb: shielded
        ? '96, 165, 250'
        : surgeFactor > 0.25
          ? skin.trailBrightColor
          : skin.trailColor,
      outline: !shielded,
    });
  }

  spawnInjectionBurst(x, y, color = '#22d3ee') {
    this.spawnSplashRing(x + 8, y, 52, '#a5f3fc');
    for (let i = 0; i < 26; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const spread = (Math.random() - 0.5) * 0.78;
      const speed = 115 + Math.random() * 340;
      this.particles.push({
        x: x + Math.random() * 8,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
        size: 3 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#e0f2fe' : i % 2 === 0 ? '#38bdf8' : color,
        shape: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  spawnJumpSparks(x, y, size, color = '#67e8f9') {
    this.spawnSplashRing(x + size * 0.5, y + size, 24, '#e0f2fe');
    for (let i = 0; i < 9; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      this.particles.push({
        x: x + Math.random() * size,
        y: y + size,
        vx: -85 - Math.random() * 110,
        vy: -38 - Math.random() * 98,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.18,
        size: 2.8 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#e0f2fe' : color,
        shape: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  spawnLandingSplash(x, y, size, color = '#67e8f9') {
    this.spawnSplashRing(x + size * 0.5, y + size, 26, color);
    for (let i = 0; i < 7; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const side = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + size * 0.5 + side * (Math.random() * 10),
        y: y + size - 2,
        vx: side * (55 + Math.random() * 95),
        vy: -55 - Math.random() * 75,
        life: 0,
        maxLife: 0.26 + Math.random() * 0.16,
        size: 2.5 + Math.random() * 2.5,
        color: i % 3 === 0 ? '#f8fafc' : color,
        shape: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  spawnOrbBurst(cx, cy, color = '#67e8f9', count = 16) {
    this.spawnSplashRing(cx, cy, 38, color);
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = (Math.PI * 2 * i) / count;
      const speed = 75 + Math.random() * 145;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.22,
        size: 2.8 + Math.random() * 2.8,
        color,
        shape: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  spawnDeathBurst(cx, cy, accentColor = '#fb923c') {
    this.spawnSplashRing(cx, cy, 58, accentColor);
    for (let i = 0; i < 34; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.24;
      const speed = 90 + Math.random() * 300;
      const isBlob = i % 2 === 0;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 70,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.42,
        size: isBlob ? 5.2 + Math.random() * 4.5 : 3.2 + Math.random() * 2.8,
        color: i % 4 === 0 ? accentColor : i % 3 === 0 ? '#a5f3fc' : '#22d3ee',
        shape: isBlob ? 'blob' : 'droplet',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
      });
    }
  }

  spawnWinBurst(gx, gy) {
    this.spawnSplashRing(gx, gy, 76, '#93c5fd');
    for (let i = 0; i < 34; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = (Math.PI * 2 * i) / 34;
      const dist = 54 + Math.random() * 26;
      this.particles.push({
        x: gx + Math.cos(angle) * dist,
        y: gy + Math.sin(angle) * dist,
        vx: -Math.cos(angle) * (60 + Math.random() * 80),
        vy: -Math.sin(angle) * (60 + Math.random() * 80),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        size: 3.2 + Math.random() * 3.4,
        color: i % 2 === 0 ? '#60a5fa' : '#a5f3fc',
        shape: 'droplet',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  update(dt) {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.life / r.maxLife;
      r.radius = 6 + (r.maxRadius - 6) * (1 - (1 - p) * (1 - p));
    }

    for (let i = this.trail.length - 1; i >= 0; i -= 1) {
      const p = this.trail[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.trail.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shape === 'blob') {
        p.vy += 460 * dt;
        p.rotation += p.vRot * dt;
      } else {
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y -= 42 * dt;
    }
  }

  draw(ctx, cameraX) {
    // Fluid splash rings
    for (let i = 0; i < this.rings.length; i += 1) {
      const r = this.rings[i];
      const alpha = (1 - r.life / r.maxLife) * 0.72;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - r.life / r.maxLife) + 0.8;
      ctx.beginPath();
      ctx.arc(r.x - cameraX, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Glossy fluid trail bubbles behind Jarvis
    for (let i = 0; i < this.trail.length; i += 1) {
      const p = this.trail[i];
      const lifeRatio = p.life / p.maxLife;
      const alpha = (1 - lifeRatio) * (p.bright ? 0.82 : 0.56);
      const radius = p.radius * (1 - lifeRatio * 0.62);
      const sx = p.x - cameraX;

      ctx.fillStyle = `rgba(${p.rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, p.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Tiny glossy bubble glint
      if (radius > 2.2) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx - radius * 0.3, p.y - radius * 0.3, radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Cartoon lipid droplets & blobs
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const alpha = 1 - p.life / p.maxLife;
      const sx = p.x - cameraX;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      if (p.shape === 'blob') {
        ctx.translate(sx, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#180a1c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.75, p.size * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(-p.size * 0.22, -p.size * 0.18, p.size * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = 'rgba(20, 8, 26, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(sx - p.size * 0.28, p.y - p.size * 0.28, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / combo / close-call popups
    if (this.popups.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.popups.length; i += 1) {
        const pop = this.popups[i];
        const t = pop.life / pop.maxLife;
        const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
        const popScale = pop.scale * (t < 0.15 ? 0.8 + (t / 0.15) * 0.32 : 1.12 - t * 0.14);
        const sx = pop.x - cameraX;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sx, pop.y);
        ctx.scale(popScale, popScale);
        ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(20, 8, 26, 0.92)';
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }
}
