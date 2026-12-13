'use strict';
/* ============================================================
   PERIHELION — turn-based gravity tactics
   Two gravity wells bend the battlefield. Every round ends
   with a pull: each unanchored unit slides one tile toward
   its nearest well. Plan where you will be dragged, anchor
   when you must hold, and let the wells break enemy lines.
   Original game: code, art, names and sound made for this entry.
   ============================================================ */

const COLS = 11, ROWS = 8, TILE = 80;
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

/* Deterministic RNG so a seed always replays the same battle. */
let rngState = 1;
function seedRng(n) { rngState = (n >>> 0) || 1; }
function rnd() {
  rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5;
  return ((rngState >>> 0) % 100000) / 100000;
}
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }

/* ---------------- classes ---------------- */
const CLASSES = {
  vanguard: { name: 'Vanguard', glyph: 'V', color: '#57a8ff', hp: 32, move: 4, minR: 1, maxR: 1, dmg: 9, def: 3, spd: 6,
    ability: 'Shield Slam', abilityText: 'Slam an adjacent foe for 6, shove it one tile away and stun it for its next turn.', cd: 3 },
  lancer:   { name: 'Lancer', glyph: 'L', color: '#37d6c2', hp: 25, move: 5, minR: 1, maxR: 2, dmg: 8, def: 2, spd: 8,
    ability: 'Piercing Line', abilityText: 'A thrust that hits the target and the foe directly behind it for 8 each.', cd: 3 },
  arbalist: { name: 'Arbalist', glyph: 'A', color: '#e8b34b', hp: 21, move: 4, minR: 2, maxR: 4, dmg: 10, def: 1, spd: 7,
    ability: 'Deadeye', abilityText: 'One certain bolt: +6 damage and a guaranteed critical. Range 2–4.', cd: 4 },
  mender:   { name: 'Mender', glyph: 'M', color: '#7ee08a', hp: 23, move: 4, minR: 1, maxR: 3, dmg: 4, def: 2, spd: 7,
    ability: 'Mend', abilityText: 'Restore 13 HP to an ally within 3 tiles and clear its stun.', cd: 2 },
  pyre:     { name: 'Pyre', glyph: 'P', color: '#ff8a5c', hp: 22, move: 4, minR: 2, maxR: 3, dmg: 7, def: 1, spd: 6,
    ability: 'Cinder Nova', abilityText: 'Detonate a tile at range 2–3: 8 damage to every foe on and beside it.', cd: 4 },
  husk:     { name: 'Husk', glyph: 'H', color: '#c86b7a', hp: 24, move: 4, minR: 1, maxR: 1, dmg: 8, def: 2, spd: 5,
    ability: 'Gnaw', abilityText: 'A hollow thing that bites and does not let go.', cd: 99 },
  stinger:  { name: 'Stinger', glyph: 'S', color: '#e05c8a', hp: 18, move: 6, minR: 1, maxR: 1, dmg: 7, def: 1, spd: 9,
    ability: 'Skitter', abilityText: 'Fast, fragile, and always first to the wound.', cd: 99 },
  bulwark:  { name: 'Bulwark', glyph: 'B', color: '#9a6bff', hp: 40, move: 3, minR: 1, maxR: 1, dmg: 10, def: 4, spd: 4,
    ability: 'Immovable', abilityText: 'Anchors itself whenever it waits. Gravity hates it.', cd: 99 },
  spitter:  { name: 'Spitter', glyph: 'T', color: '#b8d94e', hp: 20, move: 4, minR: 2, maxR: 3, dmg: 8, def: 1, spd: 6,
    ability: 'Acid Glob', abilityText: 'Lobs burning filth over the front line.', cd: 99 },
  warden:   { name: 'The Warden', glyph: 'W', color: '#ff5d6c', hp: 58, move: 4, minR: 1, maxR: 2, dmg: 12, def: 4, spd: 7,
    ability: 'Tidal Slam', abilityText: 'Every third turn it slams the ground: 7 damage to all adjacent heroes.', cd: 3 },
};
const HERO_NAMES = { vanguard: 'Bram', lancer: 'Sella', arbalist: 'Odric', mender: 'Wren', pyre: 'Cato' };

/* ---------------- missions ----------------
   Terrain: . plain  g grove(+2 def)  h highland(+1 range)
            v void(impassable)  f starforge(heals 3/round) */
const MISSIONS = [
  {
    title: 'I · First Fall', objective: 'Rout the Hollow Choir',
    brief: 'The wells woke at dawn. Hold the causeway and break the Choir before the pull breaks you.',
    map: [
      '....g......',
      '..h....g...',
      '....vv.....',
      '.g..vv..h..',
      '.....f.....',
      '..h....g...',
      '....g....h.',
      '......g....',
    ],
    wells: [{ x: 5, y: 2 }, { x: 5, y: 5 }],
    heroes: [['vanguard', 1, 3], ['lancer', 1, 5], ['arbalist', 0, 4], ['mender', 0, 2], ['pyre', 1, 6]],
    foes: [['husk', 9, 2], ['husk', 9, 5], ['stinger', 8, 4], ['spitter', 10, 3], ['bulwark', 9, 4], ['stinger', 10, 6]],
  },
  {
    title: 'II · The Narrow Sky', objective: 'Cross the rift and rout the Choir',
    brief: 'A rift splits the field and both wells sit on the only bridges. Every slide is a threat.',
    map: [
      '...g.v..h..',
      '.h...v..g..',
      '.....v.....',
      '..g..f..g..',
      '.....v.....',
      '.g...v...h.',
      '...h.v..g..',
      '.....v.....',
    ],
    wells: [{ x: 5, y: 1 }, { x: 5, y: 6 }],
    heroes: [['vanguard', 2, 3], ['lancer', 2, 5], ['arbalist', 1, 4], ['mender', 1, 2], ['pyre', 2, 6]],
    foes: [['bulwark', 8, 3], ['husk', 9, 2], ['husk', 9, 5], ['stinger', 8, 6], ['spitter', 10, 4], ['spitter', 9, 1], ['stinger', 10, 7]],
  },
  {
    title: 'III · Perihelion', objective: 'Destroy the Warden',
    brief: 'Closest approach. The Warden rides the pull like a tide — anchor, bait, and strike together.',
    map: [
      '.g...h...g.',
      '....g.g....',
      '..h.....h..',
      '....vvv....',
      '.g..vfv..g.',
      '....vvv....',
      '..h.....h..',
      '.g...h...g.',
    ],
    wells: [{ x: 3, y: 3 }, { x: 7, y: 4 }],
    heroes: [['vanguard', 1, 3], ['lancer', 1, 5], ['arbalist', 0, 4], ['mender', 0, 2], ['pyre', 1, 6]],
    foes: [['warden', 9, 3], ['bulwark', 8, 5], ['stinger', 8, 2], ['spitter', 10, 5], ['husk', 9, 6], ['stinger', 10, 1], ['husk', 8, 4]],
  },
];
const DIFFS = [
  { id: 'story', name: 'Story', hpMul: 0.8, dmgAdd: -2, text: 'A gentler pull. Learn the wells.' },
  { id: 'standard', name: 'Standard', hpMul: 1, dmgAdd: 0, text: 'The intended battle.' },
  { id: 'brutal', name: 'Brutal', hpMul: 1.25, dmgAdd: 2, text: 'The Choir hits like a falling star.' },
];

/* ---------------- state ---------------- */
const S = {
  screen: 'menu',           // menu | playing | over
  missionIdx: 0, diffIdx: 1,
  terrain: [], wells: [], units: [],
  round: 1, queue: [], qIndex: -1,
  active: null, mode: 'idle',   // idle | move | attack | ability
  moved: false, busy: false,
  cursor: { x: 1, y: 3 }, hover: null,
  moveTiles: new Map(), targetTiles: new Map(),
  particles: [], floaters: [], projectiles: [],
  shake: 0, bannerTimer: 0, stats: null, sound: true,
  startedAt: 0,
};
let uid = 0;
function makeUnit(cls, side, x, y) {
  const c = CLASSES[cls];
  const diff = DIFFS[S.diffIdx];
  const hp = side === 'foe' ? Math.round(c.hp * diff.hpMul) : c.hp;
  return {
    id: ++uid, cls, side, x, y, px: x * TILE, py: y * TILE,
    name: side === 'hero' ? HERO_NAMES[cls] : c.name,
    hp, maxHp: hp, move: c.move, minR: c.minR, maxR: c.maxR,
    dmg: c.dmg + (side === 'foe' ? diff.dmgAdd : 0), def: c.def, spd: c.spd,
    cd: 0, anchored: false, stunned: false, acted: false, alive: true,
    flash: 0, lunge: 0, lungeDir: { x: 1, y: 0 },
  };
}
const unitAt = (x, y) => S.units.find(u => u.alive && u.x === x && u.y === y) || null;
const terrainAt = (x, y) => (inBoard(x, y) ? S.terrain[y][x] : 'v');
const isWell = (x, y) => S.wells.some(w => w.x === x && w.y === y);
const passable = (x, y) => inBoard(x, y) && terrainAt(x, y) !== 'v' && !isWell(x, y);
const heroes = () => S.units.filter(u => u.alive && u.side === 'hero');
const foes = () => S.units.filter(u => u.alive && u.side === 'foe');

