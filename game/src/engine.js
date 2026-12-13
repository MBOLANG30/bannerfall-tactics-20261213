// Bannerfall Tactics — battle engine: movement, combat maths, abilities and foe AI.
// Pure logic over plain state objects; render.js and ui.js only read what this produces.
import { BOARD_W, BOARD_H, TERRAIN, CLASSES, HEROES, CHAPTERS } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// Small seeded RNG so a battle is reproducible from its seed.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let nextId = 1;
function makeUnit(name, cls, side, x, y, hpOverride) {
  const c = CLASSES[cls];
  return {
    id: nextId++, name, cls, side, x, y,
    hp: hpOverride ?? c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, mov: c.mov, spd: c.spd,
    rngMin: c.rng[0], rngMax: c.rng[1],
    done: false, movedTiles: 0, guardBonus: 0, braceBonus: 0, burnTurns: 0, stunned: false,
    alive: true, drawX: x, drawY: y, flash: 0, lungeX: 0, lungeY: 0,
  };
}

// Builds a fresh battle for a chapter. carryHp maps hero name -> hp from the last chapter.
export function createBattle(chapterIndex, carryHp = {}, seed = 20261213) {
  const chapter = CHAPTERS[chapterIndex];
  const units = [];
  HEROES.forEach((hero, i) => {
    const [x, y] = chapter.heroes[i];
    const carried = carryHp[hero.name];
    const hp = carried === undefined ? undefined : Math.max(Math.ceil(CLASSES[hero.cls].hp / 2), carried);
    units.push(makeUnit(hero.name, hero.cls, 'hero', x, y, hp));
  });
  for (const foe of chapter.foes) units.push(makeUnit(foe.name, foe.cls, 'foe', foe.x, foe.y));
  return {
    chapterIndex, chapter, units, turn: 1, phase: 'hero',
    rng: makeRng(seed + chapterIndex * 7919),
    log: [], over: null, kills: 0, losses: 0,
  };
}

export const terrainAt = (battle, x, y) => TERRAIN[battle.chapter.map[y][x]];
export const unitAt = (battle, x, y) => battle.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const living = (battle, side) => battle.units.filter(u => u.alive && u.side === side);

