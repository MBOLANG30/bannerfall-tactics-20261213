// Bannerfall Tactics — DOM side panel: turn order, unit card, forecast, log, overlays.
import { CLASSES } from './data.js';
import { living, turnOrder, effectiveDef, terrainAt } from './engine.js';

const $ = id => document.getElementById(id);
const els = {
  chapterLine: $('chapterLine'), turnBadge: $('turnBadge'), phaseBadge: $('phaseBadge'),
  armyBadge: $('armyBadge'), objectiveText: $('objectiveText'), terrainText: $('terrainText'),
  turnOrder: $('turnOrder'), unitTitle: $('unitTitle'), unitCard: $('unitCard'),
  attackBtn: $('attackBtn'), abilityBtn: $('abilityBtn'), waitBtn: $('waitBtn'),
  endTurnBtn: $('endTurnBtn'), forecastBody: $('forecastBody'), battleLog: $('battleLog'),
  overlay: $('overlay'), overlayKicker: $('overlayKicker'), overlayTitle: $('overlayTitle'),
  overlayBody: $('overlayBody'), overlayButtons: $('overlayButtons'),
};

export function refreshHeader(battle) {
  els.chapterLine.textContent = `Chapter ${battle.chapterIndex + 1} · ${battle.chapter.title}`;
  els.turnBadge.textContent = `Turn ${battle.turn}`;
  const heroPhase = battle.phase === 'hero';
  els.phaseBadge.textContent = battle.over ? 'Battle over' : heroPhase ? 'Player Phase' : 'Enemy Phase';
  els.phaseBadge.className = heroPhase ? 'player' : 'enemy';
  els.armyBadge.textContent = `Heroes ${living(battle, 'hero').length} · Foes ${living(battle, 'foe').length}`;
  els.objectiveText.textContent = battle.chapter.objective;
  els.endTurnBtn.disabled = !heroPhase || !!battle.over;
}

export function refreshTurnOrder(battle, activeId) {
  els.turnOrder.innerHTML = turnOrder(battle).map(u => {
    const cls = ['orderChip', u.side === 'hero' ? 'hero' : 'foe',
                 u.done ? 'done' : '', u.id === activeId ? 'active' : ''].join(' ');
    return `<span class="${cls}" title="${u.name} — ${CLASSES[u.cls].label}, SPD ${u.spd}">` +
           `<span class="dot">${CLASSES[u.cls].glyph}</span>${u.name}</span>`;
  }).join('');
}

export function showUnitCard(battle, unit, prompt) {
  if (!unit) {
    els.unitTitle.textContent = 'Select a hero';
    els.unitCard.innerHTML = '<p class="muted">Blue tiles are where a hero can move. Red tiles are where ' +
      'their weapon can reach. Forest and hills protect the unit standing on them.</p>';
    setActionButtons({});
    return;
  }
  const c = CLASSES[unit.cls];
  const terrain = terrainAt(battle, unit.x, unit.y);
  const frac = Math.round((unit.hp / unit.maxHp) * 100);
  els.unitTitle.textContent = unit.side === 'hero' ? 'Hero' : 'Foe';
  els.unitCard.innerHTML = `
    <div class="unitHead"><span class="unitName">${unit.name}</span>
      <span class="unitClass">${c.label} · ${c.weapon}</span></div>
    <div class="hpTrack"><div class="hpFill ${frac <= 30 ? 'low' : ''}" style="width:${frac}%"></div></div>
    <span class="hpText">HP ${unit.hp} / ${unit.maxHp} · standing on ${terrain.name}` +
      `${terrain.def ? ` (+${terrain.def} DEF)` : ''}${unit.guardBonus ? ` · guarding +${unit.guardBonus} DEF` : ''}` +
      `${unit.burnTurns ? ` · 🔥 burning ${unit.burnTurns} phase${unit.burnTurns > 1 ? 's' : ''} (−2 DEF)` : ''}` +
      `${unit.stunned ? ' · 💫 stunned' : ''}</span>
    <div class="statGrid">
      <div class="statCell"><b>${unit.atk}</b><span>ATK</span></div>
      <div class="statCell"><b>${effectiveDef(battle, unit)}</b><span>DEF</span></div>
      <div class="statCell"><b>${unit.mov}</b><span>MOV</span></div>
      <div class="statCell"><b>${unit.rngMin === unit.rngMax ? unit.rngMax : unit.rngMin + '–' + unit.rngMax}</b><span>RANGE</span></div>
      <div class="statCell"><b>${unit.spd}</b><span>SPD</span></div>
    </div>
    ${c.abilityName ? `<p class="abilityLine">✦ <b>${c.abilityName}</b> — ${c.abilityText}</p>` : ''}
    ${prompt ? `<p class="abilityLine">${prompt}</p>` : ''}`;
}