/* ---------------- sound (synth, no assets) ---------------- */
let audioCtx = null;
function tone(freq, dur, type, vol, slideTo) {
  if (!S.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* sound is optional */ }
}
const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(300, 0.12, 'sine', 0.05, 420),
  hit: () => { tone(160, 0.16, 'square', 0.07, 70); tone(90, 0.2, 'sine', 0.1, 50); },
  crit: () => { tone(880, 0.2, 'sawtooth', 0.06, 220); tone(140, 0.25, 'square', 0.08, 60); },
  heal: () => { tone(523, 0.18, 'sine', 0.06); setTimeout(() => tone(784, 0.22, 'sine', 0.06), 90); },
  gravity: () => tone(110, 0.7, 'sine', 0.12, 55),
  anchor: () => tone(196, 0.25, 'triangle', 0.09, 147),
  death: () => tone(320, 0.4, 'sawtooth', 0.05, 60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.08), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.08), i * 160)),
};

/* ---------------- log / banner / HUD ---------------- */
function log(html) {
  const li = document.createElement('li');
  li.innerHTML = html;
  const list = $('log');
  list.prepend(li);
  while (list.children.length > 9) list.lastChild.remove();
}
function banner(main, sub, ms) {
  const b = $('banner');
  b.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
  b.classList.remove('hidden');
  S.bannerTimer = performance.now() + (ms || 1400);
}
function refreshTop() {
  const m = MISSIONS[S.missionIdx];
  $('stat-mission').textContent = m.title;
  $('stat-round').textContent = S.round;
  $('stat-objective').textContent = m.objective;
  const phase = S.screen !== 'playing' ? '—'
    : !S.active ? 'Gravity pull'
    : S.active.side === 'hero' ? 'Your move · ' + S.active.name
    : 'Enemy · ' + S.active.name;
  $('stat-phase').textContent = phase;
  const total = S.queue.length || 1;
  const done = clamp(S.qIndex, 0, total);
  $('gravity-fill').style.width = Math.round(done / total * 100) + '%';
  $('gravity-count').textContent = S.screen === 'playing'
    ? (total - done) + ' turn' + (total - done === 1 ? '' : 's') + ' until the pull.'
    : '';
}
function refreshQueue() {
  const ol = $('queue');
  ol.innerHTML = '';
  S.queue.forEach((u, i) => {
    const li = document.createElement('li');
    if (u === S.active) li.className = 'active';
    else if (i < S.qIndex || !u.alive) li.className = 'done';
    if (u.side === 'foe') li.classList.add('foe');
    li.innerHTML = '<span class="qdot" style="background:' + CLASSES[u.cls].color + '"></span>' +
      '<span class="qname">' + u.name + '</span>' +
      (u.anchored ? '<span class="qanchor" title="Anchored">⚓</span>' : '') +
      '<span class="qhp">' + Math.max(0, u.hp) + '♥</span>';
    ol.appendChild(li);
  });
}
function unitCard(u) {
  const card = $('unit-card');
  if (!u) { card.innerHTML = '<h2>No unit selected</h2><p class="panel-note">Click any unit to inspect it.</p>'; return; }
  const c = CLASSES[u.cls];
  const pct = clamp(u.hp / u.maxHp * 100, 0, 100);
  const barColor = u.side === 'hero' ? 'linear-gradient(90deg,#37d6c2,#7ee08a)' : 'linear-gradient(90deg,#ff5d6c,#ff8a5c)';
  const terr = { g: 'in a grove (+2 defence)', h: 'on highland (+1 range)', f: 'on a starforge (heals 3)', '.': 'on open ground' }[terrainAt(u.x, u.y)] || '';
  card.innerHTML =
    '<div class="u-head"><div class="u-badge" style="background:' + c.color + '">' + c.glyph + '</div>' +
    '<div><h2>' + u.name + '</h2><div class="u-class">' + c.name + ' · ' + (u.side === 'hero' ? 'your company' : 'Hollow Choir') + '</div></div></div>' +
    '<div class="hpbar"><i style="width:' + pct + '%;background:' + barColor + '"></i></div>' +
    '<div class="hp-text"><span>HP ' + Math.max(0, u.hp) + ' / ' + u.maxHp + '</span><span>' + terr + '</span></div>' +
    '<div class="u-grid">' +
    '<div><label>Move</label><strong>' + u.move + '</strong></div>' +
    '<div><label>Range</label><strong>' + (u.minR === u.maxR ? u.maxR : u.minR + '–' + u.maxR) + '</strong></div>' +
    '<div><label>Damage</label><strong>' + u.dmg + '</strong></div>' +
    '<div><label>Defence</label><strong>' + u.def + '</strong></div></div>' +
    '<p class="u-ability"><b>' + c.ability + '</b> — ' + c.abilityText + '</p>' +
    (u.anchored ? '<p class="u-status">⚓ Anchored — immune to the next pull, +2 defence.</p>' : '') +
    (u.stunned ? '<p class="u-status">✦ Stunned — will lose its next turn.</p>' : '') +
    (u.cd > 0 && u.side === 'hero' ? '<p class="u-status">' + c.ability + ' ready in ' + u.cd + ' round' + (u.cd === 1 ? '' : 's') + '.</p>' : '');
}

/* ---------------- movement & targeting ---------------- */
function moveCost(x, y) { const t = terrainAt(x, y); return (t === 'g' || t === 'h') ? 2 : 1; }
function reachable(u, keepOccupied) {
  /* Dijkstra over terrain costs; units block passage except allies can be passed. */
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!passable(nx, ny)) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + moveCost(nx, ny);
      if (cost > u.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, from: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  if (!keepOccupied) for (const [k, v] of best) if (unitAt(v.x, v.y) && unitAt(v.x, v.y) !== u) best.delete(k);
  return best;
}
function pathTo(u, tx, ty) {
  const reach = reachable(u, true);
  if (!reach.has(key(tx, ty))) return null;
  const path = [];
  let cur = reach.get(key(tx, ty));
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.from ? reach.get(cur.from) : null; }
  return path;
}
function rangeBonus(u) { return terrainAt(u.x, u.y) === 'h' && u.maxR > 1 ? 1 : 0; }
function targetsFrom(u, x, y, minR, maxR, sideWanted) {
  const out = [];
  for (const t of S.units) {
    if (!t.alive || t === u) continue;
    if (sideWanted && t.side !== sideWanted) continue;
    const d = Math.abs(t.x - x) + Math.abs(t.y - y);
    if (d >= minR && d <= maxR) out.push(t);
  }
  return out;
}
function strikeTiles(u) {
  const tiles = new Map();
  const maxR = u.maxR + rangeBonus(u);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= u.minR && d <= maxR) tiles.set(key(x, y), { x, y });
  }
  return tiles;
}
function abilityTargets(u) {
  /* returns list of {x,y,unit?} the ability can be aimed at */
  const out = [];
  if (u.cls === 'mender') {
    for (const a of heroes()) if (dist(u, a) <= 3 && (a.hp < a.maxHp || a.stunned)) out.push({ x: a.x, y: a.y, unit: a });
  } else if (u.cls === 'pyre') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - u.x) + Math.abs(y - u.y);
      if (d >= 2 && d <= 3 && foes().some(f => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1)) out.push({ x, y });
    }
  } else if (u.cls === 'vanguard') {
    for (const f of targetsFrom(u, u.x, u.y, 1, 1, 'foe')) out.push({ x: f.x, y: f.y, unit: f });
  } else if (u.cls === 'lancer') {
    for (const f of targetsFrom(u, u.x, u.y, 1, 2, 'foe')) out.push({ x: f.x, y: f.y, unit: f });
  } else if (u.cls === 'arbalist') {
    for (const f of targetsFrom(u, u.x, u.y, 2, 4 + rangeBonus(u), 'foe')) out.push({ x: f.x, y: f.y, unit: f });
  }
  return out;
}

