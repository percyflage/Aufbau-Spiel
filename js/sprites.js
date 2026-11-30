// Prozedural erzeugte Pixel-Grafik. Alles wird beim Start einmal in kleine
// Canvas-Bilder gezeichnet und danach nur noch (pixelgenau skaliert) kopiert.
(function () {
  const S = (G.SPR = {});

  // ---------- Hilfsfunktionen ----------
  function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const R = rng(4242);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  class Pix {
    constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
    set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
    get(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? null : this.d[y * this.w + x]; }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
    // Polygon füllen; col: Farbe oder Funktion(x,y) -> Farbe|null
    poly(pts, col) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      for (let y = Math.floor(y0); y <= Math.ceil(y1); y++)
        for (let x = Math.floor(x0); x <= Math.ceil(x1); x++)
          if (inPoly(x + 0.5, y + 0.5, pts)) {
            const c = typeof col === 'function' ? col(x, y) : col;
            if (c) this.set(x, y, c);
          }
    }
    line(xa, ya, xb, yb, c) {
      const n = Math.max(Math.abs(xb - xa), Math.abs(yb - ya), 1);
      for (let i = 0; i <= n; i++) this.set(Math.round(xa + (xb - xa) * i / n), Math.round(ya + (yb - ya) * i / n), c);
    }
    outline(c) {
      const add = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y + 1) || this.get(x, y - 1)) add.push([x, y]);
      }
      for (const [x, y] of add) this.set(x, y, c);
      return this;
    }
    canvas() {
      const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
      const g = c.getContext('2d');
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const v = this.d[y * this.w + x]; if (v) { g.fillStyle = v; g.fillRect(x, y, 1, 1); }
      }
      return c;
    }
  }
  S.Pix = Pix;

  function inPoly(x, y, pts) {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }

  // Kugel-Schattierung für Baumkronen/Steine: Kreise -> Palette (dunkel..hell)
  function blobs(p, circles, pal) {
    const L = [-0.55, -0.7, 0.6], ln = Math.hypot(...L);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      let best = null, bz = -1;
      for (const c of circles) {
        const dx = x + 0.5 - c.x, dy = y + 0.5 - c.y, d2 = dx * dx + dy * dy;
        if (d2 > c.r * c.r) continue;
        const z = Math.sqrt(c.r * c.r - d2) + (c.z || 0);
        if (z > bz) { bz = z; best = [dx / c.r, dy / c.r, Math.sqrt(Math.max(0, 1 - d2 / (c.r * c.r)))]; }
      }
      if (!best) continue;
      const lit = (best[0] * L[0] + best[1] * L[1] + best[2] * L[2]) / ln; // -1..1
      let t = (lit * 0.5 + 0.5) * (pal.length - 1) + (bayer(x, y) - 0.5) * 0.9;
      p.set(x, y, pal[Math.max(0, Math.min(pal.length - 1, Math.round(t)))]);
    }
  }

  // Iso-Projektion innerhalb eines Sprites (u,v in Kacheln, h in Pixeln)
  const iso = (ox, oy) => (u, v, h) => [ox + (u - v) * 16, oy + (u + v) * 8 - h];

  // Wand mit festem v (zeigt nach links-vorne). fn(u,h) -> Farbe
  function faceV(p, ox, oy, v, u0, u1, h0, h1, fn) {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const u = (x + 0.5 - ox) / 16 + v; const h = oy + (u + v) * 8 - (y + 0.5);
      if (u >= u0 && u <= u1 && h >= h0 && h <= h1) { const c = fn(u, h); if (c) p.set(x, y, c); }
    }
  }
  // Wand mit festem u (zeigt nach rechts-vorne). fn(v,h) -> Farbe; hTop(v) optional (Giebel)
  function faceU(p, ox, oy, u, v0, v1, h0, h1, fn, hTop) {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const v = u - (x + 0.5 - ox) / 16; const h = oy + (u + v) * 8 - (y + 0.5);
      const top = hTop ? hTop(v) : h1;
      if (v >= v0 && v <= v1 && h >= h0 && h <= top) { const c = fn(v, h); if (c) p.set(x, y, c); }
    }
  }

  // ---------- Gelände ----------
  function diamondIn(x, y) { return Math.abs(x + 0.5 - 16) / 16 + Math.abs(y + 0.5 - 8) / 8 <= 1.04; }

  function tile(base, dark, light, extra) {
    const p = new Pix(32, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!diamondIn(x, y)) continue;
      const r = R(); p.set(x, y, r < 0.13 ? dark : r < 0.22 ? light : base);
    }
    if (extra) extra(p);
    return p.canvas();
  }
  const grassPal = ['#5d9e3c', '#4d8a32', '#72b44a'];
  S.grass = [0, 1, 2, 3].map(i => tile(...grassPal, p => {
    for (let k = 0; k < 6; k++) { // Grashalme
      const x = 6 + Math.floor(R() * 20), y = 4 + Math.floor(R() * 8);
      if (diamondIn(x, y) && diamondIn(x, y + 1)) { p.set(x, y, '#86c45a'); p.set(x, y + 1, '#467f2d'); }
    }
    if (i === 3 || i === 1) for (let k = 0; k < 2; k++) { // Blumen
      const x = 8 + Math.floor(R() * 16), y = 5 + Math.floor(R() * 6);
      if (diamondIn(x, y)) p.set(x, y, R() < 0.5 ? '#f4e36a' : '#f2f2f2');
    }
  }));
  S.sand = [0, 1].map(() => tile('#e2c47e', '#cfab64', '#efd99c'));
  function water(base, dark, light) {
    return tile(base, dark, base, p => {
      for (let k = 0; k < 3; k++) {
        const x = 6 + Math.floor(R() * 18), y = 4 + Math.floor(R() * 8);
        for (let i = 0; i < 3; i++) if (diamondIn(x + i, y)) p.set(x + i, y, light);
      }
    });
  }
  S.waterDeep = [0, 1].map(() => water('#25599c', '#214f8c', '#3a73b5'));
  S.waterShallow = [0, 1].map(() => water('#3485c4', '#2d78b5', '#5aa6dc'));

  // Klippen-Kante (Land -> Wasser), unter der unteren rechten / linken Kachelkante
  function cliff(right, top, mid, dark) {
    const p = new Pix(32, 24);
    const pts = right ? [[16, 16], [32, 8], [32, 14], [16, 22]] : [[0, 8], [16, 16], [16, 22], [0, 14]];
    p.poly(pts, (x, y) => {
      const yy = right ? y - (16 - (x - 16) / 2) : y - (8 + x / 2);
      if (yy < 1) return top;
      return (yy + (x % 5 === 0 ? 1 : 0)) % 3 === 0 ? dark : mid;
    });
    return p.canvas();
  }
  S.cliffR = cliff(true, '#4d8a32', '#7a4d2a', '#5e3a1f');
  S.cliffL = cliff(false, '#5d9e3c', '#946039', '#74482a');
  S.cliffSandR = cliff(true, '#cfab64', '#b48a4c', '#97703a');
  S.cliffSandL = cliff(false, '#e2c47e', '#c79c5a', '#a98143');

  // Nebel: voll + gerastert (weicher Rand)
  function fog(dither) {
    const p = new Pix(32, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++)
      if (diamondIn(x, y) && (!dither || bayer(x, y) < 0.55)) p.set(x, y, '#0c111d');
    return p.canvas();
  }
  S.fog = fog(false); S.fogEdge = fog(true);

  // Auswahl-/Platzierungs-Raute
  S.diamond = (color, w = 1) => {
    const p = new Pix(32 * w, 16 * w), cx = 16 * w, cy = 8 * w;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const d = Math.abs(x + 0.5 - cx) / cx + Math.abs(y + 0.5 - cy) / cy;
      if (d <= 1.02 && d > 0.84) p.set(x, y, color);
    }
    return p.canvas();
  };

  // ---------- Bäume ----------
  function trunk(p, x, y0, y1) {
    for (let y = y0; y <= y1; y++) { p.set(x - 1, y, '#8a5a32'); p.set(x, y, '#6e4524'); p.set(x + 1, y, '#4e2f17'); }
  }
  function leafTree(seed) {
    const r = rng(seed), p = new Pix(24, 32);
    trunk(p, 12, 16, 28); p.set(10, 28, '#6e4524'); p.set(14, 28, '#4e2f17');
    const cs = [{ x: 12, y: 11, r: 8 }];
    for (let i = 0; i < 4; i++) cs.push({ x: 7 + r() * 10, y: 7 + r() * 9, r: 4 + r() * 2.5, z: 1 });
    blobs(p, cs, ['#1f4d22', '#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']);
    p.outline('#14301a');
    return { c: p.canvas(), ax: 12, ay: 29 };
  }
  function pineTree(seed) {
    const r = rng(seed), p = new Pix(20, 34);
    trunk(p, 10, 24, 31);
    const pal = ['#173f2a', '#21573a', '#2f7247', '#43905a'];
    const layers = [[3, 11], [8, 15], [13, 19], [18, 26]];
    layers.forEach(([y0, y1], i) => {
      const w = 3 + i * 2.2;
      for (let y = y0; y <= y1; y++) {
        const hw = w * (y - y0 + 1) / (y1 - y0 + 1);
        for (let x = Math.floor(10 - hw); x <= Math.ceil(10 + hw - 1); x++) {
          const t = 1 - (x + 0.5 - (10 - hw)) / (2 * hw);
          p.set(x, y, pal[Math.max(0, Math.min(3, Math.round(t * 3 + (bayer(x, y) - 0.5) * 0.9 - (y - y0) * 0.05)))]);
        }
      }
    });
    p.set(10, 2, '#43905a'); if (r() < 0.5) p.set(9, 3, '#43905a');
    p.outline('#0f2a1b');
    return { c: p.canvas(), ax: 10, ay: 32 };
  }
  S.trees = [leafTree(1), leafTree(7), leafTree(23), pineTree(3), pineTree(9)];
  // junge Bäume (vom Förster gepflanzt, wachsen heran)
  S.young = [0, 1].map(i => {
    const p = new Pix(16, 22);
    trunk(p, 8, 12, 20);
    if (i) blobs(p, [{ x: 8, y: 8, r: 5.5 }, { x: 6, y: 10, r: 3.5, z: 1 }], ['#1f4d22', '#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']);
    else for (let y = 3; y < 15; y++) { const hw = 1 + (y - 3) * 0.45; for (let x = Math.floor(8 - hw); x <= Math.ceil(8 + hw - 1); x++) p.set(x, y, ['#21573a', '#2f7247', '#43905a'][Math.max(0, Math.min(2, Math.round((1 - (x + 0.5 - 8 + hw) / (2 * hw)) * 2 + (bayer(x, y) - 0.5))))]); }
    p.outline('#14301a');
    return { c: p.canvas(), ax: 8, ay: 21 };
  });
  // große Felsen (Steinvorkommen)
  S.bigRocks = [0, 1].map(i => {
    const p = new Pix(26, 22);
    blobs(p, i ? [{ x: 12, y: 12, r: 8 }, { x: 18, y: 15, r: 5 }, { x: 7, y: 16, r: 4 }] : [{ x: 13, y: 11, r: 8.5 }, { x: 7, y: 15, r: 5 }, { x: 19, y: 16, r: 4 }],
      ['#4f5560', '#6b727e', '#8a919b', '#adb3ba', '#c9ced3']);
    p.outline('#262a31');
    return { c: p.canvas(), ax: 13, ay: 20 };
  });
  S.stump = (() => {
    const p = new Pix(10, 8);
    p.rect(2, 3, 6, 4, '#7a4d2a'); p.rect(6, 3, 2, 4, '#5e3a1f');
    p.rect(2, 2, 6, 2, '#d8b67a'); p.set(4, 2, '#b8935a'); p.set(5, 3, '#b8935a');
    p.outline('#2b1a0d');
    return { c: p.canvas(), ax: 5, ay: 7 };
  })();
  S.sapling = (() => {
    const p = new Pix(10, 12);
    p.line(5, 10, 5, 5, '#6e4524');
    blobs(p, [{ x: 5, y: 4.5, r: 3.5 }], ['#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']);
    p.outline('#14301a');
    return { c: p.canvas(), ax: 5, ay: 11 };
  })();
  S.rocks = [0, 1].map(i => {
    const p = new Pix(18, 14);
    blobs(p, i ? [{ x: 8, y: 8, r: 5.5 }, { x: 13, y: 9.5, r: 3.5 }] : [{ x: 9, y: 8, r: 6 }, { x: 5, y: 10, r: 3 }],
      ['#4f5560', '#6b727e', '#8a919b', '#adb3ba']);
    p.outline('#262a31');
    return { c: p.canvas(), ax: 9, ay: 12 };
  });
  S.bush = (() => {
    const p = new Pix(14, 10);
    blobs(p, [{ x: 5, y: 6, r: 4 }, { x: 9, y: 5.5, r: 4 }], ['#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']);
    p.set(4, 4, '#e05050'); p.set(9, 3, '#e05050');
    p.outline('#14301a');
    return { c: p.canvas(), ax: 7, ay: 9 };
  })();
  S.log = (() => {
    const p = new Pix(10, 4);
    p.rect(0, 0, 9, 3, '#8a5a32'); p.rect(0, 2, 9, 1, '#5e3a1f'); p.rect(8, 0, 2, 3, '#d8b67a');
    return p.canvas();
  })();

  // ---------- Gebäude ----------
  // Kleine Hütte (1x1), per Optionen eingefärbt. Anker = obere Ecke der Grundfläche
  function hut(o) {
    const W = 40, H = 50, ox = 20, oy = 32, P = iso(ox, oy), p = new Pix(W, H);
    const roofBack = (x, y) => ((Math.floor((y - x * 0.5) / 3)) & 1) ? o.roof[3] : o.roof[4];
    const roofFront = (x, y) => {
      const s = Math.floor((y - x * 0.5 + 100) / 3);
      return (s & 1) ? o.roof[0] : (bayer(x, y) < 0.3 ? o.roof[1] : o.roof[2]);
    };
    const wall = (t, h, lit) => {
      if (o.stone) {
        const row = Math.floor(h / 3), off = (row & 1) * 3;
        if (h % 3 < 0.9 || ((t * 16 + off) % 6) < 0.9) return lit ? '#6f6a66' : '#4f4b48';
        return ((row * 7 + Math.floor((t * 16 + off) / 6) * 3) % 5 === 0) ? (lit ? '#b2aca6' : '#837d78') : (lit ? '#9d978f' : '#726c67');
      }
      return Math.floor(h) % 3 === 0 ? o.wall[lit ? 1 : 3] : o.wall[lit ? 0 : 2];
    };
    p.poly([P(0.08, 0.06, 12), P(0.92, 0.06, 12), P(0.92, 0.5, 25), P(0.08, 0.5, 25)], roofBack);
    // linke Wand mit Tür
    faceV(p, ox, oy, 0.8, 0.2, 0.8, 0, 13, (u, h) => {
      if (u > 0.44 && u < 0.62 && h < 9) return (u < 0.465 || u > 0.595 || h > 8) ? '#5a3a1e' : (h > 4 && h < 5.2 && u > 0.56 ? '#d9b062' : '#3b2414');
      if (h < 2) return '#7a7068';
      return wall(u, h, true);
    });
    // rechte Wand mit Giebel und Fenster
    faceU(p, ox, oy, 0.8, 0.2, 0.8, 0, 13, (v, h) => {
      if (v > 0.38 && v < 0.62 && h > 5 && h < 10) return (v < 0.41 || v > 0.59 || h < 6 || h > 9) ? '#5a3a1e' : (Math.abs(v - 0.5) < 0.02 ? '#5a3a1e' : '#2c3a58');
      if (h < 2) return '#5f5750';
      return wall(v, h, false);
    }, v => 24 - Math.abs(v - 0.5) * 29.5);
    p.poly([P(0.08, 0.5, 25), P(0.92, 0.5, 25), P(0.92, 0.94, 12), P(0.08, 0.94, 12)], roofFront);
    const a = P(0.92, 0.5, 25), b = P(0.92, 0.94, 12), c = P(0.92, 0.06, 12);
    p.line(a[0], a[1], b[0], b[1], o.roof[5]); p.line(a[0], a[1], c[0], c[1], o.roof[5]);
    o.extras(p, (u, v, h) => P(u, v, h).map(Math.round));
    p.outline('#21150c');
    return { c: p.canvas(), ax: ox, ay: oy };
  }
  const PLANKS = ['#c08850', '#a06c3c', '#8e5f34', '#6e4726'];
  const lumberHut = () => hut({
    roof: ['#d6ae4f', '#e8c565', '#c99f45', '#9b7a32', '#ad8a3a', '#8a6a2a'], wall: PLANKS,
    extras(p, P) {
      for (const [vv, hh] of [[0.35, 2], [0.5, 2], [0.65, 2], [0.42, 5.5], [0.58, 5.5], [0.5, 9]]) { // Holzstapel
        const [x, y] = P(0.98, vv, hh); p.rect(x - 1, y - 2, 3, 3, '#d8b67a'); p.set(x, y - 1, '#9a6a3a');
      }
      const [hx, hy] = P(0.95, 0.95, 0); // Hackklotz mit Axt
      p.rect(hx - 2, hy - 3, 4, 3, '#7a4d2a'); p.rect(hx - 2, hy - 4, 4, 1, '#d8b67a');
      p.line(hx, hy - 4, hx + 2, hy - 8, '#6e4524'); p.rect(hx + 2, hy - 9, 2, 2, '#c9ced6');
    },
  });
  const foresterHut = () => hut({
    roof: ['#4f8a3c', '#67a64c', '#457a34', '#2f5a26', '#3a6a2e', '#24461d'], wall: PLANKS,
    extras(p, P) {
      for (const vv of [0.3, 0.55, 0.8]) { // Setzlinge in Töpfen
        const [x, y] = P(0.98, vv, 0);
        p.rect(x - 1, y - 3, 3, 3, '#a0522d'); p.rect(x - 1, y - 3, 3, 1, '#c0703d');
        p.rect(x - 1, y - 6, 3, 2, '#5aa845'); p.set(x, y - 7, '#7cc45a'); p.set(x, y - 4, '#3f8a35');
      }
      const [sx, sy] = P(0.82, 0.98, 0); // Spaten
      p.line(sx, sy - 1, sx + 1, sy - 11, '#7a4d2a'); p.rect(sx - 1, sy - 3, 3, 3, '#9aa0a8');
    },
  });
  const quarryHut = () => hut({
    roof: ['#6d7a8a', '#8593a3', '#5f6b7a', '#4a5462', '#535e6c', '#3a424e'], stone: true,
    extras(p, P) {
      for (const [vv, hh] of [[0.32, 0], [0.5, 0], [0.68, 0], [0.41, 3], [0.59, 3], [0.5, 6]]) { // Steinblöcke
        const [x, y] = P(1.0, vv, hh); p.rect(x - 2, y - 3, 4, 3, '#9d978f'); p.rect(x - 2, y - 3, 4, 1, '#c4beb6'); p.set(x + 1, y - 1, '#726c67');
      }
      const [kx, ky] = P(0.95, 0.95, 0); // Spitzhacke
      p.line(kx, ky, kx + 3, ky - 9, '#7a4d2a'); p.line(kx, ky - 9, kx + 6, ky - 8, '#8a9099');
    },
  });
  const fisherHut = () => hut({
    roof: ['#3f7fa0', '#5598ba', '#367090', '#285670', '#2f6180', '#1f455a'], wall: ['#b3a58c', '#958870', '#867a66', '#6c6252'],
    extras(p, P) {
      const [rx, ry] = P(0.98, 0.25, 0), [qx, qy] = P(0.98, 0.75, 0); // Trockengestell mit Fischen
      p.line(rx, ry, rx, ry - 12, '#6e4524'); p.line(qx, qy, qx, qy - 12, '#6e4524'); p.line(rx, ry - 11, qx, qy - 11, '#6e4524');
      for (let i = 1; i < 4; i++) {
        const x = Math.round(rx + (qx - rx) * i / 4), y = Math.round(ry - 10 + (qy - ry) * i / 4);
        p.rect(x, y, 2, 4, '#9fb6c8'); p.set(x, y + 3, '#6a8296'); p.set(x + 1, y + 4, '#6a8296');
      }
      const [bx, by] = P(0.9, 1.0, 0); // Fass
      p.rect(bx - 2, by - 5, 4, 5, '#8a5a32'); p.rect(bx - 2, by - 3, 4, 1, '#4a4644'); p.rect(bx - 2, by - 6, 4, 1, '#a8743f');
    },
  });

  function hq() {
    const W = 76, H = 92, ox = 38, oy = 54, P = iso(ox, oy), p = new Pix(W, H);
    const roofBack = (x, y) => ((Math.floor((y - x * 0.5) / 3)) & 1) ? '#7e2a1e' : '#94352a';
    const roofFront = (x, y) => {
      const s = Math.floor((y - x * 0.5 + 200) / 3), col = Math.floor((x + (s & 1) * 2) / 4);
      if ((s & 1) && col % 2 === 0) return '#a3382a';
      return bayer(x, y) < 0.25 ? '#d0574a' : '#b8432f';
    };
    // Schornstein hinten
    faceV(p, ox, oy, 0.55, 0.4, 0.62, 30, 52, (u, h) => (Math.floor(h) % 4 === 0 ? '#5e5a58' : '#8d8784'));
    faceU(p, ox, oy, 0.62, 0.42, 0.55, 30, 52, (v, h) => (Math.floor(h) % 4 === 0 ? '#4a4644' : '#6c6765'));
    p.poly([P(0.08, 0.06, 24), P(1.92, 0.06, 24), P(1.92, 1.0, 46), P(0.08, 1.0, 46)], roofBack);
    const stone = (u, h, l) => {
      const row = Math.floor(h / 3), col = Math.floor((u * 16 + (row & 1) * 3) / 6);
      if (h % 3 < 0.9 || ((u * 16 + (row & 1) * 3) % 6) < 0.9) return l ? '#6f6a66' : '#55514e';
      return ((row * 7 + col * 3) % 5 === 0) ? (l ? '#a8a29c' : '#7e7873') : (l ? '#97918b' : '#726c67');
    };
    const plaster = (t, h, l, win) => {
      if (Math.abs(h - 16) < 0.8 || h > 25.2) return l ? '#5a3a1e' : '#432a15';
      if (((t * 16) % 9) < 1.1) return l ? '#5a3a1e' : '#432a15';
      if (win(t, h)) return win(t, h);
      return l ? (bayer(Math.floor(t * 16), Math.floor(h)) < 0.15 ? '#ddd0b0' : '#eadfc3') : '#c4b897';
    };
    // linke Wand (Haupteingang)
    faceV(p, ox, oy, 1.85, 0.15, 1.85, 0, 26, (u, h) => {
      if (u > 0.78 && u < 1.22 && h < 13) { // Tor
        const top = 11 + Math.sqrt(Math.max(0, 1 - ((u - 1) / 0.22) ** 2)) * 2;
        if (h < top) return (u < 0.81 || u > 1.19) ? '#3a2412' : (Math.abs(u - 1) < 0.015 ? '#2a1a0c' : ((u * 16) % 3 < 1 ? '#5a3a1e' : '#6e4726'));
        if (h < top + 1.5) return '#55514e';
      }
      if (h < 7) return stone(u, h, true);
      return plaster(u, h, true, (t, hh) => {
        for (const c of [0.42, 1.58]) if (Math.abs(t - c) < 0.13 && hh > 9 && hh < 14.5)
          return (Math.abs(t - c) > 0.1 || hh < 9.8 || hh > 13.7) ? '#5a3a1e' : (Math.abs(t - c) < 0.015 ? '#5a3a1e' : '#334a72');
        for (const c of [0.62, 1, 1.38]) if (Math.abs(t - c) < 0.1 && hh > 18 && hh < 23.5)
          return (Math.abs(t - c) > 0.075 || hh < 18.8) ? '#5a3a1e' : '#334a72';
        return null;
      });
    });
    // rechte Wand mit Giebel
    faceU(p, ox, oy, 1.85, 0.15, 1.85, 0, 26, (v, h) => {
      if (h < 7) return stone(v, h, false);
      if (h > 26) { // Giebel
        if (Math.abs(v - 1) < 0.1 && h > 31 && h < 37) return (Math.abs(v - 1) > 0.07 || h < 31.8) ? '#432a15' : '#283a5c';
        return Math.floor(h) % 3 === 0 ? '#5e3d20' : '#7a5230';
      }
      return plaster(v, h, false, (t, hh) => {
        for (const c of [0.55, 1.45]) if (Math.abs(t - c) < 0.13 && hh > 9 && hh < 14.5)
          return (Math.abs(t - c) > 0.1 || hh < 9.8 || hh > 13.7) ? '#432a15' : '#283a5c';
        for (const c of [0.55, 1, 1.45]) if (Math.abs(t - c) < 0.1 && hh > 18 && hh < 23.5)
          return (Math.abs(t - c) > 0.075 || hh < 18.8) ? '#432a15' : '#283a5c';
        return null;
      });
    }, v => 45 - Math.abs(v - 1) * 23.4);
    p.poly([P(0.08, 1.0, 46), P(1.92, 1.0, 46), P(1.92, 1.94, 24), P(0.08, 1.94, 24)], roofFront);
    const a = P(1.92, 1.0, 46), b = P(1.92, 1.94, 24), c = P(1.92, 0.06, 24);
    p.line(a[0], a[1], b[0], b[1], '#6d241a'); p.line(a[0], a[1], c[0], c[1], '#6d241a');
    // Fahnenmast
    const f = P(1.92, 1.0, 46);
    p.line(Math.round(f[0]), Math.round(f[1]), Math.round(f[0]), Math.round(f[1]) - 14, '#3a2a1a');
    p.set(Math.round(f[0]), Math.round(f[1]) - 15, '#f1d36a');
    // Fässer und Kisten vor dem Haus
    const [bx, by] = P(1.95, 0.35, 0);
    p.rect(Math.round(bx) - 2, Math.round(by) - 6, 5, 6, '#8a5a32'); p.rect(Math.round(bx) - 2, Math.round(by) - 4, 5, 1, '#4a4644');
    p.rect(Math.round(bx) - 2, Math.round(by) - 7, 5, 1, '#a8743f');
    const [kx, ky] = P(1.95, 0.6, 0);
    p.rect(Math.round(kx) - 3, Math.round(ky) - 5, 6, 5, '#b07a45'); p.line(Math.round(kx) - 3, Math.round(ky) - 5, Math.round(kx) + 2, Math.round(ky) - 1, '#7a4d2a');
    p.outline('#1c120b');
    S.flagTop = [f[0] - ox, f[1] - 14 - oy];
    return { c: p.canvas(), ax: ox, ay: oy };
  }

  // Baustellen-Stufen der Hütte
  function siteFoundation() {
    const ox = 20, oy = 32, P = iso(ox, oy), p = new Pix(40, 50);
    p.poly([P(0.15, 0.15, 3), P(0.85, 0.15, 3), P(0.85, 0.85, 3), P(0.15, 0.85, 3)], (x, y) => ((x + y * 2) % 7 === 0 ? '#8d8a86' : '#a9a49e'));
    faceV(p, ox, oy, 0.85, 0.15, 0.85, 0, 3, (u, h) => ((u * 16) % 5 < 1 ? '#5f5a56' : '#827c77'));
    faceU(p, ox, oy, 0.85, 0.15, 0.85, 0, 3, (v, h) => ((v * 16) % 5 < 1 ? '#4c4844' : '#6b6661'));
    // Bretterstapel
    for (let i = 0; i < 3; i++) { const [x, y] = P(0.95, 0.3, i * 2); p.line(x - 6, y - 3, x + 2, y + 1, i & 1 ? '#c08850' : '#a06c3c'); p.line(x - 6, y - 2, x + 2, y + 2, '#7a4d2a'); }
    p.outline('#21150c');
    return { c: p.canvas(), ax: ox, ay: oy, p };
  }
  function siteFrame() {
    const base = siteFoundation(), p = base.p, ox = 20, oy = 32, P = iso(ox, oy);
    const post = (u, v) => { const a = P(u, v, 3), b = P(u, v, 14); p.line(a[0], a[1], b[0], b[1], '#8e5f34'); p.line(a[0] + 1, a[1], b[0] + 1, b[1], '#6e4524'); };
    const beam = (a, b) => { const A = P(...a), B = P(...b); p.line(A[0], A[1], B[0], B[1], '#a06c3c'); };
    post(0.2, 0.2); post(0.8, 0.2); post(0.2, 0.8); post(0.8, 0.8);
    beam([0.2, 0.2, 14], [0.8, 0.2, 14]); beam([0.2, 0.8, 14], [0.8, 0.8, 14]);
    beam([0.2, 0.2, 14], [0.2, 0.8, 14]); beam([0.8, 0.2, 14], [0.8, 0.8, 14]);
    for (const u of [0.2, 0.5, 0.8]) { beam([u, 0.2, 14], [u, 0.5, 24]); beam([u, 0.8, 14], [u, 0.5, 24]); }
    beam([0.2, 0.5, 24], [0.8, 0.5, 24]);
    return { c: p.canvas(), ax: ox, ay: oy };
  }

  S.buildings = { hq: hq(), lumberjack: lumberHut(), forester: foresterHut(), quarry: quarryHut(), fisher: fisherHut() };
  S.sites = { small: [siteFoundation(), siteFrame()] };

  // ---------- Figuren ----------
  const BODY_A = [
    '..HHHH..', '.HHHHHH.', '..SSSE..', '..SSSS..', '.TTTTTT.', 'STDTTDTS', 'S.TTTT.S',
    '..BBBB..', '..PPPP..', '.PP..PP.', '.PP..PP.', 'FF....FF'];
  const BODY_B = [
    '..HHHH..', '.HHHHHH.', '..SSSE..', '..SSSS..', '.TTTTTT.', '.TDTTDT.', '.STTTTS.',
    '..BBBB..', '..PPPP..', '...PP...', '...PP...', '...FF...'];
  const PEOPLE = {
    resident:    { H: '#5b3a1e', T: '#3d6fb6', D: '#2f5793', P: '#4a3b2a' },
    builder:     { H: '#e8b830', T: '#d9792b', D: '#b05f1f', P: '#5a4632' },
    woodcutter:  { H: '#c0392b', T: '#3f8f3a', D: '#2f6e2b', P: '#5a4632' },
    forester:    { H: '#2f6e2b', T: '#8a6a3a', D: '#6a502a', P: '#3f5a2a' },
    stonecutter: { H: '#7a828c', T: '#8e5f34', D: '#6e4726', P: '#4a4644' },
    fisher:      { H: '#e8c840', T: '#d8b83a', D: '#b09430', P: '#34506e' },
  };
  const PAL0 = { S: '#f0c090', E: '#1a1a1a', B: '#3a2a1a', F: '#2a1d12' };
  const TOOLS = {
    axeUp: p => { p.line(10, 10, 13, 3, '#7a4d2a'); p.rect(12, 1, 3, 3, '#c9ced6'); p.set(14, 3, '#8a9099'); },
    axeDown: p => { p.line(11, 11, 15, 12, '#7a4d2a'); p.rect(14, 12, 2, 3, '#c9ced6'); },
    hammerUp: p => { p.line(10, 10, 12, 5, '#7a4d2a'); p.rect(11, 3, 4, 2, '#8a9099'); },
    hammerDown: p => { p.line(11, 11, 14, 11, '#7a4d2a'); p.rect(14, 10, 2, 4, '#8a9099'); },
    pickUp: p => { p.line(10, 10, 12, 3, '#7a4d2a'); p.line(9, 3, 15, 2, '#9aa0a8'); p.set(9, 4, '#9aa0a8'); p.set(15, 3, '#9aa0a8'); },
    pickDown: p => { p.line(11, 11, 15, 12, '#7a4d2a'); p.line(15, 9, 15, 15, '#9aa0a8'); },
    shovelUp: p => { p.line(10, 11, 12, 3, '#7a4d2a'); p.rect(11, 0, 3, 3, '#9aa0a8'); },
    shovelDown: p => { p.line(10, 9, 13, 14, '#7a4d2a'); p.rect(13, 14, 3, 3, '#9aa0a8'); },
    rod: p => { p.line(10, 10, 15, 2, '#7a4d2a'); },
    log: p => { p.rect(1, 8, 11, 3, '#8a5a32'); p.rect(1, 10, 11, 1, '#5e3a1f'); p.rect(11, 8, 2, 3, '#d8b67a'); p.set(12, 9, '#a8743f'); },
    planks: p => { p.rect(1, 8, 12, 2, '#c08850'); p.rect(1, 10, 12, 1, '#8e5f34'); },
    stone: p => { p.rect(2, 7, 6, 4, '#8a919b'); p.rect(2, 7, 6, 1, '#adb3ba'); p.rect(6, 9, 2, 2, '#6b727e'); },
    fish: p => { p.rect(12, 11, 3, 2, '#9fb6c8'); p.set(15, 11, '#6a8296'); p.set(15, 13, '#6a8296'); p.set(12, 11, '#dfe8ef'); p.line(12, 10, 12, 11, '#3a2a1a'); },
    sapling: p => { p.line(3, 11, 3, 6, '#6e4524'); p.rect(1, 4, 5, 3, '#5aa845'); p.set(3, 3, '#7cc45a'); p.rect(2, 11, 3, 2, '#7a4d2a'); },
  };
  S.rodTip = [7, -15];

  function person(type, body, tool) {
    const pal = { ...PAL0, ...PEOPLE[type] }, p = new Pix(16, 18), dx = 4, dy = 5;
    body.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') p.set(x + dx, y + dy, pal[ch]); }));
    if (tool) TOOLS[tool](p);
    p.outline('#1a120c');
    return { c: p.canvas(), ax: 8, ay: 17 };
  }
  S.people = {};
  for (const t of Object.keys(PEOPLE)) {
    const pair = (a, b) => [person(t, BODY_B, a), person(t, BODY_B, b)];
    const walk = item => [person(t, BODY_A, item), person(t, BODY_B, item)];
    S.people[t] = {
      walk: walk(), carry: { log: walk('log'), planks: walk('planks'), stone: walk('stone'), fish: walk('fish'), sapling: walk('sapling') },
      chop: pair('axeUp', 'axeDown'), hammer: pair('hammerUp', 'hammerDown'), pick: pair('pickUp', 'pickDown'),
      dig: pair('shovelUp', 'shovelDown'), fish: pair('rod', 'rod'),
    };
  }

  // ---------- Straßen (16 Varianten je nach Nachbarn) ----------
  // Bits: 1 = x+1, 2 = y+1, 4 = x-1, 8 = y-1
  S.road = [];
  for (let m = 0; m < 16; m++) {
    const p = new Pix(32, 16), w = 0.24;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!diamondIn(x, y)) continue;
      const a = (x + 0.5 - 16) / 16, b = (y + 0.5) / 8, u = (a + b) / 2, v = (b - a) / 2;
      const cu = Math.abs(u - 0.5) < w, cv = Math.abs(v - 0.5) < w;
      const on = (cu && cv) || (cv && ((m & 1 && u > 0.5) || (m & 4 && u < 0.5))) || (cu && ((m & 2 && v > 0.5) || (m & 8 && v < 0.5)));
      if (!on) continue;
      const r = R();
      p.set(x, y, r < 0.18 ? '#8f8a80' : r < 0.3 ? '#a8a296' : r < 0.4 ? '#9a7650' : '#b8946a');
    }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) // dunkler Rand
      if (!p.get(x, y) && diamondIn(x, y) && (p.get(x + 1, y) || p.get(x - 1, y) || p.get(x, y + 1) || p.get(x, y - 1))) p.set(x, y, '#6e5a3a');
    S.road.push(p.canvas());
  }

  // ---------- Icons für die Oberfläche ----------
  function icon(draw) { const p = new Pix(14, 14); draw(p); p.outline('#1a120c'); return p.canvas().toDataURL(); }
  S.icons = {
    wood: icon(p => {
      for (const [x, y] of [[1, 7], [5, 7], [3, 3]]) {
        p.rect(x, y, 8, 4, '#8a5a32'); p.rect(x, y + 3, 8, 1, '#5e3a1f'); p.rect(x + 7, y, 2, 4, '#d8b67a'); p.set(x + 7, y + 1, '#a8743f');
      }
    }),
    stone: icon(p => blobs(p, [{ x: 6, y: 8, r: 5 }, { x: 10, y: 9, r: 3 }], ['#4f5560', '#6b727e', '#8a919b', '#adb3ba'])),
    resident: icon(p => {
      p.rect(5, 1, 4, 4, '#f0c090'); p.rect(4, 1, 6, 2, '#5b3a1e');
      p.rect(3, 6, 8, 5, '#3d6fb6'); p.rect(4, 11, 2, 2, '#4a3b2a'); p.rect(8, 11, 2, 2, '#4a3b2a');
    }),
    builder: icon(p => {
      p.line(3, 11, 9, 5, '#7a4d2a'); p.line(4, 11, 10, 5, '#5e3a1f');
      p.rect(7, 1, 6, 4, '#8a9099'); p.rect(7, 1, 6, 1, '#c9ced6');
    }),
    fish: icon(p => {
      p.poly([[1, 7], [5, 3], [10, 4], [12, 7], [10, 10], [5, 11]], '#9fb6c8'); p.line(3, 8, 10, 8, '#6a8296');
      p.poly([[11, 7], [14, 3], [14, 11]], '#6a8296'); p.set(9, 6, '#1a1a1a'); p.set(4, 5, '#dfe8ef');
    }),
    forester: icon(p => { p.line(7, 13, 7, 7, '#6e4524'); blobs(p, [{ x: 7, y: 5, r: 4.5 }], ['#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']); }),
    road: icon(p => { p.poly([[1, 13], [5, 1], [9, 1], [13, 13]], '#b8946a'); p.line(7, 3, 7, 4, '#f3e6c4'); p.line(7, 7, 7, 8, '#f3e6c4'); p.line(7, 11, 7, 12, '#f3e6c4'); }),
    sound: icon(p => { p.rect(2, 5, 3, 4, '#ddd'); p.poly([[5, 5], [9, 1], [9, 13], [5, 9]], '#ddd'); }),
    mute: icon(p => { p.rect(2, 5, 3, 4, '#888'); p.poly([[5, 5], [9, 1], [9, 13], [5, 9]], '#888'); p.line(10, 4, 13, 10, '#e05050'); }),
  };
  S.buildingPreview = type => S.buildings[type].c.toDataURL();
})();
