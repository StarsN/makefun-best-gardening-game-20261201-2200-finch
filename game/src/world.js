// The game's rules and state, with no drawing and no browser in it: beds, crops, water,
// seasons, weather, the shop, compost, pests and weeds, achievements and the day cycle.
// step() advances one fixed step (used for the gardener's walk and water-drop animation);
// endDay() runs the overnight simulation. Every action returns an event bit flag so the
// caller can play a sound or announce it without the world knowing about screens.
import {
  ACHIEVEMENTS, CAN, COMPOST_PER_FERTILIZER, COMPOST_PER_HARVEST, CROP_IDS, CROPS,
  DAYS_PER_SEASON, FERTILIZER_COST, GRID, PEST_CHANCE, SEASONS, START_COINS,
  START_SEEDS, UPGRADES, WATER_GAIN, WATER_PER_DAY, WEATHERS, WEED_CHANCE,
} from './config.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_COIN = 8;
export const EVENT_ERROR = 16;
export const EVENT_DAY = 32;
export const EVENT_ACHIEVEMENT = 64;
export const EVENT_REFILL = 128;
export const EVENT_TILL = 256;
export const EVENT_CLEAR_OK = EVENT_TILL; // clearing a weed or pest reuses the till sound

export const TOOL_HOE = 'hoe';
export const TOOL_WATER = 'water';
export const TOOL_HARVEST = 'harvest';
export const TOOL_CLEAR = 'clear';
export const TOOL_FERTILIZER = 'fertilizer';

export function seasonOf(day) {
  return Math.min(3, Math.floor((day - 1) / DAYS_PER_SEASON));
}

export function seasonName(day) {
  return SEASONS[seasonOf(day)].name;
}

/** Growth points a crop needs: growDays days of watered growth, at 1 point a watered day. */
export function growthNeeded(cropId) {
  return CROPS[cropId].growDays;
}

/** Growth stage 0..4 from growth points (0 sprout, 4 ready to harvest). */
export function growthStage(cropId, growth) {
  const need = growthNeeded(cropId);
  const frac = Math.min(1, growth / need);
  if (frac >= 1) return 4;
  if (frac >= 0.75) return 3;
  if (frac >= 0.5) return 2;
  if (frac >= 0.25) return 1;
  return 0;
}

