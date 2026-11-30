// Spielzustand & Logik: Gebäude, Handwerker, Bewohner, Holzfäller, Partikel
(function () {
  const W = G.world;
  const st = (G.state = {
    res: {}, residents: G.START_POP.residents, builders: G.START_POP.builders,
    buildings: [], units: [], particles: [], floaters: [],
    stats: { woodProduced: 0 }, time: 0, nextId: 1, selected: null,
  });
  for (const k in G.RESOURCES) st.res[k] = G.RESOURCES[k].start;

  // ---------- Gebäude ----------
  G.canPlace = function (type, x, y) {
    const def = G.BUILDINGS[type];
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
      const tx = x + i, ty = y + j;
      if (!W.inside(tx, ty) || W.tiles[W.idx(tx, ty)] !== 2 || !W.isExplored(tx, ty)) return false;
      if (W.buildingAt[W.idx(tx, ty)] >= 0) return false;
      const n = W.nature.get(W.idx(tx, ty)); if (n && n.kind !== 'bush') return false;
    }
    const [fx, fy] = frontTile({ x, y, size: def.size });
    return W.walkable(fx, fy); // Eingang muss frei sein
  };
  G.canAfford = type => Object.entries(G.BUILDINGS[type].cost || {}).every(([k, v]) => st.res[k] >= v);

  function addBuilding(type, x, y, state) {
    const def = G.BUILDINGS[type];
    const b = { id: st.nextId++, type, x, y, size: def.size, state, progress: state === 'done' ? 1 : 0,
      builder: null, worker: null, workerHome: false, produced: 0, status: '' };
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
  };

  function frontTile(b) { return [b.x + Math.floor(b.size / 2), b.y + b.size]; }
  function doorPoint(b) { return [b.x + b.size / 2, b.y + b.size - 0.05]; }
  function center(b) { return [b.x + b.size / 2, b.y + b.size / 2]; }
  G.buildingCenter = center;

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
  function removeUnit(u) { st.units.splice(st.units.indexOf(u), 1); }

  function moveUnit(u, dt) {
    if (!u.path.length) return;
    let rest = G.CFG.UNIT_SPEED * dt;
    while (rest > 0 && u.path.length) {
      const [tx, ty] = u.path[0], dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
      const sdx = dx - dy; if (Math.abs(sdx) > 0.05) u.face = sdx > 0 ? 1 : -1;
      if (d <= rest) { u.x = tx; u.y = ty; u.path.shift(); rest -= d; }
      else { u.x += dx / d * rest; u.y += dy / d * rest; rest = 0; }
    }
    u.anim += dt;
    const ti = W.idx(Math.floor(u.x), Math.floor(u.y));
    if (ti !== u.lastTile) { u.lastTile = ti; W.reveal(u.x, u.y, G.CFG.UNIT_SIGHT); }
    if (!u.path.length && u.onArrive) { const cb = u.onArrive; u.onArrive = null; cb(); }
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
    const [cx, cy] = center(b); u.face = (cx - cy) - (u.x - u.y) >= 0 ? 1 : -1;
    b.status = 'Wird gebaut';
  }
  function updateBuilder(u, dt) {
    const b = u.site; if (!b || u.action !== 'hammer') return;
    const before = Math.floor(u.timer / 0.45);
    u.timer += dt;
    if (Math.floor(u.timer / 0.45) !== before && before % 2 === 1) { G.sfx('hammer'); dust(b, 3); }
    b.progress = Math.min(1, b.progress + dt / G.BUILDINGS[b.type].buildTime);
    if (b.progress >= 1) {
      b.state = 'done'; b.status = 'Fertig – wartet auf Bewohner'; u.site = null;
      W.reveal(b.x + b.size / 2, b.y + b.size / 2, G.BUILDINGS[b.type].sight);
      G.sfx('done'); dust(b, 16); floatText(b, 'Fertig!', '#ffe38a');
      enter(u, st.hq, () => { removeUnit(u); st.builders++; });
    }
  }

  // ---------- Bewohner & Holzfäller ----------
  function assignResident(b) {
    const u = spawn('resident', st.hq);
    if (!enter(u, b, () => moveIn(u, b))) { removeUnit(u); return; }
    st.residents--; b.worker = u; b.status = 'Bewohner zieht ein';
  }
  function moveIn(u, b) {
    const job = G.BUILDINGS[b.type].job;
    u.kind = job; u.home = b; u.job = 'rest'; u.timer = G.BUILDINGS[b.type].restTime;
    b.workerHome = true; b.status = 'Holzfäller ruht sich aus';
    G.sfx('done'); floatText(b, 'Holzfäller zieht ein!', '#bfe7a0');
  }
  function findTree(b) {
    const def = G.BUILDINGS[b.type], [cx, cy] = center(b);
    let best = null, bd = Infinity;
    for (const n of W.nature.values()) {
      if (n.kind !== 'tree' || n.state !== 'tree' || n.reserved) continue;
      const d = Math.hypot(n.x + 0.5 - cx, n.y + 0.5 - cy);
      if (d <= def.workRadius && d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function chopSpot(u, n) {
    let best = null, bd = Infinity;
    for (const [dx, dy] of [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const x = n.x + dx, y = n.y + dy; if (!W.walkable(x, y)) continue;
      const tree = W.nature.get(W.idx(x, y)), d = Math.hypot(x - u.x, y - u.y) + (tree && tree.state === 'tree' ? 3 : 0) + (dy === -1 ? 1 : 0);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return best;
  }
  function updateWoodcutter(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type];
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      const n = findTree(b);
      if (!n) { b.status = 'Keine Bäume in Reichweite'; u.timer = 3; return; }
      const spot = chopSpot(u, n);
      if (!spot) { u.timer = 2; return; }
      n.reserved = true; u.tree = n;
      // knapp neben dem Baum stehen, Richtung Baum
      const end = [spot[0] + 0.5 + (n.x - spot[0]) * 0.35, spot[1] + 0.5 + (n.y - spot[1]) * 0.35];
      if (!walkTo(u, spot[0], spot[1], end, () => { u.job = 'chop'; u.action = 'chop'; u.timer = 0; u.face = ((n.x - n.y) - (u.x - u.y)) >= 0 ? 1 : -1; b.status = 'Fällt einen Baum'; })) {
        n.reserved = false; u.timer = 2; return;
      }
      u.job = 'toTree'; b.status = 'Geht zum Wald';
    } else if (u.job === 'chop') {
      const before = Math.floor(u.timer / 0.4);
      u.timer += dt;
      const now = Math.floor(u.timer / 0.4);
      if (now !== before && now % 2 === 0) { G.sfx('chop'); chips(u.tree); u.tree.shake = 0.15; }
      if (u.timer >= def.chopTime) {
        const n = u.tree; n.state = 'falling'; n.t = 0; n.fallDir = u.face;
        G.sfx('fall'); u.carry = 'log'; u.job = 'home'; b.status = 'Bringt Holz nach Hause';
        enter(u, b, () => {
          u.carry = null; u.job = 'rest'; u.timer = def.restTime;
          st.res.wood++; st.stats.woodProduced++; b.produced++;
          b.status = 'Holzfäller ruht sich aus';
          floatText(b, '+1 Holz', '#ffd48a', 'wood'); G.sfx('coin');
        });
      }
    }
  }

  // ---------- Natur ----------
  function updateNature(dt) {
    for (const [i, n] of W.nature) {
      if (n.shake > 0) n.shake -= dt;
      if (n.state === 'falling') { n.t += dt; if (n.t > 0.9) { n.state = 'stump'; n.t = 0; leaves(n); } }
      else if (n.state === 'stump') { n.t += dt; if (n.t > 60) W.nature.delete(i); }
    }
  }

  // ---------- Effekte ----------
  function particle(wx, wy, vx, vy, col, life, g = 60) { st.particles.push({ x: wx, y: wy, vx, vy, col, life, max: life, g }); }
  function dust(b, n) {
    const [cx, cy] = center(b), [wx, wy] = W.toWorld(cx, cy);
    for (let i = 0; i < n; i++) particle(wx + (Math.random() - 0.5) * 20, wy + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 20, -10 - Math.random() * 15, Math.random() < 0.5 ? '#cbb38a' : '#a89470', 0.8, 15);
  }
  function chips(n) {
    const [wx, wy] = W.toWorld(n.x + 0.5, n.y + 0.5);
    for (let i = 0; i < 4; i++) particle(wx + (Math.random() - 0.5) * 4, wy - 6, (Math.random() - 0.5) * 50, -30 - Math.random() * 30, Math.random() < 0.5 ? '#e4c48a' : '#a8743f', 0.6, 160);
  }
  function leaves(n) {
    const [wx, wy] = W.toWorld(n.x + 0.5, n.y + 0.5);
    for (let i = 0; i < 12; i++) particle(wx + (n.fallDir || 1) * 14 + (Math.random() - 0.5) * 16, wy - 4, (Math.random() - 0.5) * 40, -20 - Math.random() * 30, Math.random() < 0.5 ? '#5aa845' : '#3f8a35', 1, 80);
  }
  function floatText(b, text, col, icon) {
    const [cx, cy] = center(b), [wx, wy] = W.toWorld(cx, cy);
    st.floaters.push({ x: wx, y: wy - (b.size > 1 ? 50 : 28), text, col, icon, life: 1.8 });
  }

  // ---------- Hauptupdate ----------
  G.update = function (dt) {
    st.time += dt;
    for (const b of st.buildings) {
      if (b.state === 'site' && !b.builder && st.builders > 0) assignBuilder(b);
      else if (b.state === 'site' && !b.builder) b.status = 'Wartet auf einen Handwerker';
      const def = G.BUILDINGS[b.type];
      if (b.state === 'done' && def.job && !b.worker) {
        if (st.residents > 0) assignResident(b); else b.status = 'Kein freier Bewohner';
      }
    }
    for (const u of st.units.slice()) {
      moveUnit(u, dt);
      if (u.kind === 'builder') updateBuilder(u, dt);
      else if (u.kind === 'woodcutter') updateWoodcutter(u, dt);
      if (!u.path.length) u.anim += dt;
    }
    updateNature(dt);
    for (const p of st.particles) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    st.particles = st.particles.filter(p => p.life > 0);
    for (const f of st.floaters) { f.life -= dt; f.y -= 14 * dt; }
    st.floaters = st.floaters.filter(f => f.life > 0);
  };
})();
