// Spielzustand & Logik: Gebäude, Straßen, Handwerker, Bewohner, Berufe, Natur, Effekte
(function () {
  const W = G.world, CFG = G.CFG;
  const st = (G.state = {
    res: {}, residents: G.START_POP.residents, builders: G.START_POP.builders,
    buildings: [], units: [], particles: [], floaters: [],
    stats: { wood: 0, stone: 0, fish: 0, wheat: 0, flour: 0, bread: 0, planted: 0, roads: 0, born: 0, eaten: 0 }, birthT: 0, time: 0, nextId: 1, selected: null,
  });
  for (const k in G.RESOURCES) st.res[k] = G.RESOURCES[k].start;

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
  G.canAfford = type => Object.entries(G.BUILDINGS[type].cost || {}).every(([k, v]) => st.res[k] >= v);

  function addBuilding(type, x, y, state) {
    const def = G.BUILDINGS[type];
    const b = { id: st.nextId++, type, x, y, size: def.size, state, progress: state === 'done' ? 1 : 0,
      builder: null, worker: null, workerHome: false, produced: 0, status: '', stock: 0, reservedOut: 0, angle: 0, working: false };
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
  const faceTo = (u, x, y) => { u.face = ((x - y) - (u.x - u.y)) >= 0 ? 1 : -1; };

  function moveUnit(u, dt) {
    if (!u.path.length) return;
    const onRoad = W.isRoad(Math.floor(u.x), Math.floor(u.y));
    let rest = CFG.UNIT_SPEED * (onRoad ? CFG.ROAD_SPEED : 1) * dt;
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
    b.progress = Math.min(1, b.progress + dt / G.BUILDINGS[b.type].buildTime);
    if (b.progress >= 1) {
      b.state = 'done'; b.status = 'Fertig – wartet auf Bewohner'; u.site = null;
      W.reveal(b.x + b.size / 2, b.y + b.size / 2, G.BUILDINGS[b.type].sight);
      G.sfx('done'); dust(b, 16); floatText(b, 'Fertig!', '#ffe38a');
      enter(u, st.hq, () => { removeUnit(u); st.builders++; });
    }
  }

  // ---------- Bewohner ziehen ein ----------
  function assignResident(b) {
    const u = spawn('resident', st.hq);
    if (!enter(u, b, () => moveIn(u, b))) { removeUnit(u); return; }
    st.residents--; b.worker = u; b.status = 'Bewohner zieht ein';
  }
  function moveIn(u, b) {
    const def = G.BUILDINGS[b.type];
    u.kind = def.job; u.home = b; u.job = 'rest'; u.timer = def.restTime; u.food = CFG.MEAL_INTERVAL;
    b.workerHome = true; b.status = JOBS[def.job].text.rest;
    G.sfx('done'); floatText(b, `${def.jobName} zieht ein!`, '#bfe7a0');
  }

  // ---------- Berufe ----------
  function nearestNature(b, test) {
    const [cx, cy] = center(b), R = G.BUILDINGS[b.type].workRadius;
    let best = null, bd = Infinity;
    for (const n of W.nature.values()) {
      if (n.reserved || !test(n)) continue;
      const d = Math.hypot(n.x + 0.5 - cx, n.y + 0.5 - cy);
      if (d <= R && d < bd) { bd = d; best = n; }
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
        const [cx, cy] = center(b), R = G.BUILDINGS[b.type].workRadius, taken = new Set(st.units.filter(o => o.target && o.kind === 'fisher').map(o => o.target.key));
        let best = null, bd = Infinity;
        for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
          if (!W.walkable(x, y) || taken.has(W.idx(x, y))) continue;
          const wt = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).find(([wx, wy]) => W.isWater(wx, wy));
          if (!wt) continue;
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + (W.lakeCenter && Math.hypot(wt[0] - W.lakeCenter[0], wt[1] - W.lakeCenter[1]) < 5 ? -1 : 0);
          if (d <= R && d < bd) { bd = d; best = { x, y, key: W.idx(x, y), water: wt }; }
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
        const [cx, cy] = center(b), R = G.BUILDINGS[b.type].workRadius, opts = [];
        for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d > R || d < 1.5 || !plantable(x, y)) continue;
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
        const R = G.BUILDINGS[b.type].workRadius, opts = [];
        for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d <= R && fieldFree(x, y)) opts.push({ task: 'sow', n: null, x, y, d: d + Math.random() * 0.3 });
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
    miller: { processor: true, text: { rest: 'Müller wartet', go: 'Holt Weizen von der Farm', back: 'Bringt Weizen zur Mühle', work: 'Mahlt Mehl', none: 'Wartet auf Weizen von einer Getreidefarm' } },
    baker: { processor: true, text: { rest: 'Bäcker wartet', go: 'Holt Mehl von der Windmühle', back: 'Bringt Mehl zur Bäckerei', work: 'Backt Brot', none: 'Wartet auf Mehl von einer Windmühle' } },
  });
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

  function updateWorker(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type], job = JOBS[u.kind];
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      eat(u);
      const t = job.find(b, u);
      if (!t) { b.status = job.text.none; u.timer = 3; return; }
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
          if (item && def.produces) {
            st.res[def.produces]++; st.stats[def.produces]++; b.produced++; if (def.localStock) b.stock++;
            floatText(b, `+1 ${G.RESOURCES[def.produces].name}`, '#ffd48a'); G.sfx('coin');
          }
        });
      }
    }
  }

  // ---------- Verarbeiter (Müller, Bäcker) ----------
  const alive = b => st.buildings.includes(b);
  function updateProcessor(u, dt) {
    const b = u.home, def = G.BUILDINGS[b.type], job = JOBS[u.kind], inName = G.RESOURCES[def.input].name;
    if (u.job === 'rest') {
      u.timer -= dt; if (u.timer > 0) return;
      eat(u);
      const [cx, cy] = center(b);
      const src = st.buildings.filter(o => o.type === def.inputFrom && o.state === 'done' && o.stock - o.reservedOut > 0)
        .sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy))[0];
      if (!src) { b.status = job.text.none; u.timer = 2; return; }
      const [fx, fy] = frontTile(src);
      if (!walkTo(u, fx, fy, null, () => fetch(u, src))) { u.timer = 2; return; }
      src.reservedOut++; u.src = src; u.job = 'go'; b.status = job.text.go;
    } else if (u.job === 'work') {
      u.timer -= dt; if (u.timer > 0) return;
      b.working = false; u.job = 'rest'; u.timer = def.restTime; b.status = job.text.rest;
      st.res[def.produces]++; st.stats[def.produces]++; b.produced++; if (def.localStock) b.stock++;
      floatText(b, `+1 ${G.RESOURCES[def.produces].name}`, '#ffd48a'); G.sfx('coin');
    }
    function fetch(u, src) {
      u.src = null;
      if (alive(src)) src.reservedOut = Math.max(0, src.reservedOut - 1);
      const got = alive(src) && src.stock > 0;
      if (got) { src.stock--; st.res[def.input]--; u.carry = def.input; b.status = job.text.back; }
      enter(u, b, () => {
        u.carry = null;
        if (got) { u.job = 'work'; u.timer = def.workTime * hungerF(u); b.working = true; b.status = job.text.work + (hungry(u) ? ' (hungrig)' : ''); }
        else { u.job = 'rest'; u.timer = 1; b.status = `Kein ${inName} abgeholt`; }
      }) || (u.job = 'rest');
      if (!got) b.status = `Kein ${inName} abgeholt`;
    }
  }

  // ---------- Essen & Bevölkerung ----------
  const hungry = u => u.food <= 0;
  const hungerF = u => (hungry(u) ? CFG.HUNGRY_FACTOR : 1);
  G.isHungry = hungry;
  function eat(u) {
    if (u.food > 0) return;
    if (st.res.bread > 0) {
      st.res.bread--; st.stats.eaten++; u.food = CFG.MEAL_INTERVAL; u.warned = false;
      floatText(u.home, 'isst Brot', '#f0d0a0');
    } else if (!u.warned) { u.warned = true; floatText(u.home, 'Hunger!', '#ff9a7a'); }
  }
  function updatePopulation(dt) {
    st.birthT += dt; if (st.birthT < CFG.BIRTH_INTERVAL) return;
    st.birthT = 0;
    const workers = st.units.filter(u => u.home).length, pop = G.population();
    if (pop < CFG.MAX_POP && st.res.bread >= G.birthNeed(workers)) {
      st.res.bread -= CFG.BIRTH_BREAD; st.residents++; st.stats.born++;
      floatText(st.hq, 'Neuer Bewohner!', '#bfe7a0'); G.sfx('done');
    }
  }
  G.population = () => st.residents + st.builders + st.units.length;
  G.birthNeed = workers => Math.ceil((workers ?? st.units.filter(u => u.home).length) / 2) + CFG.BIRTH_BREAD;

  // ---------- Abreißen ----------
  function sendHome(u) {
    if (u.target) { (u.target.n || u.target).reserved = false; u.target = null; }
    if (u.src && alive(u.src)) u.src.reservedOut = Math.max(0, u.src.reservedOut - 1);
    const wasBuilder = u.kind === 'builder';
    u.src = null; u.site = null; u.home = null; u.job = null; u.carry = null; u.action = 'walk'; u.path = []; u.onArrive = null;
    if (!wasBuilder) u.kind = 'resident';
    const back = () => { removeUnit(u); if (wasBuilder) st.builders++; else st.residents++; };
    if (!enter(u, st.hq, back)) back();
  }
  G.demolishBuilding = function (b) {
    if (!b || b.type === 'hq' || !alive(b)) return false;
    const def = G.BUILDINGS[b.type], k = b.state === 'site' ? 1 : CFG.REFUND;
    for (const [r, v] of Object.entries(def.cost || {})) st.res[r] += Math.floor(v * k);
    if (b.stock && def.produces) st.res[def.produces] = Math.max(0, st.res[def.produces] - b.stock);
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) W.buildingAt[W.idx(b.x + i, b.y + j)] = -1;
    st.buildings.splice(st.buildings.indexOf(b), 1);
    for (const [i, n] of W.nature) if (n.kind === 'field' && n.owner === b.id) W.nature.delete(i);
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
        if (st.residents > 0) assignResident(b); else b.status = 'Kein freier Bewohner';
      }
    }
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
    updateNature(dt);
    updatePopulation(dt);
    for (const p of st.particles) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    st.particles = st.particles.filter(p => p.life > 0);
    for (const f of st.floaters) { f.life -= dt; f.y -= 14 * dt; }
    st.floaters = st.floaters.filter(f => f.life > 0);
  };
})();
