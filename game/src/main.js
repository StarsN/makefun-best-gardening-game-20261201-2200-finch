// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and year review.
// Mouse clicks hit the beds, the pond, the toolbar, the shop and the sell buttons; the
// keyboard does the same work (arrows/WASD, 1-5 tools, 6-0 seeds, Space, N, R, B, P, M).
//
// ?seed=N fixes the weather and event pattern. ?shot=start|spring|harvest|winter (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CROP_IDS, CROPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ACHIEVEMENT, EVENT_COIN, EVENT_DAY, EVENT_ERROR, EVENT_HARVEST, EVENT_PLANT, EVENT_REFILL, EVENT_TILL, EVENT_WATER } from './world.js';
import { ACTION_APPLY, ACTION_END_DAY, ACTION_PAUSE, ACTION_REFILL, ACTION_SELL, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, pick, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_YEAR } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let banner = null;
  let bannerUntil = 0;

  function announce(message) {
    status.textContent = message;
  }

  function showBanner(message) {
    banner = message;
    bannerUntil = performance.now() + 2600;
  }

  function playEvents(events) {
    if (events & EVENT_ERROR) audio.error();
    if (events & EVENT_PLANT) audio.plant();
    if (events & EVENT_TILL) audio.till();
    if (events & EVENT_WATER) audio.water();
    if (events & EVENT_HARVEST) audio.harvest();
    if (events & EVENT_COIN) audio.coin();
    if (events & EVENT_REFILL) audio.refill();
    if (events & EVENT_DAY) audio.day();
    if (events & EVENT_ACHIEVEMENT) audio.achievement();
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Till a bed, sow a seed, water it every day.');
    showBanner('Day 1 — Spring. Till a bed with the hoe (1), then sow a seed (6-0).');
  }

  function endDayAction() {
    const events = world.endDay();
    playEvents(events);
    const s = world.state;
    if (s.yearDone) {
      screen = SCREEN_YEAR;
      if (s.yearSummary && s.yearSummary.earned > best) {
        best = s.yearSummary.earned;
        saveBest(best);
      }
      announce(`Year ${s.yearSummary.year} complete. ${s.yearSummary.harvested} crops harvested.`);
      world.state.yearDone = false;
    } else {
      showBanner(`Day ${s.day} — ${s.weather === 'rain' ? 'Rain waters every bed!' : 'A new day in the garden.'}`);
      announce(`Day ${s.day}.`);
    }
  }

  function applyAtCursor() {
    const events = world.applyTool();
    playEvents(events);
    if (events & EVENT_ERROR) announce(world.state.log[0] ?? 'That does not work here.');
    else announce(world.state.log[0] ?? '');
  }

  function handleClick(x, y) {
    audio.unlock();
    if (screen === SCREEN_TITLE) { startGame(); return; }
    if (screen === SCREEN_YEAR) {
      screen = SCREEN_PLAY;
      announce('A new year begins.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const hit = pick(x, y, world.state);
    if (!hit) return;
    if (hit.type === 'plot') {
      world.state.cursor = hit.index;
      world.state.gardener.tx = (hit.index % 6) + 0.5;
      world.state.gardener.ty = Math.floor(hit.index / 6) + 0.5;
      applyAtCursor();
      return;
    }
    if (hit.type === 'pond') { playEvents(world.refill()); return; }
    if (hit.type === 'tool') { world.setTool(hit.tool); return; }
    if (hit.type === 'seed') {
      world.setTool(`seed:${hit.seed}`);
      world.state.selectedSeed = hit.seed;
      return;
    }
    if (hit.type === 'buy') { playEvents(world.buySeed(hit.id)); return; }
    if (hit.type === 'buyfert') { playEvents(world.buyFertilizer()); return; }
    if (hit.type === 'compost') { playEvents(world.makeFertilizer()); return; }
    if (hit.type === 'upgrade') { playEvents(world.buyUpgrade(hit.id)); return; }
    if (hit.type === 'endday') { endDayAction(); return; }
    if (hit.type === 'sellall') { playEvents(world.sellAll()); return; }
  }

  const input = createInput(canvas, {
    move(dCol, dRow) {
      if (screen === SCREEN_PLAY) world.moveCursor(dCol, dRow);
    },
    hover() {},
    click(x, y) { handleClick(x, y); },
    pickTool(tool) {
      if (screen === SCREEN_PLAY) world.setTool(tool);
    },
    pickSeed(index) {
      if (screen === SCREEN_PLAY && CROP_IDS[index]) {
        world.setTool(`seed:${CROP_IDS[index]}`);
        world.state.selectedSeed = CROP_IDS[index];
      }
    },
    toggleMute() {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    },
  });

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_APPLY) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_YEAR) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PLAY) applyAtCursor();
    }
    if (actions & ACTION_END_DAY && screen === SCREEN_PLAY) endDayAction();
    if (actions & ACTION_REFILL && screen === SCREEN_PLAY) playEvents(world.refill());
    if (actions & ACTION_SELL && screen === SCREEN_PLAY) playEvents(world.sellAll());
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_YEAR) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_YEAR)) {
        world.step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (banner && now > bannerUntil) banner = null;
    renderer.draw(world.state, screen, best, banner);
  }

  // The toolbar's End Day button is a DOM-free canvas region: clicks route through pick().
  // (The canvas click handler above handles it; this keeps keyboard and mouse in one place.)
  announce('Four Seasons Garden. Press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