// buttons: {attack:bool, ability:bool|'label', wait:bool}
export function setActionButtons(buttons) {
  els.attackBtn.disabled = !buttons.attack;
  els.abilityBtn.disabled = !buttons.ability;
  els.abilityBtn.textContent = typeof buttons.ability === 'string' ? `✦ ${buttons.ability}` : '✦ Ability';
  els.waitBtn.disabled = !buttons.wait;
}

function fighterHtml(unit, strike, label) {
  if (!strike) {
    return `<div class="fighter ${unit.side === 'hero' ? 'hero' : 'foe'}">
      <div class="fname">${unit.name}</div><div class="fhp">${CLASSES[unit.cls].label} · HP ${unit.hp}/${unit.maxHp}</div>
      <div class="fdmg">—</div><div class="fdetail">${label}</div></div>`;
  }
  const after = Math.max(0, unit.hp - strike.damage);
  return `<div class="fighter ${unit.side === 'hero' ? 'hero' : 'foe'}">
    <div class="fname">${unit.name}</div>
    <div class="fhp">${CLASSES[unit.cls].label} · HP ${unit.hp} → ${after}${after === 0 ? ' ☠' : ''}</div>
    <div class="fdmg">${strike.damage} dmg</div>
    <div class="fdetail">${strike.hit}% hit · ${strike.crit}% crit${strike.kills ? ' · <b>lethal!</b>' : ''}</div></div>`;
}

// forecast: {attacker, defender, strike, counter|null, note}
export function showForecast(forecast) {
  if (!forecast) {
    els.forecastBody.innerHTML = '<p class="muted">Aim at a foe to preview damage, hit chance and the ' +
      'counterattack before you commit.</p>';
    return;
  }
  const { attacker, defender, strike, counter, note } = forecast;
  els.forecastBody.innerHTML = `
    <div class="versus">
      ${fighterHtml(defender, strike, '')}
      <span class="vsMark">takes<br>from</span>
      ${fighterHtml(attacker, counter, 'no counter — out of range')}
    </div>
    ${note ? `<p class="forecastNote">${note}</p>` : ''}`;
}

export function showTerrainInfo(battle, x, y) {
  const t = terrainAt(battle, x, y);
  els.terrainText.textContent = `${t.name} — ${t.blurb}`;
}

const MAX_LOG = 7;
export function pushLog(text, kind = '') {
  const li = document.createElement('li');
  if (kind) li.className = kind;
  li.textContent = text;
  els.battleLog.prepend(li);
  while (els.battleLog.children.length > MAX_LOG) els.battleLog.lastChild.remove();
}
export function clearLog() { els.battleLog.innerHTML = ''; }

// Overlay card with buttons: [{label, primary, onClick}]
export function showOverlay({ kicker, title, bodyHtml, buttons }) {
  els.overlayKicker.textContent = kicker || 'Bannerfall Tactics';
  els.overlayTitle.textContent = title;
  els.overlayBody.innerHTML = bodyHtml;
  els.overlayButtons.innerHTML = '';
  for (const b of buttons || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = b.label;
    if (b.primary) btn.className = 'primary';
    btn.addEventListener('click', () => { hideOverlay(); b.onClick && b.onClick(); });
    els.overlayButtons.appendChild(btn);
  }
  els.overlay.classList.remove('hidden');
}
export function hideOverlay() { els.overlay.classList.add('hidden'); }
export const overlayVisible = () => !els.overlay.classList.contains('hidden');