// Dijkstra over movement costs. Allies can be passed through, foes block, nobody ends on a unit.
export function reachableTiles(battle, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(battle, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const old = best.get(key(nx, ny));
      if (old && old.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  for (const [k, node] of best) {
    const occupant = unitAt(battle, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given tile (its weapon range ring).
export function attackTilesFrom(unit, x, y) {
  const tiles = [];
  for (let ty = 0; ty < BOARD_H; ty++) for (let tx = 0; tx < BOARD_W; tx++) {
    const d = dist(x, y, tx, ty);
    if (d >= unit.rngMin && d <= unit.rngMax) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Every tile the unit threatens this turn: weapon ring from every reachable tile.
export function threatTiles(battle, unit) {
  const seen = new Map();
  for (const node of reachableTiles(battle, unit).values()) {
    for (const t of attackTilesFrom(unit, node.x, node.y)) seen.set(key(t.x, t.y), t);
  }
  return seen;
}

export function effectiveDef(battle, unit) {
  return unit.def + terrainAt(battle, unit.x, unit.y).def + unit.guardBonus;
}

// The numbers the forecast panel shows — and exactly the numbers resolveStrike rolls against.
export function forecastStrike(battle, attacker, defender, opts = {}) {
  const cover = opts.ignoreCover ? 0 : terrainAt(battle, defender.x, defender.y).def;
  const avoid = opts.ignoreCover ? 0 : terrainAt(battle, defender.x, defender.y).avoid;
  const bonus = (opts.bonusDamage || 0) + (opts.isCounter ? attacker.braceBonus : 0);
  const burnPenalty = defender.burnTurns > 0 ? 2 : 0; // scorched armour protects less
  const damage = Math.max(0, attacker.atk + bonus - defender.def + burnPenalty - cover - defender.guardBonus);
  const hit = Math.max(35, Math.min(100, 92 - avoid - Math.max(0, defender.spd - attacker.spd) * 2));
  const crit = Math.max(0, Math.min(30, 6 + (attacker.spd - defender.spd) * 2));
  return { damage, hit, crit, kills: damage >= defender.hp };
}

export function canCounter(battle, defender, attacker) {
  if (!defender.alive || defender.hp <= 0) return false;
  const d = dist(defender.x, defender.y, attacker.x, attacker.y);
  return d >= defender.rngMin && d <= defender.rngMax;
}

// Rolls one strike, mutates hp, and returns an event the controller animates and logs.
export function resolveStrike(battle, attacker, defender, opts = {}) {
  const f = forecastStrike(battle, attacker, defender, opts);
  const roll = battle.rng() * 100;
  if (roll > f.hit) {
    return { type: 'miss', attacker, defender, amount: 0, forecast: f,
             text: `${attacker.name} swings at ${defender.name} — miss! (${f.hit}% to hit)` };
  }
  const crit = battle.rng() * 100 <= f.crit;
  const amount = crit ? Math.ceil(f.damage * 1.6) : f.damage;
  defender.hp = Math.max(0, defender.hp - amount);
  defender.flash = 1;
  const died = defender.hp === 0;
  if (died) {
    defender.alive = false;
    if (defender.side === 'foe') battle.kills++; else battle.losses++;
  }
  return { type: died ? 'kill' : 'hit', attacker, defender, amount, crit, forecast: f,
           text: `${attacker.name} hits ${defender.name} for ${amount}${crit ? ' — CRITICAL!' : ''}` +
                 (died ? `. ${defender.name} falls!` : ` (${defender.hp}/${defender.maxHp} HP left)`) };
}

// A full exchange: attacker strikes, defender counters if able and still standing.
export function resolveExchange(battle, attacker, defender, opts = {}) {
  const events = [resolveStrike(battle, attacker, defender, opts)];
  if (defender.alive && canCounter(battle, defender, attacker)) {
    events.push(resolveStrike(battle, defender, attacker, { isCounter: true }));
  }
  return events;
}

// Fireball: every unit on the target tile and its four neighbours takes blast damage,
// friend or foe. Returns one event per unit caught.
export function resolveFireball(battle, mage, tx, ty) {
  const events = [];
  for (const [x, y] of [[tx, ty], [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
    if (!inBoard(x, y)) continue;
    const victim = unitAt(battle, x, y);
    if (!victim) continue;
    const amount = Math.max(1, mage.atk + 2 - victim.def);
    victim.hp = Math.max(0, victim.hp - amount);
    victim.flash = 1;
    const died = victim.hp === 0;
    if (died) {
      victim.alive = false;
      if (victim.side === 'foe') battle.kills++; else battle.losses++;
    } else victim.burnTurns = 2;
    events.push({ type: died ? 'kill' : 'hit', attacker: mage, defender: victim, amount, blast: true,
                  text: `Fireball scorches ${victim.name} for ${amount}${died ? `. ${victim.name} falls!` : ' and sets them burning (−2 DEF, 3 HP/phase)'}` });
  }
  if (!events.length) events.push({ type: 'miss', attacker: mage, defender: null, amount: 0, blast: true,
                                     text: `${mage.name}'s fireball bursts on empty ground.` });
  return events;
}

export function resolveHeal(battle, cleric, ally) {
  const amount = Math.min(13, ally.maxHp - ally.hp);
  ally.hp += amount;
  return { type: 'heal', attacker: cleric, defender: ally, amount,
           text: `${cleric.name} mends ${ally.name} for ${amount} HP (${ally.hp}/${ally.maxHp}).` };
}

// Phase-start upkeep: village/keep healing, guard stances expire for the side about to act.
export function beginPhase(battle, side) {
  const notes = [];
  for (const unit of living(battle, side)) {
    unit.done = false;
    unit.movedTiles = 0;
    unit.guardBonus = 0;
    unit.braceBonus = 0;
    if (unit.burnTurns > 0) {
      unit.burnTurns--;
      unit.hp = Math.max(0, unit.hp - 3);
      notes.push(`${unit.name} burns for 3 HP (${unit.hp}/${unit.maxHp} left).`);
      if (unit.hp === 0) {
        unit.alive = false;
        if (unit.side === 'foe') battle.kills++; else battle.losses++;
        notes.push(`${unit.name} succumbs to the flames!`);
        continue;
      }
    }
    const heal = terrainAt(battle, unit.x, unit.y).heal;
    if (heal > 0 && unit.hp < unit.maxHp) {
      const amount = Math.min(heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      notes.push(`${unit.name} rests and recovers ${amount} HP.`);
    }
  }
  battle.phase = side;
  return notes;
}

export function checkBattleEnd(battle) {
  if (battle.over) return battle.over;
  if (living(battle, 'foe').length === 0) battle.over = 'victory';
  else if (living(battle, 'hero').length === 0) battle.over = 'defeat';
  return battle.over;
}

// Foe AI: score every reachable tile × every hero in weapon range from it.
// Prefers kills, then expected damage, then cover; avoids standing in many heroes' reach.
// With nobody in range it advances toward the nearest hero, keeping to cover when it can.
export function planFoeTurn(battle, foe) {
  const reach = reachableTiles(battle, foe);
  const heroes = living(battle, 'hero');
  let best = null;
  for (const node of reach.values()) {
    const cover = terrainAt(battle, node.x, node.y);
    for (const hero of heroes) {
      const d = dist(node.x, node.y, hero.x, hero.y);
      if (d < foe.rngMin || d > foe.rngMax) continue;
      const ghost = { ...foe, x: node.x, y: node.y };
      const f = forecastStrike(battle, ghost, hero);
      const counterRisk = canCounter(battle, hero, ghost)
        ? forecastStrike(battle, hero, ghost).damage * 0.55 : 0;
      let score = f.damage * (f.hit / 100) * 3 - counterRisk + cover.def * 1.6 + cover.avoid / 12;
      if (f.kills && f.hit >= 60) score += 40;
      if (hero.hp <= f.damage + 4) score += 8;            // finish the wounded
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 3; // hunt the fragile
      if (!best || score > best.score) best = { score, node, target: hero };
    }
  }
  if (best) return { path: best.node.path, target: best.target };
  // Nobody reachable: close the distance to the nearest hero.
  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...heroes.map(h => dist(node.x, node.y, h.x, h.y)));
    const cover = terrainAt(battle, node.x, node.y);
    const score = -nearest * 4 + cover.def * 1.4 + cover.avoid / 15 - node.cost * 0.05;
    if (!advance || score > advance.score) advance = { score, node };
  }
  return { path: advance ? advance.node.path : [[foe.x, foe.y]], target: null };
}

// Turn-order strip: living units by speed, heroes first on ties.
export function turnOrder(battle) {
  return battle.units.filter(u => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}
