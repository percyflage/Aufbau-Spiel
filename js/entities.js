// Spielzustand & Logik: Gebäude, Straßen, Lager & Träger, Berufe, Tiere, Natur, Essen, Effekte
(function () {
  const W = G.world, CFG = G.CFG;
  const st = (G.state = {
    res: {}, resRes: {}, builders: G.START_POP.builders,
    buildings: [], units: [], animals: [], particles: [], floaters: [],
    stats: { planted: 0, roads: 0, born: 0, eaten: 0, donkey: 0 }, birthT: 0, deerT: 0, dispatchT: 0, time: 0, nextId: 1, selected: null,
  });
  st.resInc = {};
  for (const k in G.RESOURCES) { st.res[k] = G.RESOURCES[k].start; st.resRes[k] = 0; st.resInc[k] = 0; st.stats[k] = 0; }
  const FOODS = Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].food);

  // ---------- Gebäude ----------
  G.canPlace = function (type, x, y) {
    const def = G.BUILDINGS[type];
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
      const tx = x + i, ty = y + j;
      const tt = W.inside(tx, ty) ? W.tiles[W.idx(tx, ty)] : 0;
      if (!W.inside(tx, ty) || !W.isExplored(tx, ty)) return false;
      if (def.terrain === 'mountain' ? tt !== 3 : def.terrain === 'coast' ? !(tt === 1 || tt === 2) || !W.waterNeighbor(tx, ty) : tt !== 2) return false;
      if (W.buildingAt[W.idx(tx, ty)] >= 0 || W.isRoad(tx, ty)) return false;
      const n = W.nature.get(W.idx(tx, ty)); if (n && n.kind !== 'bush') return false;
    }
    const [fx, fy] = frontTile({ x, y, size: def.size });
    if (!W.walkable(fx, fy)) return false; // Eingang muss frei sein
    const isl = W.islandAt(x, y);
    if (def.island && isl !== def.island) return false;
    if (st.hq && isl !== st.hq.isl && !kontorOf(isl)) return false; // fremde Insel erst mit Kontor
    return true;
  };
  const avail = k => st.res[k] - st.resRes[k];
  G.available = avail;
  G.isUnlocked = type => { const u = G.BUILDINGS[type].unlock; return !u || (u === 'citizens' && st.buildings.some(b => b.type === 'house' && b.tier === 2)); };
  G.canAfford = type => Object.entries(G.BUILDINGS[type].cost || {}).every(([k, v]) => avail(k) >= v);

  function addBuilding(type, x, y, state) {
    const def = G.BUILDINGS[type];
    const b = { id: st.nextId++, type, x, y, size: def.size, state, progress: state === 'done' ? 1 : 0,
      builder: null, worker: null, workerHome: false, produced: 0, status: '',
      isl: W.islandAt(x, y), bld: 0, out: 0, outRes: 0, inn: {}, innInc: {}, paused: false, tier: 1, unmet: 0, cloth: false, needT: 0, idle: 0, donk: 0, angle: 0, working: false, level: 1, alert: null };
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
      W.buildingAt[W.idx(x + i, y + j)] = b.id; W.nature.delete(W.idx(x + i, y + j));
    }
    st.buildings.push(b);
    if (state === 'done') W.reveal(x + def.size / 2, y + def.size / 2, def.sight);
    else W.reveal(x + 0.5, y + 0.5, 2);
    return b;
  }
  G.placeBuilding = function (type, x, y) {
    if (!G.canPlace(type, x, y) || !G.canAfford(type) || !G.isUnlocked(type)) return null;
    for (const [k, v] of Object.entries(G.BUILDINGS[type].cost)) { st.res[k] -= v; flow(k, v, 'c'); }
    const b = addBuilding(type, x, y, 'site');
    G.sfx('place'); dust(b, 10);
    return b;
  };
  G.initGame = function () {
    st.hq = addBuilding('hq', W.hqPos[0], W.hqPos[1], 'done');
    st.hq.idle = G.START_POP.residents;
    for (let i = 0; i < 6; i++) spawnDeer(true);
  };

  // ---------- Straßen ----------
  G.buildRoad = function (path) {
    let added = 0;
    for (const [x, y] of path) {
      if (!W.canRoad(x, y)) continue;
      const i = W.idx(x, y);
      if (!W.road[i]) { W.road[i] = 1; added++; W.nature.delete(i); }
    }
    if (added) {
      st.stats.roads += added; W.terrainDirty = true; G.sfx('place');
      const [x, y] = path[path.length >> 1], [wx, wy] = W.toWorld(x + 0.5, y + 0.5);
      st.floaters.push({ x: wx, y: wy - 10, text: `+${added} Straße`, col: '#f3e6c4', life: 1.6 });
    }
    return added;
  };

  function frontTile(b) { return [b.x + Math.floor(b.size / 2), b.y + b.size]; }
  function doorPoint(b) { return [b.x + b.size / 2, b.y + b.size - 0.05]; }
  function center(b) { return [b.x + b.size / 2, b.y + b.size / 2]; }
  G.buildingCenter = center;
  const isFrontTile = (x, y) => st.buildings.some(b => { const [fx, fy] = frontTile(b); return fx === x && fy === y; });
  const alive = b => st.buildings.includes(b);
  // Arbeitsbereich: eckiges Feld-Quadrat rund um das Gebäude
  const inRange = (b, x, y, R = G.BUILDINGS[b.type].workRadius) => x >= b.x - R && x < b.x + b.size + R && y >= b.y - R && y < b.y + b.size + R;
  const rangeTiles = function* (b, R = G.BUILDINGS[b.type].workRadius) {
    for (let y = b.y - R; y < b.y + b.size + R; y++) for (let x = b.x - R; x < b.x + b.size + R; x++) if (W.inside(x, y)) yield [x, y];
  };
  G.inRange = inRange;
  const dist = (a, b) => { const [ax, ay] = center(a), [bx, by] = center(b); return Math.hypot(ax - bx, ay - by); };

  // ---------- Figuren ----------
  function spawn(kind, b) {
    const [dx, dy] = doorPoint(b);
    const u = { id: st.nextId++, kind, x: dx, y: dy, path: [], face: 1, anim: 0, action: 'walk',
      carry: null, hidden: false, timer: 0, lastTile: -1, isl: b.isl };
    st.units.push(u);
    return u;
  }
  // Lauf zu einer Kachel (optional danach zu einem Punkt), dann Rückruf
  function walkTo(u, tx, ty, end, cb) {
    const p = W.findPath(Math.floor(u.x), Math.floor(u.y), tx, ty);
    if (!p) return false;
    u.path = p.map(([x, y]) => [x + 0.5, y + 0.5]);
    if (end) u.path.push(end);
    u.onArrive = cb; u.action = 'walk'; u.hidden = false;
    return true;
  }
  function enter(u, b, cb) { // Gebäude betreten
    const [fx, fy] = frontTile(b);
    return walkTo(u, fx, fy, doorPoint(b), () => { u.hidden = true; cb(); });
  }
  function removeUnit(u) { const i = st.units.indexOf(u); if (i >= 0) st.units.splice(i, 1); }
  const faceTo = (u, x, y) => { u.face = ((x - y) - (u.x - u.y)) >= 0 ? 1 : -1; };

  function moveUnit(u, dt) {
    if (!u.path.length) return;
    const onRoad = W.isRoad(Math.floor(u.x), Math.floor(u.y));
    let rest = CFG.UNIT_SPEED * (onRoad ? CFG.ROAD_SPEED : 1) * (u.kind === 'donkey' ? CFG.DONKEY_SPEED : 1) * dt;
    while (rest > 0 && u.path.length) {
      const [tx, ty] = u.path[0], dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
      const sdx = dx - dy; if (Math.abs(sdx) > 0.05) u.face = sdx > 0 ? 1 : -1;
      if (d <= rest) { u.x = tx; u.y = ty; u.path.shift(); rest -= d; }
      else { u.x += dx / d * rest; u.y += dy / d * rest; rest = 0; }
    }
    u.anim += dt * (onRoad ? 1.4 : 1);
    const ti = W.idx(Math.floor(u.x), Math.floor(u.y));
    if (ti !== u.lastTile) { u.lastTile = ti; W.reveal(u.x, u.y, u.kind === 'scout' ? CFG.SCOUT_SIGHT : CFG.UNIT_SIGHT); }
    if (!u.path.length && u.onArrive) { const cb = u.onArrive; u.onArrive = null; cb(); }
  }

  // ---------- Lager (Hauptquartier & Lagerhäuser) ----------
  const storages = () => st.buildings.filter(b => G.BUILDINGS[b.type].storage && b.state === 'done');
  // Wohnorte freier Bewohner: Lager und fertige Wohnhäuser
  const homes = () => st.buildings.filter(b => b.state === 'done' && (G.BUILDINGS[b.type].storage || G.BUILDINGS[b.type].house));
  const islOf = o => (o.isl != null ? o.isl : W.islandAt(Math.floor(o.x), Math.floor(o.y)));
  const nearestHome = (b, test = () => true) => { const i = islOf(b); return homes().filter(h => h.isl === i && test(h)).sort((a, c) => dist(a, b) - dist(c, b))[0]; };
  const nearestStorage = (b, test = () => true) => { const i = islOf(b); return storages().filter(h => h.isl === i && test(h)).sort((a, c) => dist(a, b) - dist(c, b))[0]; };
  const kontorOf = isl => st.buildings.find(b => b.type === 'kontor' && b.isl === isl);
  G.kontorOf = kontorOf;
  // Handwerker-Vorrat je Insel: Hauptinsel im Hauptquartier, ferne Insel im Kontor
  function builderPool(isl) {
    if (!st.hq || isl === st.hq.isl) return { n: () => st.builders, take: () => st.builders--, give: () => st.builders++, at: st.hq };
    const k = kontorOf(isl);
    return k && { n: () => k.bld, take: () => k.bld--, give: () => k.bld++, at: k };
  }
  const lvl = b => G.BUILDINGS[b.type].levels[b.level - 1];
  G.storageLevel = lvl;
  G.capacity = () => storages().reduce((a, b) => a + lvl(b).cap, 0);
  G.houseSlots = b => { const t = G.BUILDINGS.house.tiers[b.tier - 1]; return t.slots + (t.needs.find(n => n.bonus && b.ok && b.ok[n.k])?.bonus || 0); };
  G.isUnlockedTier3 = () => st.buildings.some(b => b.type === 'house' && b.tier === 3);
  G.popCap = () => storages().reduce((a, b) => a + lvl(b).house, 0) + st.buildings.reduce((a, b) => a + (b.type === 'house' && b.state === 'done' ? G.houseSlots(b) : 0), 0);
  const storeRoom = k => G.capacity() - st.res[k] - st.resInc[k];
  G.storeRoom = storeRoom;
  // Lager ausbauen: Kosten zahlen, dann baut ein Handwerker die nächste Stufe
  G.canUpgrade = b => { const d = G.BUILDINGS[b.type]; return d.levels && b.state === 'done' && !b.upgrading && b.level < d.levels.length; };
  G.upgradeStorage = function (b) {
    if (!G.canUpgrade(b)) return false;
    const cost = G.BUILDINGS[b.type].levels[b.level].cost;
    if (!Object.entries(cost).every(([k, v]) => avail(k) >= v)) return false;
    for (const [k, v] of Object.entries(cost)) st.res[k] -= v;
    b.upgrading = true; b.upProgress = 0; b.builder = null; b.status = 'Wartet auf einen Handwerker';
    G.sfx('place'); dust(b, 10);
    return true;
  };
  G.freeResidents = () => homes().reduce((a, b) => a + b.idle, 0);
  G.freeDonkeys = () => storages().reduce((a, b) => a + b.donk, 0);
  G.totalDonkeys = () => G.freeDonkeys() + st.units.filter(u => u.kind === 'donkey').length;
  G.allBuilders = () => st.builders + st.buildings.reduce((a, b) => a + (b.bld || 0), 0);
  G.population = () => G.freeResidents() + G.allBuilders() + st.units.filter(u => u.kind !== 'donkey').length + (st.ship ? st.ship.people + st.ship.builders : 0);
  G.waiting = k => st.buildings.reduce((a, b) => a + (G.BUILDINGS[b.type].produces === k ? b.out : 0), 0);
  // Figur kehrt zum nächsten Lager zurück und ist dort wieder frei
  function goStore(u, from) {
    const near = from || { x: u.x, y: u.y, size: 0 };
    if (u.isl == null) u.isl = islOf(near);
    const s = (u.kind === 'donkey' ? nearestStorage(near) : nearestHome(near)) || st.hq;
    const pool = u.kind === 'builder' && (builderPool(u.isl) || builderPool(st.hq.isl));
    const done = () => {
      removeUnit(u);
      const t = alive(s) ? s : st.hq;
      if (u.kind === 'donkey') t.donk++; else if (u.kind === 'builder') pool.give(); else t.idle++;
    };
    u.carry = null; u.load = 0; u.task = null;
    if (!enter(u, u.kind === 'builder' ? pool.at : s, done)) done();
  }

  // ---------- Bauen ----------
  function standNear(b) { // freie Nachbarkachel einer Baustelle
    const opts = [];
    for (let j = -1; j <= b.size; j++) for (let i = -1; i <= b.size; i++) {
      const x = b.x + i, y = b.y + j;
      if ((i >= 0 && i < b.size && j >= 0 && j < b.size) || !W.walkable(x, y)) continue;
      opts.push([x, y, (i === b.size ? 0 : 1) + (j === b.size ? 0 : 1) + Math.abs(i - j) * 0.1]);
    }
    opts.sort((a, c) => a[2] - c[2]);
    return opts[0];
  }
  function assignBuilder(b) {
    const pool = builderPool(b.isl); if (!pool || pool.n() <= 0) return;
    const u = spawn('builder', pool.at); u.carry = 'planks';
    const spot = standNear(b);
    if (!spot || !walkTo(u, spot[0], spot[1], null, () => startBuilding(u, b))) { removeUnit(u); return; }
    pool.take(); b.builder = u; b.status = 'Handwerker ist unterwegs';
  }
  function startBuilding(u, b) {
    u.carry = null; u.action = 'hammer'; u.timer = 0; u.site = b;
    faceTo(u, ...center(b));
    b.status = 'Wird gebaut';
  }
  function updateBuilder(u, dt) {
    const b = u.site; if (!b || u.action !== 'hammer') return;
    const before = Math.floor(u.timer / 0.45);
    u.timer += dt;
    if (Math.floor(u.timer / 0.45) !== before && before % 2 === 1) { G.sfx('hammer'); dust(b, 3); }
    if (b.upgrading) {
      b.status = 'Wird ausgebaut';
      b.upProgress = Math.min(1, b.upProgress + dt / CFG.UPGRADE_TIME);
      if (b.upProgress >= 1) {
        b.level++; b.upgrading = false; b.builder = null; u.site = null; b.status = '';
        G.sfx('done'); dust(b, 16); floatText(b, `Stufe ${b.level}!`, '#ffe38a');
        goStore(u, b);
      }
      return;
    }
    b.progress = Math.min(1, b.progress + dt / G.BUILDINGS[b.type].buildTime);
    if (b.progress >= 1) {
      const def = G.BUILDINGS[b.type];
      b.state = 'done'; b.status = def.storage ? 'Lager bereit' : def.job ? 'Fertig – wartet auf Bewohner' : ''; u.site = null;
      W.reveal(b.x + b.size / 2, b.y + b.size / 2, def.sight);
      G.sfx('done'); dust(b, 16); floatText(b, 'Fertig!', '#ffe38a');
      if (def.animal) for (let i = 0; i < def.animals; i++) spawnHerd(b);
      if (def.house) moveInto(b, def.tiers[0].slots);
      if (b.type === 'harbor' && !st.ship) createShip(b);
      goStore(u, b);
    }
  }

  // ---------- Bewohner ziehen ein ----------
  // Bewohner zieht ein und nimmt 1 Werkzeug mit. Rückgabe: Grund, falls es nicht geht
  function assignResident(b) {
    const s = nearestHome(b, o => o.idle > 0); if (!s) return 'worker';
    const needTool = !G.BUILDINGS[b.type].noTool;
    if (needTool && avail('tools') < 1) return 'tool';
    const u = spawn('resident', s);
    if (!enter(u, b, () => moveIn(u, b))) { removeUnit(u); return 'worker'; }
    s.idle--; if (needTool) st.res.tools--; u.tool = needTool; b.worker = u; b.status = 'Bewohner zieht ein';
    return null;
  }
  function moveIn(u, b) {
    const def = G.BUILDINGS[b.type];
    u.kind = def.job; u.home = b; u.job = 'rest'; u.timer = def.restTime; u.food = CFG.MEAL_INTERVAL;
    b.workerHome = true; b.status = JOBS[def.job].text.rest;
    G.sfx('done'); floatText(b, `${def.jobName} zieht ein!`, '#bfe7a0');
  }

  // ---------- Träger & Esel ----------
  // Quelle für Ware k: Betrieb mit abholbereiter Ware oder ein Lager mit Vorrat
  const FOOD_KEYS = Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].food);
  function findSource(k, near) {
    if (k === 'food') { // beliebige Nahrung: nächste Quelle
      let best = null;
      for (const f of FOOD_KEYS) { const s = findSource(f, near); if (s && (!best || dist(s.b, near) < dist(best.b, near))) best = s; }
      return best;
    }
    let best = null, bd = Infinity;
    const isl = islOf(near);
    for (const b of st.buildings) {
      if (G.BUILDINGS[b.type].produces !== k || b.out - b.outRes <= 0 || b.isl !== isl) continue;
      const d = dist(b, near); if (d < bd) { bd = d; best = { b, store: false, n: b.out - b.outRes }; }
    }
    if (avail(k) > 0) {
      const s = nearestStorage(near);
      if (s && dist(s, near) < bd) best = { b: s, store: true, n: avail(k) };
    }
    if (best) best.k = k;
    return best;
  }
  // Beginnt einen Transport von src nach dst. false = kein Träger frei
  function startTransport(src, dst, k, room, slot = k) {
    const ds = nearestStorage(src.b, o => o.donk > 0), rs = nearestHome(src.b, o => o.idle > 0);
    const useDonkey = ds && (!rs || dist(ds, src.b) <= dist(rs, src.b) + 4);
    const home = useDonkey ? ds : rs; if (!home) return false;
    const n = Math.max(1, Math.min(useDonkey ? CFG.DONKEY_LOAD : 1, src.n, room));
    const u = spawn(useDonkey ? 'donkey' : 'carrier', home);
    const [fx, fy] = frontTile(src.b);
    if (!walkTo(u, fx, fy, null, () => pickUp(u))) { removeUnit(u); return true; }
    if (useDonkey) home.donk--; else home.idle--;
    if (src.store) st.resRes[k] += n; else src.b.outRes += n;
    const toStore = !!(dst.b && G.BUILDINGS[dst.b.type].storage);
    if (toStore) st.resInc[k] += n; else if (dst.b) dst.b.innInc[slot] = (dst.b.innInc[slot] || 0) + n;
    u.task = { src, dst, k, n, toStore, slot };
    return true;
  }
  function pickUp(u) {
    const { src, dst, k, n } = u.task;
    let got = 0;
    if (src.store) { st.resRes[k] = Math.max(0, st.resRes[k] - n); got = Math.min(n, st.res[k]); st.res[k] -= got; }
    else if (alive(src.b)) { src.b.outRes = Math.max(0, src.b.outRes - n); got = Math.min(n, src.b.out); src.b.out -= got; }
    if (!got) {
      if (u.task.toStore) st.resInc[k] = Math.max(0, st.resInc[k] - n);
      else if (dst.b && alive(dst.b)) decInc(dst.b, u.task.slot, n);
      return goStore(u, src.b);
    }
    u.carry = k; u.load = got;
    if (!u.task.toStore) flow(k, got, 'c'); // geht an einen Verarbeiter = Verbrauch
    deliverTo(u, dst.b);
  }
  function deliverTo(u, b) {
    if (!b || !alive(b)) b = nearestStorage({ x: u.x, y: u.y, size: 0 }) || st.hq;
    const [fx, fy] = frontTile(b);
    if (!walkTo(u, fx, fy, null, () => drop(u, b))) drop(u, b);
  }
  function drop(u, b) {
    const { k, n } = u.task, got = u.load;
    if (!alive(b)) return deliverTo(u, null);
    if (G.BUILDINGS[b.type].storage) {
      st.res[k] += got;
      if (u.task.toStore) st.resInc[k] = Math.max(0, st.resInc[k] - n);
      else if (u.task.dst.b && alive(u.task.dst.b)) decInc(u.task.dst.b, u.task.slot, n);
    }
    else { const sl = u.task.slot; b.inn[sl] = (b.inn[sl] || 0) + got; decInc(b, sl, n); }
    G.sfx('click');
    goStore(u, b);
  }
  function decInc(b, slot, n) { b.innInc[slot] = Math.max(0, (b.innInc[slot] || 0) - n); }
  const fill = (c, k) => ((c.inn[k] || 0) + (c.innInc[k] || 0)) / G.BUILDINGS[c.type].inputs[k];
  // Verteilt Aufträge: zuerst Zutaten zu Verarbeitern, dann fertige Waren ins Lager
  function dispatch() {
    const needs = [];
    for (const c of st.buildings) {
      const def = G.BUILDINGS[c.type];
      if (c.state !== 'done' || !def.inputs || c.paused) continue;
      for (const k of Object.keys(def.inputs)) {
        const room = CFG.IN_BUFFER * def.inputs[k] - (c.inn[k] || 0) - (c.innInc[k] || 0);
        // Dringlichkeit: je leerer der Vorrat, desto wichtiger
        if (room > 0) needs.push({ need: true, c, k, room, prio: 1 - fill(c, k) / CFG.IN_BUFFER + (c.prio ? 2 : 0) });
      }
    }
    // Abholen fertiger Waren: je voller der Betrieb, desto wichtiger
    for (const p of st.buildings) {
      const k = G.BUILDINGS[p.type].produces, n = p.out - p.outRes;
      if (!k || k === 'donkey' || n <= 0) continue;
      const room = storeRoom(k);
      p.storeFull = room <= 0; if (p.storeFull) continue;
      needs.push({ need: false, p, k, n, room, prio: p.out / CFG.OUT_MAX + 0.05 + (p.prio ? 2 : 0) });
    }
    needs.sort((a, b) => b.prio - a.prio);
    for (const t of needs) {
      if (t.need) {
        const src = findSource(t.k, t.c); if (!src) continue;
        if (!startTransport(src, { b: t.c }, src.k, t.room, t.k)) continue;
      } else {
        const s = nearestStorage(t.p); if (!s) continue;
        if (!startTransport({ b: t.p, store: false, n: t.n }, { b: s }, t.k, t.room)) continue;
      }
    }
  }

  // ---------- Berufe ----------
  function nearestNature(b, test) {
    const [cx, cy] = center(b);
    let best = null, bd = Infinity;
    for (const n of W.nature.values()) {
      if (n.reserved || !test(n) || !inRange(b, n.x, n.y)) continue;
      const d = Math.hypot(n.x + 0.5 - cx, n.y + 0.5 - cy);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function spotNextTo(u, x, y) { // Nachbarfeld zum Arbeiten
    let best = null, bd = Infinity;
    for (const [dx, dy] of [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const sx = x + dx, sy = y + dy; if (!W.walkable(sx, sy)) continue;
      const n = W.nature.get(W.idx(sx, sy));
      const d = Math.hypot(sx - u.x, sy - u.y) + (n && n.state === 'tree' ? 3 : 0) + (dy === -1 ? 1 : 0);
      if (d < bd) { bd = d; best = [sx, sy]; }
    }
    return best && { tile: best, end: [best[0] + 0.5 + (x - best[0]) * 0.35, best[1] + 0.5 + (y - best[1]) * 0.35] };
  }
  const nearestAnimal = (b, test) => {
    const [cx, cy] = center(b);
    let best = null, bd = Infinity;
    for (const a of st.animals) {
      if (a.reserved || a.dead || !test(a) || !inRange(b, Math.floor(a.x), Math.floor(a.y))) continue;
      const d = Math.hypot(a.x - cx, a.y - cy); if (d < bd) { bd = d; best = a; }
    }
    return best;
  };

  const JOBS = (G.JOBS = {
    woodcutter: {
      action: 'chop', step: 0.4, sfx: 'chop',
      text: { rest: 'Holzfäller ruht sich aus', go: 'Geht zum Wald', work: 'Fällt einen Baum', back: 'Bringt Holz nach Hause', none: 'Keine Bäume in Reichweite' },
      find: b => nearestNature(b, n => n.kind === 'tree' && n.state === 'tree'),
      hit: (u, n) => { chips(n, ['#e4c48a', '#a8743f']); n.shake = 0.15; },
      finish: (u, n) => { n.state = 'falling'; n.t = 0; n.fallDir = u.face; G.sfx('fall'); return 'log'; },
    },
    stonecutter: {
      action: 'pick', step: 0.45, sfx: 'pick',
      text: { rest: 'Steinmetz ruht sich aus', go: 'Geht zu den Felsen', work: 'Schlägt Steine', back: 'Bringt Stein nach Hause', none: 'Keine Felsen in Reichweite' },
      find: b => nearestNature(b, n => n.kind === 'rock' && n.amount > 0),
      hit: (u, n) => chips(n, ['#d8dce0', '#8a919b']),
      finish: (u, n) => { n.amount--; if (n.amount <= 0) { W.nature.delete(W.idx(n.x, n.y)); dustAt(n.x, n.y, 10); } return 'stone'; },
    },
    fisher: {
      action: 'fish', step: 1.2, sfx: null,
      text: { rest: 'Fischer ruht sich aus', go: 'Geht zum Ufer', work: 'Angelt', back: 'Bringt Fisch nach Hause', none: 'Kein Ufer in Reichweite' },
      find(b) {
        const [cx, cy] = center(b), taken = new Set(st.units.filter(o => o.target && o.kind === 'fisher').map(o => o.target.key));
        let best = null, bd = Infinity;
        for (const [x, y] of rangeTiles(b)) {
          if (!W.walkable(x, y) || taken.has(W.idx(x, y))) continue;
          const wt = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).find(([wx, wy]) => W.isWater(wx, wy));
          if (!wt) continue;
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + (W.lakeCenter && Math.hypot(wt[0] - W.lakeCenter[0], wt[1] - W.lakeCenter[1]) < 5 ? -1 : 0);
          if (d < bd) { bd = d; best = { x, y, key: W.idx(x, y), water: wt }; }
        }
        return best;
      },
      stand: (u, t) => ({ tile: [t.x, t.y], end: [t.x + 0.5 + (t.water[0] - t.x) * 0.3, t.y + 0.5 + (t.water[1] - t.y) * 0.3] }),
      face: t => t.water,
      hit: (u, t) => { const [wx, wy] = W.toWorld(t.water[0] + 0.5, t.water[1] + 0.5); ripple(wx, wy); },
      finish: (u, t) => { const [wx, wy] = W.toWorld(t.water[0] + 0.5, t.water[1] + 0.5); ripple(wx, wy); ripple(wx, wy); G.sfx('splash'); return 'fish'; },
    },
    forester: {
      action: 'dig', step: 0.5, sfx: 'dig',
      text: { rest: 'Förster ruht sich aus', go: 'Sucht einen Platz für einen Baum', work: 'Pflanzt einen Baum', back: 'Geht nach Hause', none: 'Kein freier Platz in Reichweite' },
      find(b) {
        const [cx, cy] = center(b), opts = [];
        for (const [x, y] of rangeTiles(b)) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d < 1.5 || !plantable(x, y)) continue;
          let trees = 0; // lieber neben bestehendem Wald pflanzen
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (W.nature.get(W.idx(x + i, y + j))?.kind === 'tree') trees++;
          opts.push({ x, y, score: d * 0.4 - trees + Math.random() * 2.5 });
        }
        opts.sort((a, c) => a.score - c.score);
        return opts[0] || null;
      },
      start: u => { u.carry = 'sapling'; },
      hit: (u, t) => chips(t, ['#7a4d2a', '#5e3a1f']),
      finish(u, t) {
        u.carry = null;
        if (plantable(t.x, t.y)) {
          W.nature.set(W.idx(t.x, t.y), { kind: 'tree', x: t.x, y: t.y, v: Math.random() < 0.5 ? 3 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3), state: 'sapling', t: 0 });
          u.home.produced++; st.stats.planted++; floatText(u.home, '+1 Baum gepflanzt', '#bfe7a0', null, t);
        }
        return null;
      },
    },
    farmer: {
      step: 0.5, sfx: 'dig',
      text: { rest: 'Bauer ruht sich aus', go: 'Geht aufs Feld', back: 'Bringt Weizen zur Farm', none: 'Kein Platz für Felder – lass Platz um die Farm frei' },
      find(b) {
        const own = [...W.nature.values()].filter(n => n.kind === 'field' && n.owner === b.id && !n.reserved);
        const [cx, cy] = center(b), near = n => Math.hypot(n.x + 0.5 - cx, n.y + 0.5 - cy);
        const ripe = own.filter(n => n.state === 'ripe').sort((a, c) => near(a) - near(c))[0];
        if (ripe) return { task: 'harvest', n: ripe, x: ripe.x, y: ripe.y };
        const stub = own.find(n => n.state === 'stubble');
        if (stub) return { task: 'sow', n: stub, x: stub.x, y: stub.y };
        const all = [...W.nature.values()].filter(n => n.kind === 'field' && n.owner === b.id).length;
        if (all >= G.BUILDINGS[b.type].maxFields) return null;
        const opts = [];
        for (const [x, y] of rangeTiles(b)) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (fieldFree(x, y)) opts.push({ task: 'sow', n: null, x, y, d: d + Math.random() * 0.3 });
        }
        return opts.sort((a, c) => a.d - c.d)[0] || null;
      },
      stand: (u, t) => ({ tile: [t.x, t.y], end: [t.x + 0.5, t.y + 0.5] }),
      actionFor: t => (t.task === 'harvest' ? 'scythe' : 'dig'),
      workText: t => (t.task === 'harvest' ? 'Erntet Weizen' : 'Sät Weizen'),
      hit: (u, t) => chips(t, t.task === 'harvest' ? ['#f0d070', '#d8b048'] : ['#7a4d2a', '#a8743f']),
      finish(u, t) {
        if (t.task === 'harvest') { t.n.state = 'stubble'; t.n.t = 0; return 'wheat'; }
        if (t.n) { t.n.state = 'sown'; t.n.t = 0; }
        else if (fieldFree(t.x, t.y)) W.nature.set(W.idx(t.x, t.y), { kind: 'field', x: t.x, y: t.y, owner: u.home.id, state: 'sown', t: 0 });
        return null;
      },
    },
    hunter: {
      action: 'shoot', step: 0.6, sfx: 'pick',
      text: { rest: 'Jäger ruht sich aus', go: 'Pirscht sich an', work: 'Spannt den Bogen', back: 'Bringt Fleisch nach Hause', none: 'Kein Wild in Reichweite' },
      find: b => nearestAnimal(b, a => a.kind === 'deer' && W.isExplored(Math.floor(a.x), Math.floor(a.y))),
      stand(u, a) { // in 2–3 Feldern Abstand stehen bleiben
        let best = null, bd = Infinity;
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
          const x = Math.floor(a.x) + i, y = Math.floor(a.y) + j, d = Math.hypot(i, j);
          if (d < 1.5 || d > 3.2 || !W.walkable(x, y)) continue;
          const s = Math.hypot(x - u.x, y - u.y); if (s < bd) { bd = s; best = [x, y]; }
        }
        return best && { tile: best, end: [best[0] + 0.5, best[1] + 0.5] };
      },
      face: a => [a.x - 0.5, a.y - 0.5],
      hit(u, a) { const [x0, y0] = W.toWorld(u.x, u.y), [x1, y1] = W.toWorld(a.x, a.y); arrow(x0, y0 - 9, x1, y1 - 5); },
      finish(u, a) { a.dead = true; a.t = 0; G.sfx('fall'); return 'meat'; },
    },
    herder: {
      action: 'milk', step: 0.5, sfx: null,
      text: { rest: 'Hirte ruht sich aus', go: 'Geht zu den Kühen', work: 'Melkt eine Kuh', back: 'Bringt Milch nach Hause', none: 'Keine Kuh bereit' },
      find: b => nearestAnimal(b, a => a.owner === b.id && a.milkT <= 0),
      stand: (u, a) => spotNextTo(u, Math.floor(a.x), Math.floor(a.y)),
      face: a => [a.x - 0.5, a.y - 0.5],
      hit: (u, a) => chips({ x: a.x - 0.5, y: a.y - 0.5 }, ['#ffffff', '#e8e8e8']),
      finish: (u, a) => { a.milkT = 20; return 'milk'; },
    },
    shepherd: {
      action: 'milk', step: 0.5, sfx: null,
      text: { rest: 'Schäfer ruht sich aus', go: 'Geht zu den Schafen', work: 'Schert ein Schaf', back: 'Bringt Wolle nach Hause', none: 'Kein Schaf bereit' },
      find: b => nearestAnimal(b, a => a.owner === b.id && a.milkT <= 0),
      stand: (u, a) => spotNextTo(u, Math.floor(a.x), Math.floor(a.y)),
      face: a => [a.x - 0.5, a.y - 0.5],
      hit: (u, a) => chips({ x: a.x - 0.5, y: a.y - 0.5 }, ['#ffffff', '#f0ece4']),
      finish: (u, a) => { a.milkT = 30; return 'wool'; },
    },
    scout: {
      action: 'look', step: 0.75, sfx: null,
      text: { rest: 'Späher ruht sich aus', go: 'Erkundet unbekanntes Land', work: 'Hält Ausschau', back: 'Kehrt zum Wachturm zurück', none: 'Alles in Reichweite ist erkundet' },
      find(b) { // nächstes unerforschtes Landfeld am Rand des Bekannten
        const [cx, cy] = center(b), R = G.BUILDINGS[b.type].workRadius, opts = [];
        for (const [x, y] of rangeTiles(b, R)) {
          if (W.isExplored(x, y) || W.islandAt(x, y) !== b.isl) continue;
          let edge = false; for (let j = -1; j <= 1 && !edge; j++) for (let i = -1; i <= 1; i++) if (W.isExplored(x + i, y + j)) { edge = true; break; }
          if (edge) opts.push({ x, y, d: Math.hypot(x - cx, y - cy) + Math.random() * 4 });
        }
        return opts.sort((a, c) => a.d - c.d)[0] || null;
      },
      stand: (u, t) => ({ tile: [t.x, t.y], end: [t.x + 0.5, t.y + 0.5] }),
      hit: () => {},
      finish(u, t) { W.reveal(t.x + 0.5, t.y + 0.5, CFG.SCOUT_SIGHT + 1); u.home.produced++; return null; },
    },
    spicer: { processor: true, text: { rest: 'Gewürzbauer ruht sich aus', work: 'Erntet Gewürze', none: '' } },
    miller: { processor: true, text: { rest: 'Müller wartet', work: 'Mahlt Mehl', none: 'Wartet auf Weizen' } },
    baker: { processor: true, text: { rest: 'Bäcker wartet', work: 'Backt Brot', none: 'Wartet auf Mehl' } },
    cheesemaker: { processor: true, text: { rest: 'Käser wartet', work: 'Macht Käse', none: 'Wartet auf Milch' } },
    breeder: { processor: true, text: { rest: 'Eselzüchter wartet', work: 'Zieht einen Esel groß', none: 'Wartet auf Weizen und Wasser' } },
    miner: { processor: true, text: { rest: 'Bergmann ruht sich aus', work: 'Fördert im Stollen', none: 'Wartet auf Nahrung', vein: 'Keine Ader in Reichweite' } },
    smelter: { processor: true, text: { rest: 'Schmelzer wartet', work: 'Schmilzt Eisen', none: 'Wartet auf Erz und Kohle' } },
    smith: { processor: true, text: { rest: 'Schmied wartet', work: 'Schmiedet Werkzeug', none: 'Wartet auf Eisen und Holz' } },
    waterman: { processor: true, text: { rest: 'Brunnenwart ruht sich aus', work: 'Schöpft Wasser', none: '' } },
    brewer: { processor: true, text: { rest: 'Brauer wartet', work: 'Braut Bier', none: 'Wartet auf Weizen und Wasser' } },
    weaverJob: { processor: true, text: { rest: 'Weber wartet', work: 'Webt Stoff', none: 'Wartet auf Wolle' } },
  });
  // Wie viele nutzbare Quellen liegen im Bereich? (für Bauvorschau und Infofenster)
  G.countSources = function (type, x, y) {
    const def = G.BUILDINGS[type], b = { x, y, size: def.size, type };
    if (!def.from) return null;
    const k = def.from[0];
    let n = 0;
    if (k === 'tree') for (const t of W.nature.values()) { if (t.kind === 'tree' && (t.state === 'tree' || t.state === 'young' || t.state === 'sapling') && inRange(b, t.x, t.y)) n++; }
    else if (k === 'rock') { for (const t of W.nature.values()) if (t.kind === 'rock' && inRange(b, t.x, t.y)) n += t.amount; }
    else if (k === 'deer') n = st.animals.filter(a => a.kind === 'deer' && !a.dead && inRange(b, Math.floor(a.x), Math.floor(a.y))).length;
    else if (k === 'water') { for (const [tx, ty] of rangeTiles(b)) if (W.walkable(tx, ty) && [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => W.isWater(tx + dx, ty + dy))) n++; }
    else if (k === 'sapling' || k === 'field') { for (const [tx, ty] of rangeTiles(b)) if (k === 'sapling' ? plantable(tx, ty) : fieldFree(tx, ty)) n++; }
    else if (k === 'cow' || k === 'sheep') n = def.animals;
    else if (k === 'fog') { for (const [tx, ty] of rangeTiles(b)) if (!W.isExplored(tx, ty) && W.islandAt(tx, ty) === W.islandAt(x, y)) n++; }
    else if (k === 'goldVein') { for (const t of W.nature.values()) if (t.kind === 'vein' && t.res === 'gold' && inRange(b, t.x, t.y)) n += t.amount; }
    else if (k === 'oreVein' || k === 'coalVein') { for (const t of W.nature.values()) if (t.kind === 'vein' && t.res === def.vein && inRange(b, t.x, t.y)) n += t.amount; }
    return n;
  };
  function fieldFree(x, y) {
    const i = W.idx(x, y);
    return W.inside(x, y) && W.tiles[i] === 2 && W.buildingAt[i] < 0 && !W.road[i] && !W.nature.has(i) && !isFrontTile(x, y);
  }
  function plantable(x, y) {
    const i = W.idx(x, y);
    if (!W.inside(x, y) || W.tiles[i] !== 2 || W.road[i] || W.nature.has(i)) return false;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) // Abstand zu Gebäuden und Eingängen
      if (W.inside(x + k, y + j) && W.buildingAt[W.idx(x + k, y + j)] >= 0) return false;
    return !isFrontTile(x, y);
  }

  // Sammler: gehen los, arbeiten, bringen die Ware zum eigenen Haus (dort holen Träger sie ab)
  function updateWorker(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type], job = JOBS[u.kind];
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      eat(u);
      if (b.paused) { b.status = 'Pausiert'; b.alert = 'paused'; u.timer = 1; return; }
      if (def.produces && b.out >= CFG.OUT_MAX) { b.status = 'Voll – wartet auf Träger'; b.alert = 'full'; u.timer = 2; return; }
      const t = job.find(b, u);
      if (!t) { b.status = job.text.none; b.alert = u.kind === 'scout' ? null : 'none'; u.timer = 3; return; }
      b.alert = null;
      const spot = job.stand ? job.stand(u, t) : spotNextTo(u, t.x, t.y);
      if (!spot) { u.timer = 2; return; }
      (t.n || t).reserved = true; u.target = t;
      if (job.start) job.start(u, t);
      const ok = walkTo(u, spot.tile[0], spot.tile[1], spot.end, () => {
        u.job = 'work'; u.action = job.actionFor ? job.actionFor(t) : job.action; u.timer = 0;
        b.status = (job.workText ? job.workText(t) : job.text.work) + (hungry(u) ? ' (hungrig)' : '');
        const f = job.face ? job.face(t) : [t.x, t.y]; faceTo(u, f[0] + 0.5, f[1] + 0.5);
      });
      if (!ok) { (t.n || t).reserved = false; u.target = null; u.carry = null; u.timer = 2; return; }
      u.job = 'go'; b.status = job.text.go;
    } else if (u.job === 'work') {
      const before = Math.floor(u.timer / job.step);
      u.timer += dt;
      const now = Math.floor(u.timer / job.step);
      if (now !== before && now % 2 === 0) { if (job.sfx) G.sfx(job.sfx); job.hit(u, u.target); }
      if (u.timer >= def.workTime * hungerF(u)) {
        const t = u.target; (t.n || t).reserved = false;
        const item = job.finish(u, t);
        u.target = null; u.carry = item; u.job = 'back'; b.status = job.text.back;
        enter(u, b, () => {
          u.carry = null; u.job = 'rest'; u.timer = def.restTime * hungerF(u); b.status = job.text.rest;
          if (item && def.produces) produce(b, def);
        });
      }
    }
  }
  // Produktionsstatistik: hergestellt (p) und verbraucht (c) in 10-s-Fächern über die letzte Minute
  st.flow = []; let flowAt = -1;
  function flow(k, n, type) {
    const slot = Math.floor(st.time / 10);
    if (slot !== flowAt) { flowAt = slot; st.flow.push({ slot, p: {}, c: {} }); if (st.flow.length > 7) st.flow.shift(); }
    const f = st.flow[st.flow.length - 1][type]; f[k] = (f[k] || 0) + n;
  }
  G.flow = flow;
  G.flowRate = (k, type) => { // pro Minute (Spielzeit)
    const now = Math.floor(st.time / 10), win = st.flow.filter(f => f.slot > now - 6);
    if (!win.length) return 0;
    const span = Math.max(10, Math.min(60, st.time - win[0].slot * 10));
    return win.reduce((a, f) => a + (f[type][k] || 0), 0) * 60 / span;
  };
  function produce(b, def, n = 1) {
    b.out += n; st.stats[def.produces] += n; b.produced += n; flow(def.produces, n, 'p');
    floatText(b, `+${n} ${G.RESOURCES[def.produces].name}`, '#ffd48a'); G.sfx('coin');
  }
  const veinIn = b => { const d = G.BUILDINGS[b.type]; for (const n of W.nature.values()) if (n.kind === 'vein' && n.res === d.vein && n.amount > 0 && inRange(b, n.x, n.y)) return n; return null; };

  // Verarbeiter: Träger bringen Zutaten, der Arbeiter verarbeitet sie im Haus
  function updateProcessor(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type], job = JOBS[u.kind], ins = def.inputs || {};
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      eat(u);
      if (b.paused) { b.status = 'Pausiert'; b.alert = 'paused'; u.timer = 1; return; }
      if (def.produces === 'donkey' && G.totalDonkeys() >= CFG.MAX_DONKEYS) { b.status = `Genug Esel (${CFG.MAX_DONKEYS})`; b.alert = 'full'; u.timer = 3; return; }
      if (b.out >= CFG.OUT_MAX) { b.status = 'Voll – wartet auf Träger'; b.alert = 'full'; u.timer = 2; return; }
      if (def.vein && !veinIn(b)) { b.status = job.text.vein; b.alert = 'none'; u.timer = 3; return; }
      const missing = Object.keys(ins).find(k => (b.inn[k] || 0) < ins[k]);
      if (missing) { b.status = job.text.none; b.alert = 'input'; b.missing = missing; u.timer = 1; return; }
      b.alert = null;
      for (const k in ins) b.inn[k] -= ins[k];
      u.job = 'work'; u.timer = def.workTime * hungerF(u); b.working = true;
      b.status = job.text.work + (hungry(u) ? ' (hungrig)' : '');
    } else if (u.job === 'work') {
      u.timer -= dt; if (u.timer > 0) return;
      b.working = false; u.job = 'rest'; u.timer = def.restTime; b.status = job.text.rest;
      if (def.produces === 'donkey') return spawnDonkey(b);
      let n = def.outPer || 1;
      if (def.vein) { const v = veinIn(b); n = v ? Math.min(n, v.amount) : 0; if (v) { v.amount -= n; if (v.amount <= 0) W.nature.delete(W.idx(v.x, v.y)); } }
      if (n) produce(b, def, n);
    }
  }
  function spawnDonkey(b) {
    st.stats.donkey++; b.produced++;
    const u = spawn('donkey', b); floatText(b, 'Neuer Esel!', '#bfe7a0'); G.sfx('done');
    goStore(u, b);
  }

  // ---------- Tiere ----------
  function spawnDeer(initial) {
    for (let tries = 0; tries < 60; tries++) {
      const x = 2 + Math.floor(Math.random() * (W.N - 4)), y = 2 + Math.floor(Math.random() * (W.N - 4));
      if (!W.walkable(x, y) || W.tiles[W.idx(x, y)] !== 2) continue;
      if (st.buildings.some(b => Math.hypot(b.x - x, b.y - y) < (initial ? 7 : 6))) continue;
      st.animals.push({ id: st.nextId++, kind: 'deer', x: x + 0.5, y: y + 0.5, path: [], face: 1, anim: 0, timer: Math.random() * 3, home: [x, y], range: 4, speed: 0.9 });
      return;
    }
  }
  function spawnHerd(b) {
    const def = G.BUILDINGS[b.type], [cx, cy] = center(b), spot = standNear(b) || frontTile(b);
    st.animals.push({ id: st.nextId++, kind: def.animal, owner: b.id, x: spot[0] + 0.5, y: spot[1] + 0.5, path: [], face: 1, anim: 0,
      timer: Math.random() * 3, home: [cx, cy], range: G.BUILDINGS[b.type].workRadius, speed: 0.45, milkT: Math.random() * 6 });
  }
  function updateAnimals(dt) {
    for (const a of st.animals) {
      if (a.dead) { a.t += dt; continue; }
      if (a.milkT > 0) a.milkT -= dt;
      if (a.reserved) { a.path = []; continue; }
      if (a.path.length) {
        let rest = a.speed * dt;
        while (rest > 0 && a.path.length) {
          const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
          if (Math.abs(dx - dy) > 0.05) a.face = dx - dy > 0 ? 1 : -1;
          if (d <= rest) { a.x = tx; a.y = ty; a.path.shift(); rest -= d; } else { a.x += dx / d * rest; a.y += dy / d * rest; rest = 0; }
        }
        a.anim += dt;
        continue;
      }
      a.timer -= dt; if (a.timer > 0) continue;
      a.timer = 2 + Math.random() * 5;
      const tx = Math.floor(a.home[0] + (Math.random() * 2 - 1) * a.range), ty = Math.floor(a.home[1] + (Math.random() * 2 - 1) * a.range);
      if (!W.walkable(tx, ty) || Math.hypot(tx - Math.floor(a.x), ty - Math.floor(a.y)) > 6) continue;
      const p = W.findPath(Math.floor(a.x), Math.floor(a.y), tx, ty);
      if (p && p.length < 10) a.path = p.map(([x, y]) => [x + 0.3 + Math.random() * 0.4, y + 0.3 + Math.random() * 0.4]);
    }
    st.animals = st.animals.filter(a => !(a.dead && a.t > 2.5));
    st.deerT += dt;
    if (st.deerT > CFG.DEER_RESPAWN) { st.deerT = 0; if (st.animals.filter(a => a.kind === 'deer').length < CFG.DEER_MAX) spawnDeer(false); }
  }

  // ---------- Schiff: Expedition und Überfahrten zur fernen Insel ----------
  st.ship = null;
  function createShip(h) {
    const w = W.waterNeighbor(h.x, h.y) || W.waterNeighbor(h.x, h.y + 1); if (!w) return;
    st.ship = { home: h.id, x: w[0] + 0.5, y: w[1] + 0.5, dock: w, path: [], state: 'idle', task: null, people: 0, builders: 0, face: 1, anim: 0 };
    floatText(h, 'Das Schiff liegt bereit!', '#bfe7a0');
  }
  const shipHome = () => st.ship && st.buildings.find(b => b.id === st.ship.home);
  // freie Bewohner einer Insel abziehen (aus Häusern und Lagern)
  function takeResidents(n, isl) {
    let got = 0;
    for (const h of homes().filter(o => o.isl === isl).sort((a, c) => c.idle - a.idle)) { const k = Math.min(h.idle, n - got); h.idle -= k; got += k; if (got >= n) break; }
    return got;
  }
  const freeOn = isl => homes().filter(o => o.isl === isl).reduce((a, b) => a + b.idle, 0);
  G.freeOn = freeOn;
  // Prüft, ob ein Auftrag möglich ist; Rückgabe: Fehlertext oder null
  G.shipCheck = function (kind) {
    const sh = st.ship; if (!sh) return 'Kein Schiff – baue zuerst einen Hafen.';
    if (sh.state !== 'idle') return 'Das Schiff ist unterwegs.';
    if (!W.isle2Dock) return 'Keine ferne Insel gefunden.';
    const main = st.hq.isl, E = CFG.EXPEDITION;
    if (kind === 'expedition') {
      if (kontorOf(2)) return 'Die ferne Insel ist schon besiedelt.';
      if (!Object.entries(E.cost).every(([k, v]) => avail(k) >= v)) return 'Zu wenig Material für die Expedition.';
      if (freeOn(main) < E.residents) return `Es braucht ${E.residents} freie Bewohner.`;
      if (st.builders < E.builders) return 'Es braucht einen freien Handwerker.';
      return null;
    }
    if (!kontorOf(2)) return 'Erst eine Expedition schicken.';
    if (kind === 'settlers' && freeOn(main) < 1) return 'Keine freien Bewohner auf der Hauptinsel.';
    if (kind === 'builder' && st.builders < 1) return 'Kein freier Handwerker.';
    return null;
  };
  G.shipOrder = function (kind, n) {
    if (G.shipCheck(kind)) return false;
    const sh = st.ship, main = st.hq.isl, E = CFG.EXPEDITION;
    if (kind === 'expedition') {
      for (const [k, v] of Object.entries(E.cost)) { st.res[k] -= v; flow(k, v, 'c'); }
      sh.people = takeResidents(E.residents, main); st.builders -= E.builders; sh.builders = E.builders;
    } else if (kind === 'settlers') sh.people = takeResidents(Math.min(n || 4, freeOn(main)), main);
    else if (kind === 'builder') { const k = Math.min(n || 1, st.builders); st.builders -= k; sh.builders = k; }
    const tgt = W.waterNeighbor(...W.isle2Dock);
    const path = tgt && W.findSeaPath(Math.floor(sh.x), Math.floor(sh.y), tgt[0], tgt[1]);
    if (!path) { st.builders += sh.builders; shipHome().idle += sh.people; sh.people = sh.builders = 0; return false; }
    sh.path = path; sh.state = 'out'; sh.task = kind; G.sfx('place');
    return true;
  };
  function updateShip(dt) {
    const sh = st.ship; if (!sh) return;
    if (!shipHome()) { st.hq.idle += sh.people; st.builders += sh.builders; st.ship = null; return; } // Hafen abgerissen
    sh.anim += dt;
    if (sh.path.length) {
      let rest = CFG.SHIP_SPEED * dt;
      while (rest > 0 && sh.path.length) {
        const [tx, ty] = sh.path[0], dx = tx - sh.x, dy = ty - sh.y, d = Math.hypot(dx, dy);
        if (Math.abs(dx - dy) > 0.05) sh.face = dx - dy > 0 ? 1 : -1;
        if (d <= rest) { sh.x = tx; sh.y = ty; sh.path.shift(); rest -= d; } else { sh.x += dx / d * rest; sh.y += dy / d * rest; rest = 0; }
      }
      W.reveal(sh.x, sh.y, 3);
      if (sh.path.length) return;
      if (sh.state === 'out') arriveIsland(); else { sh.state = 'idle'; sh.task = null; }
      return;
    }
    // automatische Überfahrten: fehlende Handwerker und Arbeiter auf der fernen Insel
    const k = sh.state === 'idle' && kontorOf(2);
    if (!k) return;
    const sites = st.buildings.filter(b => b.isl === k.isl && (b.state === 'site' || b.upgrading) && !b.builder).length;
    const jobs = st.buildings.filter(b => b.isl === k.isl && b.state === 'done' && G.BUILDINGS[b.type].job && !b.worker && !b.paused).length;
    if (sites > k.bld && st.builders > 0) G.shipOrder('builder', Math.min(2, sites - k.bld));
    else if (jobs > freeOn(k.isl) && freeOn(st.hq.isl) > 2) G.shipOrder('settlers', Math.min(4, jobs - freeOn(k.isl), freeOn(st.hq.isl) - 2));
  }
  function arriveIsland() {
    const sh = st.ship, [x, y] = W.isle2Dock;
    let k = kontorOf(2);
    if (!k) {
      W.nature.delete(W.idx(x, y));
      k = addBuilding('kontor', x, y, 'done');
      W.reveal(x + 0.5, y + 0.5, 8); st.stats.kontor = 1;
      floatText(k, 'Kontor gegründet!', '#ffe38a'); G.sfx('done');
    }
    k.idle += sh.people; k.bld += sh.builders;
    if (sh.people || sh.builders) floatText(k, `${sh.people + sh.builders} Siedler kommen an`, '#bfe7a0');
    sh.people = 0; sh.builders = 0;
    const home = shipHome(), back = W.findSeaPath(Math.floor(sh.x), Math.floor(sh.y), sh.dock[0], sh.dock[1]);
    sh.path = back || []; sh.state = 'back';
    if (!back) { sh.x = sh.dock[0] + 0.5; sh.y = sh.dock[1] + 0.5; sh.state = 'idle'; }
  }

  // ---------- Markt: Handel mit Gold ----------
  st.trade = {}; // k -> { sell: Grenze|null, buy: Grenze|null }
  st.tradeT = 0;
  G.hasMarket = () => st.buildings.some(b => b.type === 'market' && b.state === 'done');
  G.price = k => G.PRICES[k] || 1;
  G.trade = function (k, dir, n = 5) {
    if (!G.hasMarket() || !G.PRICES[k]) return 0;
    if (dir === 'sell') {
      n = Math.min(n, Math.max(0, avail(k))); if (!n) return 0;
      st.res[k] -= n; st.res.gold += n * G.price(k); st.stats.sold = (st.stats.sold || 0) + n;
      flow(k, n, 'c'); flow('gold', n * G.price(k), 'p');
    } else {
      n = Math.min(n, Math.floor(avail('gold') / (G.price(k) * 2)), Math.max(0, storeRoom(k))); if (!n) return 0;
      st.res.gold -= n * G.price(k) * 2; st.res[k] += n;
      flow('gold', n * G.price(k) * 2, 'c'); flow(k, n, 'p');
    }
    return n;
  };
  function autoTrade(dt) {
    st.tradeT += dt; if (st.tradeT < CFG.TRADE_INTERVAL) return;
    st.tradeT = 0;
    if (!G.hasMarket()) return;
    for (const [k, t] of Object.entries(st.trade)) {
      if (t.sell != null && avail(k) > t.sell) G.trade(k, 'sell', Math.min(5, avail(k) - t.sell));
      if (t.buy != null && avail(k) < t.buy) G.trade(k, 'buy', Math.min(5, t.buy - avail(k)));
    }
  }

  // ---------- Wohnhäuser: Aufstieg zum Bürgerhaus & Bedürfnisse ----------
  // Neue Bewohner ziehen ins Haus (nur so viele, wie die Wohnplätze erlauben)
  function moveInto(b, n) {
    n = Math.max(0, Math.min(n, G.popCap() - G.population()));
    if (!n) return;
    b.idle += n; b.pop = (b.pop || 0) + n; st.stats.movedIn = (st.stats.movedIn || 0) + n;
    floatText(b, `${n} Bewohner ziehen ein!`, '#bfe7a0'); G.sfx('done');
  }
  const has = k => avail(k) > 0;
  const payCost = cost => { if (!Object.entries(cost).every(([k, v]) => avail(k) >= v)) return false; for (const [k, v] of Object.entries(cost)) { st.res[k] -= v; flow(k, v, 'c'); } return true; };
  // Ist ein Bedürfnis gerade im Lager vorhanden? ('food' = beliebige Nahrung, 'a|b' = eins von beiden)
  const needAvail = k => (k === 'food' ? FOODS.some(has) : k.split('|').some(has));
  G.needAvail = needAvail;
  // Verbraucht 1 Stück für ein Bedürfnis; bei 'food' zuerst die schlichteste Nahrung (Fisch vor Brot)
  function consumeNeed(k) {
    const opts = k === 'food' ? FOODS.slice().sort((a, c) => G.RESOURCES[a].food - G.RESOURCES[c].food) : k.split('|').sort((a, c) => avail(c) - avail(a));
    const pick = opts.find(has); if (!pick) return false;
    st.res[pick]--; flow(pick, 1, 'c'); return true;
  }
  const tierDef = b => G.BUILDINGS.house.tiers[b.tier - 1];
  G.tierDef = tierDef;
  const required = T => T.needs.filter(n => !n.bonus);
  // Bedarf aller Häuser pro Minute (für die Versorgungsbilanz)
  G.demand = k => st.buildings.reduce((a, b) => a + (b.type === 'house' && b.state === 'done' ? tierDef(b).needs.filter(n => n.k === k).reduce((x, n) => x + n.rate, 0) : 0), 0);
  function updateHouses(dt) {
    const def = G.BUILDINGS.house;
    for (const b of st.buildings) {
      if (b.type !== 'house' || b.state !== 'done') continue;
      const T = tierDef(b);
      b.acc = b.acc || {}; b.ok = b.ok || {}; if (b.happy == null) b.happy = 1;
      // laufender Verbrauch
      for (const n of T.needs) {
        if (b.ok[n.k] == null) b.ok[n.k] = needAvail(n.k);
        b.acc[n.k] = (b.acc[n.k] || 0) + n.rate * dt / 60;
        if (b.acc[n.k] >= 1) { b.acc[n.k] -= 1; b.ok[n.k] = consumeNeed(n.k); }
      }
      // Zufriedenheit folgt dem Anteil erfüllter Pflichtbedürfnisse
      const req = required(T), target = req.filter(n => b.ok[n.k]).length / req.length;
      const step = dt / CFG.HAPPY_TIME;
      b.happy = b.happy < target ? Math.min(target, b.happy + step) : Math.max(target, b.happy - step);
      // Stoff-Bonus für Bürger: 2 Plätze mehr
      if (b.tier === 2) { const had = b.cloth; b.cloth = !!b.ok.cloth; if (b.cloth && !had) moveInto(b, 2); } else b.cloth = false;
      // Steuern der Kaufleute
      if (T.tax && (b.taxT = (b.taxT || 0) + dt) >= 60) {
        b.taxT = 0; const g = Math.round(T.tax * b.happy);
        if (g) { st.res.gold += g; flow('gold', g, 'p'); floatText(b, `+${g} Gold Steuern`, '#ffe38a'); }
      }
      // Wegzug, wenn die Grundnahrung fehlt – nur Bewohner dieses Hauses, nie die Startbewohner
      if (!b.ok.food && b.happy < 0.25 && (b.pop || 0) > 0 && (b.leaveT = (b.leaveT || 0) + dt) >= CFG.LEAVE_INTERVAL) {
        b.leaveT = 0;
        const from = b.idle > 0 ? b : homes().find(h => h.isl === b.isl && h.idle > 0);
        if (from) { from.idle--; b.pop--; floatText(b, 'Bewohner zieht weg – keine Nahrung', '#ff9a7a'); }
      }
      // Abstieg bei leerer Zufriedenheit
      if (b.tier > 1 && b.happy <= 0) { b.tier--; b.happy = 0.5; b.ok = {}; floatText(b, `${T.who} ziehen aus`, '#ff9a7a'); continue; }
      // Aufstieg: volle Zufriedenheit und alles für die nächste Stufe im Lager
      const N = def.tiers[b.tier];
      if (N && b.happy >= 0.999 && (b.upT = (b.upT || 0) + dt) >= CFG.HOUSE_CHECK) {
        b.upT = 0;
        if (required(N).every(n => needAvail(n.k)) && payCost(N.upCost)) {
          const before = G.houseSlots(b);
          b.tier++; b.happy = 0.6; b.ok = {}; b.acc = {};
          G.sfx('done'); dust(b, 14); floatText(b, `${N.name}!`, b.tier === 3 ? '#ffe38a' : '#e8c0ff');
          moveInto(b, G.houseSlots(b) - before);
        }
      }
    }
  }

  // ---------- Bevölkerung: Wachstum nur in versorgte Häuser ----------
  // Arbeiter essen nicht mehr selbst (Anno-Modell): Nahrung verbrauchen nur die Wohnhäuser.
  const hungry = () => false;
  const hungerF = () => 1;
  G.isHungry = hungry;
  G.foodCount = () => FOODS.reduce((a, k) => a + Math.max(0, avail(k)), 0);
  function eat() { /* Arbeiter essen nicht mehr einzeln */ }
  G.growHouses = () => st.buildings.filter(b => b.type === 'house' && b.state === 'done' && b.ok && b.ok.food && (b.happy ?? 0) >= 0.5);
  function updatePopulation(dt) {
    st.birthT += dt; if (st.birthT < CFG.BIRTH_INTERVAL) return;
    st.birthT = 0;
    if (G.population() >= G.popCap()) return;
    const hs = G.growHouses().sort((a, c) => c.happy - a.happy); if (!hs.length) return;
    const b = hs[0]; b.idle++; b.pop = (b.pop || 0) + 1; st.stats.born++;
    floatText(b, 'Neuer Bewohner!', '#bfe7a0'); G.sfx('done');
  }

  // ---------- Abreißen ----------
  function sendHome(u) {
    if (u.target) { (u.target.n || u.target).reserved = false; u.target = null; }
    u.site = null; u.home = null; u.job = null; u.action = 'walk'; u.path = []; u.onArrive = null;
    if (u.kind !== 'builder') u.kind = 'resident';
    if (u.tool) { st.res.tools++; u.tool = false; } // Werkzeug kommt zurück ins Lager
    goStore(u);
  }
  // Arbeiter verlässt sein Haus (Abriss oder Pause) und wird wieder frei
  function releaseWorker(b) {
    const u = b.worker; b.worker = null; b.workerHome = false; b.working = false;
    if (!u || !st.units.includes(u)) return;
    if (u.hidden) { const [dx, dy] = doorPoint(b); u.x = dx; u.y = dy; u.hidden = false; }
    sendHome(u);
  }
  // Pausieren gibt Arbeiter und Werkzeug frei; Fortsetzen holt wieder einen Arbeiter
  G.setPaused = function (b, on) {
    b.paused = on;
    if (on) { releaseWorker(b); b.status = 'Pausiert – Arbeiter und Werkzeug sind frei'; b.alert = 'paused'; }
    else { b.status = ''; b.alert = null; }
  };
  G.demolishBuilding = function (b) {
    if (!b || b.type === 'hq' || !alive(b)) return false;
    const def = G.BUILDINGS[b.type], k = b.state === 'site' ? 1 : CFG.REFUND;
    for (const [r, v] of Object.entries(def.cost || {})) st.res[r] += Math.floor(v * k);
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) W.buildingAt[W.idx(b.x + i, b.y + j)] = -1;
    st.buildings.splice(st.buildings.indexOf(b), 1);
    if (def.storage || def.house) { st.hq.idle += b.idle; st.hq.donk += b.donk; st.builders += b.bld || 0; }
    for (const [i, n] of W.nature) if (n.kind === 'field' && n.owner === b.id) W.nature.delete(i);
    st.animals = st.animals.filter(a => a.owner !== b.id);
    if (b.builder && st.units.includes(b.builder)) sendHome(b.builder);
    releaseWorker(b);
    if (st.selected === b) st.selected = null;
    dust(b, 24); G.sfx('fall');
    return true;
  };
  G.demolishRoad = function (x, y) {
    if (!W.isRoad(x, y)) return false;
    W.road[W.idx(x, y)] = 0; W.terrainDirty = true; dustAt(x + 0.5, y + 0.5, 6); G.sfx('dig');
    return true;
  };

  // ---------- Natur ----------
  function updateNature(dt) {
    for (const [i, n] of W.nature) {
      if (n.shake > 0) n.shake -= dt;
      if (n.kind === 'field') {
        n.t += dt;
        if (n.state === 'sown' && n.t > CFG.FIELD_SOWN_TIME) { n.state = 'growing'; n.t = 0; }
        else if (n.state === 'growing' && n.t > CFG.FIELD_GROW_TIME) { n.state = 'ripe'; n.t = 0; }
        continue;
      }
      if (n.kind !== 'tree') continue;
      n.t = (n.t || 0) + dt;
      if (n.state === 'falling' && n.t > 0.9) { n.state = 'stump'; n.t = 0; leaves(n); }
      else if (n.state === 'stump' && n.t > CFG.STUMP_TIME) W.nature.delete(i);
      else if (n.state === 'sapling' && n.t > CFG.SAPLING_TIME) { n.state = 'young'; n.t = 0; }
      else if (n.state === 'young' && n.t > CFG.YOUNG_TIME) { n.state = 'tree'; n.t = 0; leavesAt(n, 5); }
    }
  }

  // ---------- Effekte ----------
  function particle(wx, wy, vx, vy, col, life, g = 60) { st.particles.push({ x: wx, y: wy, vx, vy, col, life, max: life, g }); }
  function dustAt(x, y, n) {
    const [wx, wy] = W.toWorld(x, y);
    for (let i = 0; i < n; i++) particle(wx + (Math.random() - 0.5) * 20, wy + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 20, -10 - Math.random() * 15, Math.random() < 0.5 ? '#cbb38a' : '#a89470', 0.8, 15);
  }
  const dust = (b, n) => dustAt(...center(b), n);
  function chips(n, cols) {
    const [wx, wy] = W.toWorld(n.x + 0.5, n.y + 0.5);
    for (let i = 0; i < 4; i++) particle(wx + (Math.random() - 0.5) * 4, wy - 6, (Math.random() - 0.5) * 50, -30 - Math.random() * 30, cols[i & 1], 0.6, 160);
  }
  function arrow(x0, y0, x1, y1) { // fliegender Pfeil als Punktspur
    for (let i = 0; i < 4; i++) particle(x0, y0, (x1 - x0) / 0.35, (y1 - y0) / 0.35, i ? '#c8a060' : '#e8e8e8', 0.35 - i * 0.02, 0);
  }
  function leavesAt(n, k) {
    const [wx, wy] = W.toWorld(n.x + 0.5, n.y + 0.5);
    for (let i = 0; i < k; i++) particle(wx + (n.fallDir || 0) * 14 + (Math.random() - 0.5) * 16, wy - 4 - (k < 10 ? 16 : 0), (Math.random() - 0.5) * 40, -20 - Math.random() * 30, Math.random() < 0.5 ? '#5aa845' : '#3f8a35', 1, 80);
  }
  const leaves = n => leavesAt(n, 12);
  function ripple(wx, wy) {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; particle(wx + Math.cos(a) * 2, wy + Math.sin(a), Math.cos(a) * 10, Math.sin(a) * 5, '#d8f0ff', 0.7, 0); }
  }
  function floatText(b, text, col, icon, at) {
    const [cx, cy] = at ? [at.x + 0.5, at.y + 0.5] : center(b), [wx, wy] = W.toWorld(cx, cy);
    st.floaters.push({ x: wx, y: wy - (at ? 12 : b.size > 1 ? 50 : 28), text, col, icon, life: 1.8 });
  }

  // ---------- Speichern & Laden ----------
  // Figuren unterwegs werden beim Speichern "nach Hause geschickt": Arbeiter sitzen danach
  // in ihrem Haus, Träger/Esel/Handwerker im Lager. Getragene Waren landen im Lager.
  const B_KEYS = ['id', 'type', 'x', 'y', 'size', 'state', 'progress', 'produced', 'out', 'inn', 'idle', 'donk', 'angle', 'level',
    'upgrading', 'upProgress', 'paused', 'prio', 'tier', 'unmet', 'cloth', 'needT', 'workerHome', 'isl', 'bld', 'happy', 'ok', 'acc', 'pop'];
  G.serialize = function () {
    const res = { ...st.res }, hqExtra = { idle: 0, donk: 0 };
    let builders = st.builders;
    for (const u of st.units) {
      if (u.home) continue; // Arbeiter werden über ihr Haus gespeichert
      if (u.carry && u.load && G.RESOURCES[u.carry]) res[u.carry] += u.load;
      if (u.kind === 'donkey') hqExtra.donk++; else if (u.kind === 'builder') builders++; else hqExtra.idle++;
    }
    if (st.ship) { hqExtra.idle += st.ship.people; builders += st.ship.builders; } // wer an Bord ist, bleibt zu Hause
    const buildings = st.buildings.map(b => {
      const o = {}; for (const k of B_KEYS) o[k] = b[k];
      if (b.worker && !b.workerHome && b.worker.tool) res.tools++; // war noch auf dem Weg (der Bewohner zählt oben als frei)
      if (b.workerHome && b.worker) o.food = b.worker.food;
      if (b.type === 'hq') { o.idle = b.idle; o.donk = b.donk; }
      return o;
    });
    const hq = buildings.find(b => b.type === 'hq'); hq.idle += hqExtra.idle; hq.donk += hqExtra.donk;
    return {
      v: 1, time: st.time, nextId: st.nextId, res, builders, stats: st.stats, birthT: st.birthT, quest: G.ui ? G.ui.quest : 0,
      buildings,
      animals: st.animals.filter(a => !a.dead).map(a => ({ id: a.id, kind: a.kind, owner: a.owner, x: a.x, y: a.y, home: a.home, range: a.range, speed: a.speed, milkT: a.milkT || 0 })),
      nature: [...W.nature.values()].map(n => { const o = { ...n }; delete o.reserved; delete o.shake; return o; }),
      explored: Array.from(W.explored).join(''),
      road: [...W.road.keys()].filter(i => W.road[i]),
      cam: G.cam ? { x: G.cam.x, y: G.cam.y, z: G.cam.z } : null,
      trade: st.trade, ship: st.ship ? { home: st.ship.home } : null,
    };
  };
  G.deserialize = function (d) {
    st.time = d.time; st.nextId = d.nextId; st.builders = d.builders; st.birthT = d.birthT || 0;
    for (const k in G.RESOURCES) { st.res[k] = d.res[k] ?? G.RESOURCES[k].start; st.resRes[k] = 0; st.resInc[k] = 0; st.stats[k] = d.stats[k] || 0; }
    Object.assign(st.stats, d.stats);
    W.nature.clear(); for (const n of d.nature) W.nature.set(W.idx(n.x, n.y), n);
    for (let i = 0; i < W.explored.length; i++) W.explored[i] = d.explored[i] === '1' ? 1 : 0;
    W.road.fill(0); for (const i of d.road) W.road[i] = 1;
    W.buildingAt.fill(-1); st.buildings.length = 0; st.units.length = 0;
    for (const o of d.buildings) {
      const b = { builder: null, worker: null, status: '', outRes: 0, innInc: {}, alert: null, working: false, ...o };
      b.inn = b.inn || {};
      for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) W.buildingAt[W.idx(b.x + i, b.y + j)] = b.id;
      st.buildings.push(b);
      if (b.workerHome) { // Arbeiter sitzt wieder im Haus
        const def = G.BUILDINGS[b.type], [dx, dy] = doorPoint(b);
        const u = { id: st.nextId++, kind: def.job, x: dx, y: dy, path: [], face: 1, anim: 0, action: 'walk', carry: null, hidden: true,
          timer: 1, lastTile: -1, home: b, job: 'rest', food: o.food ?? CFG.MEAL_INTERVAL, tool: !def.noTool };
        b.worker = u; st.units.push(u);
      }
      if (b.type === 'hq') st.hq = b;
    }
    st.animals = d.animals.map(a => ({ ...a, path: [], face: 1, anim: 0, timer: Math.random() * 3 }));
    if (G.ui) G.ui.quest = d.quest || 0;
    if (d.cam && G.cam) Object.assign(G.cam, d.cam);
    st.trade = d.trade || {};
    st.ship = null; const h = d.ship && st.buildings.find(b => b.id === d.ship.home); if (h) createShip(h);
    W.fogDirty = true; W.terrainDirty = true;
  };
  const SAVE_KEY = 'inselsiedler-save-v2'; // v2: größere Karte mit ferner Insel
  G.saveGame = function () {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.serialize())); G.lastSave = new Date(); return true; } catch (e) { return false; }
  };
  G.loadGame = function () {
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return false; G.deserialize(JSON.parse(raw)); return true; } catch (e) { console.warn('Spielstand defekt', e); return false; }
  };
  G.clearSave = function () { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* egal */ } };

  // ---------- Hauptupdate ----------
  G.update = function (dt) {
    st.time += dt;
    for (const b of st.buildings) {
      if ((b.state === 'site' || b.upgrading) && !b.builder) {
        assignBuilder(b);
        if (!b.builder) b.status = b.isl !== st.hq.isl ? 'Wartet auf einen Handwerker (per Schiff)' : 'Wartet auf einen Handwerker';
      }
    }
    // freie Arbeitsplätze besetzen – Betriebe mit Vorrang zuerst
    for (const b of st.buildings.filter(o => o.state === 'done' && G.BUILDINGS[o.type].job && !o.worker && !o.paused).sort((a, c) => (c.prio ? 1 : 0) - (a.prio ? 1 : 0))) {
      const why = assignResident(b);
      if (!why) b.alert = null;
      else { b.status = why === 'tool' ? 'Kein Werkzeug für einen neuen Arbeiter' : 'Kein freier Bewohner'; b.alert = why; }
    }
    st.dispatchT += dt;
    if (st.dispatchT > 0.25) { st.dispatchT = 0; dispatch(); }
    for (const u of st.units.slice()) {
      moveUnit(u, dt);
      if (u.kind === 'builder') updateBuilder(u, dt);
      else if (u.home && JOBS[u.kind]) {
        u.food -= dt;
        if (JOBS[u.kind].processor) updateProcessor(u, dt); else updateWorker(u, dt);
      }
      if (!u.path.length) u.anim += dt;
    }
    for (const b of st.buildings) if (b.type === 'mill' && b.state === 'done') b.angle += dt * (b.working ? 2.6 : 0.3);
    updateAnimals(dt);
    updateHouses(dt);
    updateShip(dt);
    autoTrade(dt);
    updateNature(dt);
    updatePopulation(dt);
    for (const p of st.particles) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    st.particles = st.particles.filter(p => p.life > 0);
    for (const f of st.floaters) { f.life -= dt; f.y -= 14 * dt; }
    st.floaters = st.floaters.filter(f => f.life > 0);
  };
})();
