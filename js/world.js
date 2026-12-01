// Karte: Inselgenerierung, Nebel des Krieges, Wegfindung, Gelände-Cache
(function () {
  const N = G.CFG.MAP_SIZE;
  const W = (G.world = {
    N,
    tiles: new Uint8Array(N * N),     // 0 Wasser, 1 Sand, 2 Gras, 3 Gebirge
    variant: new Uint8Array(N * N),
    explored: new Uint8Array(N * N),
    nature: new Map(),                // idx -> {kind:'tree'|'rock'|'bush', ...}
    buildingAt: new Int32Array(N * N).fill(-1),
    road: new Uint8Array(N * N),     // 1 = Straße
    isl: new Uint8Array(N * N),      // Insel-Nummer (0 = Wasser, 1 = Hauptinsel, 2 = ferne Insel)
    fogDirty: true,
  });
  const OX = N * 16 + 16, OY = 16;
  W.pxW = N * 32 + 32; W.pxH = N * 16 + 40;

  W.idx = (x, y) => y * N + x;
  W.inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  W.isLand = (x, y) => W.inside(x, y) && W.tiles[W.idx(x, y)] > 0;
  W.isWater = (x, y) => W.inside(x, y) && W.tiles[W.idx(x, y)] === 0;
  W.isRoad = (x, y) => W.inside(x, y) && W.road[W.idx(x, y)] === 1;
  W.tileTop = (x, y) => [OX + (x - y) * 16, OY + (x + y) * 8];
  W.toWorld = (fx, fy) => [OX + (fx - fy) * 16, OY + (fx + fy) * 8];
  W.toTile = (wx, wy) => {
    const ax = (wx - OX) / 16, ay = (wy - OY) / 8;
    return [Math.floor((ax + ay) / 2), Math.floor((ay - ax) / 2)];
  };

  // ---------- Insel erzeugen ----------
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function valueNoise(r, cells) {
    const g = []; for (let i = 0; i < (cells + 1) ** 2; i++) g.push(r());
    return (x, y) => { // x,y in 0..1
      const fx = x * cells, fy = y * cells, ix = Math.min(cells - 1, Math.floor(fx)), iy = Math.min(cells - 1, Math.floor(fy));
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a, b) => g[b * (cells + 1) + a];
      const top = at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx, bot = at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx;
      return top * (1 - sy) + bot * sy;
    };
  }

  W.generate = function () {
    // Hauptinsel: feste Lage und Größe (Rauschen auf 44er-Raster wie früher)
    const r = rng(G.CFG.SEED), n1 = valueNoise(r, 5), n2s = valueNoise(r, 11), c = G.CFG.MAIN_C, M = 44;
    const n2 = (x, y) => n2s(Math.min(1, x * N / M), Math.min(1, y * N / M));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = -1;
      if (x < M && y < M) {
        const d = Math.hypot((x + 0.5 - c) / G.CFG.MAIN_R, (y + 0.5 - c) / G.CFG.MAIN_R);
        h = 1 - d + (n1(x / M, y / M) - 0.5) * 0.55 + (n2s(x / M, y / M) - 0.5) * 0.2;
      }
      W.tiles[W.idx(x, y)] = h > 0.08 ? 2 : 0;
      W.variant[W.idx(x, y)] = Math.floor(r() * 4);
    }
    // Ferne Insel im Südosten
    const ic = (W.isle2Center = [56, 50]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot((x + 0.5 - ic[0]) / 9.5, (y + 0.5 - ic[1]) / 8) + (n1(x / N, y / N) - 0.5) * 0.5;
      if (d < 1) W.tiles[W.idx(x, y)] = 2;
    }
    // Hauptquartier-Bereich garantiert Land
    W.hqPos = [Math.floor(c) - 3, Math.floor(c) - 1];
    for (let y = -4; y <= 5; y++) for (let x = -4; x <= 5; x++) W.tiles[W.idx(W.hqPos[0] + x, W.hqPos[1] + y)] = 2;
    // See im Südwesten
    const lc = (W.lakeCenter = [W.hqPos[0] - 7, W.hqPos[1] + 5]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot((x + 0.5 - lc[0]) / 3.4, (y + 0.5 - lc[1]) / 2.6) + (n2(x / N, y / N) - 0.5) * 0.5;
      if (d < 1) W.tiles[W.idx(x, y)] = 0;
    }
    // Strand an der Küste
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (W.tiles[W.idx(x, y)] !== 2) continue;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
        if (!W.isLand(x + i, y + j)) { W.tiles[W.idx(x, y)] = 1; j = i = 2; }
    }
    // kleines Goldgebirge auf der fernen Insel
    const gc = [ic[0] + 3, ic[1] - 3], gold = [];
    for (let y = gc[1] - 4; y <= gc[1] + 4; y++) for (let x = gc[0] - 4; x <= gc[0] + 4; x++)
      if (W.isLand(x, y) && W.tiles[W.idx(x, y)] === 2 && Math.hypot((x + 0.5 - gc[0]) / 2.8, (y + 0.5 - gc[1]) / 2.3) < 1) { W.tiles[W.idx(x, y)] = 3; gold.push([x, y]); }
    // Gebirge im Norden (nur dort können Minen stehen)
    const mc = (W.mountainCenter = [W.hqPos[0] - 6, W.hqPos[1] - 9]), mtn = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!W.isLand(x, y)) continue;
      const d = Math.hypot((x + 0.5 - mc[0]) / 4.2, (y + 0.5 - mc[1]) / 3.4) + (n2(x / N, y / N) - 0.5) * 0.6;
      if (d < 1) { W.tiles[W.idx(x, y)] = 3; mtn.push([x, y]); }
    }
    // Wald östlich des Hauptquartiers (nur Hauptinsel)
    const fc = [W.hqPos[0] + 8, W.hqPos[1] + 1];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (W.tiles[W.idx(x, y)] !== 2) continue;
      const dHQ = Math.hypot(x - W.hqPos[0] - 0.5, y - W.hqPos[1] - 0.5);
      if (dHQ < 4.5) continue;
      const dF = Math.hypot((x - fc[0]) / 1.0, (y - fc[1]) / 1.4) + (n2(x / N, y / N) - 0.5) * 3;
      const p = dF < 4.5 ? 0.85 : dF < 6.5 ? 0.4 : 0.035;
      if (r() < p) W.nature.set(W.idx(x, y), { kind: 'tree', x, y, v: dF < 5 && r() < 0.5 ? 3 + Math.floor(r() * 2) : Math.floor(r() * 5), state: 'tree', t: 0 });
      else if (dHQ > 5 && r() < 0.02) W.nature.set(W.idx(x, y), { kind: 'rock', x, y, v: Math.floor(r() * 2) });
      else if (r() < 0.025) W.nature.set(W.idx(x, y), { kind: 'bush', x, y });
    }
    W.forestCenter = fc;
    // Steinvorkommen im Norden
    const sc = (W.stoneCenter = [W.hqPos[0] + 1, W.hqPos[1] - 8]);
    for (let y = sc[1] - 4; y <= sc[1] + 4; y++) for (let x = sc[0] - 4; x <= sc[0] + 4; x++) {
      if (!W.inside(x, y) || W.tiles[W.idx(x, y)] !== 2) continue;
      const d = Math.hypot(x - sc[0], (y - sc[1]) * 1.2);
      if (d < 3.6 && r() < (d < 2 ? 0.75 : 0.45)) W.nature.set(W.idx(x, y), { kind: 'rock', x, y, v: Math.floor(r() * 2), big: true, amount: 8 });
    }
    for (const n of W.nature.values()) if (n.kind === 'rock' && !n.amount) n.amount = 3;
    // Natur der fernen Insel: Palmenwälder, Felsen, Goldadern
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (x < M && y < M) continue;
      const i = W.idx(x, y); if (W.tiles[i] !== 2 || W.nature.has(i)) continue;
      const dd = Math.hypot(x - ic[0] + 4, y - ic[1] - 2);
      if (r() < (dd < 3.5 ? 0.5 : 0.1)) W.nature.set(i, { kind: 'tree', x, y, v: Math.floor(r() * 3), state: 'tree', t: 0 });
      else if (r() < 0.04) W.nature.set(i, { kind: 'rock', x, y, v: Math.floor(r() * 2), amount: 4 });
    }
    gold.sort(() => r() - 0.5);
    gold.forEach(([x, y], k) => W.nature.set(W.idx(x, y), k < 2 ? { kind: 'vein', res: 'gold', x, y, amount: G.CFG.VEIN_AMOUNT } : k < 6 ? { kind: 'peak', x, y, v: Math.floor(r() * 4) } : undefined));
    for (const [k, v] of W.nature) if (!v) W.nature.delete(k);
    // Erz- und Kohleadern sowie Felsspitzen im Gebirge
    mtn.sort(() => r() - 0.5);
    let ore = 0, coal = 0;
    for (const [x, y] of mtn) {
      const i = W.idx(x, y);
      if (ore < 3 && r() < 0.3) { W.nature.set(i, { kind: 'vein', res: 'ore', x, y, amount: G.CFG.VEIN_AMOUNT }); ore++; }
      else if (coal < 3 && r() < 0.3) { W.nature.set(i, { kind: 'vein', res: 'coal', x, y, amount: G.CFG.VEIN_AMOUNT }); coal++; }
      else {
        const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => W.inside(x + dx, y + dy) && W.tiles[W.idx(x + dx, y + dy)] === 3);
        if (r() < (inner ? 0.5 : 0.12)) W.nature.set(i, { kind: 'peak', x, y, v: Math.floor(r() * 4) });
      }
    }
    W.computeIslands();
  };

  // Inseln nummerieren (Flutfüllung über Land) und Anlegestelle der fernen Insel bestimmen
  W.computeIslands = function () {
    W.isl.fill(0);
    let id = 0;
    const seeds = [W.hqPos, W.isle2Center].concat([...Array(N * N).keys()].map(i => [i % N, (i / N) | 0]));
    for (const [sx, sy] of seeds) {
      if (!W.isLand(sx, sy) || W.isl[W.idx(sx, sy)]) continue;
      id++;
      const stack = [[sx, sy]]; W.isl[W.idx(sx, sy)] = id;
      while (stack.length) {
        const [x, y] = stack.pop();
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const nx = x + i, ny = y + j;
          if (W.isLand(nx, ny) && !W.isl[W.idx(nx, ny)]) { W.isl[W.idx(nx, ny)] = id; stack.push([nx, ny]); }
        }
      }
    }
    // Anlegestelle: Küstenfeld der fernen Insel, das der Hauptinsel am nächsten liegt
    let best = null, bd = Infinity;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (W.isl[W.idx(x, y)] !== 2 || W.tiles[W.idx(x, y)] === 3 || W.nature.has(W.idx(x, y))) continue;
      if (!W.isLand(x, y + 1) || W.isl[W.idx(x, y + 1)] !== 2) continue;
      if (!W.waterNeighbor(x, y)) continue;
      const d = Math.hypot(x - G.CFG.MAIN_C, y - G.CFG.MAIN_C);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    W.isle2Dock = best;
  };
  W.islandAt = (x, y) => (W.inside(x, y) ? W.isl[W.idx(x, y)] : 0);
  W.waterNeighbor = (x, y) => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => W.isWater(a, b)) || null;
  // Weg übers Wasser (8 Richtungen, Breitensuche) von Wasserfeld zu Wasserfeld
  W.findSeaPath = function (sx, sy, gx, gy) {
    const prev = new Int32Array(N * N).fill(-2), q = [W.idx(sx, sy)], goal = W.idx(gx, gy);
    prev[q[0]] = -1;
    for (let h = 0; h < q.length; h++) {
      const cur = q[h]; if (cur === goal) break;
      const cx = cur % N, cy = (cur / N) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const nx = cx + i, ny = cy + j;
        if (!W.isWater(nx, ny) || prev[W.idx(nx, ny)] !== -2) continue;
        if (i && j && (!W.isWater(cx + i, cy) || !W.isWater(cx, cy + j))) continue;
        prev[W.idx(nx, ny)] = cur; q.push(W.idx(nx, ny));
      }
    }
    if (prev[goal] === -2) return null;
    const path = []; for (let i = goal; i >= 0; i = prev[i]) path.push([i % N + 0.5, ((i / N) | 0) + 0.5]);
    return path.reverse();
  };

  // ---------- Nebel ----------
  W.reveal = function (cx, cy, rad) {
    let changed = false;
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++)
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        if (!W.inside(x, y) || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > rad) continue;
        const i = W.idx(x, y); if (!W.explored[i]) { W.explored[i] = 1; changed = true; }
      }
    if (changed) W.fogDirty = true;
  };
  W.isExplored = (x, y) => W.inside(x, y) && W.explored[W.idx(x, y)] === 1;

  // ---------- Wegfindung (A*, 8 Richtungen) ----------
  W.walkable = (x, y) => W.isLand(x, y) && W.buildingAt[W.idx(x, y)] < 0;
  W.findPath = function (sx, sy, gx, gy) {
    const start = W.idx(sx, sy), goal = W.idx(gx, gy);
    const g = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
    const heap = [];
    const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
    const h = i => { const dx = Math.abs(i % N - gx), dy = Math.abs(((i / N) | 0) - gy); return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) / G.CFG.ROAD_SPEED; };
    const ok = (x, y) => { const i = W.idx(x, y); return i === goal || i === start ? W.inside(x, y) : W.walkable(x, y); };
    g[start] = 0; push(start, h(start));
    while (heap.length) {
      const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
      if (cur === goal) break;
      const cx = cur % N, cy = (cur / N) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy; if (!W.inside(nx, ny) || !ok(nx, ny)) continue;
        if (dx && dy && (!ok(cx + dx, cy) || !ok(cx, cy + dy))) continue; // keine Ecken schneiden
        const ni = W.idx(nx, ny), cost = g[cur] + ((dx && dy ? 1.414 : 1) + (W.nature.get(ni)?.state === 'tree' ? 0.6 : 0)) * (W.road[ni] && W.road[cur] ? 1 / G.CFG.ROAD_SPEED : 1);
        if (cost < g[ni]) { g[ni] = cost; from[ni] = cur; push(ni, cost + h(ni)); }
      }
    }
    if (from[goal] < 0 && goal !== start) return null;
    const path = []; for (let i = goal; i !== start; i = from[i]) path.push([i % N, (i / N) | 0]);
    return path.reverse();
  };

  // ---------- Straßen ----------
  W.canRoad = (x, y) => {
    if (!W.isLand(x, y) || !W.isExplored(x, y) || W.buildingAt[W.idx(x, y)] >= 0) return false;
    const n = W.nature.get(W.idx(x, y)); return !n || n.kind === 'bush';
  };
  // Straßenverlauf (4 Richtungen, damit die Teile verbunden aussehen)
  W.findRoadPath = function (sx, sy, gx, gy) {
    if (!W.canRoad(sx, sy) || !W.canRoad(gx, gy)) return null;
    const prev = new Int32Array(N * N).fill(-1), dist = new Float32Array(N * N).fill(Infinity), q = [[0, W.idx(sx, sy)]];
    dist[W.idx(sx, sy)] = 0;
    while (q.length) {
      q.sort((a, b) => b[0] - a[0]);
      const [d, cur] = q.pop(); if (d > dist[cur]) continue;
      const cx = cur % N, cy = (cur / N) | 0; if (cx === gx && cy === gy) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy; if (!W.canRoad(nx, ny)) continue;
        const ni = W.idx(nx, ny), nd = d + (W.road[ni] ? 0.6 : 1) + (prev[cur] >= 0 && (prev[cur] - cur) !== (cur - ni) ? 0.05 : 0);
        if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; q.push([nd, ni]); }
      }
    }
    const goal = W.idx(gx, gy); if (dist[goal] === Infinity) return null;
    const path = []; for (let i = goal; i >= 0; i = prev[i]) path.push([i % N, (i / N) | 0]);
    return path.reverse();
  };
  W.roadMask = (x, y) => (W.isRoad(x + 1, y) ? 1 : 0) | (W.isRoad(x, y + 1) ? 2 : 0) | (W.isRoad(x - 1, y) ? 4 : 0) | (W.isRoad(x, y - 1) ? 8 : 0);

  // ---------- Gelände- und Nebel-Cache ----------
  W.buildTerrain = function () {
    const c = W.terrain || document.createElement('canvas'); c.width = W.pxW; c.height = W.pxH;
    const g = c.getContext('2d'), S = G.SPR;
    g.clearRect(0, 0, W.pxW, W.pxH);
    const nearLand = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (W.isLand(x + i, y + j)) return true; return false; };
    for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) { // Wasser zuerst
      const y = s - x; if (y < 0 || y >= N || W.isLand(x, y)) continue;
      const [tx, ty] = W.tileTop(x, y), v = W.variant[W.idx(x, y)] & 1;
      g.drawImage(nearLand(x, y) ? S.waterShallow[v] : S.waterDeep[v], tx - 16, ty);
    }
    for (let s = 0; s < 2 * N - 1; s++) for (let x = 0; x < N; x++) {
      const y = s - x; if (y < 0 || y >= N || !W.isLand(x, y)) continue;
      const [tx, ty] = W.tileTop(x, y), t = W.tiles[W.idx(x, y)], v = W.variant[W.idx(x, y)];
      g.drawImage(t === 3 ? S.mountain[v % 3] : t === 2 ? S.grass[v] : S.sand[v & 1], tx - 16, ty);
      if (t === 3) { // Felswand zum tieferen Land
        if (W.isLand(x + 1, y) && W.tiles[W.idx(x + 1, y)] !== 3) g.drawImage(S.rockR, tx - 16, ty);
        if (W.isLand(x, y + 1) && W.tiles[W.idx(x, y + 1)] !== 3) g.drawImage(S.rockL, tx - 16, ty);
      }
      if (!W.isLand(x + 1, y)) g.drawImage(t === 1 ? S.cliffSandR : S.cliffR, tx - 16, ty);
      if (!W.isLand(x, y + 1)) g.drawImage(t === 1 ? S.cliffSandL : S.cliffL, tx - 16, ty);
      if (W.road[W.idx(x, y)]) g.drawImage(S.road[W.roadMask(x, y)], tx - 16, ty);
    }
    W.terrain = c; W.terrainDirty = false;
  };
  W.buildFog = function () {
    if (!W.fog) { W.fog = document.createElement('canvas'); W.fog.width = W.pxW; W.fog.height = W.pxH; }
    const g = W.fog.getContext('2d'), S = G.SPR;
    g.clearRect(0, 0, W.pxW, W.pxH);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (W.explored[W.idx(x, y)]) continue;
      let edge = false;
      for (let j = -1; j <= 1 && !edge; j++) for (let i = -1; i <= 1; i++) if (W.isExplored(x + i, y + j)) { edge = true; break; }
      const [tx, ty] = W.tileTop(x, y);
      g.drawImage(edge ? S.fogEdge : S.fog, tx - 16, ty);
      if (!edge) g.drawImage(S.fog, tx - 16, ty + 4); // deckt Klippen ab
    }
    W.fogDirty = false;
  };
})();
