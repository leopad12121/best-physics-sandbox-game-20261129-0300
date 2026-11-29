// Verlet physics: points, beams, balls, static ground and breakable joints.
// One fixed step (1/60 s) is deterministic for a given seed: no wall-clock, no Math.random.
import { makeRng } from './rng.js';

export const MATERIALS = {
  wood: { color: '#c98f4e', dark: '#8a5a28', breakStrain: 0.22, width: 7, cost: 1 },
  steel: { color: '#7fa8c9', dark: '#4a6d8c', breakStrain: 0.10, width: 5, cost: 2 },
  strut: { color: '#e0a458', dark: '#9c6b2e', breakStrain: 0.30, width: 4, cost: 1 },
  rope: { color: '#d8c690', dark: '#a08c54', breakStrain: 0.55, width: 3, cost: 1 },
};

export class VerletPoint {
  constructor(x, y, pinned = false) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.pinned = pinned;
    this.radius = 0; // >0 makes this point a ball/wheel that collides as a circle
    this.grabbed = false;
  }
}

export class Beam {
  constructor(a, b, material) {
    this.a = a; this.b = b;
    this.material = material;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.stress = 0; // 0 calm .. 1 about to snap
    this.broken = false;
    this.age = 0;
  }
  currentLength() {
    return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y);
  }
  strain() {
    return Math.abs(this.currentLength() - this.rest) / Math.max(1, this.rest);
  }
}

export class Thruster {
  constructor(point, angle) {
    this.point = point;
    this.angle = angle; // radians, pushes along this direction
    this.on = true;
    this.power = 0.55;
    this.flame = 0; // animated 0..1 for the renderer
  }
}

export class Particle {
  constructor(x, y, vx, vy, life, color, size) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life; this.color = color; this.size = size;
  }
}

export class VerletWorld {
  constructor(width, height, seed = 1) {
    this.width = width;
    this.height = height;
    this.rng = makeRng(seed);
    this.points = [];
    this.beams = [];
    this.segments = []; // static ground: {x1,y1,x2,y2}
    this.thrusters = [];
    this.particles = [];
    this.gravity = 900; // px / s^2
    this.gravityOn = true;
    this.wind = 0; // px / s^2, -1 left .. 1 right scaled by windForce
    this.windForce = 260;
    this.time = 0;
    this.breaks = 0;
    this.onBreak = null; // (beam, x, y) => void
    this.onImpact = null; // (x, y, strength) => void
  }

  addPoint(x, y, pinned = false) {
    const p = new VerletPoint(x, y, pinned);
    this.points.push(p);
    return p;
  }

  addBall(x, y, radius, pinned = false) {
    const p = this.addPoint(x, y, pinned);
    p.radius = radius;
    return p;
  }

  addBeam(a, b, material = 'wood') {
    if (a === b) return null;
    for (const beam of this.beams) {
      if ((beam.a === a && beam.b === b) || (beam.a === b && beam.b === a)) return beam;
    }
    const beam = new Beam(a, b, material);
    this.beams.push(beam);
    return beam;
  }

  removeBeam(beam) {
    const i = this.beams.indexOf(beam);
    if (i >= 0) this.beams.splice(i, 1);
  }

  removePoint(point) {
    this.beams = this.beams.filter((b) => b.a !== point && b.b !== point);
    this.thrusters = this.thrusters.filter((t) => t.point !== point);
    const i = this.points.indexOf(point);
    if (i >= 0) this.points.splice(i, 1);
  }

  addSegment(x1, y1, x2, y2) {
    this.segments.push({ x1, y1, x2, y2 });
    return this.segments[this.segments.length - 1];
  }

  addThruster(point, angle) {
    const t = new Thruster(point, angle);
    this.thrusters.push(t);
    return t;
  }

