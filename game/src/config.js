// Four Seasons Garden: every tuning number, crop, season and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Garden grid: 6 columns x 3 rows of beds. */
export const GRID = { cols: 6, rows: 3, x: 36, y: 96, plotW: 132, plotH: 148, gapX: 10, gapY: 12 };

/** A year is 28 days: 7 days in each of the four seasons. */
export const DAYS_PER_SEASON = 7;
export const SEASONS = [
  { id: 'spring', name: 'Spring', en: 'Spring', color: '#7ec850', sky: '#aee3f5', ground: '#8fce62' },
  { id: 'summer', name: 'Summer', en: 'Summer', color: '#f2b705', sky: '#8fd4ff', ground: '#a8c256' },
  { id: 'autumn', name: 'Autumn', en: 'Autumn', color: '#e07b39', sky: '#f6c98f', ground: '#c98f4e' },
  { id: 'winter', name: 'Winter', en: 'Winter', color: '#7fb2e5', sky: '#cfdce8', ground: '#e8eef2' },
];

export const WEATHERS = {
  sunny: { name: 'Sunny', growth: 1, rain: false },
  cloudy: { name: 'Cloudy', growth: 1, rain: false },
  rain: { name: 'Rain', growth: 1, rain: true },
};

/**
 * Crops. growDays is the number of watered days to maturity; seasonMult is the growth
 * multiplier in each season (0 means it cannot be sown in that season).
 */
export const CROPS = {
  lettuce: {
    id: 'lettuce', name: 'Lettuce', color: '#58b368', fruit: '#8fe388', seedCost: 3, sell: 6,
    growDays: 2, seasons: { spring: 1.5, summer: 1, autumn: 1, winter: 0 }, blurb: 'Fast and forgiving',
  },
  carrot: {
    id: 'carrot', name: 'Carrot', color: '#e8823a', fruit: '#ff9d45', seedCost: 5, sell: 11,
    growDays: 3, seasons: { spring: 1, summer: 1, autumn: 1.5, winter: 0.5 }, blurb: 'Grows even in winter',
  },
  sunflower: {
    id: 'sunflower', name: 'Sunflower', color: '#f2c230', fruit: '#7a4a12', seedCost: 6, sell: 14,
    growDays: 3, seasons: { spring: 1, summer: 1.5, autumn: 1, winter: 0 }, blurb: 'Bees love it',
  },
  tomato: {
    id: 'tomato', name: 'Tomato', color: '#d94f3d', fruit: '#e5322d', seedCost: 8, sell: 20,
    growDays: 4, seasons: { spring: 0.5, summer: 1.5, autumn: 1, winter: 0 }, blurb: 'Summer pays best',
  },
  strawberry: {
    id: 'strawberry', name: 'Strawberry', color: '#e5486f', fruit: '#ff5c7a', seedCost: 12, sell: 30,
    growDays: 5, seasons: { spring: 1.5, summer: 1, autumn: 0.5, winter: 0 }, blurb: 'Sweet spring prize',
  },
  pumpkin: {
    id: 'pumpkin', name: 'Pumpkin', color: '#e07b1f', fruit: '#ff8c1a', seedCost: 15, sell: 38,
    growDays: 6, seasons: { spring: 0, summer: 1, autumn: 1.5, winter: 0 }, blurb: 'Slow, heavy, rich',
  },
};
export const CROP_IDS = Object.keys(CROPS);

export const CAN = { start: 100, max: 100, perWater: 25, upgradedMax: 160, upgradeCost: 60 };
export const WATER_PER_DAY = 35; // moisture a crop drinks each day
export const WATER_GAIN = 55; // moisture one watering adds
export const START_COINS = 40;
export const START_SEEDS = { lettuce: 3, carrot: 2, sunflower: 1, tomato: 0, strawberry: 0, pumpkin: 0 };
export const COMPOST_PER_HARVEST = 1;
export const COMPOST_PER_FERTILIZER = 3;
export const FERTILIZER_COST = 5;
export const SPRINKLER_COST = 150;
export const WEED_CHANCE = 0.08;
export const PEST_CHANCE = 0.06;

export const UPGRADES = {
  can: { name: 'Big Watering Can', cost: CAN.upgradeCost, blurb: 'Capacity 100 -> 160' },
  sprinkler: { name: 'Sprinkler', cost: SPRINKLER_COST, blurb: 'Auto-waters every bed each morning' },
};

export const ACHIEVEMENTS = [
  { id: 'first-sprout', name: 'First Sprout', blurb: 'Plant your first seed' },
  { id: 'first-harvest', name: 'First Harvest', blurb: 'Harvest your first crop' },
  { id: 'ten-harvests', name: 'Market Gardener', blurb: 'Harvest 10 crops' },
  { id: 'rich-100', name: '100 Coins', blurb: 'Hold 100 coins at once' },
  { id: 'rich-300', name: '300 Coins', blurb: 'Hold 300 coins at once' },
  { id: 'four-seasons', name: 'Four Seasons', blurb: 'Harvest in all four seasons' },
  { id: 'full-bed', name: 'Full Beds', blurb: 'All 18 beds growing at once' },
  { id: 'year-done', name: 'A Full Year', blurb: 'Finish all 28 days of a year' },
];

export const PALETTE = {
  backdrop: '#2c2417',
  panel: '#fff8e7',
  panelEdge: '#c9a86a',
  text: '#3a2e1a',
  muted: '#8a7a5c',
  coin: '#f2c230',
  soil: '#6b4a2f',
  soilTilled: '#4e3421',
  hud: '#3f6b2f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best year score is kept between visits (this browser only). */
export const BEST_KEY = 'four-seasons-garden.best';
