// Bannerfall Tactics — game controller: input, turn flow, animation and chapter progression.
// Engine maths lives in engine.js, drawing in render.js, panels in ui.js.
import { CLASSES, CHAPTERS } from './data.js';
import {
  createBattle, reachableTiles, attackTilesFrom, threatTiles, forecastStrike, canCounter,
  resolveExchange, resolveFireball, resolveHeal, beginPhase, checkBattleEnd, planFoeTurn,
  unitAt, living, dist, key,
} from './engine.js';
import { drawBoard, pixelToTile, TILE, OX, OY } from './render.js';
import * as ui from './ui.js';
import { sfx, setSoundEnabled, soundEnabled } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const wait = ms => new Promise(r => setTimeout(r, ms));

let battle = createBattle(0);
let carryHp = {};
let chapterStartCarry = {};
let mode = 'menu'; // menu | idle | selected | action | target | ability | busy | over
let selected = null;
let moveTiles = null;
let attackTiles = null;
let blastTiles = null;
let pathPreview = null;
let cursor = { x: 1, y: 4 };
let hoverTarget = null;
let floaters = [];
let particles = [];
let banner = null;
let sceneMode = false;

const view = () => ({
  moveTiles: mode === 'selected' ? moveTiles : null,
  attackTiles: mode === 'selected' || mode === 'target' ? attackTiles : null,
  blastTiles, path: pathPreview, cursor,
  selectedId: selected ? selected.id : null,
  targetId: hoverTarget ? hoverTarget.id : null,
  floaters, particles, banner,
});

function refresh(activeId = selected ? selected.id : null) {
  ui.refreshHeader(battle);
  ui.refreshTurnOrder(battle, activeId);
}

function addFloater(x, y, text, color, big = false, life = 1500) {
  floaters.push({ x, y, text, color, big, life, born: performance.now() });
}

// Particle burst so every hit, crit, heal and blast reads at a glance.
function burst(x, y, color, count = 14, life = 650) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 0.35 + Math.random() * 0.75;
    particles.push({ x, y, color, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.35,
                     r: 2 + Math.random() * 3, life, born: performance.now() });
  }
}

function showBanner(text, sub, enemy = false, life = 1700) {
  banner = { text, sub, enemy, life, until: performance.now() + life };
}

function logEvent(ev) {
  const kind = ev.type === 'kill' ? (ev.defender.side === 'foe' ? 'good' : 'bad')
    : ev.type === 'heal' ? 'good'
    : ev.defender && ev.defender.side === 'hero' ? 'bad' : '';
  ui.pushLog(ev.text, kind);
  if (ev.defender) {
    if (ev.type === 'miss') addFloater(ev.defender.x, ev.defender.y, 'MISS', '#e8e2d2');
    else if (ev.type === 'heal') {
      addFloater(ev.defender.x, ev.defender.y, `+${ev.amount}`, '#8fd07a', true);
      burst(ev.defender.x, ev.defender.y, '#8fd07a', 12);
    } else {
      addFloater(ev.defender.x, ev.defender.y, `-${ev.amount}`, ev.crit ? '#ffb03a' : '#ff7a5c', ev.crit);
      burst(ev.defender.x, ev.defender.y, ev.crit ? '#ffb03a' : '#ff7a5c', ev.crit ? 22 : 13);
    }
  }
  if (ev.type === 'crit' || ev.crit) sfx.crit();
  else if (ev.type === 'hit' || ev.type === 'kill') sfx.hit();
  else if (ev.type === 'miss') sfx.miss();
  else if (ev.type === 'heal') sfx.heal();
  if (ev.type === 'kill') sfx.death();
}

