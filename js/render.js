// Zeichnen der Welt (Kamera, Gelände, Objekte, Effekte)
(function () {
  const W = G.world, S = G.SPR, st = G.state;
  const cvs = document.getElementById('game'), ctx = cvs.getContext('2d');
  const cam = (G.cam = { x: 0, y: 0, z: 3 });
  let vw = 0, vh = 0, dpr = 1;

  G.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    cvs.width = Math.round(vw * dpr); cvs.height = Math.round(vh * dpr);
    cvs.style.width = vw + 'px'; cvs.style.height = vh + 'px';
    G.clampCam();
  };
  G.screenToWorld = (sx, sy) => [(sx - vw / 2) / cam.z + cam.x, (sy - vh / 2) / cam.z + cam.y];
  G.worldToScreen = (wx, wy) => [(wx - cam.x) * cam.z + vw / 2, (wy - cam.y) * cam.z + vh / 2];
  G.clampCam = function () {
    cam.z = Math.max(G.CFG.MIN_ZOOM, Math.min(G.CFG.MAX_ZOOM, cam.z));
    cam.x = Math.max(0, Math.min(W.pxW, cam.x)); cam.y = Math.max(0, Math.min(W.pxH, cam.y));
  };
  G.viewSize = () => [vw, vh];

  function spr(s, wx, wy) { ctx.drawImage(s.c, Math.round(wx - s.ax), Math.round(wy - s.ay)); }

  function drawAnimal(a, frames, f) {
    const [wx, wy] = W.toWorld(a.x, a.y), s = frames[f] || frames;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), 6, 2, 0, 0, Math.PI * 2); ctx.fill();
    if (a.dead) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, a.t - 1.5));
    if (a.face < 0) { ctx.save(); ctx.translate(Math.round(wx), 0); ctx.scale(-1, 1); ctx.drawImage(s.c, -s.ax, Math.round(wy - s.ay)); ctx.restore(); }
    else spr(s, wx, wy);
    ctx.globalAlpha = 1;
  }
  function drawCritter(a) {
    if (a.dead) return drawAnimal(a, S.animals.deerDead);
    drawAnimal(a, S.animals[a.kind], a.path.length ? Math.floor(a.anim * 5) % 2 : 0);
  }
  function drawPerson(u) {
    if (u.kind === 'donkey') return drawAnimal(u, u.carry ? S.animals.donkeyLoaded : S.animals.donkey, u.path.length ? Math.floor(u.anim * 7) % 2 : 0);
    const [wx, wy] = W.toWorld(u.x, u.y), set = S.people[u.kind] || S.people.resident;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), 4, 2, 0, 0, Math.PI * 2); ctx.fill();
    let frames, f;
    if (u.path.length) {
      frames = u.carry ? (set.carry[u.carry] || set.carry.crate) : set.walk;
      f = Math.floor(u.anim * 7) % 2;
    } else if (set[u.action] && u.action !== 'walk') {
      const step = u.action === 'hammer' ? 0.45 : G.JOBS[u.kind].step;
      frames = set[u.action]; f = Math.floor(u.timer / step) % 2 === 0 ? 1 : 0;
      if (u.action === 'fish' && u.target) { // Angelschnur und Schwimmer
        const [bx, by] = W.toWorld(u.target.water[0] + 0.5, u.target.water[1] + 0.5);
        const tx = Math.round(wx + S.rodTip[0] * u.face), ty = Math.round(wy + S.rodTip[1]), bob = Math.round(by + Math.sin(st.time * 4) * 0.8 - 2);
        ctx.strokeStyle = 'rgba(240,240,240,0.7)'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(tx + 0.5, ty + 0.5); ctx.quadraticCurveTo((tx + bx) / 2, Math.max(ty, bob) + 3, bx, bob); ctx.stroke();
        ctx.fillStyle = '#e04040'; ctx.fillRect(Math.round(bx), bob - 1, 2, 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(bx), bob, 2, 1);
      }
    } else { frames = set.walk; f = 1; }
    const s = frames[f];
    if (u.face < 0) {
      ctx.save(); ctx.translate(Math.round(wx), 0); ctx.scale(-1, 1);
      ctx.drawImage(s.c, -s.ax, Math.round(wy - s.ay)); ctx.restore();
    } else spr(s, wx, wy);
  }

  function drawNature(n) {
    const [wx, wy] = W.toWorld(n.x + 0.5, n.y + 0.5);
    if (n.kind === 'rock') return spr(n.amount > 3 ? S.bigRocks[n.v] : S.rocks[n.v], wx, wy);
    if (n.kind === 'bush') return spr(S.bush, wx, wy);
    if (n.kind === 'vein') return spr(S.veins[n.res], wx, wy);
    if (n.kind === 'peak') return spr(S.peaks[n.v], wx, wy);
    if (n.kind === 'field') { const [tx, ty] = W.tileTop(n.x, n.y); return ctx.drawImage(S.field[n.state], tx - 16, ty - 8); }
    if (n.state === 'stump') return spr(S.stump, wx, wy);
    if (n.state === 'sapling') return spr(S.sapling, wx, wy);
    if (n.state === 'young') return spr(S.young[n.v < 3 ? 1 : 0], wx, wy);
    const t = S.trees[n.v];
    if (n.state === 'falling') {
      spr(S.stump, wx, wy);
      const k = Math.min(1, n.t / 0.8), a = k * k * (Math.PI / 2) * (n.fallDir || 1);
      ctx.save(); ctx.translate(Math.round(wx), Math.round(wy - 3)); ctx.rotate(a);
      ctx.globalAlpha = n.t > 0.75 ? Math.max(0, 1 - (n.t - 0.75) / 0.15) : 1;
      ctx.drawImage(t.c, -t.ax, -t.ay + 3); ctx.restore();
      return;
    }
    const sh = n.shake > 0 ? Math.round(Math.sin(st.time * 60)) : 0;
    spr(t, wx + sh, wy);
  }

  function drawBuilding(b) {
    const [tx, ty] = W.tileTop(b.x, b.y);
    if (b.state === 'done') {
      spr(S.buildings[b.type === 'house' && b.tier > 1 ? 'house' + b.tier : b.type === 'warehouse' && b.level > 1 ? 'warehouse' + b.level : b.type], tx, ty);
      if (b.type === 'hq') drawFlag(tx + S.flagTop[0], ty + S.flagTop[1]);
      if (b.type === 'mill') drawBlades(tx + S.millHub[0], ty + S.millHub[1], b.angle);
      // Rauch: Hauptquartier, bewohnte Häuser und arbeitende Betriebe
      if (b.type === 'hq') drawSmoke(b, tx - 4, ty - 24);
      else if (b.type === 'house' || (b.workerHome && b.worker && b.worker.hidden) || b.working) drawSmoke(b, tx - (b.tier > 1 ? 6 : 0), ty - (b.tier > 1 ? 10 : 0));
      if (b.type === 'hq' && b.level >= 2) { const [ax, ay] = W.toWorld(b.x + b.size + 0.05, b.y + 0.15); spr(S.annex, ax, ay); }
      if (b.type === 'hq' && b.level >= 3) { const [ax, ay] = W.toWorld(b.x + b.size + 0.35, b.y - 0.3); spr(S.tower, ax, ay); }
      if (b.prio) { const img = S.iconImg.star, sp = S.buildings[b.type]; if (img.complete) ctx.drawImage(img, Math.round(tx + 6), Math.round(ty - sp.ay + 2)); }
      if (b.upgrading) bar(tx, ty - S.buildings[b.type].ay - 6, b.upProgress);
      return;
    }
    const st2 = S.sites[b.size], p = b.progress;
    if (p < 0.3) spr(st2[0], tx, ty);
    else {
      spr(st2[1], tx, ty);
      if (p > 0.55) { // fertiges Haus von unten nach oben einblenden
        const full = S.buildings[b.type], k = (p - 0.55) / 0.45, h = Math.round(full.c.height * k);
        ctx.drawImage(full.c, 0, full.c.height - h, full.c.width, h,
          Math.round(tx - full.ax), Math.round(ty - full.ay + full.c.height - h), full.c.width, h);
      }
    }
    // Fortschrittsbalken
    const bx = Math.round(tx - 12), by = Math.round(ty - 24);
    ctx.fillStyle = '#1a120c'; ctx.fillRect(bx - 1, by - 1, 26, 5);
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(bx, by, 24, 3);
    ctx.fillStyle = '#f2c94c'; ctx.fillRect(bx, by, Math.round(24 * p), 3);
  }
  function drawFlag(x, y) {
    const cols = ['#2f6fd1', '#f1d36a'];
    for (let i = 0; i < 9; i++) {
      const off = Math.round(Math.sin(st.time * 6 - i * 0.7) * (i / 9) * 1.6);
      for (let j = 0; j < 5; j++) { ctx.fillStyle = j === 2 ? cols[1] : cols[0]; ctx.fillRect(Math.round(x) + 1 + i, Math.round(y) + j + off, 1, 1); }
    }
  }
  // Windmühlenflügel: drehen sich in der Ebene der Vorderwand
  function drawBlades(hx, hy, ang) {
    const U = [0.894, 0.447], V = [0, -1];
    for (let k = 0; k < 4; k++) {
      const a = ang + k * Math.PI / 2, d = [Math.cos(a) * U[0] + Math.sin(a) * V[0], Math.cos(a) * U[1] + Math.sin(a) * V[1]];
      const q = [Math.cos(a + Math.PI / 2) * U[0] + Math.sin(a + Math.PI / 2) * V[0], Math.cos(a + Math.PI / 2) * U[1] + Math.sin(a + Math.PI / 2) * V[1]];
      for (let t = 2; t <= 30; t += 0.5) {
        ctx.fillStyle = '#4a2d17'; ctx.fillRect(Math.round(hx + d[0] * t), Math.round(hy + d[1] * t), 1, 1);
        if (t < 7) continue;
        for (let w = 1; w <= 6; w += 0.5) {
          ctx.fillStyle = (w > 5.5 || t > 29.5 || Math.round(t) % 6 === 0) ? '#6e4524' : (Math.round(w) % 3 === 0 ? '#d8ccb0' : '#efe6d0');
          ctx.fillRect(Math.round(hx + d[0] * t + q[0] * w), Math.round(hy + d[1] * t + q[1] * w), 1, 1);
        }
      }
    }
    ctx.fillStyle = '#2a1a0c'; ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 3, 3);
  }
  function drawShip(sh) {
    const [wx, wy] = W.toWorld(sh.x, sh.y), bob = Math.round(Math.sin(sh.anim * 2.2));
    ctx.fillStyle = 'rgba(10,30,60,0.35)'; ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy + 2), 14, 4, 0, 0, Math.PI * 2); ctx.fill();
    const s = S.ship;
    if (sh.face < 0) { ctx.save(); ctx.translate(Math.round(wx), 0); ctx.scale(-1, 1); ctx.drawImage(s.c, -s.ax, Math.round(wy - s.ay + bob)); ctx.restore(); }
    else ctx.drawImage(s.c, Math.round(wx - s.ax), Math.round(wy - s.ay + bob));
    if (sh.people + sh.builders > 0) { // Passagiere an Deck
      for (let i = 0; i < Math.min(4, sh.people + sh.builders); i++) { ctx.fillStyle = i < sh.builders ? '#e8b830' : '#5b3a1e'; ctx.fillRect(Math.round(wx - 8 + i * 4), Math.round(wy - 10 + bob), 2, 2); }
    }
    if (sh.path.length && Math.floor(sh.anim * 6) % 2 === 0) { ctx.fillStyle = 'rgba(230,245,255,0.8)'; ctx.fillRect(Math.round(wx - 14 * sh.face), Math.round(wy + 1), 3, 1); }
  }
  function drawSmoke(b, tx, ty) {
    for (let i = 0; i < 3; i++) {
      const t = (st.time * 0.6 + i / 3) % 1;
      ctx.fillStyle = `rgba(220,220,220,${0.55 * (1 - t)})`;
      const s = 2 + Math.round(t * 2);
      ctx.fillRect(Math.round(tx + 6 + Math.sin(t * 6 + i) * 2 + t * 4), Math.round(ty - 22 - t * 14), s, s);
    }
  }

  function waterSparkles() {
    const N = W.N, t = st.time;
    ctx.fillStyle = 'rgba(200,230,255,0.75)';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = W.idx(x, y); if (W.tiles[i] || !W.explored[i]) continue;
      const h = (x * 73856093 ^ y * 19349663) >>> 0, ph = (h % 1000) / 1000;
      const k = (t * 0.35 + ph) % 1; if (k > 0.25) continue;
      const [tx, ty] = W.tileTop(x, y);
      ctx.fillRect(tx - 6 + (h % 12), ty + 5 + ((h >> 4) % 6), k < 0.12 ? 3 : 2, 1);
    }
  }

  function bar(x, y, p) {
    const bx = Math.round(x - 12), by = Math.round(y);
    ctx.fillStyle = '#1a120c'; ctx.fillRect(bx - 1, by - 1, 26, 5);
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(bx, by, 24, 3);
    ctx.fillStyle = '#f2c94c'; ctx.fillRect(bx, by, Math.round(24 * p), 3);
  }
  // Arbeitsbereich als eckiges Feld-Quadrat (auf der Karte eine Raute)
  function rangeArea(x, y, size, R, fill, line) {
    const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(W.N, x + size + R), y1 = Math.min(W.N, y + size + R);
    const pts = [W.toWorld(x0, y0), W.toWorld(x1, y0), W.toWorld(x1, y1), W.toWorld(x0, y1)];
    ctx.save();
    ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([4, 2]); ctx.stroke();
    ctx.restore();
  }
  // Warnblase über einem Gebäude (z. B. keine Bäume in Reichweite)
  const SOURCE_ICON = { tree: 'tree', rock: 'rock', water: 'water', deer: 'deer', cow: 'cow', sheep: 'sheep', sapling: 'sapling', field: 'field', oreVein: 'oreVein', coalVein: 'coalVein' };
  function drawAlert(b) {
    const def = G.BUILDINGS[b.type], kind = b.storeFull && b.out > 0 ? 'storefull' : b.alert;
    if (!kind || b.state !== 'done') return;
    const ic = kind === 'none' ? SOURCE_ICON[def.from && def.from[0]] : kind === 'input' ? (b.missing === 'food' ? 'food' : b.missing) : kind === 'worker' ? 'resident'
      : kind === 'tool' ? 'tools' : kind === 'paused' ? 'pause'
      : kind === 'storefull' ? 'storage' : (def.produces === 'donkey' ? 'donkey' : def.produces);
    const [tx, ty] = W.tileTop(b.x, b.y), sp = S.buildings[b.type];
    if (kind === 'paused') { // dunkle Blase mit Pausezeichen
      const x = Math.round(tx - 10), y = Math.round(ty - sp.ay - 20);
      ctx.drawImage(S.bubble, x, y); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x + 6, y + 4, 3, 10); ctx.fillRect(x + 11, y + 4, 3, 10);
      return;
    }
    const x = Math.round(tx - 10), y = Math.round(ty - sp.ay - 20 + Math.sin(st.time * 3) * 1.5);
    ctx.drawImage(S.bubble, x, y);
    const img = S.iconImg[ic]; if (img && img.complete) ctx.drawImage(img, x + 3, y + 2);
    ctx.fillStyle = '#d02c20';
    if (kind === 'none') for (let i = 0; i < 10; i++) { ctx.fillRect(x + 5 + i, y + 4 + i, 2, 1); ctx.fillRect(x + 14 - i, y + 4 + i, 2, 1); }
    else { // ! oder ? in der Ecke
      ctx.fillRect(x + 14, y + 10, 5, 8); ctx.fillStyle = '#ffffff';
      if (kind === 'full' || kind === 'storefull') { ctx.fillRect(x + 16, y + 11, 1, 4); ctx.fillRect(x + 16, y + 16, 1, 1); }
      else { ctx.fillRect(x + 15, y + 11, 3, 1); ctx.fillRect(x + 17, y + 12, 1, 1); ctx.fillRect(x + 16, y + 13, 1, 2); ctx.fillRect(x + 16, y + 16, 1, 1); }
    }
  }

  const selDia = { 1: S.diamond('#ffe066', 1), 2: S.diamond('#ffe066', 2) };
  const okDia = S.diamond('#7dff7a', 1), badDia = S.diamond('#ff5a5a', 1);
  const okDias = { 1: okDia, 2: S.diamond('#7dff7a', 2) }, badDias = { 1: badDia, 2: S.diamond('#ff5a5a', 2) };

  // ---------- Leben: Vögel und springende Fische ----------
  const life = { birds: [], birdT: 5, fishT: 2, last: 0 };
  function updateLife() {
    const dt = Math.max(0, Math.min(0.5, st.time - life.last)); life.last = st.time;
    const [vw, vh] = G.viewSize(), [x0, y0] = G.screenToWorld(0, 0), [x1, y1] = G.screenToWorld(vw, vh);
    life.birdT -= dt;
    if (life.birdT <= 0) { // Schwarm fliegt quer durchs Bild
      life.birdT = 12 + Math.random() * 20;
      const dir = Math.random() < 0.5 ? 1 : -1, y = y0 + Math.random() * (y1 - y0) * 0.6, n = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) life.birds.push({ x: (dir > 0 ? x0 - 20 : x1 + 20) - dir * i * 9, y: y + (i % 2) * 6 + i * 2, vx: dir * 26, vy: -2 + Math.random() * 4, f: Math.random() * 6 });
    }
    for (const b of life.birds) { b.x += b.vx * dt; b.y += b.vy * dt; b.f += dt * 8; }
    life.birds = life.birds.filter(b => b.x > x0 - 60 && b.x < x1 + 60);
    life.fishT -= dt;
    if (life.fishT <= 0) { // ein Fisch springt in sichtbarem Wasser
      life.fishT = 1.5 + Math.random() * 3;
      for (let k = 0; k < 20; k++) {
        const [tx, ty] = W.toTile(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0));
        if (!W.isWater(tx, ty) || !W.isExplored(tx, ty)) continue;
        const [wx, wy] = W.toWorld(tx + 0.5, ty + 0.5), dir = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < 3; i++) st.particles.push({ x: wx + i * dir, y: wy, vx: dir * 14, vy: -34, col: i ? '#9fb6c8' : '#e08a40', life: 0.9, max: 0.9, g: 75 });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; st.particles.push({ x: wx, y: wy, vx: Math.cos(a) * 9, vy: Math.sin(a) * 4, col: '#d8f0ff', life: 0.6, max: 0.6, g: 0 }); }
        break;
      }
    }
  }
  function drawBirds() {
    for (const b of life.birds) {
      const img = S.bird[Math.floor(b.f) % 2];
      if (b.vx < 0) { ctx.save(); ctx.translate(Math.round(b.x), 0); ctx.scale(-1, 1); ctx.drawImage(img, 0, Math.round(b.y)); ctx.restore(); }
      else ctx.drawImage(img, Math.round(b.x), Math.round(b.y));
    }
  }
  // ---------- Tag und Nacht ----------
  G.darkness = () => { // 0 = Mittag, bis 0.55 = tiefe Nacht
    // Nacht nimmt etwa ein Drittel des Tages ein, mit Dämmerung davor und danach
    const ph = (st.time / G.CFG.DAY_LENGTH) % 1, c = Math.cos(ph * Math.PI * 2), b = Math.max(0, Math.min(1, (c + 0.45) / 0.35));
    return (1 - b) * 0.55;
  };
  G.isNight = () => G.darkness() > 0.25;
  function drawNight(z) {
    const a = G.darkness(); if (a < 0.02) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(10,16,48,${a})`; ctx.fillRect(0, 0, cvs.width, cvs.height);
    ctx.restore();
    if (a < 0.18) return;
    // warme Fensterlichter
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const k = Math.min(1, (a - 0.18) / 0.25);
    for (const b of st.buildings) {
      if (b.state !== 'done' || !W.explored[W.idx(b.x, b.y)]) continue;
      const lit = b.type === 'house' || G.BUILDINGS[b.type].storage || b.workerHome || b.type === 'watchtower';
      if (!lit) continue;
      const [wx, wy] = W.toWorld(b.x + b.size * 0.75, b.y + b.size), r = 10 + b.size * 6;
      const g = ctx.createRadialGradient(wx, wy - 8, 0, wx, wy - 8, r);
      g.addColorStop(0, `rgba(255,190,90,${0.55 * k})`); g.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g; ctx.fillRect(wx - r, wy - 8 - r, r * 2, r * 2);
      ctx.fillStyle = `rgba(255,220,140,${0.9 * k})`; ctx.fillRect(Math.round(wx - 3), Math.round(wy - 10), 2, 2); ctx.fillRect(Math.round(wx + 2), Math.round(wy - 12), 2, 2);
    }
    ctx.restore();
  }

  G.render = function () {
    if (W.terrainDirty) W.buildTerrain();
    if (W.fogDirty) W.buildFog();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c111d'; ctx.fillRect(0, 0, cvs.width, cvs.height);
    const z = cam.z * dpr;
    ctx.setTransform(z, 0, 0, z, Math.round((vw / 2 - cam.x * cam.z) * dpr), Math.round((vh / 2 - cam.y * cam.z) * dpr));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(W.terrain, 0, 0);
    waterSparkles();
    ctx.drawImage(W.fog, 0, 0);

    // Bodenmarkierungen
    const sel = st.selected;
    if (sel) {
      const [tx, ty] = W.tileTop(sel.x, sel.y), d = selDia[sel.size];
      ctx.drawImage(d, Math.round(tx - d.width / 2), Math.round(ty));
      const def = G.BUILDINGS[sel.type];
      if (def.workRadius) rangeArea(sel.x, sel.y, sel.size, def.workRadius, 'rgba(255,230,120,0.10)', 'rgba(255,230,120,0.9)');
    }
    const rd = G.ui && G.ui.road;
    if (rd) { // Straßen-Vorschau
      if (rd.path) {
        ctx.globalAlpha = 0.75;
        for (const [x, y] of rd.path) { const [tx, ty] = W.tileTop(x, y); ctx.drawImage(S.road[15], tx - 16, ty); }
        ctx.globalAlpha = 1;
        for (const [x, y] of rd.path) { const [tx, ty] = W.tileTop(x, y); ctx.drawImage(okDia, tx - 16, ty); }
      }
      if (rd.start) { const [tx, ty] = W.tileTop(...rd.start); ctx.drawImage(selDia[1], tx - 16, ty); }
      if (rd.bad) { const [tx, ty] = W.tileTop(...rd.bad); ctx.drawImage(badDia, tx - 16, ty); }
    }
    const dm = G.ui && G.ui.demolish;
    if (dm && dm.target) { // Abriss-Markierung
      const t = dm.target, [tx, ty] = W.tileTop(t.x, t.y), dd = badDias[t.size || 1];
      ctx.drawImage(dd, Math.round(tx - dd.width / 2), Math.round(ty));
    }
    const pl = G.ui && G.ui.placing;
    if (pl && pl.x != null) {
      const [tx, ty] = W.tileTop(pl.x, pl.y);
      const sz = G.BUILDINGS[pl.type].size, dd = (pl.valid ? okDias : badDias)[sz];
      ctx.drawImage(dd, Math.round(tx - dd.width / 2), Math.round(ty));
      const def = G.BUILDINGS[pl.type];
      if (def.workRadius) rangeArea(pl.x, pl.y, sz, def.workRadius, 'rgba(160,255,150,0.12)', 'rgba(160,255,150,0.9)');
    }

    // Objekte nach Tiefe sortieren
    const list = [];
    for (const n of W.nature.values()) if (W.explored[W.idx(n.x, n.y)]) list.push([n.x + n.y + 1, 0, n]);
    for (const b of st.buildings) list.push([b.x + b.y + b.size, 1, b]);
    for (const u of st.units) if (!u.hidden) list.push([u.x + u.y + 0.01, 2, u]);
    for (const a of st.animals) if (W.explored[W.idx(Math.floor(a.x), Math.floor(a.y))]) list.push([a.x + a.y, 3, a]);
    if (st.ship) list.push([st.ship.x + st.ship.y, 4, st.ship]);
    list.sort((a, b) => a[0] - b[0]);
    for (const [, k, o] of list) k === 0 ? drawNature(o) : k === 1 ? drawBuilding(o) : k === 2 ? drawPerson(o) : k === 3 ? drawCritter(o) : drawShip(o);

    if (pl && pl.x != null) { // Bau-Vorschau
      const [tx, ty] = W.tileTop(pl.x, pl.y);
      ctx.globalAlpha = 0.6; spr(S.buildings[pl.type], tx, ty); ctx.globalAlpha = 1;
    }
    for (const b of st.buildings) if (W.explored[W.idx(b.x, b.y)]) drawAlert(b);
    for (const p of st.particles) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 2); ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    ctx.globalAlpha = 1;
    updateLife(); drawBirds();
    drawNight(z);

    // Schwebende Texte (Bildschirmkoordinaten)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '700 16px "Atkinson Hyperlegible", sans-serif'; ctx.textAlign = 'center';
    for (const f of st.floaters) {
      const [sx, sy] = G.worldToScreen(f.x, f.y);
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.lineWidth = 4; ctx.strokeStyle = '#1a120c'; ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.col; ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  };
})();
