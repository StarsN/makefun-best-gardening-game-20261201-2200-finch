// The screenshot scenes behind ?shot=start|spring|harvest|winter. Each one plays the real
// rules forward from a fresh world with a fixed script of public actions (till, sow, water,
// refill, end days), so every frame is a state a real game reaches and the same seed always
// gives the same frame. The seed bag and coins are staged as if the player had bought and
// earned them; the beds themselves are only ever changed by the real actions.
import { CROP_IDS, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function script(world, actions) {
  for (const a of actions) {
    if (a.goto !== undefined) {
      world.state.cursor = a.goto[1] * 6 + a.goto[0];
      world.state.gardener.tx = a.goto[0] + 0.5;
      world.state.gardener.ty = a.goto[1] + 0.5;
      world.state.gardener.x = a.goto[0] + 0.5;
      world.state.gardener.y = a.goto[1] + 0.5;
    }
    if (a.tool) world.setTool(a.tool);
    if (a.seed) world.setTool(`seed:${a.seed}`);
    if (a.apply) world.applyTool();
    if (a.refill) world.refill();
    if (a.days) for (let d = 0; d < a.days; d += 1) world.endDay();
    if (a.step) for (let i = 0; i < a.step / STEP; i += 1) world.step(STEP);
  }
}

/** Sow one row: till, sow and water each plot. Refills the can as it goes. */
function sowRow(world, row, cropIds) {
  const acts = [];
  let watered = 0;
  cropIds.forEach((cropId, i) => {
    acts.push({ goto: [i, row], tool: 'hoe', apply: true });
    acts.push({ seed: cropId, apply: true });
    if (watered > 0 && watered % 4 === 0) acts.push({ refill: true });
    acts.push({ tool: 'water', apply: true });
    watered += 1;
  });
  return acts;
}

/** Water every planted bed once, refilling the can as needed. */
function waterAll(world) {
  const acts = [];
  let watered = 0;
  for (let i = 0; i < world.state.plots.length; i += 1) {
    if (!world.state.plots[i].crop) continue;
    if (watered > 0 && watered % 4 === 0) acts.push({ refill: true });
    acts.push({ goto: [i % 6, Math.floor(i / 6)], tool: 'water', apply: true });
    watered += 1;
  }
  return acts;
}

/** Stage the seed bag as if the player had stocked up at the shop. */
function stockSeeds(world, n = 10) {
  for (const id of CROP_IDS) world.state.seeds[id] = n;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Scenes: start (title over a staged garden), spring (day 3, mixed
 * stages), harvest (summer day 14, beds full, most crops ready), winter (snowy beds,
 * hardy carrots, calendar on winter).
 */
export function stageShot(name, world) {
  world.reset();
  const W = world;
  if (name === 'spring') {
    stockSeeds(W);
    script(W, [
      ...sowRow(W, 0, ['lettuce', 'carrot', 'sunflower', 'tomato', 'strawberry', 'lettuce']),
      ...sowRow(W, 1, ['carrot', 'lettuce', 'tomato', 'sunflower', 'carrot', 'lettuce']),
      { days: 1 },
      ...waterAll(W),
      { days: 1 },
      ...waterAll(W),
      { goto: [3, 0], tool: 'water', apply: true },
      { step: 1 },
    ]);
    W.state.coins = 86;
    W.state.seeds.tomato = 2;
    W.state.seeds.strawberry = 1;
    W.state.harvest.lettuce = 2;
    return { screen: SCREEN_PLAY, best: 86 };
  }
  if (name === 'harvest') {
    stockSeeds(W);
    const days = [];
    for (let d = 0; d < 5; d += 1) days.push(...waterAll(W), { days: 1 });
    script(W, [
      { days: 7 }, // reach summer (day 8) so every crop can grow
      ...sowRow(W, 0, ['lettuce', 'carrot', 'sunflower', 'tomato', 'strawberry', 'pumpkin']),
      ...sowRow(W, 1, ['pumpkin', 'strawberry', 'tomato', 'sunflower', 'carrot', 'lettuce']),
      ...sowRow(W, 2, ['lettuce', 'carrot', 'sunflower', 'tomato', 'strawberry', 'pumpkin']),
      ...days,
      { days: 1 }, // one dry day: pumpkins sit at stage 3 while the rest are ready
      { goto: [0, 0], tool: 'harvest', apply: false },
      { step: 1 },
    ]);
    W.state.coins = 214;
    W.state.harvest.tomato = 3;
    W.state.harvest.strawberry = 2;
    W.state.harvest.lettuce = 4;
    W.state.harvest.carrot = 2;
    W.state.seeds.pumpkin = 2;
    W.state.seeds.tomato = 3;
    W.state.stats.harvested = 11;
    W.state.stats.earned = 174;
    W.state.achievements = ['first-sprout', 'first-harvest', 'ten-harvests', 'rich-100'];
    return { screen: SCREEN_PLAY, best: 214 };
  }
  if (name === 'winter') {
    stockSeeds(W);
    script(W, [
      ...sowRow(W, 0, ['carrot', 'carrot', 'carrot', 'carrot', 'carrot', 'carrot']),
      ...sowRow(W, 1, ['carrot', 'lettuce', 'carrot', 'lettuce', 'carrot', 'lettuce']),
      { days: 7 },
      ...waterAll(W),
      { days: 7 },
      ...waterAll(W),
      { days: 7 },
      { goto: [2, 0], tool: 'water', apply: true },
      { step: 1 },
    ]);
    W.state.coins = 148;
    W.state.harvest.carrot = 5;
    W.state.harvest.pumpkin = 1;
    W.state.seeds.carrot = 4;
    W.state.stats.harvested = 9;
    W.state.stats.earned = 108;
    W.state.achievements = ['first-sprout', 'first-harvest', 'rich-100'];
    return { screen: SCREEN_PLAY, best: 148 };
  }
  // start: title over a staged garden with mixed-stage crops and a full toolbar.
  stockSeeds(W);
  script(W, [
    ...sowRow(W, 0, ['lettuce', 'carrot', 'sunflower', 'tomato', 'strawberry', 'lettuce']),
    ...sowRow(W, 1, ['carrot', 'lettuce', 'tomato', 'sunflower', 'carrot', 'lettuce']),
    { days: 1 },
    ...waterAll(W),
    { goto: [2, 1], tool: 'water', apply: true },
    { step: 1 },
  ]);
  W.state.coins = 40;
  return { screen: SCREEN_TITLE, best: 0 };
}