/* ---------------- damage ---------------- */
function defenceOf(u) {
  return u.def + (terrainAt(u.x, u.y) === 'g' ? 2 : 0) + (u.anchored ? 2 : 0);
}
function forecast(attacker, defender, bonus) {
  const high = terrainAt(attacker.x, attacker.y) === 'h' && attacker.maxR > 1 ? 2 : 0;
  const base = Math.max(1, attacker.dmg + (bonus || 0) + high - defenceOf(defender));
  return { lo: Math.max(1, base - 1), hi: base + 1, crit: Math.round(base * 1.5), kills: base + 1 >= defender.hp };
}
function dealDamage(target, amount, sourceLabel, isCrit) {
  target.hp -= amount;
  target.flash = 1;
  addFloater(target.x, target.y, (isCrit ? 'CRIT ' : '') + '-' + amount, isCrit ? '#ffdf8e' : '#ff8a96', isCrit ? 26 : 20);
  burst(target.x, target.y, CLASSES[target.cls].color, isCrit ? 22 : 12);
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    burst(target.x, target.y, '#ffffff', 30);
    log('<b>' + target.name + '</b> falls' + (sourceLabel ? ' to ' + sourceLabel : '') + '.');
    sfx.death();
    if (S.stats) { if (target.side === 'foe') S.stats.kills++; else S.stats.losses++; }
  }
}
function strike(attacker, defender, bonus, forceCrit, label) {
  const f = forecast(attacker, defender, bonus);
  const crit = forceCrit || rnd() < 0.1;
  let dmg = crit ? f.crit : ri(f.lo, f.hi);
  attacker.lunge = 1;
  attacker.lungeDir = { x: Math.sign(defender.x - attacker.x), y: Math.sign(defender.y - attacker.y) };
  if (dist(attacker, defender) > 1) fireProjectile(attacker, defender, CLASSES[attacker.cls].color);
  dealDamage(defender, dmg, label || attacker.name, crit);
  log('<b>' + attacker.name + '</b> hits <b>' + defender.name + '</b> for <span class="dmg">' + dmg + '</span>' + (crit ? ' (critical)' : '') + '.');
  if (crit) { sfx.crit(); S.shake = Math.max(S.shake, 5); } else sfx.hit();
  return dmg;
}
function healUnit(target, amount, source) {
  const real = Math.min(amount, target.maxHp - target.hp);
  target.hp += real;
  target.stunned = false;
  addFloater(target.x, target.y, '+' + real, '#7ee08a', 20);
  burst(target.x, target.y, '#7ee08a', 14);
  log('<b>' + source + '</b> mends <b>' + target.name + '</b> for <span class="heal">' + real + '</span>.');
  sfx.heal();
}

/* ---------------- gravity ---------------- */
function nearestWell(u) {
  let best = null, bd = 1e9;
  for (const w of S.wells) { const d = Math.abs(w.x - u.x) + Math.abs(w.y - u.y); if (d < bd) { bd = d; best = w; } }
  return best;
}
function pullDestination(u) {
  /* One tile toward the nearest well, diagonal when both axes differ.
     Falls back to the stronger single axis; null means blocked. */
  const w = nearestWell(u);
  const dx = Math.sign(w.x - u.x), dy = Math.sign(w.y - u.y);
  const tries = [];
  if (dx && dy) tries.push([u.x + dx, u.y + dy]);
  if (Math.abs(w.x - u.x) >= Math.abs(w.y - u.y)) { if (dx) tries.push([u.x + dx, u.y]); if (dy) tries.push([u.x, u.y + dy]); }
  else { if (dy) tries.push([u.x, u.y + dy]); if (dx) tries.push([u.x + dx, u.y]); }
  for (const [x, y] of tries) if (passable(x, y) && !unitAt(x, y)) return { x, y };
  return null;
}
async function gravityPhase() {
  S.active = null; S.mode = 'idle'; refreshTop(); refreshQueue(); renderActions();
  banner('GRAVITY PULL', 'the wells take their due', 1100);
  log('<span class="grav">Gravity pull</span> — the wells drag the field.');
  sfx.gravity();
  await wait(650);
  const order = S.units.filter(u => u.alive).sort((a, b) => b.spd - a.spd);
  for (const u of order) {
    if (!u.alive) continue;
    if (u.anchored) {
      addFloater(u.x, u.y, '⚓ held', '#c4a8ff', 15);
      u.anchored = false;
      continue;
    }
    const dest = pullDestination(u);
    if (dest) {
      await tweenUnit(u, dest.x, dest.y, 240);
      u.x = dest.x; u.y = dest.y;
      burst(u.x, u.y, '#9a6bff', 8);
    } else {
      addFloater(u.x, u.y, 'collision -2', '#c4a8ff', 15);
      dealDamage(u, 2, 'the pull');
      S.shake = Math.max(S.shake, 3);
    }
    refreshQueue();
    if (checkEnd()) return;
  }
  await wait(320);
  S.round++;
  for (const u of S.units) {
    if (!u.alive) continue;
    if (u.cd > 0) u.cd--;
    if (terrainAt(u.x, u.y) === 'f' && u.hp < u.maxHp) healUnit(u, 3, 'The starforge');
  }
  startRound();
}

/* ---------------- turn flow ---------------- */
function startRound() {
  S.queue = S.units.filter(u => u.alive).sort((a, b) => b.spd - a.spd || (a.side === 'hero' ? -1 : 1));
  S.qIndex = -1;
  banner('ROUND ' + S.round, MISSIONS[S.missionIdx].objective, 1000);
  nextTurn();
}
async function nextTurn() {
  if (S.frozen) return;
  if (checkEnd()) return;
  S.qIndex++;
  while (S.qIndex < S.queue.length && !S.queue[S.qIndex].alive) S.qIndex++;
  if (S.qIndex >= S.queue.length) { S.busy = true; await gravityPhase(); S.busy = false; return; }
  const u = S.queue[S.qIndex];
  S.active = u; S.moved = false; S.mode = 'idle';
  S.cursor = { x: u.x, y: u.y };
  refreshTop(); refreshQueue(); unitCard(u);
  if (u.stunned) {
    u.stunned = false;
    addFloater(u.x, u.y, 'stunned', '#ffdf8e', 16);
    log('<b>' + u.name + '</b> is stunned and loses the turn.');
    S.busy = true; await wait(620); S.busy = false;
    nextTurn(); return;
  }
  if (u.side === 'foe') {
    renderActions();
    S.busy = true;
    await wait(480);
    await enemyTurn(u);
    S.busy = false;
    if (!checkEnd()) nextTurn();
  } else {
    computeHighlights();
    renderActions();
    sfx.select();
  }
}
function computeHighlights() {
  const u = S.active;
  S.moveTiles = (u && u.side === 'hero' && !S.moved) ? reachable(u) : new Map();
  S.targetTiles = (u && u.side === 'hero') ? strikeTiles(u) : new Map();
}
function endPlayerTurn(note) {
  if (note) log(note);
  S.mode = 'idle'; S.moveTiles.clear(); S.targetTiles.clear();
  hideForecast();
  nextTurn();
}
function checkEnd() {
  if (S.screen !== 'playing') return true;
  if (foes().length === 0) { endBattle(true); return true; }
  if (heroes().length === 0) { endBattle(false); return true; }
  return false;
}