export function createWorld(random) {
  const plots = [];
  for (let i = 0; i < GRID.cols * GRID.rows; i += 1) {
    plots.push({
      tilled: false, crop: null, growth: 0, moisture: 0, weed: false, pest: false,
      fertilized: false, justWatered: 0, sparkle: 0,
    });
  }

  const state = {
    plots,
    day: 1,
    year: 1,
    weather: 'sunny',
    coins: START_COINS,
    water: CAN.start,
    canMax: CAN.max,
    seeds: { ...START_SEEDS },
    harvest: {},
    compost: 0,
    fertilizer: 0,
    upgrades: { can: false, sprinkler: false },
    cursor: 7,
    tool: TOOL_HOE,
    selectedSeed: 'lettuce',
    stats: { planted: 0, watered: 0, harvested: 0, earned: 0, sold: 0, tilled: 0, daysPlayed: 0 },
    achievements: [],
    seasonsHarvested: {},
    log: ['Welcome to Four Seasons Garden! Till a bed, sow a seed, water it.'],
    yearDone: false,
    yearSummary: null,
    // Gardener walk animation: position in plot coordinates, eases toward the cursor.
    gardener: { x: 1.5, y: 1.5, tx: 1.5, ty: 1.5, watering: 0 },
    rainDrops: [],
    time: 0,
  };
  for (const id of CROP_IDS) state.harvest[id] = 0;

  function log(message) {
    state.log.unshift(message);
    if (state.log.length > 5) state.log.length = 5;
  }

  function unlock(id) {
    if (state.achievements.includes(id)) return 0;
    state.achievements.push(id);
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    log(`Achievement: ${def ? def.name : id}!`);
    return EVENT_ACHIEVEMENT;
  }

  function checkAchievements() {
    let events = 0;
    if (state.stats.planted >= 1) events |= unlock('first-sprout');
    if (state.stats.harvested >= 1) events |= unlock('first-harvest');
    if (state.stats.harvested >= 10) events |= unlock('ten-harvests');
    if (state.coins >= 100) events |= unlock('rich-100');
    if (state.coins >= 300) events |= unlock('rich-300');
    if (Object.keys(state.seasonsHarvested).length >= 4) events |= unlock('four-seasons');
    if (state.plots.every((p) => p.crop)) events |= unlock('full-bed');
    if (state.yearDone) events |= unlock('year-done');
    return events;
  }

  function plotAt(index) {
    return state.plots[index] ?? null;
  }

  function cursorToPlot() {
    const col = state.cursor % GRID.cols;
    const row = Math.floor(state.cursor / GRID.cols);
    state.gardener.tx = col + 0.5;
    state.gardener.ty = row + 0.5;
  }

  function moveCursor(dCol, dRow) {
    const col = Math.max(0, Math.min(GRID.cols - 1, (state.cursor % GRID.cols) + dCol));
    const row = Math.max(0, Math.min(GRID.rows - 1, Math.floor(state.cursor / GRID.cols) + dRow));
    state.cursor = row * GRID.cols + col;
    cursorToPlot();
  }

  function setTool(tool) {
    state.tool = tool;
  }

  function till(index) {
    const p = plotAt(index);
    if (!p || p.tilled || p.crop) return EVENT_ERROR;
    p.tilled = true;
    p.moisture = 20;
    state.stats.tilled += 1;
    log('Bed tilled. Ready for seed.');
    return EVENT_TILL;
  }

  function sow(index, cropId) {
    const p = plotAt(index);
    const crop = CROPS[cropId];
    if (!p || !crop) return EVENT_ERROR;
    if (!p.tilled || p.crop) return EVENT_ERROR;
    if (p.weed) return EVENT_ERROR;
    const mult = crop.seasons[SEASONS[seasonOf(state.day)].id];
    if (!mult) {
      log(`${crop.name} cannot grow in ${seasonName(state.day)}.`);
      return EVENT_ERROR;
    }
    if ((state.seeds[cropId] ?? 0) <= 0) {
      log(`No ${crop.name} seeds left — buy more in the shop.`);
      return EVENT_ERROR;
    }
    state.seeds[cropId] -= 1;
    p.crop = cropId;
    p.growth = 0;
    p.moisture = Math.max(p.moisture, 20);
    state.stats.planted += 1;
    log(`${crop.name} sown. Water it every day.`);
    return EVENT_PLANT | checkAchievements();
  }

  function water(index) {
    const p = plotAt(index);
    if (!p || !p.crop) return EVENT_ERROR;
    if (state.water < CAN.perWater) {
      log('Watering can is empty — refill at the pond (R).');
      return EVENT_ERROR;
    }
    if (p.moisture >= 100) return EVENT_ERROR;
    state.water -= CAN.perWater;
    p.moisture = Math.min(100, p.moisture + WATER_GAIN);
    p.justWatered = 1;
    state.gardener.watering = 0.6;
    state.stats.watered += 1;
    return EVENT_WATER;
  }

  function harvestPlot(index) {
    const p = plotAt(index);
    if (!p || !p.crop) return EVENT_ERROR;
    if (growthStage(p.crop, p.growth) < 4) return EVENT_ERROR;
    const crop = CROPS[p.crop];
    state.harvest[p.crop] += 1;
    state.compost += COMPOST_PER_HARVEST;
    state.seasonsHarvested[SEASONS[seasonOf(state.day)].id] = true;
    state.stats.harvested += 1;
    log(`${crop.name} harvested! +1 compost.`);
    p.crop = null;
    p.growth = 0;
    p.moisture = 30;
    p.pest = false;
    p.fertilized = false;
    return EVENT_HARVEST | checkAchievements();
  }

  function clearPlot(index) {
    const p = plotAt(index);
    if (!p) return EVENT_ERROR;
    if (p.weed) {
      p.weed = false;
      log('Weeds cleared.');
      return EVENT_CLEAR_OK;
    }
    if (p.pest) {
      p.pest = false;
      log('Pests chased away.');
      return EVENT_CLEAR_OK;
    }
    return EVENT_ERROR;
  }

  function fertilize(index) {
    const p = plotAt(index);
    if (!p || !p.crop || p.fertilized) return EVENT_ERROR;
    if (state.fertilizer <= 0) {
      log('No fertilizer — harvest crops for compost (3 compost = 1 fertilizer).');
      return EVENT_ERROR;
    }
    state.fertilizer -= 1;
    p.fertilized = true;
    p.growth = Math.min(growthNeeded(p.crop), p.growth + 1);
    log('Fertilizer applied: a full day of growth at once.');
    return EVENT_PLANT;
  }

  function refill() {
    if (state.water >= state.canMax) return EVENT_ERROR;
    state.water = state.canMax;
    log('Watering can refilled at the pond.');
    return EVENT_REFILL;
  }

  function buySeed(cropId) {
    const crop = CROPS[cropId];
    if (!crop) return EVENT_ERROR;
    if (state.coins < crop.seedCost) {
      log(`Not enough coins for ${crop.name} seeds (${crop.seedCost}).`);
      return EVENT_ERROR;
    }
    state.coins -= crop.seedCost;
    state.seeds[cropId] = (state.seeds[cropId] ?? 0) + 1;
    log(`Bought 1 ${crop.name} seed for ${crop.seedCost} coins.`);
    return EVENT_COIN | checkAchievements();
  }

  function buyFertilizer() {
    if (state.coins < FERTILIZER_COST) return EVENT_ERROR;
    state.coins -= FERTILIZER_COST;
    state.fertilizer += 1;
    log('Bought 1 fertilizer.');
    return EVENT_COIN;
  }

  function makeFertilizer() {
    if (state.compost < COMPOST_PER_FERTILIZER) return EVENT_ERROR;
    state.compost -= COMPOST_PER_FERTILIZER;
    state.fertilizer += 1;
    log('Composted 3 scraps into 1 fertilizer.');
    return EVENT_COIN;
  }

  function buyUpgrade(id) {
    const up = UPGRADES[id];
    if (!up || state.upgrades[id]) return EVENT_ERROR;
    if (state.coins < up.cost) {
      log(`Not enough coins for ${up.name} (${up.cost}).`);
      return EVENT_ERROR;
    }
    state.coins -= up.cost;
    state.upgrades[id] = true;
    if (id === 'can') {
      state.canMax = CAN.upgradedMax;
      state.water = state.canMax;
    }
    log(`${up.name} bought!`);
    return EVENT_COIN;
  }

  function sellOne(cropId) {
    const crop = CROPS[cropId];
    if (!crop || (state.harvest[cropId] ?? 0) <= 0) return EVENT_ERROR;
    state.harvest[cropId] -= 1;
    state.coins += crop.sell;
    state.stats.earned += crop.sell;
    state.stats.sold += 1;
    return EVENT_COIN | checkAchievements();
  }

  function sellAll() {
    let gained = 0;
    let count = 0;
    for (const id of CROP_IDS) {
      const n = state.harvest[id] ?? 0;
      if (n > 0) {
        gained += n * CROPS[id].sell;
        count += n;
        state.harvest[id] = 0;
      }
    }
    if (count === 0) return EVENT_ERROR;
    state.coins += gained;
    state.stats.earned += gained;
    state.stats.sold += count;
    log(`Sold ${count} crops for ${gained} coins.`);
    return EVENT_COIN | checkAchievements();
  }

  function rollWeather() {
    const r = random();
    if (r < 0.2) return 'rain';
    if (r < 0.45) return 'cloudy';
    return 'sunny';
  }

  /** Apply the selected tool to the cursor plot. */
  function applyTool() {
    const index = state.cursor;
    if (state.tool === TOOL_HOE) return till(index);
    if (state.tool === TOOL_WATER) return water(index);
    if (state.tool === TOOL_HARVEST) return harvestPlot(index);
    if (state.tool === TOOL_CLEAR) return clearPlot(index);
    if (state.tool === TOOL_FERTILIZER) return fertilize(index);
    if (state.tool.startsWith('seed:')) return sow(index, state.tool.slice(5));
    return EVENT_ERROR;
  }

  function endDay() {
    const season = SEASONS[seasonOf(state.day)];
    const weather = WEATHERS[state.weather];
    let grew = 0;
    let ready = 0;
    let died = 0;
    for (const p of state.plots) {
      if (p.justWatered > 0) p.justWatered = 0;
      if (!p.crop) continue;
      const crop = CROPS[p.crop];
      const mult = crop.seasons[season.id] ?? 0;
      if (mult <= 0) {
        // Out of season: the crop withers.
        p.crop = null;
        p.growth = 0;
        died += 1;
        continue;
      }
      if (p.pest) {
        p.moisture = Math.max(0, p.moisture - WATER_PER_DAY);
        continue; // pests stop growth for the day
      }
      if (p.moisture > 0) {
        p.growth += mult * weather.growth;
        if (p.fertilized) {
          p.growth += 0.5;
          p.fertilized = false;
        }
        grew += 1;
      }
      p.moisture = Math.max(0, p.moisture - WATER_PER_DAY);
      if (growthStage(p.crop, p.growth) >= 4) ready += 1;
    }
    // Overnight events: weeds on empty tilled beds, pests on growing crops.
    for (const p of state.plots) {
      if (p.tilled && !p.crop && !p.weed && random() < WEED_CHANCE) p.weed = true;
      if (p.crop && !p.pest && growthStage(p.crop, p.growth) < 4 && random() < PEST_CHANCE) p.pest = true;
    }
    // Rain waters everything; the sprinkler does too.
    if (weather.rain || state.upgrades.sprinkler) {
      for (const p of state.plots) if (p.crop) p.moisture = 100;
    }
    state.stats.daysPlayed += 1;
    state.day += 1;
    state.weather = rollWeather();
    let events = EVENT_DAY;
    if (state.day > DAYS_PER_SEASON * 4) {
      state.yearDone = true;
      state.yearSummary = {
        year: state.year,
        harvested: state.stats.harvested,
        earned: state.stats.earned,
        coins: state.coins,
      };
      state.day = 1;
      state.year += 1;
      events |= unlock('year-done');
      log(`Year ${state.yearSummary.year} complete! ${state.yearSummary.harvested} crops harvested, ${state.yearSummary.earned} coins earned. A new year begins.`);
    } else {
      const bits = [];
      if (grew > 0) bits.push(`${grew} crop${grew > 1 ? 's' : ''} grew`);
      if (ready > 0) bits.push(`${ready} ready to harvest`);
      if (died > 0) bits.push(`${died} withered out of season`);
      log(`Day ${state.day} — ${seasonName(state.day)}, ${WEATHERS[state.weather].name}. ${bits.join(', ') || 'A quiet night'}.`);
    }
    return events | checkAchievements();
  }

  /** One fixed step: gardener walk easing, water-drop and rain animation timers. */
  function step(dt) {
    state.time += dt;
    const g = state.gardener;
    const ease = Math.min(1, dt * 6);
    g.x += (g.tx - g.x) * ease;
    g.y += (g.ty - g.y) * ease;
    if (g.watering > 0) g.watering = Math.max(0, g.watering - dt);
    for (const p of state.plots) {
      if (p.sparkle > 0) p.sparkle = Math.max(0, p.sparkle - dt);
    }
    if (state.weather === 'rain') {
      if (state.rainDrops.length < 40 && random() < 0.5) {
        state.rainDrops.push({ x: random() * 1280, y: -10, speed: 300 + random() * 200 });
      }
      for (const d of state.rainDrops) d.y += d.speed * dt;
      state.rainDrops = state.rainDrops.filter((d) => d.y < 720);
    } else {
      state.rainDrops.length = 0;
    }
  }

  function reset() {
    const fresh = createWorld(random);
    for (const key of Object.keys(fresh.state)) state[key] = fresh.state[key];
  }

  cursorToPlot();
  return {
    state, reset, step, endDay, moveCursor, setTool, applyTool,
    till, sow, water, harvestPlot, clearPlot, fertilize, refill,
    buySeed, buyFertilizer, makeFertilizer, buyUpgrade, sellOne, sellAll,
    plotAt, seasonOf: () => seasonOf(state.day),
  };
}