// Slides a unit along a path, tile by tile.
async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const [sx, sy] = [unit.drawX, unit.drawY];
    const [tx, ty] = path[i];
    const t0 = performance.now(), dur = 130;
    await new Promise(resolve => {
      const step = now => {
        const t = Math.min(1, (now - t0) / dur);
        unit.drawX = sx + (tx - sx) * t;
        unit.drawY = sy + (ty - sy) * t;
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  unit.drawX = unit.x; unit.drawY = unit.y;
}

// A quick lunge toward the victim and back.
async function animateLunge(attacker, defender) {
  if (!defender) return;
  const dx = Math.sign(defender.x - attacker.x) * 13;
  const dy = Math.sign(defender.y - attacker.y) * 13;
  for (const [lx, ly, ms] of [[dx, dy, 110], [0, 0, 140]]) {
    const [sx, sy] = [attacker.lungeX, attacker.lungeY];
    const t0 = performance.now();
    await new Promise(resolve => {
      const step = now => {
        const t = Math.min(1, (now - t0) / ms);
        attacker.lungeX = sx + (lx - sx) * t;
        attacker.lungeY = sy + (ly - sy) * t;
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
}

function foesInRange(unit) {
  return living(battle, 'foe').filter(f => {
    const d = dist(unit.x, unit.y, f.x, f.y);
    return d >= unit.rngMin && d <= unit.rngMax;
  });
}
function abilityTargets(unit) {
  const ability = CLASSES[unit.cls].ability;
  if (ability === 'heal') return living(battle, 'hero').filter(a => a !== unit && dist(unit.x, unit.y, a.x, a.y) <= 2);
  if (ability === 'pierce') return living(battle, 'foe').filter(f => { const d = dist(unit.x, unit.y, f.x, f.y); return d >= 2 && d <= 3; });
  if (ability === 'charge') return living(battle, 'foe').filter(f => dist(unit.x, unit.y, f.x, f.y) === 1);
  return [];
}

function updateActionButtons() {
  if (!selected || selected.side !== 'hero' || selected.done || battle.phase !== 'hero' ||
      mode === 'busy' || mode === 'over' || mode === 'menu') {
    ui.setActionButtons({});
    return;
  }
  const c = CLASSES[selected.cls];
  const abilityReady = c.ability === 'shieldwall' || c.ability === 'brace' || c.ability === 'fireball' ||
    abilityTargets(selected).length > 0;
  ui.setActionButtons({
    attack: foesInRange(selected).length > 0,
    ability: abilityReady ? c.abilityName : false,
    wait: true,
  });
}

function selectUnit(unit, prompt) {
  selected = unit;
  hoverTarget = null;
  blastTiles = null;
  if (unit && unit.side === 'hero' && !unit.done && battle.phase === 'hero') {
    mode = 'selected';
    moveTiles = reachableTiles(battle, unit);
    attackTiles = threatTiles(battle, unit);
    // The hero's own tile is not a move destination worth painting.
    moveTiles.delete(key(unit.x, unit.y));
    ui.showUnitCard(battle, unit, prompt || 'Choose a blue tile to move, a red foe to strike, or an action below.');
  } else {
    mode = 'idle';
    moveTiles = null;
    attackTiles = unit ? threatTiles(battle, unit) : null;
    if (unit && unit.side === 'foe') {
      mode = 'target';
      ui.showUnitCard(battle, unit, 'Red tiles: every tile this foe can reach and strike next phase. Stay out, or strike first.');
    } else {
      ui.showUnitCard(battle, unit, prompt);
    }
  }
  ui.showForecast(null);
  updateActionButtons();
  refresh();
}

function deselect() {
  selected = null; moveTiles = null; attackTiles = null; blastTiles = null;
  pathPreview = null; hoverTarget = null;
  if (mode !== 'busy' && mode !== 'over') mode = 'idle';
  ui.showUnitCard(battle, null);
  ui.showForecast(null);
  updateActionButtons();
  refresh();
}

function forecastFor(attacker, defender, opts = {}) {
  const strike = forecastStrike(battle, attacker, defender, opts);
  const counter = defender.alive && canCounter(battle, defender, attacker) && !strike.kills
    ? forecastStrike(battle, defender, attacker, { isCounter: true }) : null;
  const terrainNote = opts.note || '';
  return { attacker, defender, strike, counter, note: terrainNote };
}

async function finishUnit(unit) {
  unit.done = true;
  deselect();
  refresh();
  if (checkBattleEnd(battle)) return endBattle();
  if (battle.phase === 'hero' && living(battle, 'hero').every(h => h.done)) {
    ui.pushLog('Every hero has acted. The foe stirs…', 'turn');
    await wait(650);
    await enemyPhase();
  }
}

async function heroAttack(defender, opts = {}) {
  const attacker = selected;
  mode = 'busy'; updateActionButtons();
  await animateLunge(attacker, defender);
  const events = resolveExchange(battle, attacker, defender, opts);
  for (const ev of events) { logEvent(ev); await wait(420); }
  refresh();
  await finishUnit(attacker);
}

async function heroAbility(target, tile) {
  const unit = selected;
  const ability = CLASSES[unit.cls].ability;
  mode = 'busy'; blastTiles = null; updateActionButtons();
  if (ability === 'shieldwall') {
    unit.guardBonus = 4; sfx.guard();
    addFloater(unit.x, unit.y, '🛡 +4 DEF', '#a8c8f0', true);
    ui.pushLog(`${unit.name} raises the shieldwall (+4 DEF until next turn).`, 'good');
    await wait(450);
  } else if (ability === 'brace') {
    unit.braceBonus = 6; sfx.guard();
    addFloater(unit.x, unit.y, 'PIKE SET', '#a8c8f0', true);
    ui.pushLog(`${unit.name} braces the ash pike — counters will bite.`, 'good');
    await wait(450);
  } else if (ability === 'heal') {
    logEvent(resolveHeal(battle, unit, target));
    await wait(500);
  } else if (ability === 'fireball') {
    sfx.fireball();
    addFloater(tile.x, tile.y, '🔥', '#ffb03a', true, 900);
    await wait(260);
    for (const ev of resolveFireball(battle, unit, tile.x, tile.y)) { logEvent(ev); await wait(360); }
  } else if (ability === 'pierce') {
    await animateLunge(unit, target);
    const events = resolveExchange(battle, unit, target, { ignoreCover: true, bonusDamage: 3 });
    for (const ev of events) { logEvent(ev); await wait(420); }
  } else if (ability === 'charge') {
    const bonus = unit.movedTiles >= 3 ? 5 : 2;
    ui.pushLog(`${unit.name} charges with the banner lance (+${bonus} damage)!`, 'good');
    await animateLunge(unit, target);
    const events = resolveExchange(battle, unit, target, { bonusDamage: bonus });
    if (target.alive && unit.movedTiles >= 3) {
      target.stunned = true;
      addFloater(target.x, target.y, '💫 STUNNED', '#ffe28a', true);
      ui.pushLog(`${target.name} is stunned and will lose its next phase!`, 'good');
    }
    for (const ev of events) { logEvent(ev); await wait(420); }
  }
  refresh();
  await finishUnit(unit);
}

async function enemyPhase() {
  if (battle.over) return;
  deselect();
  mode = 'busy';
  for (const note of beginPhase(battle, 'foe')) ui.pushLog(note, 'bad');
  showBanner('Enemy Phase', 'The raiders answer…', true);
  sfx.phase(false);
  ui.pushLog(`— Turn ${battle.turn}: enemy phase —`, 'turn');
  refresh();
  await wait(sceneMode ? 10 : 1150);
  for (const foe of living(battle, 'foe')) {
    if (battle.over) break;
    refresh(foe.id);
    if (foe.stunned) {
      foe.stunned = false;
      foe.done = true;
      addFloater(foe.x, foe.y, '💫', '#ffe28a', true);
      ui.pushLog(`${foe.name} reels from the charge and loses its phase.`, 'good');
      await wait(520);
      continue;
    }
    const plan = planFoeTurn(battle, foe);
    const dest = plan.path[plan.path.length - 1];
    foe.x = dest[0]; foe.y = dest[1];
    foe.movedTiles = plan.path.length - 1;
    await animateMove(foe, plan.path);
    if (plan.target && plan.target.alive) {
      await animateLunge(foe, plan.target);
      const events = resolveExchange(battle, foe, plan.target);
      for (const ev of events) { logEvent(ev); await wait(430); }
    } else {
      await wait(180);
    }
    foe.done = true;
    refresh(foe.id);
    if (checkBattleEnd(battle)) break;
  }
  if (checkBattleEnd(battle)) return endBattle();
  battle.turn++;
  for (const note of beginPhase(battle, 'hero')) ui.pushLog(note, 'good');
  mode = 'idle';
  showBanner('Player Phase', `Turn ${battle.turn} — raise the banner!`);
  sfx.phase(true);
  ui.pushLog(`— Turn ${battle.turn}: player phase —`, 'turn');
  refresh();
  const first = living(battle, 'hero').find(h => !h.done);
  if (first) selectUnit(first);
}

function endBattle() {
  mode = 'over';
  deselect();
  mode = 'over';
  refresh();
  const victory = battle.over === 'victory';
  if (victory) sfx.victory(); else sfx.defeat();
  showBanner(victory ? 'Victory!' : 'Defeat', victory ? 'The banner still flies.' : 'The banner has fallen…', !victory, 2400);
  ui.pushLog(victory ? 'Victory! Every foe is routed.' : 'Defeat. No hero remains standing.', 'turn');
  const lastChapter = battle.chapterIndex >= CHAPTERS.length - 1;
  const stats = `<table>
    <tr><th>Chapter</th><td>${battle.chapterIndex + 1} · ${battle.chapter.title}</td></tr>
    <tr><th>Turns taken</th><td>${battle.turn}</td></tr>
    <tr><th>Foes routed</th><td>${battle.kills}</td></tr>
    <tr><th>Heroes fallen</th><td>${battle.losses}</td></tr>
    <tr><th>Heroes standing</th><td>${living(battle, 'hero').map(h => `${h.name} (${h.hp} HP)`).join(', ') || 'none'}</td></tr>
  </table>`;
  if (victory && lastChapter) {
    ui.showOverlay({
      kicker: 'Campaign complete', title: '🏆 Bannerfall!',
      bodyHtml: `<p class="center">Kharvash's stolen banner comes down from the keep steps. ` +
        `The villages light their lamps again, and the Thorn Ford is quiet.</p>${stats}`,
      buttons: [{ label: 'Play the campaign again', primary: true, onClick: () => startCampaign() }],
    });
  } else if (victory) {
    ui.showOverlay({
      kicker: `Chapter ${battle.chapterIndex + 1} complete`, title: '⚑ Victory!',
      bodyHtml: `<p class="center">The field is yours. Wounds carry into the next chapter — ` +
        `the fallen return at half strength.</p>${stats}`,
      buttons: [{ label: `March to Chapter ${battle.chapterIndex + 2}`, primary: true, onClick: () => nextChapter() }],
    });
  } else {
    ui.showOverlay({
      kicker: `Chapter ${battle.chapterIndex + 1}`, title: 'Defeat',
      bodyHtml: `<p class="center">The raiders hold the field this time. Regroup, use the forest and hills, ` +
        `and keep Tomas behind the line.</p>${stats}`,
      buttons: [{ label: 'Retry this chapter', primary: true, onClick: () => startChapter(battle.chapterIndex, chapterStartCarry) }],
    });
  }
}

function nextChapter() {
  carryHp = {};
  for (const hero of battle.units.filter(u => u.side === 'hero')) carryHp[hero.name] = hero.hp;
  startChapter(battle.chapterIndex + 1, carryHp);
}

function startChapter(index, carry) {
  chapterStartCarry = { ...carry };
  battle = createBattle(index, carry);
  floaters = []; banner = null;
  ui.clearLog();
  ui.pushLog(`Chapter ${index + 1}: ${battle.chapter.title}. ${battle.chapter.intro}`, 'turn');
  mode = 'idle';
  refresh();
  const first = living(battle, 'hero')[0];
  cursor = { x: first.x, y: first.y };
  selectUnit(first);
  showBanner(`Chapter ${index + 1}`, battle.chapter.title, false, 1900);
}

function startCampaign() {
  carryHp = {};
  startChapter(0, {});
}

function showMenu() {
  mode = 'menu';
  refresh();
  ui.showOverlay({
    kicker: 'A turn-based tactics game', title: '⚑ Bannerfall Tactics',
    bodyHtml: `
      <p>Raiders have stolen the banner of Thornkeep. Lead six heroes — knight, cavalier, archer,
      pyromancer, cleric and pikeman — across <b>three chapters</b> of river, ash and keep wall.</p>
      <p><b>How to play:</b> click a hero, move on the <span style="color:#8fc3ff">blue tiles</span>,
      strike foes on the <span style="color:#ff9a8a">red tiles</span>. The forecast shows damage, hit
      chance and the counterattack before you commit. Forest, hills, villages and the keep protect
      whoever stands on them — and heal them.</p>
      <p>Every hero has an ability: shieldwall, thunder charge, piercing shot, fireball, heal, braced pike.
      Rout every foe on each map. If all six heroes fall, the banner falls with them.</p>`,
    buttons: [
      { label: '⚔ Begin Chapter 1', primary: true, onClick: () => startCampaign() },
      { label: 'How to play', onClick: () => showHelp(true) },
    ],
  });
}

function showHelp(fromMenu = false) {
  ui.showOverlay({
    kicker: 'Field manual', title: 'How to play',
    bodyHtml: `
      <table>
        <tr><th>Select / move / attack</th><td>Mouse click, or WASD/arrows + Enter</td></tr>
        <tr><th>Next hero</th><td>Tab</td></tr>
        <tr><th>Cancel</th><td>Esc or right-click</td></tr>
        <tr><th>End turn</th><td>E or the End Turn button</td></tr>
      </table>
      <p><b>Terrain:</b> forest +2 DEF and −20% enemy hit; hill +1 DEF, −15%; village and keep heal
      each phase; rivers, crags, walls and ember pits cannot be crossed — bridges and gates are choke points.</p>
      <p><b>Combat:</b> damage is ATK minus DEF and terrain cover. Faster units hit and crit more.
      A defender in weapon range counterattacks — archers and slingers cannot counter up close,
      so step inside their minimum range.</p>
      <p><b>Abilities</b> end a hero's turn: Mira's charge hits harder after a long ride, Pyra's fireball
      scorches a cross of tiles (friends too!), Tomas mends 13 HP, Aldric and Bram brace for the counter.</p>`,
    buttons: [{ label: fromMenu ? 'Back' : 'Back to battle', primary: true, onClick: () => { if (fromMenu) showMenu(); } }],
  });
}

// ---------- input ----------
async function clickTile(x, y) {
  if (mode === 'busy' || mode === 'menu' || mode === 'over' || ui.overlayVisible()) return;
  if (battle.phase !== 'hero' || battle.over) return;
  cursor = { x, y };
  const unit = unitAt(battle, x, y);

  if (mode === 'ability' && selected) {
    const ability = CLASSES[selected.cls].ability;
    if (ability === 'fireball' && dist(selected.x, selected.y, x, y) >= 1 && dist(selected.x, selected.y, x, y) <= 2) {
      return heroAbility(null, { x, y });
    }
    if (unit && abilityTargets(selected).includes(unit)) return heroAbility(unit, { x, y });
    ui.pushLog('That is not a valid ability target. Esc to cancel.');
    return;
  }
  if (mode === 'target' && selected && selected.side === 'hero' && unit && unit.side === 'foe' &&
      foesInRange(selected).includes(unit)) {
    return heroAttack(unit);
  }
  if (selected && selected.side === 'hero' && !selected.done && unit && unit.side === 'foe' &&
      foesInRange(selected).includes(unit)) {
    return heroAttack(unit);
  }
  if (mode === 'selected' && selected && moveTiles && moveTiles.has(key(x, y)) && !unit) {
    const node = moveTiles.get(key(x, y));
    const hero = selected;
    mode = 'busy'; pathPreview = null; updateActionButtons();
    hero.x = x; hero.y = y; hero.movedTiles = node.path.length - 1;
    await animateMove(hero, node.path);
    mode = 'action';
    moveTiles = null; attackTiles = null;
    ui.showUnitCard(battle, hero, foesInRange(hero).length
      ? 'In striking distance. Attack, use an ability, or wait.'
      : 'Moved. Use an ability, or wait here.');
    updateActionButtons();
    refresh();
    return;
  }
  if (unit) {
    sfx.select();
    if (unit.side === 'hero' && unit.done) {
      selectUnit(unit, `${unit.name} has already acted this turn.`);
      mode = 'idle'; moveTiles = null; attackTiles = null;
      updateActionButtons();
    } else selectUnit(unit);
    return;
  }
  deselect();
}

function hoverTile(x, y) {
  cursor = { x, y };
  ui.showTerrainInfo(battle, x, y);
  const unit = unitAt(battle, x, y);
  hoverTarget = null;
  pathPreview = null;
  blastTiles = null;
  if (!selected || battle.phase !== 'hero') { if (unit) ui.showUnitCard(battle, unit); return; }

  if (mode === 'selected' && moveTiles && moveTiles.has(key(x, y)) && !unit) {
    pathPreview = moveTiles.get(key(x, y)).path;
  }
  if (mode === 'ability' && CLASSES[selected.cls].ability === 'fireball' &&
      dist(selected.x, selected.y, x, y) >= 1 && dist(selected.x, selected.y, x, y) <= 2) {
    blastTiles = [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
      .filter(([bx, by]) => bx >= 0 && by >= 0 && bx < 14 && by < 10)
      .map(([bx, by]) => ({ x: bx, y: by }));
    const caught = blastTiles.map(t => unitAt(battle, t.x, t.y)).filter(Boolean);
    ui.showForecast({
      attacker: selected,
      defender: caught.find(u => u.side === 'foe') || caught[0] || selected,
      strike: { damage: Math.max(1, selected.atk + 2 - (caught[0] ? caught[0].def : 0)), hit: 100, crit: 0, kills: false },
      counter: null,
      note: caught.length
        ? `Fireball catches ${caught.map(u => u.name).join(', ')} — friends burn too. Click to cast.`
        : 'Fireball would burst on empty ground. Click to cast anyway.',
    });
    return;
  }
  if (unit && unit.side === 'foe' && selected.side === 'hero' && foesInRange(selected).includes(unit)) {
    hoverTarget = unit;
    const ability = mode === 'ability' ? CLASSES[selected.cls].ability : null;
    const opts = ability === 'pierce' ? { ignoreCover: true, bonusDamage: 3, note: 'Piercing shot: terrain cover ignored. Click to loose.' }
      : ability === 'charge' ? { bonusDamage: selected.movedTiles >= 3 ? 5 : 2, note: 'Thunder charge. Click to strike.' }
      : { note: 'Click to attack. Esc to step back.' };
    ui.showForecast(forecastFor(selected, unit, opts));
    return;
  }
  if (unit && unit !== selected) ui.showUnitCard(battle, unit);
  else if (selected) ui.showUnitCard(battle, selected);
  if (!hoverTarget) ui.showForecast(null);
}

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  const tile = pixelToTile((e.clientX - rect.left) * (canvas.width / rect.width),
                           (e.clientY - rect.top) * (canvas.height / rect.height));
  if (tile) hoverTile(tile.x, tile.y);
});
canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const tile = pixelToTile((e.clientX - rect.left) * (canvas.width / rect.width),
                           (e.clientY - rect.top) * (canvas.height / rect.height));
  if (tile) clickTile(tile.x, tile.y);
});
canvas.addEventListener('contextmenu', e => { e.preventDefault(); if (mode !== 'busy') deselect(); });

document.getElementById('attackBtn').addEventListener('click', () => {
  if (!selected) return;
  const foes = foesInRange(selected);
  if (foes.length === 1) heroAttack(foes[0]);
  else {
    mode = 'target';
    attackTiles = new Map(attackTilesFrom(selected, selected.x, selected.y).map(t => [key(t.x, t.y), t]));
    ui.showUnitCard(battle, selected, 'Choose a foe in range — hover to preview the forecast.');
    sfx.select();
  }
});
document.getElementById('abilityBtn').addEventListener('click', () => {
  if (!selected) return;
  const ability = CLASSES[selected.cls].ability;
  if (ability === 'shieldwall' || ability === 'brace') { heroAbility(null, null); return; }
  mode = 'ability';
  attackTiles = null;
  const prompts = {
    fireball: 'Choose a tile within range 2 — the blast scorches a cross. Friends burn too!',
    heal: 'Choose a wounded ally within range 2 to mend.',
    pierce: 'Choose a foe at range 2–3. Cover will not save them.',
    charge: 'Choose an adjacent foe for the thunder charge.',
  };
  ui.showUnitCard(battle, selected, prompts[ability]);
  sfx.select();
});
document.getElementById('waitBtn').addEventListener('click', async () => {
  if (!selected || mode === 'busy') return;
  ui.pushLog(`${selected.name} waits, watching the field.`);
  mode = 'busy';
  await finishUnit(selected);
});
document.getElementById('endTurnBtn').addEventListener('click', async () => {
  if (battle.phase !== 'hero' || mode === 'busy' || battle.over) return;
  for (const hero of living(battle, 'hero')) hero.done = true;
  deselect();
  await enemyPhase();
});
document.getElementById('helpBtn').addEventListener('click', () => showHelp(false));
document.getElementById('soundBtn').addEventListener('click', e => {
  setSoundEnabled(!soundEnabled());
  e.target.textContent = `Sound: ${soundEnabled() ? 'On' : 'Off'}`;
});

window.addEventListener('keydown', e => {
  if (ui.overlayVisible() || mode === 'busy') return;
  const k = e.key.toLowerCase();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    e.preventDefault();
    const [dx, dy] = moves[k];
    hoverTile(Math.max(0, Math.min(13, cursor.x + dx)), Math.max(0, Math.min(9, cursor.y + dy)));
  } else if (k === 'enter' || k === ' ') {
    e.preventDefault();
    clickTile(cursor.x, cursor.y);
  } else if (k === 'escape') {
    deselect();
  } else if (k === 'tab') {
    e.preventDefault();
    const ready = living(battle, 'hero').filter(h => !h.done);
    if (ready.length) {
      const idx = selected ? ready.findIndex(h => h.id === selected.id) : -1;
      const next = ready[(idx + 1) % ready.length];
      cursor = { x: next.x, y: next.y };
      selectUnit(next);
    }
  } else if (k === 'e') {
    document.getElementById('endTurnBtn').click();
  }
});

// ---------- render loop ----------
function frame(now) {
  for (const unit of battle.units) if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - 0.045);
  floaters = floaters.filter(f => now - f.born < f.life);
  particles = particles.filter(p => now - p.born < p.life);
  drawBoard(ctx, battle, view(), now);
  requestAnimationFrame(frame);
}

// ---------- screenshot scenes (real states, set up through the same engine) ----------
function place(name, x, y, hp) {
  const unit = battle.units.find(u => u.name === name);
  if (unit) { unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y; if (hp !== undefined) unit.hp = hp; }
  return unit;
}
function setupScene(name) {
  sceneMode = true;
  setSoundEnabled(false);
  document.getElementById('soundBtn').textContent = 'Sound: Off';
  if (name === 'cover') {
    battle = createBattle(0);
    battle.turn = 2;
    place('Aldric', 6, 5); place('Mira', 7, 4); place('Fen', 5, 3);
    place('Pyra', 5, 6); place('Tomas', 4, 5); place('Bram', 6, 3);
    place('Ghorza', 8, 4, 24); place('Snag', 9, 3); place('Retch', 9, 6);
    place('Vex', 11, 5); place('Pell', 11, 2); place('Durg', 12, 4);
    ui.clearLog();
    ui.pushLog('— Turn 2: player phase —', 'turn');
    ui.pushLog('Fen looses at Snag for 7 (13/20 HP left).');
    ui.pushLog('Mira rides for the bridge — Ghorza holds the crossing.');
    selectUnit(battle.units.find(u => u.name === 'Mira'),
      'Mira can ride 7 tiles. Ghorza blocks the bridge — forecast first, then charge.');
    hoverTile(8, 4);
  } else if (name === 'fireball') {
    battle = createBattle(1);
    battle.turn = 3;
    place('Aldric', 6, 5, 27); place('Mira', 7, 6, 21); place('Fen', 5, 3);
    place('Pyra', 7, 4); place('Tomas', 5, 6); place('Bram', 6, 4, 24);
    place('Ashmaw', 9, 4, 15); place('Ghorza II', 9, 5, 22); place('Morvain', 10, 4);
    place('Nix', 9, 7); place('Boulder', 12, 5);
    ui.clearLog();
    ui.pushLog('— Turn 3: player phase —', 'turn');
    ui.pushLog('Ashmaw savages Aldric for 6 (27/34 HP left).', 'bad');
    ui.pushLog('Pyra gathers ember — three foes stand in the blast cross.');
    selectUnit(battle.units.find(u => u.name === 'Pyra'));
    mode = 'ability';
    hoverTile(9, 4);
  } else if (name === 'enemy') {
    battle = createBattle(2);
    battle.turn = 4;
    battle.phase = 'foe';
    place('Aldric', 7, 5, 19); place('Mira', 6, 4, 14); place('Fen', 5, 3, 18);
    place('Pyra', 5, 6, 22); place('Tomas', 4, 5, 25); place('Bram', 7, 6, 23);
    place('Kharvash', 10, 4, 38); place('Durgath', 8, 5, 17); place('Morgha', 9, 6);
    place('Vexara', 12, 3); place('Snaggle', 8, 3, 9); place('Grond', 11, 7);
    for (const hero of living(battle, 'hero')) hero.done = true;
    ui.clearLog();
    ui.pushLog('— Turn 4: enemy phase —', 'turn');
    ui.pushLog('Durgath hits Aldric for 5 (19/34 HP left).', 'bad');
    ui.pushLog('Aldric counters Durgath for 8 (17/30 HP left).', 'good');
    ui.pushLog('Kharvash advances behind his guard. Hold the road!');
    addFloater(7, 5, '-5', '#ff7a5c', false, 60000);
    addFloater(8, 5, '-8', '#ffb03a', true, 60000);
    showBanner('Enemy Phase', 'The raiders answer…', true, 60000);
    cursor = { x: 8, y: 5 };
    mode = 'busy';
    ui.showUnitCard(battle, battle.units.find(u => u.name === 'Kharvash'),
      'Warlord Kharvash — rout his guard, then pull the stolen banner down.');
    refresh(battle.units.find(u => u.name === 'Durgath').id);
  } else if (name === 'victory') {
    battle = createBattle(0);
    battle.turn = 6;
    battle.kills = 8; battle.losses = 0;
    for (const foe of living(battle, 'foe')) foe.alive = false;
    place('Aldric', 9, 4, 26); place('Mira', 10, 5, 21); place('Fen', 8, 3, 24);
    place('Pyra', 8, 6, 18); place('Tomas', 9, 6, 25); place('Bram', 10, 4, 28);
    ui.clearLog();
    ui.pushLog('Mira hits Vex for 9. Vex falls!', 'good');
    ui.pushLog('Victory! Every foe is routed.', 'turn');
    battle.over = 'victory';
    cursor = { x: 9, y: 4 };
    mode = 'over';
    refresh();
    ui.showOverlay({
      kicker: 'Chapter 1 complete', title: '⚑ Victory!',
      bodyHtml: `<p class="center">The Thorn Ford is yours and both villages still stand.
        Wounds carry into Chapter 2 — the fallen return at half strength.</p>
        <table><tr><th>Turns taken</th><td>6</td></tr><tr><th>Foes routed</th><td>8</td></tr>
        <tr><th>Heroes fallen</th><td>0</td></tr></table>`,
      buttons: [{ label: 'March to Chapter 2 · Ashen Hollow', primary: true, onClick: () => {} }],
    });
  }
  refresh(selected ? selected.id : null);
}

const scene = new URLSearchParams(location.hash.slice(1)).get('scene');
if (scene) setupScene(scene);
else { refresh(); selectUnit(living(battle, 'hero')[0]); showMenu(); }
requestAnimationFrame(frame);