/* ---------------- player actions ---------------- */
async function playerMoveTo(x, y) {
  const u = S.active;
  const path = pathTo(u, x, y);
  if (!path || path.length < 2) return;
  S.busy = true; S.mode = 'idle'; S.moveTiles.clear();
  sfx.move();
  for (const step of path.slice(1)) { await tweenUnit(u, step.x, step.y, 130); u.x = step.x; u.y = step.y; }
  S.moved = true; S.busy = false;
  S.cursor = { x: u.x, y: u.y };
  computeHighlights(); renderActions(); unitCard(u); refreshQueue();
}
async function playerAttack(target) {
  const u = S.active;
  S.busy = true; S.mode = 'idle'; hideForecast();
  strike(u, target);
  await wait(430);
  S.busy = false; refreshQueue(); unitCard(target.alive ? target : u);
  if (!checkEnd()) endPlayerTurn();
}
async function playerAbility(aim) {
  const u = S.active;
  S.busy = true; S.mode = 'idle'; hideForecast();
  u.cd = CLASSES[u.cls].cd;
  if (u.cls === 'mender') {
    healUnit(aim.unit, 13, u.name);
  } else if (u.cls === 'vanguard') {
    const t = aim.unit;
    strike(u, t, -3, false, 'the slam');
    const px = t.x + Math.sign(t.x - u.x), py = t.y + Math.sign(t.y - u.y);
    if (t.alive && passable(px, py) && !unitAt(px, py)) { await tweenUnit(t, px, py, 200); t.x = px; t.y = py; }
    else if (t.alive) dealDamage(t, 3, 'the wall');
    if (t.alive) { t.stunned = true; addFloater(t.x, t.y, 'stunned', '#ffdf8e', 16); }
    log('<b>' + u.name + '</b> slams <b>' + t.name + '</b> back.');
  } else if (u.cls === 'lancer') {
    const t = aim.unit;
    const bx = t.x + Math.sign(t.x - u.x), by = t.y + Math.sign(t.y - u.y);
    strike(u, t, 0, false, 'the piercing line');
    const behind = unitAt(bx, by);
    if (behind && behind.side === 'foe') { await wait(180); dealDamage(behind, Math.max(1, 8 - defenceOf(behind)), 'the piercing line'); }
  } else if (u.cls === 'arbalist') {
    strike(u, aim.unit, 6, true, 'the deadeye bolt');
  } else if (u.cls === 'pyre') {
    fireProjectile(u, aim, '#ff8a5c');
    await wait(260);
    burst(aim.x, aim.y, '#ff8a5c', 34); S.shake = Math.max(S.shake, 6); sfx.crit();
    for (const f of foes().filter(f => Math.abs(f.x - aim.x) + Math.abs(f.y - aim.y) <= 1))
      dealDamage(f, Math.max(1, 8 - defenceOf(f)), 'the cinder nova');
    log('<b>' + u.name + '</b> detonates a cinder nova.');
  }
  await wait(420);
  S.busy = false; refreshQueue(); unitCard(u);
  if (!checkEnd()) endPlayerTurn();
}
function playerAnchor() {
  const u = S.active;
  u.anchored = true;
  addFloater(u.x, u.y, '⚓ anchored', '#c4a8ff', 16);
  burst(u.x, u.y, '#9a6bff', 12);
  sfx.anchor();
  endPlayerTurn('<b>' + u.name + '</b> anchors against the pull (+2 defence).');
}
function playerWait() {
  const u = S.active;
  endPlayerTurn('<b>' + u.name + '</b> waits, watching the wells.');
}

/* ---------------- enemy AI ----------------
   Scores every reachable tile: damage it could deal from there,
   kill bonus, terrain cover, and whether the coming pull would
   slam it into something. Picks the best, walks, then strikes. */
