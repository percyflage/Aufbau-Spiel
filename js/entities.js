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
      if (!W.inside(tx, ty) || W.tiles[W.idx(tx, ty)] !== 2 || !W.isExplored(tx, ty)) return false;
      if (W.buildingAt[W.idx(tx, ty)] >= 0 || W.isRoad(tx, ty)) return false;
      const n = W.nature.get(W.idx(tx, ty)); if (n && n.kind !== 'bush') return false;
    }
    const [fx, fy] = frontTile({ x, y, size: def.size });
    return W.walkable(fx, fy); // Eingang muss frei sein
  };
  const avail = k => st.res[k] - st.resRes[k];
  G.available = avail;
  G.canAfford = type => Object.entries(G.BUILDINGS[type].cost || {}).every(([k, v]) => avail(k) >= v);

  function addBuilding(type, x, y, state) {
    const def = G.BUILDINGS[type];
    const b = { id: st.nextId++, type, x, y, size: def.size, state, progress: state === 'done' ? 1 : 0,
      builder: null, worker: null, workerHome: false, produced: 0, status: '',
      out: 0, outRes: 0, inn: 0, innInc: 0, idle: 0, donk: 0, angle: 0, working: false, level: 1, alert: null };
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
      W.buildingAt[W.idx(x + i, y + j)] = b.id; W.nature.delete(W.idx(x + i, y + j));
    }
    st.buildings.push(b);
    if (state === 'done') W.reveal(x + def.size / 2, y + def.size / 2, def.sight);
    else W.reveal(x + 0.5, y + 0.5, 2);
    return b;
  }
  G.placeBuilding = function (type, x, y) {
    if (!G.canPlace(type, x, y) || !G.canAfford(type)) return null;
    for (const [k, v] of Object.entries(G.BUILDINGS[type].cost)) st.res[k] -= v;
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
      carry: null, hidden: false, timer: 0, lastTile: -1 };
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
    if (ti !== u.lastTile) { u.lastTile = ti; W.reveal(u.x, u.y, CFG.UNIT_SIGHT); }
    if (!u.path.length && u.onArrive) { const cb = u.onArrive; u.onArrive = null; cb(); }
  }

  // ---------- Lager (Hauptquartier & Lagerhäuser) ----------
  const storages = () => st.buildings.filter(b => G.BUILDINGS[b.type].storage && b.state === 'done');
  const nearestStorage = (b, test = () => true) => storages().filter(test).sort((a, c) => dist(a, b) - dist(c, b))[0];
  const lvl = b => G.BUILDINGS[b.type].levels[b.level - 1];
  G.storageLevel = lvl;
  G.capacity = () => storages().reduce((a, b) => a + lvl(b).cap, 0);
  G.popCap = () => storages().reduce((a, b) => a + lvl(b).house, 0);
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
  G.freeResidents = () => storages().reduce((a, b) => a + b.idle, 0);
  G.freeDonkeys = () => storages().reduce((a, b) => a + b.donk, 0);
  G.totalDonkeys = () => G.freeDonkeys() + st.units.filter(u => u.kind === 'donkey').length;
  G.population = () => G.freeResidents() + st.builders + st.units.filter(u => u.kind !== 'donkey').length;
  G.waiting = k => st.buildings.reduce((a, b) => a + (G.BUILDINGS[b.type].produces === k ? b.out : 0), 0);
  // Figur kehrt zum nächsten Lager zurück und ist dort wieder frei
  function goStore(u, from) {
    const s = nearestStorage(from || { x: u.x, y: u.y, size: 0 }) || st.hq;
    const done = () => {
      removeUnit(u);
      const t = alive(s) ? s : st.hq;
      if (u.kind === 'donkey') t.donk++; else if (u.kind === 'builder') st.builders++; else t.idle++;
    };
    u.carry = null; u.load = 0; u.task = null;
    if (!enter(u, u.kind === 'builder' ? st.hq : s, done)) done();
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
    const u = spawn('builder', st.hq); u.carry = 'planks';
    const spot = standNear(b);
    if (!spot || !walkTo(u, spot[0], spot[1], null, () => startBuilding(u, b))) { removeUnit(u); return; }
    st.builders--; b.builder = u; b.status = 'Handwerker ist unterwegs';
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
      b.state = 'done'; b.status = def.storage ? 'Lager bereit' : 'Fertig – wartet auf Bewohner'; u.site = null;
      W.reveal(b.x + b.size / 2, b.y + b.size / 2, def.sight);
      G.sfx('done'); dust(b, 16); floatText(b, 'Fertig!', '#ffe38a');
      if (def.cows) for (let i = 0; i < def.cows; i++) spawnCow(b);
      goStore(u, b);
    }
  }

  // ---------- Bewohner ziehen ein ----------
  function assignResident(b) {
    const s = nearestStorage(b, o => o.idle > 0); if (!s) return false;
    const u = spawn('resident', s);
    if (!enter(u, b, () => moveIn(u, b))) { removeUnit(u); return false; }
    s.idle--; b.worker = u; b.status = 'Bewohner zieht ein';
    return true;
  }
  function moveIn(u, b) {
    const def = G.BUILDINGS[b.type];
    u.kind = def.job; u.home = b; u.job = 'rest'; u.timer = def.restTime; u.food = CFG.MEAL_INTERVAL;
    b.workerHome = true; b.status = JOBS[def.job].text.rest;
    G.sfx('done'); floatText(b, `${def.jobName} zieht ein!`, '#bfe7a0');
  }

  // ---------- Träger & Esel ----------
  // Quelle für Ware k: Betrieb mit abholbereiter Ware oder ein Lager mit Vorrat
  function findSource(k, near) {
    let best = null, bd = Infinity;
    for (const b of st.buildings) {
      if (G.BUILDINGS[b.type].produces !== k || b.out - b.outRes <= 0) continue;
      const d = dist(b, near); if (d < bd) { bd = d; best = { b, store: false, n: b.out - b.outRes }; }
    }
    if (avail(k) > 0) {
      const s = nearestStorage(near);
      if (s && dist(s, near) < bd) best = { b: s, store: true, n: avail(k) };
    }
    return best;
  }
  // Beginnt einen Transport von src nach dst. false = kein Träger frei
  function startTransport(src, dst, k, room) {
    const ds = nearestStorage(src.b, o => o.donk > 0), rs = nearestStorage(src.b, o => o.idle > 0);
    const useDonkey = ds && (!rs || dist(ds, src.b) <= dist(rs, src.b) + 4);
    const home = useDonkey ? ds : rs; if (!home) return false;
    const n = Math.max(1, Math.min(useDonkey ? CFG.DONKEY_LOAD : 1, src.n, room));
    const u = spawn(useDonkey ? 'donkey' : 'carrier', home);
    const [fx, fy] = frontTile(src.b);
    if (!walkTo(u, fx, fy, null, () => pickUp(u))) { removeUnit(u); return true; }
    if (useDonkey) home.donk--; else home.idle--;
    if (src.store) st.resRes[k] += n; else src.b.outRes += n;
    const toStore = !!(dst.b && G.BUILDINGS[dst.b.type].storage);
    if (toStore) st.resInc[k] += n; else if (dst.b) dst.b.innInc += n;
    u.task = { src, dst, k, n, toStore };
    return true;
  }
  function pickUp(u) {
    const { src, dst, k, n } = u.task;
    let got = 0;
    if (src.store) { st.resRes[k] = Math.max(0, st.resRes[k] - n); got = Math.min(n, st.res[k]); st.res[k] -= got; }
    else if (alive(src.b)) { src.b.outRes = Math.max(0, src.b.outRes - n); got = Math.min(n, src.b.out); src.b.out -= got; }
    if (!got) {
      if (u.task.toStore) st.resInc[k] = Math.max(0, st.resInc[k] - n);
      else if (dst.b && alive(dst.b)) dst.b.innInc = Math.max(0, dst.b.innInc - n);
      return goStore(u, src.b);
    }
    u.carry = k; u.load = got;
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
      else if (u.task.dst.b && alive(u.task.dst.b)) u.task.dst.b.innInc = Math.max(0, u.task.dst.b.innInc - n);
    }
    else { b.inn += got; b.innInc = Math.max(0, b.innInc - n); }
    G.sfx('click');
    goStore(u, b);
  }
  // Verteilt Aufträge: zuerst Zutaten zu Verarbeitern, dann fertige Waren ins Lager
  function dispatch() {
    const consumers = st.buildings.filter(c => c.state === 'done' && G.BUILDINGS[c.type].input)
      .sort((a, c) => (a.inn + a.innInc) / (G.BUILDINGS[a.type].inputPer || 1) - (c.inn + c.innInc) / (G.BUILDINGS[c.type].inputPer || 1));
    for (const c of consumers) {
      const def = G.BUILDINGS[c.type];
      const room = CFG.IN_BUFFER - c.inn - c.innInc; if (room <= 0) continue;
      const src = findSource(def.input, c); if (!src) continue;
      if (!startTransport(src, { b: c }, def.input, room)) return;
    }
    for (const p of st.buildings) {
      const k = G.BUILDINGS[p.type].produces, n = p.out - p.outRes;
      if (!k || k === 'donkey' || n <= 0) continue;
      const room = storeRoom(k);
      p.storeFull = room <= 0; if (p.storeFull) continue;
      const s = nearestStorage(p); if (!s) continue;
      if (!startTransport({ b: p, store: false, n }, { b: s }, k, room)) return;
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
      find: b => nearestAnimal(b, a => a.kind === 'cow' && a.owner === b.id && a.milkT <= 0),
      stand: (u, a) => spotNextTo(u, Math.floor(a.x), Math.floor(a.y)),
      face: a => [a.x - 0.5, a.y - 0.5],
      hit: (u, a) => chips({ x: a.x - 0.5, y: a.y - 0.5 }, ['#ffffff', '#e8e8e8']),
      finish: (u, a) => { a.milkT = 20; return 'milk'; },
    },
    miller: { processor: true, text: { rest: 'Müller wartet', work: 'Mahlt Mehl', none: 'Wartet auf Weizen' } },
    baker: { processor: true, text: { rest: 'Bäcker wartet', work: 'Backt Brot', none: 'Wartet auf Mehl' } },
    cheesemaker: { processor: true, text: { rest: 'Käser wartet', work: 'Macht Käse', none: 'Wartet auf Milch' } },
    breeder: { processor: true, text: { rest: 'Eselzüchter wartet', work: 'Zieht einen Esel groß', none: 'Wartet auf 2 Weizen' } },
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
    else if (k === 'cow') n = def.cows;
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
      if (def.produces && b.out >= CFG.OUT_MAX) { b.status = 'Voll – wartet auf Träger'; b.alert = 'full'; u.timer = 2; return; }
      const t = job.find(b, u);
      if (!t) { b.status = job.text.none; b.alert = 'none'; u.timer = 3; return; }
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
  function produce(b, def) {
    b.out++; st.stats[def.produces]++; b.produced++;
    floatText(b, `+1 ${G.RESOURCES[def.produces].name}`, '#ffd48a'); G.sfx('coin');
  }

  // Verarbeiter: Träger bringen Zutaten, der Arbeiter verarbeitet sie im Haus
  function updateProcessor(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type], job = JOBS[u.kind], need = def.inputPer || 1;
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      eat(u);
      if (def.produces === 'donkey' && G.totalDonkeys() >= CFG.MAX_DONKEYS) { b.status = `Genug Esel (${CFG.MAX_DONKEYS})`; b.alert = 'full'; u.timer = 3; return; }
      if (b.out >= CFG.OUT_MAX) { b.status = 'Voll – wartet auf Träger'; b.alert = 'full'; u.timer = 2; return; }
      if (b.inn < need) { b.status = job.text.none; b.alert = 'input'; u.timer = 1; return; }
      b.alert = null;
      b.inn -= need; u.job = 'work'; u.timer = def.workTime * hungerF(u); b.working = true;
      b.status = job.text.work + (hungry(u) ? ' (hungrig)' : '');
    } else if (u.job === 'work') {
      u.timer -= dt; if (u.timer > 0) return;
      b.working = false; u.job = 'rest'; u.timer = def.restTime; b.status = job.text.rest;
      if (def.produces === 'donkey') spawnDonkey(b); else produce(b, def);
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
  function spawnCow(b) {
    const [cx, cy] = center(b), spot = standNear(b) || frontTile(b);
    st.animals.push({ id: st.nextId++, kind: 'cow', owner: b.id, x: spot[0] + 0.5, y: spot[1] + 0.5, path: [], face: 1, anim: 0,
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

  // ---------- Essen & Bevölkerung ----------
  const hungry = u => u.food <= 0;
  const hungerF = u => (hungry(u) ? CFG.HUNGRY_FACTOR : 1);
  G.isHungry = hungry;
  // Nahrung im Lager, umgerechnet in Brot-Einheiten
  G.foodUnits = () => FOODS.reduce((a, k) => a + avail(k) * G.RESOURCES[k].food, 0) / CFG.MEAL_INTERVAL;
  G.foodCount = () => FOODS.reduce((a, k) => a + Math.max(0, avail(k)), 0);
  function eat(u) {
    if (u.food > 0) return;
    const k = FOODS.filter(f => avail(f) > 0).sort((a, c) => G.RESOURCES[c].food - G.RESOURCES[a].food)[0];
    if (k) {
      st.res[k]--; st.stats.eaten++; u.food = G.RESOURCES[k].food; u.warned = false;
      floatText(u.home, `isst ${G.RESOURCES[k].name}`, '#f0d0a0');
    } else if (!u.warned) { u.warned = true; floatText(u.home, 'Hunger!', '#ff9a7a'); }
  }
  G.birthNeed = () => Math.ceil(st.units.filter(u => u.home).length / 2) + CFG.BIRTH_BREAD;
  function updatePopulation(dt) {
    st.birthT += dt; if (st.birthT < CFG.BIRTH_INTERVAL) return;
    st.birthT = 0;
    if (G.population() >= G.popCap() || G.foodUnits() < G.birthNeed()) return;
    let need = CFG.BIRTH_BREAD * CFG.MEAL_INTERVAL; // billigste Nahrung zuerst verbrauchen
    for (const k of FOODS.slice().sort((a, c) => G.RESOURCES[a].food - G.RESOURCES[c].food))
      while (need > 0 && avail(k) > 0) { st.res[k]--; need -= G.RESOURCES[k].food; }
    st.hq.idle++; st.stats.born++;
    floatText(st.hq, 'Neuer Bewohner!', '#bfe7a0'); G.sfx('done');
  }

  // ---------- Abreißen ----------
  function sendHome(u) {
    if (u.target) { (u.target.n || u.target).reserved = false; u.target = null; }
    u.site = null; u.home = null; u.job = null; u.action = 'walk'; u.path = []; u.onArrive = null;
    if (u.kind !== 'builder') u.kind = 'resident';
    goStore(u);
  }
  G.demolishBuilding = function (b) {
    if (!b || b.type === 'hq' || !alive(b)) return false;
    const def = G.BUILDINGS[b.type], k = b.state === 'site' ? 1 : CFG.REFUND;
    for (const [r, v] of Object.entries(def.cost || {})) st.res[r] += Math.floor(v * k);
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) W.buildingAt[W.idx(b.x + i, b.y + j)] = -1;
    st.buildings.splice(st.buildings.indexOf(b), 1);
    if (def.storage) { st.hq.idle += b.idle; st.hq.donk += b.donk; }
    for (const [i, n] of W.nature) if (n.kind === 'field' && n.owner === b.id) W.nature.delete(i);
    st.animals = st.animals.filter(a => a.owner !== b.id);
    if (b.builder && st.units.includes(b.builder)) sendHome(b.builder);
    if (b.worker && st.units.includes(b.worker)) {
      const u = b.worker; if (u.hidden) { const [dx, dy] = doorPoint(b); u.x = dx; u.y = dy; u.hidden = false; }
      sendHome(u);
    }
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

  // ---------- Hauptupdate ----------
  G.update = function (dt) {
    st.time += dt;
    for (const b of st.buildings) {
      if (b.state === 'site' && !b.builder && st.builders > 0) assignBuilder(b);
      else if (b.state === 'site' && !b.builder) b.status = 'Wartet auf einen Handwerker';
      const def = G.BUILDINGS[b.type];
      if (b.state === 'done' && def.job && !b.worker) {
        if (assignResident(b)) b.alert = null; else { b.status = 'Kein freier Bewohner'; b.alert = 'worker'; }
      }
      if (b.upgrading && !b.builder && st.builders > 0) assignBuilder(b);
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
    updateNature(dt);
    updatePopulation(dt);
    for (const p of st.particles) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    st.particles = st.particles.filter(p => p.life > 0);
    for (const f of st.floaters) { f.life -= dt; f.y -= 14 * dt; }
    st.floaters = st.floaters.filter(f => f.life > 0);
  };
})();
