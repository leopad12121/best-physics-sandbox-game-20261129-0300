// Canvas rendering: sky, terrain, beams with stress colour, balls, thrusters,
// particles, flags and the build preview. Nothing here loads a file.
import { MATERIALS, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './levels.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cameraShake = 0;
  }

  shake(amount) {
    this.cameraShake = Math.max(this.cameraShake, amount);
  }

  // Beam colour by material and stress: calm timber -> amber -> warning red.
  beamColor(beam) {
    const mat = MATERIALS[beam.material];
    const s = beam.stress;
    if (s < 0.45) return mat.color;
    if (s < 0.75) return '#e8a13c';
    return '#e5484d';
  }

  draw(world, game) {
    const ctx = this.ctx;
    ctx.save();
    if (this.cameraShake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.cameraShake, (Math.random() - 0.5) * this.cameraShake);
      this.cameraShake *= 0.88;
    } else {
      this.cameraShake = 0;
    }
    this.drawSky(ctx, game);
    this.drawGrid(ctx, game);
    this.drawTerrain(ctx, world, game);
    this.drawGoal(ctx, game);
    this.drawBeams(ctx, world);
    this.drawThrusters(ctx, world);
    this.drawPoints(ctx, world);
    this.drawParticles(ctx, world);
    this.drawPreview(ctx, game);
    this.drawWind(ctx, game);
    ctx.restore();
  }

  drawSky(ctx, game) {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    sky.addColorStop(0, '#1b2a3d');
    sky.addColorStop(0.55, '#27394f');
    sky.addColorStop(1, '#3a2f33');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    // Low sun and a few drifting clouds (seeded positions, so shots are stable).
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(1080, 110, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 180, 84, 0.18)';
    ctx.beginPath();
    ctx.arc(1080, 110, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 238, 245, 0.07)';
    for (const [cx, cy, w] of game.clouds) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, w * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#223349';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(260, 470, 560, GROUND_Y);
    ctx.quadraticCurveTo(820, 520, 1100, GROUND_Y);
    ctx.quadraticCurveTo(1210, 560, WORLD_WIDTH, GROUND_Y);
    ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
    ctx.lineTo(0, WORLD_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  drawGrid(ctx, game) {
    if (game.tool !== 'beam' && game.tool !== 'strut') return;
    ctx.strokeStyle = 'rgba(232, 238, 245, 0.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); }
    for (let y = 0; y <= WORLD_HEIGHT; y += 40) { ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); }
    ctx.stroke();
  }

  drawTerrain(ctx, world, game) {
    // Ground slabs: one polygon per level shape, drawn from the segments.
    ctx.fillStyle = '#4a3b2c';
    ctx.strokeStyle = '#2e2419';
    ctx.lineWidth = 2;
    for (const s of world.segments) {
      if (s.y1 === GROUND_Y && s.y2 === GROUND_Y) {
        ctx.fillRect(s.x1, GROUND_Y, s.x2 - s.x1, WORLD_HEIGHT - GROUND_Y);
        ctx.strokeRect(s.x1, GROUND_Y, s.x2 - s.x1, WORLD_HEIGHT - GROUND_Y);
        // Grass lip on top.
        ctx.fillStyle = '#5d7a45';
        ctx.fillRect(s.x1, GROUND_Y, s.x2 - s.x1, 10);
        ctx.fillStyle = '#4a3b2c';
      }
    }
    // Raised platforms (a horizontal segment above the ground line) get a
    // solid dirt body down to the ground, with a grass lip on top.
    for (const s of world.segments) {
      if (s.y1 === s.y2 && s.y1 < GROUND_Y) {
        ctx.fillStyle = '#4a3b2c';
        ctx.fillRect(s.x1, s.y1, s.x2 - s.x1, GROUND_Y - s.y1);
        ctx.strokeStyle = '#2e2419';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, GROUND_Y - s.y1);
        ctx.fillStyle = '#5d7a45';
        ctx.fillRect(s.x1, s.y1, s.x2 - s.x1, 8);
      }
    }
    // Cliff faces and platform edges get a hatched edge.
    ctx.strokeStyle = 'rgba(232, 238, 245, 0.25)';
    ctx.lineWidth = 2;
    for (const s of world.segments) {
      if (s.y1 === GROUND_Y && s.y2 === GROUND_Y) continue;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    // The gap: a river of lava far below, so falling in is visibly final.
    if (game.levelId === 'gap') {
      const lava = ctx.createLinearGradient(0, 690, 0, WORLD_HEIGHT);
      lava.addColorStop(0, '#ff7a3c');
      lava.addColorStop(1, '#c22e1f');
      ctx.fillStyle = lava;
      ctx.fillRect(430, 692, 420, 28);
      ctx.fillStyle = 'rgba(255, 215, 106, 0.8)';
      for (let x = 448; x < 840; x += 36) {
        ctx.beginPath();
        ctx.ellipse(x, 700, 12, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawGoal(ctx, game) {
    const level = game.level;
    if (!level.goalZone) return;
    const z = level.goalZone;
    const reached = game.won;
    ctx.save();
    ctx.globalAlpha = reached ? 0.95 : 0.75;
    // Flag pole and waving flag.
    ctx.strokeStyle = '#e8eef5';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(z.x + z.w / 2, z.y + z.h);
    ctx.lineTo(z.x + z.w / 2, z.y + 8);
    ctx.stroke();
    const wave = Math.sin(game.elapsed * 5) * 5;
    ctx.fillStyle = reached ? '#8be28b' : '#ffb454';
    ctx.beginPath();
    ctx.moveTo(z.x + z.w / 2, z.y + 8);
    ctx.quadraticCurveTo(z.x + z.w / 2 + 34, z.y + 16 + wave, z.x + z.w / 2 + 62, z.y + 12 + wave);
    ctx.quadraticCurveTo(z.x + z.w / 2 + 34, z.y + 30 + wave, z.x + z.w / 2, z.y + 34);
    ctx.closePath();
    ctx.fill();
    // Dashed landing zone.
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = reached ? '#8be28b' : '#ffb454';
    ctx.lineWidth = 2;
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#e8eef5';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(reached ? 'CROSSED!' : 'FINISH', z.x + z.w / 2, z.y + z.h + 18);
    ctx.restore();
  }

  drawBeams(ctx, world) {
    for (const beam of world.beams) {
      const mat = MATERIALS[beam.material];
      ctx.strokeStyle = this.beamColor(beam);
      ctx.lineWidth = mat.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(beam.a.x, beam.a.y);
      ctx.lineTo(beam.b.x, beam.b.y);
      ctx.stroke();
      // Dark core line gives timber and steel a worked look.
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(beam.a.x, beam.a.y);
      ctx.lineTo(beam.b.x, beam.b.y);
      ctx.stroke();
      if (beam.stress > 0.75) {
        ctx.fillStyle = '#ff5a4d';
        ctx.font = 'bold 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', (beam.a.x + beam.b.x) / 2, (beam.a.y + beam.b.y) / 2 - 10);
      }
    }
  }

  drawThrusters(ctx, world) {
    for (const t of world.thrusters) {
      if (!t.on) continue;
      const x = t.point.x, y = t.point.y;
      const back = t.angle + Math.PI;
      // Flame cone.
      const len = 26 + t.flame * 16;
      const grad = ctx.createLinearGradient(x, y, x + Math.cos(back) * len, y + Math.sin(back) * len);
      grad.addColorStop(0, '#ffd76a');
      grad.addColorStop(0.5, '#ff7a3c');
      grad.addColorStop(1, 'rgba(255, 90, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(t.angle + 0.5) * 7, y + Math.sin(t.angle + 0.5) * 7);
      ctx.lineTo(x + Math.cos(back) * len, y + Math.sin(back) * len);
      ctx.lineTo(x + Math.cos(t.angle - 0.5) * 7, y + Math.sin(t.angle - 0.5) * 7);
      ctx.closePath();
      ctx.fill();
      // Nozzle body.
      ctx.fillStyle = '#3a4757';
      ctx.strokeStyle = '#8fa3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  drawPoints(ctx, world) {
    for (const p of world.points) {
      if (p.radius > 0) {
        this.drawBall(ctx, p);
      } else if (p.pinned) {
        // Anchor bolt.
        ctx.fillStyle = '#e8eef5';
        ctx.strokeStyle = '#1a1206';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1a1206';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Joint dot, slightly larger when hovered/near the cursor.
        ctx.fillStyle = 'rgba(232, 238, 245, 0.9)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawBall(ctx, p) {
    const r = p.radius;
    if (p.isBlock) {
      // Tower block: a square crate that tumbles with its velocity.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.y - p.py, p.x - p.px) * 0.5);
      ctx.fillStyle = '#b5763a';
      ctx.strokeStyle = '#6d4420';
      ctx.lineWidth = 3;
      const s = r * 1.35;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.strokeStyle = 'rgba(109, 68, 32, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, s / 2);
      ctx.moveTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.isPayload) {
      // The payload crate: a wooden box with a star, drawn as a circle body.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.y - p.py, p.x - p.px) * 0.4);
      ctx.fillStyle = '#c98f4e';
      ctx.strokeStyle = '#6d4420';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#6d4420';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.7, 0);
      ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, r * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.font = `bold ${Math.round(r * 0.9)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
      ctx.restore();
      return;
    }
    // Wheel / heavy ball: dark tyre with a bright hub and spokes.
    const grad = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.2, p.x, p.y, r);
    grad.addColorStop(0, '#5c6470');
    grad.addColorStop(1, '#232a33');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#8fa3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const spin = Math.atan2(p.y - p.py, p.x - p.px);
    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * (r - 3), p.y + Math.sin(a) * (r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = '#e8eef5';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawParticles(ctx, world) {
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  drawPreview(ctx, game) {
    const g = game.preview;
    if (!g || !g.visible) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 180, 84, 0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(g.x1, g.y1, 6, 0, Math.PI * 2);
    ctx.arc(g.x2, g.y2, 6, 0, Math.PI * 2);
    ctx.fill();
    if (g.label) {
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(g.label, g.x2 + 10, g.y2 - 8);
    }
    ctx.restore();
  }

  drawWind(ctx, game) {
    if (!game.world.wind) return;
    const dir = game.world.wind > 0 ? '→' : '←';
    ctx.fillStyle = 'rgba(232, 238, 245, 0.75)';
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`WIND ${dir.repeat(3)}`, WORLD_WIDTH - 16, 76);
  }
}