async function enemyTurn(u) {
  if (!u.alive) return;
  unitCard(u);
  /* Warden's tidal slam on a rhythm */
  if (u.cls === 'warden' && S.round % 3 === 0) {
    const adj = heroes().filter(h => dist(u, h) === 1);
    if (adj.length) {
      banner('TIDAL SLAM', 'the Warden strikes the ground', 800);
      S.shake = 7; sfx.crit();
      for (const h of adj) dealDamage(h, Math.max(1, 7 - defenceOf(h)), 'the tidal slam');
      await wait(600);
      return;
    }
  }
  const reach = reachable(u);
  let best = null;
  for (const tile of reach.values()) {
    const maxR = u.maxR + (terrainAt(tile.x, tile.y) === 'h' && u.maxR > 1 ? 1 : 0);
    const targets = targetsFrom(u, tile.x, tile.y, u.minR, maxR, 'hero');
    let score = -tile.cost * 0.4;
    if (terrainAt(tile.x, tile.y) === 'g') score += 3;
    if (terrainAt(tile.x, tile.y) === 'h' && u.maxR > 1) score += 3;
    if (terrainAt(tile.x, tile.y) === 'f' && u.hp < u.maxHp) score += 4;
    /* gravity awareness: prefer tiles whose pull lands somewhere safe */
    const ghost = { x: tile.x, y: tile.y };
    const w = nearestWell(ghost);
    const dx = Math.sign(w.x - tile.x), dy = Math.sign(w.y - tile.y);
    const dests = [[tile.x + dx, tile.y + dy], [tile.x + dx, tile.y], [tile.x, tile.y + dy]];
    const safePull = dests.some(([x, y]) => passable(x, y) && !unitAt(x, y));
    score += safePull ? 1.5 : -4;
    let bestTarget = null, bestDmg = 0;
    for (const t of targets) {
      const saved = { x: u.x, y: u.y }; u.x = tile.x; u.y = tile.y;
      const f = forecast(u, t);
      u.x = saved.x; u.y = saved.y;
      let s = f.hi * 2 + (f.kills ? 40 : 0) + (t.cls === 'mender' ? 6 : 0) + (t.maxHp - t.hp) * 0.15;
      if (s > bestDmg) { bestDmg = s; bestTarget = t; }
    }
    if (bestTarget) score += 30 + bestDmg;
    else {
      const nearest = Math.min(...heroes().map(h => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
      score += -nearest * 2.2;
    }
    score += rnd() * 1.5;
    if (!best || score > best.score) best = { tile, target: bestTarget, score };
  }
  if (best && (best.tile.x !== u.x || best.tile.y !== u.y)) {
    const path = pathTo(u, best.tile.x, best.tile.y);
    if (path) {
      sfx.move();
      for (const step of path.slice(1)) { await tweenUnit(u, step.x, step.y, 120); u.x = step.x; u.y = step.y; }
    }
  }
  refreshQueue();
  const maxR = u.maxR + rangeBonus(u);
  const targets = targetsFrom(u, u.x, u.y, u.minR, maxR, 'hero');
  if (targets.length) {
    targets.sort((a, b) => (forecast(u, b).hi + (forecast(u, b).kills ? 40 : 0)) - (forecast(u, a).hi + (forecast(u, a).kills ? 40 : 0)));
    strike(u, targets[0]);
    await wait(460);
  } else if (u.cls === 'bulwark') {
    u.anchored = true;
    addFloater(u.x, u.y, '⚓ anchored', '#c4a8ff', 15);
    log('<b>' + u.name + '</b> anchors itself. Gravity will not move it.');
    sfx.anchor();
    await wait(380);
  } else {
    await wait(260);
  }
  refreshQueue();
}

/* ---------------- battle setup & overlays ---------------- */
function startBattle(missionIdx, diffIdx, seed) {
  S.missionIdx = missionIdx; S.diffIdx = diffIdx;
  seedRng(seed || (Date.now() % 1000000000));
  const m = MISSIONS[missionIdx];
  S.terrain = m.map.map(row => row.split(''));
  S.wells = m.wells.map(w => ({ ...w }));
  S.units = [];
  for (const [cls, x, y] of m.heroes) S.units.push(makeUnit(cls, 'hero', x, y));
  for (const [cls, x, y] of m.foes) S.units.push(makeUnit(cls, 'foe', x, y));
  S.round = 1; S.queue = []; S.qIndex = -1; S.active = null;
  S.mode = 'idle'; S.moved = false; S.busy = false;
  S.particles = []; S.floaters = []; S.projectiles = [];
  S.stats = { kills: 0, losses: 0 };
  S.startedAt = Date.now();
  S.screen = 'playing';
  $('log').innerHTML = '';
  $('overlay').classList.add('hidden');
  log('<b>' + m.title + '</b> — ' + m.brief);
  log('Blue tiles: movement. Red tiles: strike range. <span class="grav">Violet arrows</span>: where gravity will drag each unit.');
  refreshTop();
  startRound();
}
function endBattle(won) {
  S.screen = 'over'; S.active = null; S.mode = 'idle';
  S.moveTiles.clear(); S.targetTiles.clear();
  refreshTop(); refreshQueue(); renderActions();
  if (won) { sfx.win(); banner('VICTORY', 'the field is yours — for one orbit', 2200); }
  else { sfx.lose(); banner('DEFEAT', 'the wells keep what they take', 2200); }
  const secs = Math.round((Date.now() - S.startedAt) / 1000);
  const next = S.missionIdx + 1 < MISSIONS.length;
  setTimeout(() => {
    showSheet(
      '<div class="kicker">' + MISSIONS[S.missionIdx].title + ' · ' + DIFFS[S.diffIdx].name + '</div>' +
      '<h2 class="title" style="font-size:42px">' + (won ? 'VICTORY' : 'DEFEAT') + '</h2>' +
      '<p class="tagline">' + (won
        ? 'The Hollow Choir is scattered and the wells go quiet — until the next perihelion.'
        : 'Your company is dragged into the dark between the wells. Anchor earlier. Bait the pull. Try again.') + '</p>' +
      '<div class="end-stats">' +
      '<div><label>Rounds</label><strong>' + S.round + '</strong></div>' +
      '<div><label>Foes felled</label><strong>' + S.stats.kills + '</strong></div>' +
      '<div><label>Heroes lost</label><strong>' + S.stats.losses + '</strong></div>' +
      '<div><label>Heroes standing</label><strong>' + heroes().length + ' / 5</strong></div>' +
      '<div><label>Time</label><strong>' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + '</strong></div></div>' +
      '<div class="cta">' +
      (won && next ? '<button class="primary" id="ov-next">Next mission →</button>' : '') +
      '<button class="' + (won && next ? '' : 'primary') + '" id="ov-retry">Play again</button>' +
      '<button id="ov-menu">Mission select</button></div>'
    );
    const n = $('ov-next'); if (n) n.onclick = () => startBattle(S.missionIdx + 1, S.diffIdx);
    $('ov-retry').onclick = () => startBattle(S.missionIdx, S.diffIdx);
    $('ov-menu').onclick = showMenu;
  }, 1500);
}
function showSheet(html) {
  const ov = $('overlay');
  ov.innerHTML = '<div class="sheet">' + html + '</div>';
  ov.classList.remove('hidden');
}
function showMenu() {
  S.screen = 'menu';
  /* a living board behind the menu */
  if (!S.units.length) {
    const m = MISSIONS[0];
    S.terrain = m.map.map(r => r.split('')); S.wells = m.wells.map(w => ({ ...w }));
    S.units = [];
    for (const [cls, x, y] of m.heroes) S.units.push(makeUnit(cls, 'hero', x, y));
    for (const [cls, x, y] of m.foes) S.units.push(makeUnit(cls, 'foe', x, y));
    S.queue = [...S.units].sort((a, b) => b.spd - a.spd);
    refreshQueue(); unitCard(S.units[0]); renderActions(); refreshTop();
  }
  const missionCards = MISSIONS.map((m, i) =>
    '<button class="pick' + (i === S.missionIdx ? ' selected' : '') + '" data-mission="' + i + '">' +
    '<b>' + m.title + '</b><span>' + m.brief + '</span></button>').join('');
  const diffCards = DIFFS.map((d, i) =>
    '<button class="pick' + (i === S.diffIdx ? ' selected' : '') + '" data-diff="' + i + '">' +
    '<b>' + d.name + '</b><span>' + d.text + '</span></button>').join('');
  showSheet(
    '<div class="kicker">a turn-based tactics game of falling orbits</div>' +
    '<h2 class="title">PERIHELION</h2>' +
    '<p class="tagline">Two gravity wells bend the battlefield. At the end of every round the pull drags ' +
    'every unanchored unit one tile toward its nearest well — hero and monster alike. ' +
    'Command five heroes, read the violet arrows, and let gravity break the enemy line for you.</p>' +
    '<h3>Mission</h3><div class="pick-row">' + missionCards + '</div>' +
    '<h3>Difficulty</h3><div class="pick-row">' + diffCards + '</div>' +
    '<h3>How to play</h3><div class="how-grid">' +
    '<div><b>Turn order</b> — fastest first, shown at left. On your hero\'s turn: move, then strike, use an ability, anchor, or wait.</div>' +
    '<div><b>The pull</b> — when the queue empties, every unanchored unit slides one tile toward its nearest well. Blocked slides deal 2 collision damage. Violet arrows preview every slide.</div>' +
    '<div><b>Anchor ⚓</b> — ends the turn, +2 defence, immune to the next pull. Hold a bridge. Refuse the tide.</div>' +
    '<div><b>Terrain</b> — groves give +2 defence, highland +1 range and +2 damage for ranged units, starforges heal 3 each round. Void and wells cannot be entered.</div>' +
    '<div><b>Company</b> — Bram the Vanguard shoves and stuns, Sella pierces lines, Odric never misses with Deadeye, Wren mends, Cato detonates cinder novas.</div>' +
    '<div><b>Controls</b> — click to select, move and strike; WASD/arrows + Enter; Tab cycles heroes; 1–5 trigger actions; Space waits; Esc cancels.</div>' +
    '</div>' +
    '<div class="cta"><button class="primary" id="ov-start">Begin the battle</button></div>'
  );
  document.querySelectorAll('[data-mission]').forEach(b => b.onclick = () => { S.missionIdx = +b.dataset.mission; sfx.select(); showMenu(); });
  document.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { S.diffIdx = +b.dataset.diff; sfx.select(); showMenu(); });
  $('ov-start').onclick = () => startBattle(S.missionIdx, S.diffIdx);
}
function showHelp() {
  const wasPlaying = S.screen === 'playing';
  showSheet(
    '<div class="kicker">field manual</div><h2 class="title" style="font-size:36px">HOW TO PLAY</h2>' +
    '<div class="how-grid" style="margin-top:16px">' +
    '<div><b>Your turn</b> — the active hero is ringed in gold. Blue tiles are movement (groves and highland cost 2), red tiles are strike range. Click a blue tile to move, then click a foe in range to strike — or strike first and forgo moving.</div>' +
    '<div><b>Abilities</b> — each hero has one, on a cooldown shown in the action list. Aim with the mouse; Esc cancels aiming.</div>' +
    '<div><b>Gravity</b> — after the last unit in the queue acts, every unanchored unit slides one tile toward its nearest well (diagonals included). If the landing tile is blocked, it takes 2 collision damage instead. The violet arrow on each unit previews its slide — use it to shove foes out of cover or pull them into range.</div>' +
    '<div><b>Anchor</b> — spend the turn to hold position: +2 defence and no slide. Bulwarks anchor on their own; the Warden slams every third round.</div>' +
    '<div><b>Forecast</b> — hover a foe while aiming to see damage, crit and whether the blow kills.</div>' +
    '<div><b>Winning</b> — rout the Hollow Choir (destroy the Warden in mission III). Lose all five heroes and the wells keep them.</div>' +
    '</div><div class="cta"><button class="primary" id="ov-close">' + (wasPlaying ? 'Back to battle' : 'Back') + '</button></div>'
  );
  $('ov-close').onclick = () => { if (wasPlaying) $('overlay').classList.add('hidden'); else showMenu(); };
}

/* ---------------- action panel ---------------- */
function renderActions() {
  const box = $('actions');
  const u = S.active;
  if (S.screen !== 'playing' || !u || u.side !== 'hero') {
    box.innerHTML = '<h2>Actions</h2><p class="panel-note">' +
      (S.screen === 'playing' ? 'The enemy is moving…' : 'Start a battle to command your company.') + '</p>';
    return;
  }
  const c = CLASSES[u.cls];
  const foesInRange = targetsFrom(u, u.x, u.y, u.minR, u.maxR + rangeBonus(u), 'foe').length;
  const abilityReady = u.cd === 0 && abilityTargets(u).length > 0;
  const btn = (n, id, title, sub, disabled, extra) =>
    '<button class="action-btn' + (S.mode === id ? ' armed' : '') + '" data-action="' + id + '"' + (disabled ? ' disabled' : '') + '>' +
    '<span class="a-key">' + n + '</span><span class="a-main"><b>' + title + '</b><span>' + sub + '</span></span>' +
    (extra ? '<span class="a-cd">' + extra + '</span>' : '') + '</button>';
  box.innerHTML = '<h2>' + u.name + ' — actions</h2>' +
    btn(1, 'move', 'Move', S.moved ? 'already moved this turn' : 'up to ' + u.move + ' tiles (blue)', S.moved) +
    btn(2, 'attack', 'Strike', foesInRange ? foesInRange + ' foe' + (foesInRange === 1 ? '' : 's') + ' in range ' + u.minR + '–' + (u.maxR + rangeBonus(u)) : 'no foe in range ' + u.minR + '–' + (u.maxR + rangeBonus(u)), !foesInRange) +
    btn(3, 'ability', c.ability, c.abilityText, !abilityReady, u.cd > 0 ? 'cd ' + u.cd : '') +
    btn(4, 'anchor', 'Anchor ⚓', 'hold position: +2 defence, immune to the pull', false) +
    btn(5, 'wait', 'Wait', 'end turn and let gravity decide', false);
  box.querySelectorAll('[data-action]').forEach(b => b.onclick = () => chooseAction(b.dataset.action));
}
function chooseAction(id) {
  if (S.busy || !S.active || S.active.side !== 'hero') return;
  sfx.select();
  if (id === 'anchor') { playerAnchor(); return; }
  if (id === 'wait') { playerWait(); return; }
  S.mode = S.mode === id ? 'idle' : id;
  computeHighlights();
  renderActions();
}

/* ---------------- input ---------------- */
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * COLS);
  const y = Math.floor((e.clientY - r.top) / r.height * ROWS);
  return inBoard(x, y) ? { x, y } : null;
}
function hideForecast() { $('forecast').classList.add('hidden'); }
function showForecast(u, t, e) {
  const f = forecast(u, t);
  const el = $('forecast');
  el.innerHTML = '<b>' + u.name + ' → ' + t.name + '</b><br>Damage <b>' + f.lo + '–' + f.hi + '</b>' +
    ' · crit ' + f.crit + ' (10%)<br>' + t.name + ' HP ' + t.hp + ' · defence ' + defenceOf(t) +
    (f.kills ? '<br><span class="bad">This blow can kill.</span>' : '') +
    (terrainAt(t.x, t.y) === 'g' ? '<br><span class="good">Target is sheltered by a grove.</span>' : '');
  const wrap = $('board-wrap').getBoundingClientRect();
  el.style.left = clamp(e.clientX - wrap.left + 16, 8, wrap.width - 260) + 'px';
  el.style.top = clamp(e.clientY - wrap.top + 14, 8, wrap.height - 130) + 'px';
  el.classList.remove('hidden');
}
async function activateTile(x, y) {
  if (S.screen !== 'playing' || S.busy) return;
  const u = S.active;
  const clicked = unitAt(x, y);
  if (!u || u.side !== 'hero') { if (clicked) unitCard(clicked); return; }
  if (S.mode === 'ability') {
    const aim = abilityTargets(u).find(a => a.x === x && a.y === y);
    if (aim) { await playerAbility(aim); return; }
  }
  if (clicked && clicked.side === 'foe') {
    const d = dist(u, clicked);
    if (d >= u.minR && d <= u.maxR + rangeBonus(u)) { await playerAttack(clicked); return; }
    unitCard(clicked);
    log('<b>' + clicked.name + '</b> is out of ' + u.name + '\'s range (' + u.minR + '–' + (u.maxR + rangeBonus(u)) + '). Move closer first.');
    return;
  }
  if (clicked && clicked.side === 'hero' && clicked !== u) { unitCard(clicked); return; }
  if (!S.moved && S.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) { await playerMoveTo(x, y); return; }
  unitCard(u);
}
canvas.addEventListener('click', (e) => {
  const t = tileFromEvent(e);
  if (t) { S.cursor = t; activateTile(t.x, t.y); }
});
canvas.addEventListener('mousemove', (e) => {
  const t = tileFromEvent(e);
  S.hover = t;
  const u = S.active;
  if (t && u && u.side === 'hero' && !S.busy) {
    const foe = unitAt(t.x, t.y);
    if (foe && foe.side === 'foe' && dist(u, foe) >= u.minR && dist(u, foe) <= u.maxR + rangeBonus(u)) { showForecast(u, foe, e); return; }
  }
  hideForecast();
});
canvas.addEventListener('mouseleave', () => { S.hover = null; hideForecast(); });
document.addEventListener('keydown', (e) => {
  if (S.screen !== 'playing') return;
  const k = e.key.toLowerCase();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    e.preventDefault();
    S.cursor.x = clamp(S.cursor.x + moves[k][0], 0, COLS - 1);
    S.cursor.y = clamp(S.cursor.y + moves[k][1], 0, ROWS - 1);
    const u = unitAt(S.cursor.x, S.cursor.y);
    if (u) unitCard(u);
  } else if (k === 'enter') { e.preventDefault(); activateTile(S.cursor.x, S.cursor.y); }
  else if (k === 'escape') { S.mode = 'idle'; hideForecast(); renderActions(); }
  else if (k === ' ') { e.preventDefault(); if (!S.busy && S.active && S.active.side === 'hero') playerWait(); }
  else if (k === 'tab') {
    e.preventDefault();
    const hs = heroes();
    if (hs.length) { const cur = hs.findIndex(h => h.x === S.cursor.x && h.y === S.cursor.y); const n = hs[(cur + 1) % hs.length]; S.cursor = { x: n.x, y: n.y }; unitCard(n); }
  }
  else if (['1', '2', '3', '4', '5'].includes(k)) chooseAction(['move', 'attack', 'ability', 'anchor', 'wait'][+k - 1]);
});
$('btn-help').onclick = showHelp;
$('btn-restart').onclick = () => { if (S.screen === 'playing' || S.screen === 'over') startBattle(S.missionIdx, S.diffIdx); };
$('btn-sound').onclick = () => { S.sound = !S.sound; $('btn-sound').textContent = 'Sound: ' + (S.sound ? 'on' : 'off'); };

