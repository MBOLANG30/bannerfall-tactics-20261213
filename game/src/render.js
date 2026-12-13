// Bannerfall Tactics — canvas renderer: terrain, unit sprites, range overlays, effects.
// Every sprite is drawn from shapes at runtime; the game ships no image assets.
import { BOARD_W, BOARD_H, CLASSES } from './data.js';
import { key, terrainAt } from './engine.js';

export const TILE = 56;
export const OX = 16;
export const OY = 12;
export const tileCenter = (x, y) => [OX + x * TILE + TILE / 2, OY + y * TILE + TILE / 2];
export function pixelToTile(px, py) {
  const x = Math.floor((px - OX) / TILE);
  const y = Math.floor((py - OY) / TILE);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
}

// Deterministic per-tile variation so the meadow does not look tiled.
function tileNoise(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const SIDE = {
  hero: { main: '#2c5f9e', dark: '#1d4372', trim: '#f4c95d', cloth: '#dbe9f7', skin: '#f2c79b' },
  foe: { main: '#9e2c2c', dark: '#5f1a1a', trim: '#2b2b2b', cloth: '#4a3a32', skin: '#9db36a' },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrainTile(ctx, battle, x, y, time) {
  const px = OX + x * TILE, py = OY + y * TILE;
  const kind = battle.chapter.map[y][x];
  const n = tileNoise(x, y);
  const grass = ['#6f9448', '#678c42', '#759a4e', '#5f843e'][Math.floor(n * 4)];
  ctx.fillStyle = grass;
  ctx.fillRect(px, py, TILE, TILE);
  // grass flecks
  ctx.strokeStyle = 'rgba(46,74,28,.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const gx = px + 6 + tileNoise(x, y, i + 1) * (TILE - 12);
    const gy = py + 8 + tileNoise(x, y, i + 9) * (TILE - 14);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 5); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 5); ctx.stroke();
  }
  if (kind === '=') {
    ctx.fillStyle = '#b39b6d'; ctx.fillRect(px, py + 10, TILE, TILE - 20);
    ctx.fillStyle = 'rgba(120,96,58,.55)';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + tileNoise(x, y, i + 20) * 44, py + 14 + tileNoise(x, y, i + 30) * 28, 5, 3);
  } else if (kind === '~' || kind === 'B') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#3d7ea6'); grad.addColorStop(1, '#2a5d84');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(210,240,255,.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 16 + Math.sin(time / 600 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 18, wy - 5, px + 30, wy);
      ctx.quadraticCurveTo(px + 42, wy + 5, px + 50, wy);
      ctx.stroke();
    }
    if (kind === 'B') {
      ctx.fillStyle = '#8a6b45'; ctx.fillRect(px, py + 9, TILE, TILE - 18);
      ctx.fillStyle = '#75582f';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 14, py + 9, 3, TILE - 18);
      ctx.fillStyle = '#5d4525'; ctx.fillRect(px, py + 7, TILE, 5); ctx.fillRect(px, py + TILE - 12, TILE, 5);
    }
  } else if (kind === 'F') {
    for (const [tx, ty, s] of [[16, 34, 1], [38, 28, 1.2], [27, 44, 0.85]]) {
      ctx.fillStyle = '#5d4525'; ctx.fillRect(px + tx - 2.5 * s, py + ty - 4 * s, 5 * s, 10 * s);
      ctx.fillStyle = '#2f5d2a';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 30 * s); ctx.lineTo(px + tx - 13 * s, py + ty - 2 * s); ctx.lineTo(px + tx + 13 * s, py + ty - 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c7434';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 34 * s); ctx.lineTo(px + tx - 9 * s, py + ty - 12 * s); ctx.lineTo(px + tx + 9 * s, py + ty - 12 * s); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'H') {
    ctx.fillStyle = '#8a9a58';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 46); ctx.quadraticCurveTo(px + 28, py + 2, px + 52, py + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8b878';
    ctx.beginPath(); ctx.moveTo(px + 16, py + 40); ctx.quadraticCurveTo(px + 28, py + 12, px + 40, py + 40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,110,60,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 10, py + 48); ctx.quadraticCurveTo(px + 28, py + 34, px + 46, py + 48); ctx.stroke();
  } else if (kind === 'V') {
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(px + 13, py + 26, 30, 22);
    ctx.fillStyle = '#a8522f';
    ctx.beginPath(); ctx.moveTo(px + 9, py + 27); ctx.lineTo(px + 28, py + 10); ctx.lineTo(px + 47, py + 27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4525'; ctx.fillRect(px + 24, py + 35, 8, 13);
    ctx.fillStyle = '#f4c95d'; ctx.fillRect(px + 16, py + 31, 6, 6); ctx.fillRect(px + 35, py + 31, 6, 6);
  } else if (kind === 'K') {
    ctx.fillStyle = '#9aa0a8'; ctx.fillRect(px + 12, py + 16, 32, 34);
    ctx.fillStyle = '#7e858e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 12 + i * 9, py + 9, 6, 9);
    ctx.fillStyle = '#5d646c'; ctx.fillRect(px + 23, py + 34, 10, 16);
    ctx.fillStyle = '#f4c95d'; ctx.fillRect(px + 25, py + 22, 6, 8);
    ctx.strokeStyle = '#3c4148'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 28, py + 9); ctx.lineTo(px + 28, py - 2); ctx.stroke();
    ctx.fillStyle = '#b03a2e';
    ctx.beginPath(); ctx.moveTo(px + 28, py - 2); ctx.lineTo(px + 40, py + 2); ctx.lineTo(px + 28, py + 6); ctx.closePath(); ctx.fill();
  } else if (kind === '^') {
    ctx.fillStyle = '#7e858e';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 50); ctx.lineTo(px + 24, py + 8); ctx.lineTo(px + 40, py + 34); ctx.lineTo(px + 48, py + 20); ctx.lineTo(px + 53, py + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 8); ctx.lineTo(px + 30, py + 20); ctx.lineTo(px + 19, py + 21); ctx.closePath(); ctx.fill();
  } else if (kind === '#') {
    ctx.fillStyle = '#8b9096'; ctx.fillRect(px, py + 12, TILE, 36);
    ctx.strokeStyle = 'rgba(60,65,72,.7)'; ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath(); ctx.moveTo(px, py + 24 + r * 12); ctx.lineTo(px + TILE, py + 24 + r * 12); ctx.stroke();
      for (let i = 0; i < 3; i++) { const bx = px + ((i + (r % 2) * 0.5) * 19); ctx.beginPath(); ctx.moveTo(bx, py + 12 + r * 12); ctx.lineTo(bx, py + 24 + r * 12); ctx.stroke(); }
    }
    ctx.fillStyle = '#6d7278';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 14, py + 5, 9, 9);
  } else if (kind === '*') {
    ctx.fillStyle = '#3a3230'; ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 6; i++) {
      const ex = px + 7 + tileNoise(x, y, i + 40) * 42;
      const ey = py + 7 + tileNoise(x, y, i + 50) * 42;
      const glow = 0.55 + 0.45 * Math.sin(time / 340 + i * 1.7 + x);
      ctx.fillStyle = `rgba(255,${Math.floor(110 + 70 * glow)},40,${0.75 * glow})`;
      ctx.beginPath(); ctx.arc(ex, ey, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(30,44,20,.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// One unit sprite. Distinct silhouette per class; side colours read at a glance.
function drawUnitSprite(ctx, unit, cx, cy, time) {
  const c = SIDE[unit.side];
  const bob = unit.alive ? Math.sin(time / 420 + unit.id * 1.3) * 1.4 : 0;
  const x = cx + unit.lungeX, y = cy + bob + unit.lungeY;
  const big = unit.cls === 'brute' || unit.cls === 'warlord';
  const s = big ? 1.22 : unit.cls === 'goblin' || unit.cls === 'slinger' ? 0.86 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (unit.done && unit.side === 'hero') ctx.globalAlpha = 0.62;

  // ground shadow + side ring
  ctx.fillStyle = 'rgba(20,30,14,.38)';
  ctx.beginPath(); ctx.ellipse(0, 21, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? 'rgba(110,175,255,.95)' : 'rgba(255,110,95,.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 20, 16, 5.6, 0, 0, Math.PI * 2); ctx.stroke();

  const body = (color, w = 13, top = -6, bottom = 19) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w, bottom); ctx.lineTo(-w + 3, top); ctx.quadraticCurveTo(0, top - 6, w - 3, top);
    ctx.lineTo(w, bottom); ctx.closePath(); ctx.fill();
  };
  const head = (skin = c.skin, r = 7.5, hy = -14) => {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, hy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26221c';
    ctx.beginPath(); ctx.arc(-2.6, hy - 0.5, 1.15, 0, Math.PI * 2); ctx.arc(2.6, hy - 0.5, 1.15, 0, Math.PI * 2); ctx.fill();
  };
  const blade = (x1, y1, x2, y2, w = 3) => {
    ctx.strokeStyle = '#d7dde3'; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = '#5d4525'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - (x2 - x1) * 0.22, y1 - (y2 - y1) * 0.22); ctx.stroke();
  };

  switch (unit.cls) {
    case 'knight':
      body('#aeb8c2', 14); head();
      ctx.fillStyle = '#8d99a6'; ctx.beginPath(); ctx.arc(0, -15, 8.6, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(0, -24); ctx.quadraticCurveTo(9, -20, 6, -12); ctx.lineTo(1, -14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.main;
      ctx.beginPath(); ctx.moveTo(-19, -8); ctx.lineTo(-7, -8); ctx.lineTo(-8, 8); ctx.quadraticCurveTo(-13, 15, -18, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
      blade(11, 2, 24, -16, 3.6);
      break;
    case 'cavalier': {
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.ellipse(-1, 12, 19, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(23, -4); ctx.lineTo(27, 1); ctx.lineTo(18, 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5d3d22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (const lx of [-13, -6, 8, 14]) { ctx.beginPath(); ctx.moveTo(lx, 17); ctx.lineTo(lx - 2, 25); ctx.stroke(); }
      ctx.fillStyle = '#3c2a18'; ctx.beginPath(); ctx.moveTo(14, -3); ctx.quadraticCurveTo(8, 4, 12, 10); ctx.lineTo(17, 6); ctx.closePath(); ctx.fill();
      body(c.main, 11, -16, 6); head(c.skin, 7, -23);
      ctx.fillStyle = c.trim; ctx.fillRect(-8, -29, 16, 4);
      blade(9, -8, 30, -20, 3);
      ctx.fillStyle = c.main;
      ctx.beginPath(); ctx.moveTo(22, -18); ctx.lineTo(31, -15); ctx.lineTo(22, -11); ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer':
      body('#3f6b35', 12); head();
      ctx.fillStyle = '#2f5227';
      ctx.beginPath(); ctx.moveTo(-9, -12); ctx.quadraticCurveTo(0, -26, 9, -12); ctx.quadraticCurveTo(0, -17, -9, -12); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(15, -2, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(15 + 15 * Math.cos(-1.25), -2 + 15 * Math.sin(-1.25));
      ctx.lineTo(15 + 15 * Math.cos(1.25), -2 + 15 * Math.sin(1.25)); ctx.stroke();
      blade(-4, 0, 18, -3, 1.8);
      break;
    case 'mage':
      body('#5b3a8c', 13, -4, 20); head();
      ctx.fillStyle = '#43296e';
      ctx.beginPath(); ctx.moveTo(-11, -17); ctx.lineTo(3, -34); ctx.lineTo(11, -17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4c95d'; ctx.beginPath(); ctx.arc(3, -33, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5d4525'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(17, -16); ctx.stroke();
      const glow = 0.7 + 0.3 * Math.sin(time / 240 + unit.id);
      ctx.fillStyle = `rgba(255,140,40,${glow})`;
      ctx.beginPath(); ctx.arc(17, -19, 5.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(17, -19, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'cleric':
      body('#e8e2d2', 13, -5, 20); head();
      ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, -25, 8, 3, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = c.main; ctx.fillRect(-2.4, -4, 4.8, 15); ctx.fillRect(-6.5, 0.5, 13, 4.4);
      ctx.strokeStyle = '#5d4525'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(18, -8); ctx.stroke();
      ctx.fillStyle = '#c9ced4'; ctx.beginPath(); ctx.arc(19, -11, 5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'pikeman':
      body('#6b7a52', 13); head();
      ctx.fillStyle = '#57663f'; ctx.beginPath(); ctx.arc(0, -15, 8.4, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, 18); ctx.lineTo(16, -26); ctx.stroke();
      blade(16, -26, 20, -33, 2.6);
      ctx.fillStyle = c.main; ctx.fillRect(-13, -2, 26, 5);
      break;
    case 'orc':
      body('#5a4632', 16, -8, 20); head('#9db36a', 8.6, -15);
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(-2.6, -13); ctx.lineTo(-1, -9); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(2.6, -13); ctx.lineTo(1, -9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5d4525'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(21, -12); ctx.stroke();
      ctx.fillStyle = '#aeb8c2';
      ctx.beginPath(); ctx.moveTo(21, -18); ctx.quadraticCurveTo(31, -12, 24, -2); ctx.lineTo(19, -8); ctx.closePath(); ctx.fill();
      break;
    case 'goblin':
    case 'slinger': {
      body('#6b5a35', 11); head('#a8c46a', 7.4);
      ctx.fillStyle = '#a8c46a';
      ctx.beginPath(); ctx.moveTo(-7, -16); ctx.lineTo(-16, -20); ctx.lineTo(-7, -11); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(7, -16); ctx.lineTo(16, -20); ctx.lineTo(7, -11); ctx.closePath(); ctx.fill();
      if (unit.cls === 'goblin') blade(10, 4, 20, -6, 2.4);
      else {
        ctx.strokeStyle = '#3c2a18'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(16, -10, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#8b9096'; ctx.beginPath(); ctx.arc(16, -17, 3, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'wolf': {
      ctx.fillStyle = '#5a5e66';
      ctx.beginPath(); ctx.ellipse(-2, 8, 18, 9.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(24, -3); ctx.lineTo(26, 3); ctx.lineTo(15, 10); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, -1); ctx.lineTo(15, -9); ctx.lineTo(19, -2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#454a52'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      for (const lx of [-14, -7, 7, 13]) { ctx.beginPath(); ctx.moveTo(lx, 14); ctx.lineTo(lx - 1, 24); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-19, 5); ctx.quadraticCurveTo(-27, -2, -24, -9); ctx.stroke();
      ctx.fillStyle = '#ffb03a'; ctx.beginPath(); ctx.arc(20, 0, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.moveTo(23, 4); ctx.lineTo(24.5, 8); ctx.lineTo(26, 4); ctx.closePath(); ctx.fill();
      break;
    }
    case 'hexer':
      body('#33244a', 13, -4, 20); head('#c9b8a8');
      ctx.fillStyle = '#241836';
      ctx.beginPath(); ctx.moveTo(-10, -11); ctx.quadraticCurveTo(0, -29, 10, -11); ctx.quadraticCurveTo(0, -17, -10, -11); ctx.fill();
      ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(16, -14); ctx.stroke();
      ctx.fillStyle = '#9b59d0'; ctx.beginPath(); ctx.arc(16, -17, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e3c8ff'; ctx.beginPath(); ctx.arc(16, -17, 2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'brute':
      body('#6b5138', 19, -10, 21); head('#a8b878', 9.4, -17);
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.moveTo(-5, -10); ctx.lineTo(-3.4, -15); ctx.lineTo(-1.4, -10); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5, -10); ctx.lineTo(3.4, -15); ctx.lineTo(1.4, -10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(15, 2); ctx.lineTo(26, -18); ctx.stroke();
      ctx.fillStyle = '#5d8a3c'; ctx.beginPath(); ctx.arc(27, -20, 6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'warlord': {
      ctx.fillStyle = '#3a2028';
      ctx.beginPath(); ctx.moveTo(-15, -12); ctx.lineTo(-21, 21); ctx.lineTo(15, 21); ctx.lineTo(12, -12); ctx.closePath(); ctx.fill();
      body('#4a2f35', 15, -8, 20); head('#c9a888', 8.4, -15);
      ctx.fillStyle = '#2b2b2b';
      ctx.beginPath(); ctx.moveTo(-9, -19); ctx.lineTo(-13, -29); ctx.lineTo(-4, -22); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9, -19); ctx.lineTo(13, -29); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(-16, -30); ctx.stroke();
      ctx.fillStyle = '#9e2c2c';
      ctx.beginPath(); ctx.moveTo(-16, -30); ctx.lineTo(2, -26); ctx.lineTo(-16, -19); ctx.closePath(); ctx.fill();
      blade(12, 4, 26, -14, 4);
      break;
    }
    default:
      body(c.main); head();
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -2, 21, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // HP bar + number + class glyph, always upright and readable.
  const bw = 40, bx = cx - bw / 2, by = cy + 24;
  ctx.fillStyle = 'rgba(16,20,12,.85)';
  roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58b368' : frac > 0.25 ? '#e8b13a' : '#d84a35';
  if (frac > 0) { roundRect(ctx, bx, by, bw * frac, 6, 3); ctx.fill(); }
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff8e6';
  ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3;
  const label = `${unit.hp}`;
  ctx.strokeText(label, cx, by + 17);
  ctx.fillText(label, cx, by + 17);
  ctx.fillStyle = unit.side === 'hero' ? '#2c5f9e' : '#9e2c2c';
  ctx.beginPath(); ctx.arc(cx - 21, cy - 21, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,230,.9)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#fff8e6'; ctx.font = 'bold 10px Georgia, serif';
  ctx.fillText(CLASSES[unit.cls].glyph, cx - 21, cy - 17.5);
}

// view: { moveTiles:Map, attackTiles:Map, blastTiles:[], path:[], cursor, selectedId,
//         targetId, floaters:[], banner:{text,sub,until}, dimBoard }
export function drawBoard(ctx, battle, view, time) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#2e3d22';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTerrainTile(ctx, battle, x, y, time);

  const paintTiles = (tiles, fill, stroke) => {
    if (!tiles) return;
    for (const t of tiles.values ? tiles.values() : tiles) {
      const px = OX + t.x * TILE, py = OY + t.y * TILE;
      ctx.fillStyle = fill; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  };
  paintTiles(view.moveTiles, 'rgba(70,150,255,.24)', 'rgba(170,215,255,.8)');
  // Weapon range is a red frame beyond the blue move area, so terrain stays readable under it.
  if (view.attackTiles) {
    for (const t of view.attackTiles.values ? view.attackTiles.values() : view.attackTiles) {
      if (view.moveTiles && view.moveTiles.has && view.moveTiles.has(key(t.x, t.y))) continue;
      const px = OX + t.x * TILE, py = OY + t.y * TILE;
      ctx.fillStyle = 'rgba(216,60,45,.13)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,105,85,.95)'; ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  paintTiles(view.blastTiles, 'rgba(255,140,40,.5)', 'rgba(255,200,110,.95)');

  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,248,220,.95)';
    ctx.lineWidth = 3.4; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
    ctx.beginPath();
    view.path.forEach(([x, y], i) => {
      const [cx, cy] = tileCenter(x, y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const [ex, ey] = tileCenter(...view.path[view.path.length - 1]);
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
  }

  const sorted = battle.units.filter(u => u.alive).sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) {
    const [cx, cy] = tileCenter(unit.drawX, unit.drawY);
    if (unit.id === view.selectedId) {
      const pulse = 3 + Math.sin(time / 220) * 2;
      ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 3.4;
      ctx.strokeRect(OX + unit.x * TILE + 3 - pulse / 2, OY + unit.y * TILE + 3 - pulse / 2,
                     TILE - 6 + pulse, TILE - 6 + pulse);
    }
    if (unit.id === view.targetId) {
      ctx.strokeStyle = '#ff5340'; ctx.lineWidth = 3;
      const px = OX + unit.x * TILE, py = OY + unit.y * TILE;
      for (const [cx2, cy2, dx, dy] of [[px + 4, py + 4, 1, 1], [px + TILE - 4, py + 4, -1, 1],
                                        [px + 4, py + TILE - 4, 1, -1], [px + TILE - 4, py + TILE - 4, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx2 + dx * 13, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + dy * 13); ctx.stroke();
      }
    }
    drawUnitSprite(ctx, unit, cx, cy - 4, time);
  }

  if (view.cursor) {
    const px = OX + view.cursor.x * TILE, py = OY + view.cursor.y * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.6;
    const L = 14;
    for (const [cx2, cy2, dx, dy] of [[px + 2, py + 2, 1, 1], [px + TILE - 2, py + 2, -1, 1],
                                      [px + 2, py + TILE - 2, 1, -1], [px + TILE - 2, py + TILE - 2, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx2 + dx * L, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + dy * L); ctx.stroke();
    }
  }

  for (const f of view.floaters || []) {
    const age = (time - f.born) / f.life;
    if (age < 0 || age > 1) continue;
    const [cx, cy] = tileCenter(f.x, f.y);
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    ctx.font = `bold ${f.big ? 27 : 20}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 4.5;
    const yy = cy - 34 - age * 30;
    ctx.strokeText(f.text, cx, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, yy);
    ctx.globalAlpha = 1;
  }

  for (const p of view.particles || []) {
    const age = (time - p.born) / p.life;
    if (age < 0 || age > 1) continue;
    const [cx, cy] = tileCenter(p.x, p.y);
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cx + p.vx * age * 46, cy - 8 + p.vy * age * 46 + age * age * 26, p.r * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (view.banner && time < view.banner.until) {
    const remain = view.banner.until - time;
    const alpha = Math.min(1, remain / 350, (view.banner.life - remain) / 250 + 0.2);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const bw = 460, bh = 86, bx = (ctx.canvas.width - bw) / 2, by = 104;
    ctx.fillStyle = view.banner.enemy ? 'rgba(94,26,26,.92)' : 'rgba(29,67,114,.92)';
    roundRect(ctx, bx, by, bw, bh, 14); ctx.fill();
    ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff8e6'; ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(view.banner.text, ctx.canvas.width / 2, by + 40);
    ctx.fillStyle = '#e8dcbb'; ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText(view.banner.sub || '', ctx.canvas.width / 2, by + 66);
    ctx.globalAlpha = 1;
  }

  // soft vignette to seat the board in the page
  const vg = ctx.createRadialGradient(408, 292, 320, 408, 292, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(10,14,6,.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export { key as tileKey, terrainAt };
