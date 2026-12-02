// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Everything is drawn procedurally
// (Canvas 2D shapes): soil, crops at five growth stages, the gardener with a watering can,
// the pond, the season calendar, the shop and the toolbar. No images, no fonts to load.
import { CROPS, CROP_IDS, FIELD, FONT, GRID, PALETTE, SEASONS, UPGRADES } from './config.js';
import { growthStage, seasonOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_YEAR = 'year';

// ---- layout (shared with the click picker) ----
export const LAYOUT = {
  hud: { x: 0, y: 0, w: 1280, h: 72 },
  calendar: { x: 470, y: 14, cell: 17, gap: 2, h: 22 },
  garden: { x: GRID.x, y: GRID.y },
  pond: { x: 36, y: 578, w: 250, h: 66 },
  toolbar: { x: 310, y: 578, w: 934, h: 66 },
  side: { x: 906, y: 92, w: 338, h: 468 },
};

function plotRect(index) {
  const col = index % GRID.cols;
  const row = Math.floor(index / GRID.cols);
  return {
    x: GRID.x + col * (GRID.plotW + GRID.gapX),
    y: GRID.y + row * (GRID.plotH + GRID.gapY),
    w: GRID.plotW,
    h: GRID.plotH,
  };
}

function inRect(x, y, r) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** What lives at canvas point (x, y): a plot, the pond, a toolbar button, a shop row... */
export function pick(x, y, state) {
  for (let i = 0; i < state.plots.length; i += 1) {
    if (inRect(x, y, plotRect(i))) return { type: 'plot', index: i };
  }
  if (inRect(x, y, LAYOUT.pond)) return { type: 'pond' };
  const tb = toolbarButtons(state);
  for (const b of tb) if (inRect(x, y, b)) return { type: b.action, tool: b.tool, seed: b.seed, id: b.id };
  const tbEnd = { x: LAYOUT.toolbar.x + LAYOUT.toolbar.w - 228, y: LAYOUT.toolbar.y + 8, w: 100, h: 50 };
  if (inRect(x, y, tbEnd)) return { type: 'endday' };
  const tbSell = { x: LAYOUT.toolbar.x + LAYOUT.toolbar.w - 120, y: LAYOUT.toolbar.y + 8, w: 112, h: 50 };
  if (inRect(x, y, tbSell)) return { type: 'sellall' };
  const side = sideRows(state);
  for (const r of side) if (inRect(x, y, r)) return { type: r.action, id: r.id };
  return null;
}

export function toolbarButtons(state) {
  const out = [];
  const tools = [
    { tool: 'hoe', label: 'Hoe', key: '1' },
    { tool: 'water', label: 'Water', key: '2' },
    { tool: 'harvest', label: 'Harvest', key: '3' },
    { tool: 'clear', label: 'Clear', key: '4' },
    { tool: 'fertilizer', label: 'Feed', key: '5' },
  ];
  let x = LAYOUT.toolbar.x + 8;
  for (const t of tools) {
    out.push({ x, y: LAYOUT.toolbar.y + 8, w: 64, h: 50, action: 'tool', tool: t.tool, label: t.label, key: t.key });
    x += 70;
  }
  for (let i = 0; i < CROP_IDS.length; i += 1) {
    const id = CROP_IDS[i];
    out.push({
      x, y: LAYOUT.toolbar.y + 8, w: 48, h: 50, action: 'seed', seed: id,
      label: CROPS[id].name.slice(0, 4), key: String(6 + i === 10 ? 0 : 6 + i),
      count: state.seeds[id] ?? 0,
    });
    x += 54;
  }
  return out;
}

export function sideRows(state) {
  const rows = [];
  const x = LAYOUT.side.x + 10;
  let y = LAYOUT.side.y + 168; // shop rows start below the inventory list + heading
  for (const id of CROP_IDS) {
    rows.push({ x, y, w: LAYOUT.side.w - 20, h: 26, action: 'buy', id });
    y += 30;
  }
  y += 8;
  rows.push({ x, y, w: 150, h: 26, action: 'buyfert', id: 'fertilizer' });
  rows.push({ x: x + 158, y, w: 160, h: 26, action: 'compost', id: 'compost' });
  y += 34;
  rows.push({ x, y, w: 150, h: 26, action: 'upgrade', id: 'can' });
  rows.push({ x: x + 158, y, w: 160, h: 26, action: 'upgrade', id: 'sprinkler' });
  return rows;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    const key = `${size}:${bold ? 1 : 0}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function circle(x, y, r) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function leaf(x, y, size, color, angle) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, -size / 2, size / 2.4, size / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  // ---- scenery ----
  function drawBackground(state) {
    const season = SEASONS[seasonOf(state.day)];
    context.fillStyle = season.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun / moon glow.
    context.fillStyle = '#fff3b0';
    circle(1150, 46, 26);
    context.fillStyle = 'rgba(255,243,176,0.35)';
    circle(1150, 46, 40);
    // Clouds.
    context.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[180, 40, 1], [420, 26, 0.7], [760, 48, 0.9], [980, 30, 0.6]]) {
      circle(cx, cy, 16 * s);
      circle(cx + 18 * s, cy + 4, 12 * s);
      circle(cx - 18 * s, cy + 5, 11 * s);
    }
    // Distant hills.
    context.fillStyle = season.ground;
    context.beginPath();
    context.moveTo(0, 560);
    context.quadraticCurveTo(320, 500, 640, 548);
    context.quadraticCurveTo(960, 592, 1280, 540);
    context.lineTo(1280, 720);
    context.lineTo(0, 720);
    context.closePath();
    context.fill();
    // Fence along the back of the garden.
    context.strokeStyle = '#8a6b42';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(20, 88);
    context.lineTo(890, 88);
    context.moveTo(20, 76);
    context.lineTo(890, 76);
    context.stroke();
    context.fillStyle = '#8a6b42';
    for (let x = 30; x <= 880; x += 62) context.fillRect(x, 64, 6, 30);
    if (season.id === 'winter') {
      context.fillStyle = 'rgba(255,255,255,0.75)';
      context.fillRect(0, 540, FIELD.width, 180);
    }
  }

  // ---- crops ----
  function drawCrop(plot, rect) {
    const crop = CROPS[plot.crop];
    const stage = growthStage(plot.crop, plot.growth);
    const cx = rect.x + rect.w / 2;
    const baseY = rect.y + rect.h - 34;
    const s = stage;
    if (plot.crop === 'lettuce') {
      const r = 10 + s * 7;
      context.fillStyle = crop.color;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        circle(cx + Math.cos(a) * r * 0.55, baseY - 8 + Math.sin(a) * r * 0.35, r * 0.45);
      }
      context.fillStyle = '#a5e8a0';
      circle(cx, baseY - 10, r * 0.4);
    } else if (plot.crop === 'carrot') {
      for (let i = -1; i <= 1; i += 1) leaf(cx + i * 9, baseY - 14 - s * 5, 16 + s * 6, '#3f9e4d', i * 0.5);
      if (s >= 3) {
        // Carrot tip peeking out of the soil: a round shoulder, not a sharp triangle.
        context.fillStyle = crop.fruit;
        context.beginPath();
        context.ellipse(cx, baseY + 3, 9, 7, 0, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.moveTo(cx - 6, baseY + 6);
        context.lineTo(cx + 6, baseY + 6);
        context.lineTo(cx, baseY + 13);
        context.closePath();
        context.fill();
      }
    } else if (plot.crop === 'sunflower') {
      const h = 26 + s * 16;
      context.strokeStyle = '#3f9e4d';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(cx, baseY);
      context.lineTo(cx, baseY - h);
      context.stroke();
      leaf(cx - 8, baseY - h * 0.5, 14, '#4caf50', -0.7);
      leaf(cx + 8, baseY - h * 0.6, 14, '#4caf50', 0.7);
      const pr = 8 + s * 4;
      context.fillStyle = crop.color;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        leaf(cx + Math.cos(a) * pr, baseY - h - Math.sin(a) * pr * 0.4, pr * 0.9, crop.color, a);
      }
      context.fillStyle = crop.fruit;
      circle(cx, baseY - h, pr * 0.62);
    } else if (plot.crop === 'tomato') {
      const h = 20 + s * 12;
      context.strokeStyle = '#2f7d32';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(cx, baseY);
      context.lineTo(cx, baseY - h);
      context.stroke();
      leaf(cx - 10, baseY - h * 0.45, 15 + s * 3, '#4caf50', -0.8);
      leaf(cx + 10, baseY - h * 0.6, 15 + s * 3, '#4caf50', 0.8);
      if (s >= 2) {
        context.fillStyle = s >= 4 ? crop.fruit : '#7bc96f';
        for (const [dx, dy] of [[-12, -h * 0.4], [10, -h * 0.75], [0, -h * 0.55]]) {
          circle(cx + dx, baseY + dy, 5 + (s >= 4 ? 2 : 0));
        }
      }
    } else if (plot.crop === 'strawberry') {
      for (let i = -1; i <= 1; i += 1) leaf(cx + i * 11, baseY - 12 - s * 4, 15 + s * 4, '#43a047', i * 0.45);
      if (s >= 2) {
        context.fillStyle = s >= 4 ? crop.fruit : '#ff9db0';
        for (const [dx, dy] of [[-10, -6], [9, -12], [0, -2]]) circle(cx + dx, baseY + dy, 4 + (s >= 4 ? 1 : 0));
      }
      if (s >= 3) {
        context.fillStyle = '#ffffff';
        for (const [dx, dy] of [[-14, -18], [12, -22]]) circle(cx + dx, baseY + dy, 3);
      }
    } else if (plot.crop === 'pumpkin') {
      for (let i = -1; i <= 1; i += 1) leaf(cx + i * 14, baseY - 10 - s * 3, 17 + s * 4, '#558b2f', i * 0.5);
      if (s >= 3) {
        context.fillStyle = crop.fruit;
        context.beginPath();
        context.ellipse(cx, baseY - 4, 12 + s * 5, 9 + s * 4, 0, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#c85f00';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(cx, baseY - 13 - s * 4);
        context.lineTo(cx, baseY + 5 + s * 4);
        context.stroke();
      }
    }
    if (stage >= 4) {
      // Ready sparkle.
      const t = (Date.now() / 300) % 1;
      context.fillStyle = `rgba(255,235,120,${0.9 - t * 0.7})`;
      circle(cx + 18, baseY - 30 - t * 8, 3);
      circle(cx - 20, baseY - 22 - t * 6, 2.5);
    }
  }

  function drawBeds(state) {
    for (let i = 0; i < state.plots.length; i += 1) {
      const plot = state.plots[i];
      const r = plotRect(i);
      // Bed frame.
      context.fillStyle = '#7a5a36';
      roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
      context.fill();
      // Soil.
      context.fillStyle = plot.tilled ? '#5d3f24' : '#8a9a5b';
      roundRect(r.x, r.y, r.w, r.h, 6);
      context.fill();
      if (plot.tilled) {
        context.strokeStyle = 'rgba(0,0,0,0.25)';
        context.lineWidth = 2;
        for (let row = 0; row < 4; row += 1) {
          context.beginPath();
          context.moveTo(r.x + 8, r.y + 22 + row * 30);
          context.lineTo(r.x + r.w - 8, r.y + 22 + row * 30);
          context.stroke();
        }
      } else {
        // Grass tufts on untilled beds.
        context.strokeStyle = '#6f8f3f';
        context.lineWidth = 2;
        for (let gx = r.x + 14; gx < r.x + r.w - 8; gx += 26) {
          context.beginPath();
          context.moveTo(gx, r.y + r.h - 14);
          context.lineTo(gx + 3, r.y + r.h - 26);
          context.moveTo(gx + 8, r.y + r.h - 14);
          context.lineTo(gx + 5, r.y + r.h - 24);
          context.stroke();
        }
      }
      if (plot.crop) drawCrop(plot, r);
      // Moisture bar along the bed's bottom edge.
      if (plot.tilled) {
        context.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(r.x + 8, r.y + r.h - 11, r.w - 16, 6, 3);
        context.fill();
        context.fillStyle = plot.moisture > 0 ? '#4db2ff' : '#c98a4b';
        if (plot.moisture > 0) {
          roundRect(r.x + 8, r.y + r.h - 11, (r.w - 16) * (plot.moisture / 100), 6, 3);
          context.fill();
        }
      }
      // Weeds and pests.
      if (plot.weed) {
        context.fillStyle = '#2e7d32';
        for (const [dx, dy] of [[-24, -40], [18, -34], [0, -48]]) {
          context.beginPath();
          context.moveTo(r.x + r.w / 2 + dx, r.y + r.h - 20 + dy + 18);
          context.lineTo(r.x + r.w / 2 + dx - 5, r.y + r.h - 20 + dy);
          context.lineTo(r.x + r.w / 2 + dx + 5, r.y + r.h - 20 + dy);
          context.closePath();
          context.fill();
        }
        text('WEED', r.x + r.w / 2, r.y + 18, 11, '#c8e6c9', 'center', true);
      }
      if (plot.pest) {
        context.fillStyle = '#3e2723';
        circle(r.x + r.w / 2 - 8, r.y + 40, 5);
        circle(r.x + r.w / 2 + 10, r.y + 52, 5);
        circle(r.x + r.w / 2 + 2, r.y + 30, 4);
        text('PEST!', r.x + r.w / 2, r.y + 18, 11, '#ffcdd2', 'center', true);
      }
      if (plot.crop && growthStage(plot.crop, plot.growth) >= 4) {
        text('READY', r.x + r.w / 2, r.y + 18, 12, '#fff176', 'center', true);
      }
      // Cursor highlight.
      if (i === state.cursor) {
        context.strokeStyle = '#ffd54f';
        context.lineWidth = 4;
        roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
        context.stroke();
        context.strokeStyle = 'rgba(255,213,79,0.4)';
        context.lineWidth = 8;
        roundRect(r.x - 6, r.y - 6, r.w + 12, r.h + 12, 10);
        context.stroke();
      }
    }
  }

  function drawGardener(state) {
    const g = state.gardener;
    // Feet on the plot the gardener stands in, mapped continuously across the grid
    // pitch (plot + gap) so the walk never jumps between rows or columns.
    const fx = GRID.x + g.x * (GRID.plotW + GRID.gapX) - 5;
    const fy = GRID.y + g.y * (GRID.plotH + GRID.gapY) + 64;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(fx, fy + 4, 26, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Legs, body, arms.
    context.fillStyle = '#5d4037';
    context.fillRect(fx - 12, fy - 22, 10, 22);
    context.fillRect(fx + 2, fy - 22, 10, 22);
    context.fillStyle = '#4a90d9';
    roundRect(fx - 16, fy - 52, 32, 32, 8);
    context.fill();
    // Head + straw hat.
    context.fillStyle = '#f2c89b';
    circle(fx, fy - 60, 12);
    context.fillStyle = '#e8c33c';
    context.beginPath();
    context.ellipse(fx, fy - 68, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(fx - 11, fy - 80, 22, 12);
    // Watering can in hand, held out to the right.
    const canX = fx + 18;
    const canY = fy - 44;
    context.fillStyle = '#9aa5ad';
    roundRect(canX, canY - 6, 26, 18, 4);
    context.fill();
    context.fillStyle = '#7d8a93';
    context.fillRect(canX + 24, canY - 12, 14, 5);
    context.beginPath();
    context.moveTo(canX + 38, canY - 12);
    context.lineTo(canX + 46, canY - 2);
    context.lineTo(canX + 38, canY - 2);
    context.closePath();
    context.fill();
    context.strokeStyle = '#7d8a93';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(canX + 2, canY + 3, 8, Math.PI * 0.6, Math.PI * 1.5);
    context.stroke();
    // Water drops while watering.
    if (g.watering > 0) {
      context.fillStyle = '#4db2ff';
      const t = 1 - g.watering / 0.6;
      for (let i = 0; i < 6; i += 1) {
        const dy = ((t * 60 + i * 11) % 60);
        circle(canX + 44 + (i % 2) * 5, canY + dy, 2.5);
      }
    }
  }

  function drawPond(state) {
    const p = LAYOUT.pond;
    context.fillStyle = '#fff8e7';
    roundRect(p.x - 4, p.y - 4, p.w + 8, p.h + 8, 10);
    context.fill();
    text('POND', p.x + 10, p.y + 15, 12, '#2c5f7c', 'left', true);
    context.fillStyle = '#6ec6e8';
    context.beginPath();
    context.ellipse(p.x + 62, p.y + 38, 56, 18, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#4db2ff';
    context.beginPath();
    context.ellipse(p.x + 62, p.y + 36, 44, 13, 0, 0, Math.PI * 2);
    context.fill();
    // Can gauge.
    const gx = p.x + p.w - 52;
    context.fillStyle = '#e0d6bd';
    roundRect(gx, p.y + 12, 40, 40, 6);
    context.fill();
    context.fillStyle = '#4db2ff';
    const fillH = 36 * (state.water / state.canMax);
    context.fillRect(gx + 2, p.y + 50 - fillH, 36, fillH);
    text(`${state.water}/${state.canMax}`, p.x + p.w - 32, p.y + 62, 11, '#3a2e1a', 'center', true);
    text('Press R to refill the can', p.x + 10, p.y + 62, 11, '#2c5f7c');
  }

  function drawToolbar(state) {
    const t = LAYOUT.toolbar;
    context.fillStyle = '#fff8e7';
    roundRect(t.x - 4, t.y - 4, t.w + 8, t.h + 8, 10);
    context.fill();
    const buttons = toolbarButtons(state);
    for (const b of buttons) {
      const active = (b.tool && state.tool === b.tool) || (b.seed && state.tool === `seed:${b.seed}`);
      context.fillStyle = active ? '#ffd54f' : '#f0e6cc';
      roundRect(b.x, b.y, b.w, b.h, 8);
      context.fill();
      context.strokeStyle = active ? '#b8860b' : '#c9a86a';
      context.lineWidth = active ? 3 : 1.5;
      roundRect(b.x, b.y, b.w, b.h, 8);
      context.stroke();
      text(b.label, b.x + b.w / 2, b.y + 20, 13, '#3a2e1a', 'center', true);
      const sub = b.count !== undefined ? `x${b.count}` : `key ${b.key}`;
      text(sub, b.x + b.w / 2, b.y + 38, 11, '#8a7a5c', 'center');
    }
    // End day button.
    const ex = t.x + t.w - 228;
    context.fillStyle = '#4a90d9';
    roundRect(ex, t.y + 8, 100, 50, 8);
    context.fill();
    text('End Day', ex + 50, t.y + 28, 15, '#ffffff', 'center', true);
    text('key N', ex + 50, t.y + 46, 11, '#dbeafe', 'center');
    // Sell all button.
    const sx = t.x + t.w - 120;
    context.fillStyle = '#e8a13c';
    roundRect(sx, t.y + 8, 112, 50, 8);
    context.fill();
    text('Sell All', sx + 56, t.y + 28, 15, '#ffffff', 'center', true);
    text('key B', sx + 56, t.y + 46, 11, '#fff3d6', 'center');
  }

  function drawHUD(state, best) {
    const h = LAYOUT.hud;
    context.fillStyle = '#3f6b2f';
    context.fillRect(h.x, h.y, h.w, h.h);
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(h.x, h.y + h.h - 4, h.w, 4);
    text('Four Seasons Garden', 20, 32, 24, '#ffffff', 'left', true);
    text('A year in the garden', 20, 56, 13, '#cfe8c0');
    // Coins.
    context.fillStyle = '#f2c230';
    circle(300, 28, 11);
    text('C', 300, 32, 13, '#7a5a00', 'center', true);
    text(`${state.coins} coins`, 318, 32, 18, '#ffffff', 'left', true);
    text(`Best year ${best}`, 318, 54, 12, '#cfe8c0');
    // Season calendar: 28 cells, one per day of the year.
    const cal = LAYOUT.calendar;
    text('Season calendar', cal.x, cal.y - 2 + 12, 12, '#ffffff', 'left', true);
    for (let d = 1; d <= 28; d += 1) {
      const season = SEASONS[seasonOf(d)];
      const cx = cal.x + (d - 1) * (cal.cell + cal.gap);
      const cy = cal.y + 14;
      context.fillStyle = season.color;
      roundRect(cx, cy, cal.cell, cal.h, 3);
      context.fill();
      if (d === state.day) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        roundRect(cx - 1, cy - 1, cal.cell + 2, cal.h + 2, 4);
        context.stroke();
      }
      if (d === 1 || d === 8 || d === 15 || d === 22) {
        text(season.name.slice(0, 2), cx + cal.cell / 2, cy - 4, 10, '#ffffff', 'center', true);
      }
    }
    text(`Day ${state.day}/28 · Year ${state.year}`, cal.x, cal.y + 14 + cal.h + 16, 13, '#ffffff', 'left', true);
    // Weather.
    const wx = 1080;
    const weather = state.weather;
    if (weather === 'sunny') {
      context.fillStyle = '#ffd54f';
      circle(wx + 12, 30, 12);
    } else if (weather === 'cloudy') {
      context.fillStyle = '#e8eef2';
      circle(wx + 6, 30, 9);
      circle(wx + 16, 32, 10);
      circle(wx + 24, 30, 8);
    } else {
      context.fillStyle = '#90caf9';
      circle(wx + 6, 26, 8);
      circle(wx + 16, 28, 9);
      context.fillStyle = '#4db2ff';
      for (let i = 0; i < 3; i += 1) context.fillRect(wx + 4 + i * 8, 38, 2, 8);
    }
    text(weather === 'rain' ? 'Rain' : weather === 'cloudy' ? 'Cloudy' : 'Sunny', wx + 34, 34, 14, '#ffffff', 'left', true);
    text(weather === 'rain' ? 'Rain waters all beds' : 'Crops need water', wx + 34, 54, 11, '#cfe8c0');
  }

  function drawSidePanel(state) {
    const s = LAYOUT.side;
    context.fillStyle = PALETTE.panel;
    roundRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8, 10);
    context.stroke();
    let y = s.y + 22;
    text('Seed & Harvest Inventory', s.x + 10, y, 15, PALETTE.text, 'left', true);
    y += 22;
    for (const id of CROP_IDS) {
      const crop = CROPS[id];
      context.fillStyle = crop.color;
      circle(s.x + 20, y - 4, 6);
      text(`${crop.name}`, s.x + 32, y, 13, PALETTE.text);
      text(`seeds x${state.seeds[id] ?? 0} · harvest x${state.harvest[id] ?? 0} · sell ${crop.sell}`, s.x + 130, y, 12, PALETTE.muted);
      y += 18;
    }
    y += 8;
    text('Seed Shop — click to buy', s.x + 10, y, 15, PALETTE.text, 'left', true);
    y += 10;
    const rows = sideRows(state);
    for (const r of rows) {
      if (r.action === 'buy') {
        const crop = CROPS[r.id];
        const afford = state.coins >= crop.seedCost;
        context.fillStyle = afford ? '#e8f5e9' : '#f5f0e0';
        roundRect(r.x, r.y, r.w, r.h, 5);
        context.fill();
        text(`${crop.name} seed — ${crop.seedCost} coins`, r.x + 8, r.y + 18, 13, afford ? PALETTE.text : PALETTE.muted);
        text(`grows ${crop.growDays}d · sells ${crop.sell}`, r.x + r.w - 8, r.y + 18, 11, PALETTE.muted, 'right');
      }
    }
    y = rows.find((r) => r.action === 'buyfert').y;
    for (const r of rows) {
      if (r.action === 'buyfert' || r.action === 'compost' || r.action === 'upgrade') {
        context.fillStyle = '#e8f5e9';
        roundRect(r.x, r.y, r.w, r.h, 5);
        context.fill();
        let label = '';
        if (r.action === 'buyfert') label = `Fertilizer ${5}c (own ${state.fertilizer})`;
        if (r.action === 'compost') label = `Compost ${state.compost}/3 -> 1 feed`;
        if (r.action === 'upgrade') {
          const up = UPGRADES[r.id];
          label = state.upgrades[r.id] ? `${up.name} ✓` : `${up.name} ${up.cost}c`;
        }
        text(label, r.x + 8, r.y + 18, 12, PALETTE.text);
      }
    }
    // Achievements + log at the bottom.
    const ay = s.y + s.h - 48;
    context.fillStyle = '#f5f0e0';
    roundRect(s.x + 10, ay, s.w - 20, 40, 6);
    context.fill();
    text(`Achievements ${state.achievements.length}/${8} · Harvested ${state.stats.harvested} · Earned ${state.stats.earned}c`, s.x + 20, ay + 16, 12, PALETTE.text, 'left', true);
    const last = state.log[0] ?? '';
    text(last.slice(0, 52), s.x + 20, ay + 33, 12, PALETTE.muted);
  }

  function drawRain(state) {
    if (state.weather !== 'rain') return;
    context.strokeStyle = 'rgba(120,180,255,0.7)';
    context.lineWidth = 2;
    for (const d of state.rainDrops) {
      context.beginPath();
      context.moveTo(d.x, d.y);
      context.lineTo(d.x - 4, d.y + 14);
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt) {
    const w = 640;
    const h = 150 + lines.length * 30;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(20,16,8,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRect(x, y, w, h, 14);
    context.stroke();
    text(title, FIELD.width / 2, y + 52, 30, PALETTE.text, 'center', true);
    lines.forEach((line, i) => text(line, FIELD.width / 2, y + 96 + i * 30, 16, PALETTE.text, 'center'));
    text(prompt, FIELD.width / 2, y + h - 26, 15, PALETTE.muted, 'center');
  }

  function drawTitle(state, best) {
    // The garden is already painted underneath: the title lives in a band along the
    // bottom of the screen, so every bed, crop and the gardener stay visible on the cover.
    context.fillStyle = 'rgba(20,16,8,0.72)';
    roundRect(140, 656, 1000, 56, 10);
    context.fill();
    text('Four Seasons Garden  —  Till · Sow · Water · Harvest', FIELD.width / 2, 678, 17, '#ffffff', 'center', true);
    text(`Press Space or click to start · Arrows / WASD move · 1-5 tools · 6-0 seeds · Space acts · N ends the day · Best ${best}`, FIELD.width / 2, 700, 13, '#ffe9b0', 'center');
  }

  function drawYearReview(state) {
    const s = state.yearSummary;
    drawPanel(`Year ${s.year} complete!`, [
      `${s.harvested} crops harvested · ${s.earned} coins earned · ${s.coins} coins in hand`,
      `Achievements unlocked: ${state.achievements.length} of 8`,
      'A new year begins — the beds stay as they are.',
    ], 'Press Space to keep gardening');
  }

  function draw(state, screen, best, banner) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(state);
    drawBeds(state);
    drawPond(state);
    drawToolbar(state);
    drawSidePanel(state);
    drawGardener(state);
    drawRain(state);
    drawHUD(state, best);
    if (banner) {
      context.fillStyle = 'rgba(20,16,8,0.7)';
      roundRect(FIELD.width / 2 - 260, 84, 520, 34, 8);
      context.fill();
      text(banner, FIELD.width / 2, 107, 15, '#ffffff', 'center', true);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The garden waits for you.', 'Water, seasons and weeds all hold still.'], 'Press P or Space to keep gardening');
    } else if (screen === SCREEN_YEAR) drawYearReview(state);
    else if (screen === SCREEN_OVER) {
      drawPanel('Garden Season Over', ['Thanks for playing Four Seasons Garden.'], 'Press Space to start a new garden');
    }
  }

  return { draw, resize };
}