/* ---------------- effects ---------------- */
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function tweenUnit(u, tx, ty, ms) {
  return new Promise(resolve => {
    const sx = u.px, sy = u.py, ex = tx * TILE, ey = ty * TILE, t0 = performance.now();
    (function step(now) {
      const p = clamp((now - t0) / ms, 0, 1);
      const e = 1 - Math.pow(1 - p, 2);
      u.px = sx + (ex - sx) * e;
      u.py = sy + (ey - sy) * e - Math.sin(p * Math.PI) * 7;
      if (p < 1) requestAnimationFrame(step);
      else { u.px = ex; u.py = ey; resolve(); }
    })(t0);
  });
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, sp = 0.6 + rnd() * 2.4;
    S.particles.push({ x: x * TILE + 40, y: y * TILE + 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.7, life: 1, color, r: 1.5 + rnd() * 2.6 });
  }
}
function addFloater(x, y, text, color, size) {
  S.floaters.push({ x: x * TILE + 40, y: y * TILE + 14, text, color, size: size || 18, life: 1 });
}
function fireProjectile(from, to, color) {
  S.projectiles.push({ x: from.x * TILE + 40, y: from.y * TILE + 34, tx: to.x * TILE + 40, ty: to.y * TILE + 34, p: 0, color });
}