  burst(x, y, count, colors, speed = 260, life = 0.7) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.3 + this.rng() * 0.7);
      const color = colors[Math.floor(this.rng() * colors.length)];
      this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s - 60, life * (0.6 + this.rng() * 0.6), color, 2 + this.rng() * 3));
    }
  }

  explode(x, y, radius = 170, power = 900) {
    this.burst(x, y, 42, ['#ffb454', '#ff7a3c', '#ffd76a', '#ffffff'], 420, 0.9);
    this.burst(x, y, 18, ['#8a8f98', '#5c6470'], 180, 1.2);
    for (const p of this.points) {
      if (p.pinned) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        const f = (1 - d / radius) * power;
        p.px -= (dx / d) * f * 0.016;
        p.py -= (dy / d) * f * 0.016;
      }
    }
    // Blasts snap weak beams near the centre.
    for (const beam of [...this.beams]) {
      const mx = (beam.a.x + beam.b.x) / 2, my = (beam.a.y + beam.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.55) this.snapBeam(beam);
    }
  }

  snapBeam(beam) {
    if (beam.broken) return;
    beam.broken = true;
    this.breaks++;
    const mx = (beam.a.x + beam.b.x) / 2, my = (beam.a.y + beam.b.y) / 2;
    this.burst(mx, my, 8, ['#c98f4e', '#8a5a28', '#e8c890'], 160, 0.6);
    if (this.onBreak) this.onBreak(beam, mx, my);
    this.removeBeam(beam);
  }

  step(dt) {
    this.time += dt;
    const g = this.gravityOn ? this.gravity : 0;
    const windAccel = this.wind * this.windForce;

    // Integrate: verlet with gravity, wind and thrusters.
    for (const p of this.points) {
      if (p.pinned || p.grabbed) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * 0.995;
      const vy = (p.y - p.py) * 0.995;
      p.px = p.x; p.py = p.y;
      p.x += vx + windAccel * dt * dt;
      p.y += vy + g * dt * dt;
    }
    for (const t of this.thrusters) {
      if (!t.on || t.point.pinned) continue;
      t.flame = 0.6 + 0.4 * Math.sin(this.time * 31);
      t.point.x += Math.cos(t.angle) * t.power * 900 * dt * dt * 60;
      t.point.y += Math.sin(t.angle) * t.power * 900 * dt * dt * 60;
    }

    // Solve constraints: beams hold their rest length (ropes only resist stretching).
    for (let iter = 0; iter < 4; iter++) {
      for (const beam of this.beams) {
        const a = beam.a, b = beam.b;
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - beam.rest) / dist;
        if (beam.material === 'rope' && diff < 0) continue; // rope goes slack
        const stiff = beam.material === 'steel' ? 0.9 : 0.75;
        const corr = diff * stiff;
        if (a.pinned && b.pinned) {
          // Both anchored: nothing can move.
        } else if (a.pinned) {
          b.x -= dx * corr; b.y -= dy * corr;
        } else if (b.pinned) {
          a.x += dx * corr; a.y += dy * corr;
        } else {
          const ox = dx * corr * 0.5, oy = dy * corr * 0.5;
          a.x += ox; a.y += oy;
          b.x -= ox; b.y -= oy;
        }
      }
    }

    // Measure stress and snap overloaded beams.
    for (const beam of [...this.beams]) {
      const mat = MATERIALS[beam.material];
      beam.stress = Math.min(1, beam.strain() / mat.breakStrain);
      beam.age += dt;
      if (beam.age > 0.25 && beam.strain() > mat.breakStrain) this.snapBeam(beam);
    }

    // Collisions: points and balls against static segments and the floor.
    for (const p of this.points) {
      const r = p.radius || 3;
      for (const s of this.segments) {
        this.collidePointSegment(p, s, r);
      }
      if (p.y + r > this.height - 4) {
        const impact = Math.abs(p.y - p.py);
        p.y = this.height - 4 - r;
        p.py = p.y + (p.y - p.py) * -0.25; // small bounce
        if (impact > 6 && this.onImpact) this.onImpact(p.x, p.y, impact);
      }
      if (p.x < r) { p.x = r; }
      if (p.x > this.width - r) { p.x = this.width - r; }
    }

    // Balls also rest on beams, so a payload can roll across a player-built
    // bridge and wheels can sit on a deck. Only the ball moves (one-way),
    // and a ball never collides with a beam it is itself an end of.
    for (const p of this.points.filter((q) => q.radius > 0)) {
      for (const beam of this.beams) {
        if (beam.a === p || beam.b === p) continue;
        const dx = beam.b.x - beam.a.x, dy = beam.b.y - beam.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - beam.a.x) * dx + (p.y - beam.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = beam.a.x + dx * t, cy = beam.a.y + dy * t;
        let ox = p.x - cx, oy = p.y - cy;
        const d = Math.hypot(ox, oy);
        const min = p.radius + 3;
        if (d < min && d > 0.0001) {
          const push = (min - d) / d;
          p.x += ox * push;
          p.y += oy * push;
        } else if (d <= 0.0001) {
          p.y = cy - min;
        }
      }
    }

    // Balls push each other apart (cheap circle-circle pass).
    const balls = this.points.filter((p) => p.radius > 0);
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          if (!a.pinned) { a.x -= nx * push; a.y -= ny * push; }
          if (!b.pinned) { b.x += nx * push; b.y += ny * push; }
        }
      }
    }

    // Particles drift and fade.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 500 * dt;
      pt.vx *= 0.99;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  collidePointSegment(p, s, r) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
    let ox = p.x - cx, oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    if (d < r && d > 0.0001) {
      const push = (r - d) / d;
      // Only push out of the top side of a segment (ground-like) or either side for walls:
      // segments are one-sided upward here, which keeps structures resting on them stable.
      if (oy < 0 || Math.abs(dx) < 1) {
        p.x += ox * push;
        p.y += oy * push;
      }
    } else if (d <= 0.0001) {
      p.y = cy - r;
    }
  }

  nearestPoint(x, y, maxDist = 26) {
    let best = null, bestD = maxDist;
    for (const p of this.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  pointsNear(x, y, radius) {
    return this.points.filter((p) => Math.hypot(p.x - x, p.y - y) <= radius);
  }

  beamsNear(x, y, radius) {
    return this.beams.filter((b) => {
      const mx = (b.a.x + b.b.x) / 2, my = (b.a.y + b.b.y) / 2;
      return Math.hypot(mx - x, my - y) <= radius;
    });
  }

  clearDynamic() {
    this.points = [];
    this.beams = [];
    this.thrusters = [];
    this.particles = [];
    this.segments = [];
    this.breaks = 0;
    this.time = 0;
  }
}
