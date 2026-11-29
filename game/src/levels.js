// Challenge scenes: the terrain, the goal zones and the starter structures.
// Coordinates are in the 1280x720 world. Every level is built from the same
// primitives (ground segments, anchor points, beams, balls) so the sandbox
// stays one consistent toy across all three modes.
import { MATERIALS } from './physics.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const GROUND_Y = 648;

// Build the shared ground line and side walls for a level.
export function buildGround(world) {
  world.addSegment(0, GROUND_Y, WORLD_WIDTH, GROUND_Y);
}

export function buildCliffs(world) {
  // Two cliffs with a gap in the middle: the bridge must span x 430..850.
  world.addSegment(0, GROUND_Y, 430, GROUND_Y);
  world.addSegment(850, GROUND_Y, WORLD_WIDTH, GROUND_Y);
  // Cliff faces, so a dropped payload cannot simply roll around the gap.
  world.addSegment(430, GROUND_Y, 430, WORLD_HEIGHT);
  world.addSegment(850, GROUND_Y, 850, WORLD_HEIGHT);
}

// A chain of beams between anchor points: `spans` is [[x,y],...] of joints.
export function buildBeamChain(world, joints, material = 'wood') {
  const pts = joints.map(([x, y, pinned]) => world.addPoint(x, y, !!pinned));
  for (let i = 0; i < pts.length - 1; i++) world.addBeam(pts[i], pts[i + 1], material);
  return pts;
}

// A truss bridge across the gap: a flat deck on top (clear for the payload
// to roll across) with the truss hanging underneath it, so no diagonal ever
// blocks the road. Deck joints are pinned only at the two cliff anchors.
export function buildTrussBridge(world) {
  const deckY = GROUND_Y;
  const chordY = GROUND_Y + 40;
  const xs = [430, 515, 600, 685, 770, 850];
  const deck = xs.map((x) => world.addPoint(x, deckY, x === 430 || x === 850));
  const chord = xs.slice(1, -1).map((x) => world.addPoint(x, chordY, false));
  for (let i = 0; i < deck.length - 1; i++) world.addBeam(deck[i], deck[i + 1], 'wood');
  for (let i = 0; i < chord.length; i++) {
    world.addBeam(deck[i], chord[i], 'strut');
    world.addBeam(deck[i + 1], chord[i], 'strut');
    if (i < chord.length - 1) world.addBeam(chord[i], chord[i + 1], 'steel');
  }
  return { deck, chord };
}

// A wobbly block tower on a platform, built from balls linked by short beams.
export function buildBlockTower(world, baseX = 830, baseY = GROUND_Y) {
  const tower = [];
  const rows = 5;
  const cols = 3;
  const r = 17;
  for (let row = 0; row < rows; row++) {
    const y = baseY - r - row * r * 2;
    for (let col = 0; col < cols; col++) {
      const x = baseX + (col - 1) * r * 2.1;
      const ball = world.addBall(x, y, r);
      ball.isBlock = true; // rendered as a square block, not a wheel
      tower.push(ball);
      if (col > 0) world.addBeam(tower[tower.length - 2], ball, 'strut');
      if (row > 0) {
        const below = tower[(row - 1) * cols + col];
        world.addBeam(below, ball, 'strut');
      }
    }
  }
  // A flag on top so the tower reads as a target, not a pile.
  const top = tower[tower.length - 2];
  const flagTip = world.addPoint(top.x, top.y - 52, false);
  world.addBeam(top, flagTip, 'steel');
  return { tower, flagTip, baseX, baseY };
}

// A little wheeled cart: two wheels, a beam chassis and a cargo ball.
export function buildCart(world, x, y) {
  const wheelL = world.addBall(x - 34, y, 20);
  const wheelR = world.addBall(x + 34, y, 20);
  const hubL = world.addPoint(x - 34, y - 26, false);
  const hubR = world.addPoint(x + 34, y - 26, false);
  const seat = world.addPoint(x, y - 52, false);
  world.addBeam(wheelL, hubL, 'steel');
  world.addBeam(wheelR, hubR, 'steel');
  world.addBeam(hubL, hubR, 'wood');
  world.addBeam(hubL, seat, 'wood');
  world.addBeam(hubR, seat, 'wood');
  const cargo = world.addBall(x, y - 78, 14);
  world.addBeam(seat, cargo, 'rope');
  return { wheelL, wheelR, hubL, hubR, seat, cargo };
}

// A catapult arm on a pivot: pull it back, let go, and it flings what sits in it.
export function buildCatapult(world, x, y) {
  const pivot = world.addPoint(x, y, true);
  const armEnd = world.addPoint(x - 110, y - 46, false);
  const cup = world.addPoint(x - 150, y - 70, false);
  const counter = world.addBall(x + 56, y - 18, 16);
  world.addBeam(pivot, armEnd, 'steel');
  world.addBeam(armEnd, cup, 'wood');
  world.addBeam(pivot, counter, 'steel');
  return { pivot, armEnd, cup, counter };
}

// The three challenge definitions the game switches between.
export const LEVELS = {
  gap: {
    id: 'gap',
    name: 'Span the Gap',
    goal: 'Build a bridge across the gap and roll the payload crate to the flag.',
    budget: 60,
    goalZone: { x: 1010, y: GROUND_Y - 130, w: 130, h: 130 },
    setup(world) {
      buildCliffs(world);
      // The payload crate waits on the left cliff.
      const payload = world.addBall(300, GROUND_Y - 26, 24);
      payload.isPayload = true;
      // Two anchor bolts the player can build from.
      const a1 = world.addPoint(430, GROUND_Y - 6, true);
      const a2 = world.addPoint(850, GROUND_Y - 6, true);
      a1.isAnchor = true; a2.isAnchor = true;
      return { payload, anchors: [a1, a2] };
    },
  },
  tower: {
    id: 'tower',
    name: 'Topple the Tower',
    goal: 'Knock the tower off its platform: balls, bombs and catapults all count.',
    budget: 40,
    setup(world) {
      buildGround(world);
      // A raised platform for the tower.
      world.addSegment(740, GROUND_Y - 90, 980, GROUND_Y - 90);
      world.addSegment(740, GROUND_Y - 90, 740, GROUND_Y);
      world.addSegment(980, GROUND_Y - 90, 980, GROUND_Y);
      const { tower } = buildBlockTower(world, 860, GROUND_Y - 90);
      const catapult = buildCatapult(world, 300, GROUND_Y);
      return { tower, catapult };
    },
  },
  free: {
    id: 'free',
    name: 'Free Build',
    goal: 'No timer, no score to beat — build whatever you like and break it.',
    budget: 90,
    setup(world) {
      buildGround(world);
      // A starter scaffold and a cart so the yard is never empty.
      const scaffold = buildBeamChain(world, [[180, GROUND_Y, true], [180, 480, false], [300, 480, false], [300, GROUND_Y, true]], 'wood');
      world.addBeam(scaffold[1], scaffold[3], 'strut');
      const cart = buildCart(world, 620, GROUND_Y - 20);
      const catapult = buildCatapult(world, 1020, GROUND_Y);
      return { scaffold, cart, catapult };
    },
  },
};

export { MATERIALS };