/* ---------------- rendering ---------------- */
function tileBase(x, y) {
  const t = terrainAt(x, y);
  const px = x * TILE, py = y * TILE;
  const checker = (x + y) % 2 === 0;
  let fill;
  if (t === 'v') fill = '#070912';
  else if (t === 'g') fill = checker ? '#23402e' : '#1f3829';
  else if (t === 'h') fill = checker ? '#4d3d26' : '#463823';
  else if (t === 'f') fill = checker ? '#4a3a1c' : '#42331a';
  else fill = checker ? '#2b3049' : '#272c42';
  ctx.fillStyle = fill;
  ctx.fillRect(px, py, TILE, TILE);
  /* speckle texture, stable per tile */
  for (let i = 0; i < 7; i++) {
    const hx = hash2(x * 10 + i, y), hy = hash2(x, y * 10 + i);
    ctx.fillStyle = t === 'v' ? 'rgba(200,210,255,' + (0.25 + hx * 0.6) + ')' : 'rgba(255,255,255,' + (0.02 + hx * 0.05) + ')';
    ctx.beginPath();
    ctx.arc(px + 6 + hx * 68, py + 6 + hy * 68, t === 'v' ? 1.3 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,12,22,.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  if (t === 'g') drawGrove(px, py, x, y);
  else if (t === 'h') drawHighland(px, py);
  else if (t === 'f') drawForge(px, py);
  else if (t === 'v') {
    ctx.strokeStyle = 'rgba(154,107,255,.35)';
    ctx.beginPath(); ctx.moveTo(px + 4, py + TILE - 10); ctx.lineTo(px + 30, py + 34); ctx.lineTo(px + 52, py + 52); ctx.lineTo(px + TILE - 6, py + 16); ctx.stroke();
  }
}
function drawGrove(px, py, x, y) {
  const trees = [[22, 52, 15], [46, 40, 19], [60, 60, 13]];
  for (const [ox, oy, r] of trees) {
    const sway = Math.sin(performance.now() / 1400 + hash2(x, y) * 6 + ox) * 1.4;
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(px + ox - 2, py + oy, 4, 12);
    ctx.fillStyle = '#2f6b3e';
    ctx.beginPath(); ctx.arc(px + ox + sway, py + oy - r * 0.5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3d8a50';
    ctx.beginPath(); ctx.arc(px + ox - r * 0.3 + sway, py + oy - r * 0.8, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,.5)';
    ctx.beginPath(); ctx.arc(px + ox + r * 0.25 + sway, py + oy - r * 0.95, 2.4, 0, Math.PI * 2); ctx.fill();
  }
}
function drawHighland(px, py) {
  ctx.fillStyle = '#6b5433';
  ctx.beginPath();
  ctx.moveTo(px + 8, py + 66); ctx.lineTo(px + 34, py + 24); ctx.lineTo(px + 52, py + 44); ctx.lineTo(px + 72, py + 66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#86683f';
  ctx.beginPath();
  ctx.moveTo(px + 34, py + 24); ctx.lineTo(px + 52, py + 44); ctx.lineTo(px + 40, py + 66); ctx.lineTo(px + 22, py + 66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e9e4d8';
  ctx.beginPath();
  ctx.moveTo(px + 34, py + 24); ctx.lineTo(px + 41, py + 35); ctx.lineTo(px + 34, py + 39); ctx.lineTo(px + 28, py + 34); ctx.closePath(); ctx.fill();
}
function drawForge(px, py) {
  const pulse = 0.65 + Math.sin(performance.now() / 500) * 0.3;
  ctx.strokeStyle = 'rgba(232,179,75,' + pulse + ')';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(px + 40, py + 40, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(px + 40, py + 40, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffdf8e';
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✦', px + 40, py + 41);
}
function drawWell(w, now) {
  const cx = w.x * TILE + 40, cy = w.y * TILE + 40;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58);
  glow.addColorStop(0, 'rgba(255,246,216,.95)');
  glow.addColorStop(0.25, 'rgba(232,179,75,.75)');
  glow.addColorStop(0.55, 'rgba(154,107,255,.4)');
  glow.addColorStop(1, 'rgba(154,107,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = 'rgba(196,168,255,' + (0.85 - ring * 0.22) + ')';
    ctx.lineWidth = 3 - ring * 0.6;
    ctx.beginPath();
    const r = 15 + ring * 10;
    const a0 = now / (620 + ring * 260) + ring * 2.1;
    ctx.ellipse(cx, cy, r * 1.25, r * 0.62, -0.35, a0, a0 + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath(); ctx.arc(cx, cy, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,223,142,.95)';
  ctx.font = 'bold 10px Avenir Next, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('GRAVITY WELL', cx, cy + 36);
}
function drawPullArrow(u) {
  if (u.anchored || !u.alive) return;
  const dest = pullDestination(u);
  const cx = u.px + 40, cy = u.py + 40;
  if (!dest) {
    ctx.fillStyle = 'rgba(255,93,108,.95)';
    ctx.font = 'bold 15px Avenir Next, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠', cx + 27, cy - 24);
    return;
  }
  const dx = dest.x - u.x, dy = dest.y - u.y;
  const ang = Math.atan2(dy, dx);
  const ax = cx + Math.cos(ang) * 30, ay = cy + Math.sin(ang) * 30;
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(154,107,255,.95)';
  ctx.strokeStyle = 'rgba(10,8,24,.7)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(9, 0); ctx.lineTo(-4, -6.5); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6.5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawUnit(u, now) {
  const c = CLASSES[u.cls];
  const bob = Math.sin(now / 620 + u.id * 1.7) * 1.6;
  let cx = u.px + 40, cy = u.py + 42 + bob;
  if (u.lunge > 0) { cx += u.lungeDir.x * u.lunge * 13; cy += u.lungeDir.y * u.lunge * 13; u.lunge = Math.max(0, u.lunge - 0.07); }
  const hero = u.side === 'hero';
  /* shadow + team ring */
  ctx.fillStyle = 'rgba(0,0,0,.38)';
  ctx.beginPath(); ctx.ellipse(u.px + 40, u.py + 68, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hero ? 'rgba(87,168,255,.9)' : 'rgba(255,93,108,.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(u.px + 40, u.py + 68, 25, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (u === S.active) {
    const pulse = 30 + Math.sin(now / 240) * 3.4;
    ctx.strokeStyle = 'rgba(232,179,75,.95)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(u.px + 40, u.py + 40, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffdf8e';
    ctx.beginPath();
    const ay = u.py - 4 + Math.sin(now / 240) * 3;
    ctx.moveTo(u.px + 40, ay + 11); ctx.lineTo(u.px + 31, ay); ctx.lineTo(u.px + 49, ay); ctx.closePath(); ctx.fill();
  }
  const big = u.cls === 'warden' || u.cls === 'bulwark';
  const s = big ? 1.22 : 1;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  if (u.flash > 0) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 22 * u.flash; u.flash = Math.max(0, u.flash - 0.06); }
  /* cloak / body */
  const bodyGrad = ctx.createLinearGradient(0, -26, 0, 26);
  bodyGrad.addColorStop(0, c.color);
  bodyGrad.addColorStop(1, hero ? '#1d2a4a' : '#3d1626');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.quadraticCurveTo(19, -18, 16, 8);
  ctx.quadraticCurveTo(14, 24, 7, 26);
  ctx.lineTo(-7, 26);
  ctx.quadraticCurveTo(-14, 24, -16, 8);
  ctx.quadraticCurveTo(-19, -18, 0, -25);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,20,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
  /* belt + emblem */
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.fillRect(-13, 8, 26, 5);
  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(c.glyph, 0, -2);
  /* head */
  ctx.fillStyle = hero ? '#f2c99a' : '#c9b8a8';
  ctx.beginPath(); ctx.arc(0, -29, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,20,.5)'; ctx.stroke();
  /* helm / hood crest per side */
  ctx.fillStyle = hero ? '#e8b34b' : '#2a2f45';
  ctx.beginPath(); ctx.arc(0, -32, 10.5, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
  if (!hero) { /* horns */
    ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -35); ctx.quadraticCurveTo(-17, -42, -15, -50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -35); ctx.quadraticCurveTo(17, -42, 15, -50); ctx.stroke();
  } else {
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.quadraticCurveTo(5, -42, 2, -38); ctx.lineTo(-3, -38); ctx.quadraticCurveTo(-4, -45, 0, -52); ctx.fill();
  }
  /* eyes */
  ctx.fillStyle = hero ? '#20263c' : '#ff5d6c';
  ctx.beginPath(); ctx.arc(-3.6, -29, 1.5, 0, Math.PI * 2); ctx.arc(3.6, -29, 1.5, 0, Math.PI * 2); ctx.fill();
  /* weapon by class */
  ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const wx = hero ? 17 : -17, dir = hero ? 1 : -1;
  ctx.beginPath();
  if (u.cls === 'arbalist' || u.cls === 'spitter') { ctx.moveTo(wx, -8); ctx.lineTo(wx + dir * 13, -16); ctx.moveTo(wx + dir * 13, -16); ctx.lineTo(wx + dir * 8, -4); }
  else if (u.cls === 'mender' || u.cls === 'pyre') { ctx.moveTo(wx, 18); ctx.lineTo(wx + dir * 4, -26); }
  else if (u.cls === 'lancer' || u.cls === 'stinger') { ctx.moveTo(wx - dir * 4, 16); ctx.lineTo(wx + dir * 12, -30); }
  else { ctx.moveTo(wx, 12); ctx.lineTo(wx + dir * 10, -20); }
  ctx.stroke();
  if (u.cls === 'vanguard' || u.cls === 'bulwark' || u.cls === 'warden') {
    ctx.fillStyle = hero ? '#35507e' : '#4a2440';
    ctx.beginPath();
    ctx.moveTo(-dir * 15, -16); ctx.lineTo(-dir * 25, -12); ctx.lineTo(-dir * 24, 8); ctx.lineTo(-dir * 15, 18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  if (u.cls === 'mender' || u.cls === 'pyre') {
    ctx.fillStyle = u.cls === 'mender' ? '#7ee08a' : '#ff8a5c';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(wx + dir * 4, -30, 5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  /* name + hp */
  ctx.font = 'bold 11px Avenir Next, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,10,20,.72)';
  const label = u.name;
  const w = ctx.measureText(label).width + 10;
  ctx.beginPath(); ctx.roundRect(u.px + 40 - w / 2, u.py + 1, w, 15, 5); ctx.fill();
  ctx.fillStyle = hero ? '#cfe4ff' : '#ffc9ce';
  ctx.fillText(label, u.px + 40, u.py + 12);
  const pct = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(8,10,20,.8)';
  ctx.beginPath(); ctx.roundRect(u.px + 14, u.py + 71, 52, 7, 3.5); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#7ee08a' : pct > 0.25 ? '#e8b34b' : '#ff5d6c';
  if (pct > 0) { ctx.beginPath(); ctx.roundRect(u.px + 15, u.py + 72, 50 * pct, 5, 2.5); ctx.fill(); }
  ctx.font = 'bold 10px Avenir Next, sans-serif'; ctx.fillStyle = '#fff';
  ctx.fillText(Math.max(0, u.hp) + '', u.px + 40, u.py + 77.5);
  if (u.anchored) {
    ctx.font = '15px Avenir Next, sans-serif';
    ctx.fillText('⚓', u.px + 66, u.py + 20);
  }
  if (u.stunned) {
    ctx.fillStyle = '#ffdf8e'; ctx.font = 'bold 14px Avenir Next, sans-serif';
    ctx.fillText('✦', u.px + 14, u.py + 20);
  }
}
function drawHighlights(now) {
  const u = S.active;
  if (S.screen !== 'playing' || !u || u.side !== 'hero' || S.busy) return;
  if (S.mode !== 'attack' && S.mode !== 'ability') {
    for (const t of S.moveTiles.values()) {
      if (t.x === u.x && t.y === u.y) continue;
      ctx.fillStyle = 'rgba(87,168,255,.30)';
      ctx.beginPath(); ctx.roundRect(t.x * TILE + 5, t.y * TILE + 5, TILE - 10, TILE - 10, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(140,195,255,.75)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = 'rgba(220,238,255,.9)';
      ctx.beginPath(); ctx.arc(t.x * TILE + 40, t.y * TILE + 40, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (S.mode === 'ability') {
    for (const a of abilityTargets(u)) {
      ctx.fillStyle = u.cls === 'mender' ? 'rgba(126,224,138,.38)' : 'rgba(255,138,92,.42)';
      ctx.beginPath(); ctx.roundRect(a.x * TILE + 3, a.y * TILE + 3, TILE - 6, TILE - 6, 10); ctx.fill();
      ctx.strokeStyle = '#ffdf8e'; ctx.lineWidth = 2.4; ctx.stroke();
    }
  } else {
    for (const t of S.targetTiles.values()) {
      const foe = unitAt(t.x, t.y);
      if (!foe || foe.side !== 'foe') continue;
      const pulse = 0.5 + Math.sin(now / 200) * 0.22;
      ctx.fillStyle = 'rgba(255,93,108,' + pulse * 0.55 + ')';
      ctx.beginPath(); ctx.roundRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6, 10); ctx.fill();
      ctx.strokeStyle = '#ff5d6c'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
      const cx = t.x * TILE + 40, cy = t.y * TILE + 40;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 15, cy);
      ctx.moveTo(cx, cy - 15); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 15);
      ctx.stroke();
    }
  }
  /* hovered move path */
  const hov = S.hover || S.cursor;
  if (hov && !S.moved && S.moveTiles.has(key(hov.x, hov.y)) && !(hov.x === u.x && hov.y === u.y)) {
    const path = pathTo(u, hov.x, hov.y);
    if (path) {
      ctx.strokeStyle = 'rgba(255,223,142,.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((p, i) => { const px = p.x * TILE + 40, py = p.y * TILE + 40; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.stroke();
    }
  }
}
function render(now) {
  ctx.save();
  if (S.shake > 0.2) {
    ctx.translate((rnd() - 0.5) * S.shake, (rnd() - 0.5) * S.shake);
    S.shake *= 0.86;
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) tileBase(x, y);
  for (const w of S.wells) drawWell(w, now);
  drawHighlights(now);
  /* cursor */
  if (S.screen === 'playing') {
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]); ctx.lineDashOffset = -now / 40;
    ctx.strokeRect(S.cursor.x * TILE + 2.5, S.cursor.y * TILE + 2.5, TILE - 5, TILE - 5);
    ctx.setLineDash([]);
  }
  const sorted = S.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(u, now);
  if (S.screen === 'playing') for (const u of sorted) drawPullArrow(u);
  /* projectiles */
  S.projectiles = S.projectiles.filter(p => p.p < 1);
  for (const p of S.projectiles) {
    p.p = Math.min(1, p.p + 0.055);
    const x = p.x + (p.tx - p.x) * p.p;
    const y = p.y + (p.ty - p.y) * p.p - Math.sin(p.p * Math.PI) * 34;
    ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = p.color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (p.tx - p.x) * 0.07, y - (p.ty - p.y) * 0.07 + 6); ctx.stroke();
  }
  /* particles */
  S.particles = S.particles.filter(p => p.life > 0);
  for (const p of S.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.028;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  /* floaters */
  S.floaters = S.floaters.filter(f => f.life > 0);
  for (const f of S.floaters) {
    f.y -= 0.75; f.life -= 0.016;
    ctx.globalAlpha = clamp(f.life * 1.4, 0, 1);
    ctx.font = '800 ' + f.size + 'px Avenir Next, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,20,.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (S.bannerTimer && now > S.bannerTimer) { $('banner').classList.add('hidden'); S.bannerTimer = 0; }
  requestAnimationFrame(render);
}

/* ---------------- boot & screenshot staging ---------------- */
function stageShot(kind) {
  /* Deterministic staged states so screenshots show the real game at its best. */
  S.sound = false;
  S.frozen = kind !== 'end';
  if (kind === 'menu') { showMenu(); return; }
  startBattle(kind === 'end' ? 2 : 0, 1, 20261213);
  if (kind === 'play' || kind === 'gravity') {
    /* mid-battle: some wounds, lines closed, one hero anchored */
    const byCls = (cls, side) => S.units.find(u => u.cls === cls && u.side === side);
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = x * TILE; u.py = y * TILE; if (hp) u.hp = hp; };
    place(byCls('vanguard', 'hero'), 4, 3, 24);
    place(byCls('lancer', 'hero'), 4, 5, 19);
    place(byCls('arbalist', 'hero'), 2, 4, 21);
    place(byCls('mender', 'hero'), 2, 2, 17);
    place(byCls('pyre', 'hero'), 3, 6, 22);
    place(byCls('husk', 'foe'), 7, 3, 13);
    place(S.units.filter(u => u.cls === 'husk')[1], 7, 5, 24);
    place(byCls('stinger', 'foe'), 5, 4, 11);
    place(byCls('spitter', 'foe'), 9, 3, 20);
    place(byCls('bulwark', 'foe'), 8, 4, 31);
    place(S.units.filter(u => u.cls === 'stinger')[1], 8, 6, 18);
    byCls('vanguard', 'hero').anchored = true;
    S.round = 3;
    S.queue = S.units.filter(u => u.alive).sort((a, b) => b.spd - a.spd);
    const lancer = byCls('lancer', 'hero');
    S.qIndex = S.queue.indexOf(lancer);
    S.active = lancer; S.moved = false; S.mode = 'idle'; S.busy = false;
    S.cursor = { x: 5, y: 4 }; S.hover = { x: 5, y: 6 };
    $('banner').classList.add('hidden'); S.bannerTimer = 0;
    computeHighlights(); refreshTop(); refreshQueue(); unitCard(lancer); renderActions();
    log('<b>Sella</b> can pierce the Stinger — and the pull will drag it off the starforge.');
    log('<span class="grav">Gravity pull</span> in ' + (S.queue.length - S.qIndex) + ' turns. Bram is anchored ⚓.');
    if (kind === 'gravity') banner('GRAVITY PULL', 'the wells take their due', 60000);
  }
  if (kind === 'end') {
    for (const f of foes()) { f.hp = 0; f.alive = false; }
    S.stats = { kills: 7, losses: 1 };
    const fallen = heroes()[4]; fallen.hp = 0; fallen.alive = false;
    S.startedAt = Date.now() - 384000;
    S.round = 6;
    endBattle(true);
  }
}
(function boot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  seedRng(7);
  if (shot) stageShot(shot);
  else showMenu();
  requestAnimationFrame(render);
})();
