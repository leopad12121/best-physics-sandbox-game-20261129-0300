// Staged screenshot scenes: deterministic setups of the real game, driven by
// ?shot=<name>&seed=1. Each scene builds with the game's own tools and level
// code, runs a fixed number of physics steps, then reports ready so a
// screenshot captures a real render — never a drawn placeholder.
import { buildTrussBridge, buildCart, GROUND_Y } from './levels.js';

const SHOT_STEPS = {
  cover: 210, // bridge built, payload mid-crossing, beams under load
  build: 90, // fresh yard, crane half-built, preview beam on screen
  collapse: 110, // tower leaning, blocks in the air, blast ring fading
  result: 60, // payload inside the goal zone, banner up, confetti falling
};

export const SHOT_NAMES = Object.keys(SHOT_STEPS);

// Build one staged scene on the running game. Returns the step count to run.
export function applyShot(game, name) {
  game.shotMode = true;
  switch (name) {
    case 'cover': {
      game.loadLevel('gap');
      buildTrussBridge(game.world);
      // Weaken one mid-span beam slightly so it glows amber under the load.
      const mid = game.world.beams[Math.floor(game.world.beams.length / 2)];
      if (mid) mid.rest *= 1.03;
      // A spare cart waits on the bridge deck, and the payload rolls across
      // it: placed mid-span with a rightward velocity, it is still on the
      // A spare cart waits on the left cliff, out of the payload's way, and
      // the payload rolls across the clear deck: placed mid-span with a
      // rightward velocity, it is near the far end when the shot lands.
      buildCart(game.world, 250, GROUND_Y - 20);
      const payload = game.levelState.payload;
      payload.x = 600; payload.y = GROUND_Y - 30;
      payload.px = 598; payload.py = GROUND_Y - 30;
      game.setTool('beam');
      game.preview = { visible: true, x1: 600, y1: GROUND_Y - 64, x2: 700, y2: GROUND_Y - 64, label: '100 px' };
      break;
    }
    case 'build': {
      game.loadLevel('free');
      // A half-built crane: a triangulated A-frame mast with a jib and a
      // load hanging from a rope, mid-construction. Its feet are pinned so
      // the frame stands, and it stands clear of the yard's cart.
      const baseA = game.world.addPoint(340, GROUND_Y, true);
      const baseB = game.world.addPoint(440, GROUND_Y, true);
      const apex = game.world.addPoint(390, 430, false);
      const jibEnd = game.world.addPoint(560, 470, false);
      game.world.addBeam(baseA, apex, 'wood');
      game.world.addBeam(baseB, apex, 'wood');
      game.world.addBeam(baseA, baseB, 'wood');
      game.world.addBeam(apex, jibEnd, 'steel');
      game.world.addBeam(baseB, jibEnd, 'strut');
      const hook = game.world.addPoint(540, 545, false);
      game.world.addBeam(jibEnd, hook, 'rope');
      const load = game.world.addBall(540, 577, 16);
      game.world.addBeam(hook, load, 'rope');
      game.setTool('beam');
      game.preview = { visible: true, x1: 390, y1: 430, x2: 490, y2: 370, label: 'new beam' };
      game.partsUsed = 14;
      break;
    }
    case 'collapse': {
      game.loadLevel('tower');
      // Blast the tower's base so it is mid-collapse when the shot lands:
      // strong enough to topple it, gentle enough that it still reads as
      // a tower coming down rather than a scattered pile.
      game.world.explode(860, GROUND_Y - 130, 120, 520);
      // Two wrecking balls already in flight toward the platform.
      game.world.addBall(640, 320, 17);
      game.world.addBall(580, 200, 17);
      game.setTool('bomb');
      game.renderer.shake(8);
      break;
    }
    case 'result': {
      game.loadLevel('gap');
      buildTrussBridge(game.world);
      // Put the payload inside the goal zone, drifting slowly, so the win
      // fires on the first steps and the banner and confetti are up when
      // the shot lands.
      const payload = game.levelState.payload;
      payload.x = 1060; payload.y = GROUND_Y - 26;
      payload.px = 1059; payload.py = GROUND_Y - 26;
      game.setTool('beam');
      break;
    }
    default:
      return 0;
  }
  return SHOT_STEPS[name] ?? 0;
}

// Run the staged scene's fixed steps synchronously, checking goals after
// every step (a win can happen mid-scene), then flag readiness.
export function runShotScene(game, name) {
  const steps = applyShot(game, name);
  game.paused = false;
  for (let i = 0; i < steps; i++) {
    game.world.step(1 / 60);
    game.elapsed += 1 / 60;
    game.checkGoals();
  }
  game.renderer.draw(game.world, game);
  game.updateStats();
  window.__shotReady = true;
  window.__shotName = name;
  return steps;
}
