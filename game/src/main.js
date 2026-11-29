// Cantilever entry point: boot the game, and run a staged screenshot scene
// when the page is opened with ?shot=<name>&seed=<n>.
import { CantileverGame } from './game.js';
import { runShotScene, SHOT_NAMES } from './shots.js';
import { hashSeed } from './rng.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const shotName = params.get('shot') ?? '';
const seed = Number.isFinite(seedParam) ? seedParam : hashSeed(shotName || 'cantilever');

const canvas = document.getElementById('game');
const game = new CantileverGame(canvas, { seed });
window.__cantilever = game;

if (shotName && SHOT_NAMES.includes(shotName)) {
  // Staged mode: build the scene, step it a fixed number of times, and stop.
  // No animation loop runs, so the render is exactly reproducible.
  runShotScene(game, shotName);
} else {
  game.start();
}
