// Game state: tools, mouse/keyboard input, the fixed-step loop, goals and score.
// The canvas is a fixed 1280x720 world; CSS scales it to the window.
import { VerletWorld, MATERIALS } from './physics.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { LEVELS, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './levels.js';
import { makeRng } from './rng.js';

const STEP = 1 / 60;
const GRID = 20;

export class CantileverGame {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.seed = options.seed ?? 1;
    this.rng = makeRng(this.seed);
    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      this.clouds.push([this.rng() * WORLD_WIDTH, 40 + this.rng() * 130, 40 + this.rng() * 70]);
    }
    this.levelId = 'gap';
    this.level = LEVELS.gap;
    this.world = null;
    this.levelState = null;
    this.tool = 'beam';
    this.paused = false;
    this.won = false;
    this.score = 0;
    this.elapsed = 0;
    this.partsUsed = 0;
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null; // beam drag: {x, y, point}
    this.grabbed = null;
    this.preview = { visible: false, x1: 0, y1: 0, x2: 0, y2: 0, label: '' };
    this.accumulator = 0;
    this.lastTime = 0;
    this.rafId = 0;
    this.toastTimer = 0;
    this.shotMode = false;
    this.loadLevel('gap');
    this.bindInput();
  }

  // ---- levels -----------------------------------------------------------

  loadLevel(id) {
    this.levelId = id;
    this.level = LEVELS[id];
    this.world = new VerletWorld(WORLD_WIDTH, WORLD_HEIGHT, this.seed);
    this.world.onBreak = (beam, x, y) => {
      this.sounds.snap();
      this.renderer.shake(5);
    };
    this.world.onImpact = (x, y, strength) => {
      if (strength > 9) this.sounds.thud(strength);
    };
    this.levelState = this.level.setup(this.world);
    this.partsUsed = 0;
    this.score = 0;
    this.elapsed = 0;
    this.won = false;
    this.paused = false;
    this.dragStart = null;
    this.grabbed = null;
    this.hideBanner();
    this.updateGoalBox();
    this.updateToolbar();
    this.updateStats();
  }

  partCost(material) {
    return MATERIALS[material].cost;
  }

  budgetLeft() {
    return this.level.budget - this.partsUsed;
  }

  // ---- scoring and goals -------------------------------------------------

  checkGoals() {
    if (this.levelId === 'gap') {
      const payload = this.levelState.payload;
      const z = this.level.goalZone;
      const progress = Math.max(0, Math.min(1, (payload.x - 430) / (z.x - 430)));
      this.goalProgress = progress;
      if (!this.won && payload.x > z.x && payload.x < z.x + z.w && payload.y > z.y - 40 && payload.y < z.y + z.h + 40) {
        this.winLevel('BRIDGE CROSSED!', `The payload rolled home — ${this.world.breaks} beam${this.world.breaks === 1 ? '' : 's'} snapped on the way.`);
      }
    } else if (this.levelId === 'tower') {
      const tower = this.levelState.tower;
      const platform = { x1: 740, x2: 980, top: GROUND_Y - 90 };
      const fallen = tower.filter((b) => b.y > platform.top + 30 || b.x < platform.x1 - 10 || b.x > platform.x2 + 10).length;
      this.goalProgress = fallen / tower.length;
      if (!this.won && fallen >= Math.ceil(tower.length * 0.8)) {
        this.winLevel('TOWER DOWN!', `${fallen} of ${tower.length} blocks knocked off the platform.`);
      }
    }
    this.updateGoalBox();
  }

  winLevel(title, detail) {
    this.won = true;
    const bonus = this.levelId === 'gap' ? 500 : 400;
    this.score += bonus + Math.max(0, (this.level.budget - this.partsUsed)) * 10;
    this.sounds.win();
    this.world.burst(640, 300, 60, ['#ffb454', '#8be28b', '#6fc3ff', '#ffd76a'], 380, 1.4);
    this.showBanner(title, detail, 'Press R to rebuild, or try another challenge above.');
    this.updateStats();
  }

  // ---- input --------------------------------------------------------------

  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
    };
  }

  snapToGrid(v) {
    return Math.round(v / GRID) * GRID;
  }

  bindInput() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.sounds.ensureContext();
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: true };
      canvas.setPointerCapture(e.pointerId);
      this.onPointerDown(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: this.mouse.down };
      this.onPointerMove(p);
    });
    canvas.addEventListener('pointerup', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse.down = false;
      this.onPointerUp(p);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
    });
    document.querySelectorAll('#modes .mode').forEach((btn) => {
      btn.addEventListener('click', () => this.loadLevel(btn.dataset.mode));
    });
    document.getElementById('btn-play').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-restart').addEventListener('click', () => this.loadLevel(this.levelId));
    document.getElementById('btn-gravity').addEventListener('click', () => this.toggleGravity());
    document.getElementById('btn-wind').addEventListener('click', () => this.cycleWind());
    document.getElementById('btn-sound').addEventListener('click', () => this.toggleSound());
  }

  onKey(e) {
    const keys = { 1: 'beam', 2: 'strut', 3: 'wheel', 4: 'thruster', 5: 'ball', 6: 'bomb', 7: 'erase' };
    if (keys[e.key]) { this.setTool(keys[e.key]); return; }
    switch (e.key.toLowerCase()) {
      case 'g': this.setTool('grab'); break;
      case ' ': e.preventDefault(); this.togglePause(); break;
      case 'p': this.togglePause(); break;
      case 'r': this.loadLevel(this.levelId); break;
      case 'v': this.toggleGravity(); break;
      case 'w': this.cycleWind(); break;
      case 'm': this.toggleSound(); break;
    }
  }

  setTool(tool) {
    this.tool = tool;
    this.dragStart = null;
    this.grabbed = null;
    this.preview.visible = false;
    this.updateToolbar();
    this.sounds.click();
  }

  onPointerDown(p) {
    if (this.paused && this.tool !== 'grab') {
      // Building while paused is allowed: the world holds still.
    }
    switch (this.tool) {
      case 'beam':
      case 'strut': {
        const near = this.world.nearestPoint(p.x, p.y, 30);
        const sx = near ? near.x : this.snapToGrid(p.x);
        const sy = near ? near.y : this.snapToGrid(p.y);
        this.dragStart = { x: sx, y: sy, point: near };
        this.preview = { visible: true, x1: sx, y1: sy, x2: sx, y2: sy, label: '' };
        break;
      }
      case 'wheel': {
        if (this.spend(2)) {
          const wheel = this.world.addBall(p.x, p.y, 20);
          wheel.isWheel = true;
          this.world.burst(p.x, p.y, 6, ['#8fa3b8', '#ffb454'], 90, 0.4);
          this.sounds.place();
        }
        break;
      }
      case 'thruster': {
        const near = this.world.nearestPoint(p.x, p.y, 40);
        if (near && this.spend(2)) {
          this.world.addThruster(near, -Math.PI / 2 + (this.rng() - 0.5) * 0.4);
          this.sounds.place();
        } else if (!near) {
          this.toast('Thrusters attach to a joint — click near a beam end.');
        }
        break;
      }
      case 'ball': {
        if (this.spend(2)) {
          this.world.addBall(p.x, p.y, 17);
          this.sounds.place();
        }
        break;
      }
      case 'bomb': {
        this.world.explode(p.x, p.y);
        this.sounds.boom();
        this.renderer.shake(14);
        this.score = Math.max(0, this.score - 5);
        break;
      }
      case 'erase': {
        this.eraseAt(p.x, p.y);
        break;
      }
      case 'grab': {
        this.grabbed = this.world.nearestPoint(p.x, p.y, 34);
        if (this.grabbed) this.grabbed.grabbed = true;
        break;
      }
    }
    this.updateStats();
  }

  onPointerMove(p) {
    if (this.tool === 'grab' && this.grabbed) {
      this.grabbed.x = p.x;
      this.grabbed.y = p.y;
      this.grabbed.px = p.x;
      this.grabbed.py = p.y;
      return;
    }
    if ((this.tool === 'beam' || this.tool === 'strut') && this.dragStart) {
      const near = this.world.nearestPoint(p.x, p.y, 30);
      const ex = near ? near.x : this.snapToGrid(p.x);
      const ey = near ? near.y : this.snapToGrid(p.y);
      const len = Math.hypot(ex - this.dragStart.x, ey - this.dragStart.y);
      this.preview = {
        visible: true,
        x1: this.dragStart.x, y1: this.dragStart.y, x2: ex, y2: ey,
        label: len < 24 ? 'too short' : `${Math.round(len)} px`,
      };
    }
    if (this.tool === 'erase' && this.mouse.down) this.eraseAt(p.x, p.y);
  }

  onPointerUp(p) {
    if (this.grabbed) {
      this.grabbed.grabbed = false;
      this.grabbed = null;
      return;
    }
    if ((this.tool === 'beam' || this.tool === 'strut') && this.dragStart) {
      const near = this.world.nearestPoint(p.x, p.y, 30);
      const ex = near ? near.x : this.snapToGrid(p.x);
      const ey = near ? near.y : this.snapToGrid(p.y);
      const len = Math.hypot(ex - this.dragStart.x, ey - this.dragStart.y);
      if (len >= 24 && len <= 320) {
        const material = this.tool === 'beam' ? 'wood' : 'strut';
        if (this.spend(this.partCost(material))) {
          let a = this.dragStart.point;
          if (!a) a = this.world.addPoint(this.dragStart.x, this.dragStart.y, false);
          let b = near;
          if (!b) b = this.world.addPoint(ex, ey, false);
          this.world.addBeam(a, b, material);
          this.sounds.place();
        }
      } else if (len > 320) {
        this.toast('That span is too long — beams over 320 px snap under their own weight.');
      }
      this.dragStart = null;
      this.preview.visible = false;
    }
    this.updateStats();
  }

  eraseAt(x, y) {
    const beams = this.world.beamsNear(x, y, 22);
    const points = this.world.pointsNear(x, y, 22).filter((p) => !p.pinned && !p.isPayload);
    if (beams.length === 0 && points.length === 0) return;
    for (const b of beams) this.world.removeBeam(b);
    for (const p of points) this.world.removePoint(p);
    this.partsUsed = Math.max(0, this.partsUsed - beams.length - points.length);
    this.world.burst(x, y, 8, ['#8fa3b8', '#5c6470'], 120, 0.4);
    this.sounds.click();
  }

  spend(cost) {
    if (this.budgetLeft() < cost) {
      this.toast(`Out of budget — ${this.level.budget} parts max in this challenge. Press R to rebuild.`);
      return false;
    }
    this.partsUsed += cost;
    this.score += 2;
    return true;
  }

  // ---- toggles ------------------------------------------------------------

  togglePause() {
    this.paused = !this.paused;
    const btn = document.getElementById('btn-play');
    btn.innerHTML = this.paused ? '<b>▶ Play</b><i>Space / P</i>' : '<b>⏸ Pause</b><i>Space / P</i>';
  }

  toggleGravity() {
    this.world.gravityOn = !this.world.gravityOn;
    const btn = document.getElementById('btn-gravity');
    btn.innerHTML = this.world.gravityOn ? '<b>↓ Gravity</b><i>on · V</i>' : '<b>↓ Gravity</b><i>off · V</i>';
    this.toast(this.world.gravityOn ? 'Gravity on.' : 'Zero gravity — everything floats.');
  }

  cycleWind() {
    const steps = [0, 1, -1];
    const next = steps[(steps.indexOf(this.world.wind) + 1) % steps.length];
    this.world.wind = next;
    const btn = document.getElementById('btn-wind');
    const label = next === 0 ? 'calm · W' : next > 0 ? 'blowing → · W' : 'blowing ← · W';
    btn.innerHTML = `<b>≋ Wind</b><i>${label}</i>`;
  }

  toggleSound() {
    this.sounds.setEnabled(!this.sounds.enabled);
    document.getElementById('btn-sound').textContent = this.sounds.enabled ? '♪ on' : '♪ off';
  }

  // ---- HUD -----------------------------------------------------------------

  updateToolbar() {
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === this.tool);
    });
    document.querySelectorAll('#modes .mode').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === this.levelId);
    });
  }

  updateStats() {
    document.getElementById('stat-parts').textContent = `Parts ${this.partsUsed}/${this.level.budget}`;
    document.getElementById('stat-score').textContent = `Score ${this.score}`;
    const mins = String(Math.floor(this.elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
    document.getElementById('stat-time').textContent = `${mins}:${secs}`;
    document.getElementById('budget-used').textContent = String(this.partsUsed);
    document.getElementById('budget-max').textContent = String(this.level.budget);
  }

  updateGoalBox() {
    document.getElementById('goal-text').textContent = this.level.goal;
    const el = document.getElementById('goal-progress');
    if (this.levelId === 'gap') {
      el.textContent = this.won ? 'Payload: DELIVERED ✓' : `Payload: ${Math.round((this.goalProgress || 0) * 100)}% across`;
    } else if (this.levelId === 'tower') {
      el.textContent = this.won ? 'Tower: TOPPLED ✓' : `Tower: ${Math.round((this.goalProgress || 0) * 100)}% knocked off`;
    } else {
      el.textContent = 'Free build — no goal, just physics.';
    }
  }

  showBanner(title, detail, sub) {
    const b = document.getElementById('banner');
    b.innerHTML = `<h2>${title}</h2><p>${detail}</p><div class="sub">${sub}</div>`;
    b.classList.remove('hidden');
  }

  hideBanner() {
    document.getElementById('banner').classList.add('hidden');
  }

  toast(message) {
    const t = document.getElementById('toast');
    t.textContent = message;
    t.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  // ---- main loop ------------------------------------------------------------

  frame(now) {
    const dtMs = Math.min(100, now - (this.lastTime || now));
    this.lastTime = now;
    if (!this.paused) {
      this.accumulator += dtMs / 1000;
      let guard = 0;
      while (this.accumulator >= STEP && guard < 5) {
        this.world.step(STEP);
        this.elapsed += STEP;
        this.accumulator -= STEP;
        guard++;
      }
      this.checkGoals();
    }
    this.renderer.draw(this.world, this);
    // Stats tick about twice a second so the DOM is not rewritten every frame.
    if (Math.floor(this.elapsed * 2) !== Math.floor((this.elapsed - dtMs / 1000) * 2)) this.updateStats();
    this.rafId = requestAnimationFrame((t) => this.frame(t));
  }

  start() {
    this.rafId = requestAnimationFrame((t) => this.frame(t));
  }

  stop() {
    cancelAnimationFrame(this.rafId);
  }
}
