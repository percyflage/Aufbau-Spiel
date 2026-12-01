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
  S.mountain = [0, 1, 2].map(i => {
    const p = new Pix(32, 16), pal = ['#5e5750', '#6f675f', '#80776d', '#91877b', '#a39a8c'], ph = i * 1.7;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!diamondIn(x, y)) continue;
      const a = (x + 0.5 - 16) / 16, b = (y + 0.5) / 8, u = (a + b) / 2, v = (b - a) / 2;
      // schräge Gesteinsplatten: hell zur Lichtseite, dunkel in den Fugen
      const slab = Math.sin(u * 7 + ph) * 0.6 + Math.sin(v * 9 + ph * 2) * 0.4;
      let t = 2 + slab * 1.3 + (bayer(x, y) - 0.5) * 0.9;
      if (Math.abs(Math.sin(u * 7 + ph)) < 0.08) t -= 1.4; // Fuge
      p.set(x, y, pal[Math.max(0, Math.min(4, Math.round(t)))]);
    }
    for (let k = 0; k < 5; k++) { // Geröll
      const x = 5 + Math.floor(R() * 22), y = 3 + Math.floor(R() * 10);
      if (diamondIn(x, y) && diamondIn(x + 1, y + 1)) { p.set(x, y, '#b8ae9f'); p.set(x + 1, y, '#a39a8c'); p.set(x, y + 1, '#4e4842'); p.set(x + 1, y + 1, '#4e4842'); }
    }
    for (let k = 0; k < (i === 2 ? 3 : 1); k++) { // trockene Grasbüschel
      const x = 8 + Math.floor(R() * 16), y = 5 + Math.floor(R() * 6);
      if (diamondIn(x, y)) { p.set(x, y, '#8a9a4a'); p.set(x + 1, y - 1, '#a8b85a'); p.set(x - 1, y - 1, '#6e7e3a'); }
    }
    return p.canvas();
  });
  // Felswand an der Kante Gebirge -> Gras (wirkt wie eine Hochebene)
  function rockFace(right) {
    const p = new Pix(32, 26);
    const pts = right ? [[16, 16], [32, 8], [32, 16], [16, 24]] : [[0, 8], [16, 16], [16, 24], [0, 16]];
    p.poly(pts, (x, y) => {
      const yy = right ? y - (16 - (x - 16) / 2) : y - (8 + x / 2);
      if (yy < 1) return right ? '#a39a8c' : '#b8ae9f';
      const crack = (x * 7 + Math.floor(yy / 3) * 3) % 9 === 0;
      if (crack) return '#3e3934';
      const t = (right ? 0 : 1) + (yy < 4 ? 1 : 0) + (bayer(x, y) < 0.3 ? 1 : 0);
      return ['#4e4842', '#5e5750', '#6f675f', '#80776d'][Math.min(3, t)];
    });
    return p.canvas();
  }
  S.rockR = rockFace(true); S.rockL = rockFace(false);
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
  function massif(seed, W, H, peaks, snowAt) {
    const r = rng(seed), p = new Pix(W, H + 4), base = H + 1;
    // Höhenprofil aus mehreren Spitzen, leicht unregelmäßig
    const hs = [];
    for (let x = 0; x < W; x++) {
      let h = 0;
      for (const [px, ph, pw] of peaks) { const d = Math.max(0, 1 - Math.abs(x + 0.5 - px) / pw); h = Math.max(h, ph * (d < 0.35 ? d / 0.35 * 0.55 : 0.55 + (d - 0.35) / 0.65 * 0.45)); }
      hs.push(h + (h > 4 && r() < 0.3 ? -1 : 0));
    }
    const light = ['#4e4842', '#5e5750', '#6f675f', '#80776d', '#958b7e', '#a99f90', '#bdb3a4'];
    const snow = ['#9aa5b2', '#b4bec9', '#d3dbe3', '#eef2f6', '#ffffff'];
    for (let x = 0; x < W; x++) {
      const h = hs[x]; if (h < 1) continue;
      const slope = ((hs[x + 1] ?? 0) - (hs[x - 1] ?? 0)) / 2; // >0: Hang zeigt nach links (Licht)
      const lit = Math.max(0, Math.min(1, 0.45 + slope * 0.35));
      for (let y = Math.floor(base - h); y <= base; y++) {
        const depth = (y - (base - h)) / Math.max(1, h); // 0 oben … 1 unten
        let t = lit * 5 + 1 - depth * 1.2 + (bayer(x, y) - 0.5) * 0.9;
        if (Math.floor((y - (base - h)) / 5) % 2 === 1 && lit > 0.5 && (x + y) % 4 === 0) t -= 1.2; // Gesteinsbänder
        const snowLine = base - snowAt - ((x * 7) % 3);
        if (y < snowLine && depth < 0.55) p.set(x, y, snow[Math.max(0, Math.min(4, Math.round(lit * 4 + (bayer(x, y) - 0.5) * 0.8)))]);
        else p.set(x, y, light[Math.max(0, Math.min(6, Math.round(t)))]);
      }
    }
    for (let k = 0; k < W; k++) { // Geröll am Fuß
      const x = Math.floor(r() * W), y = base - Math.floor(r() * 3);
      if (p.get(x, y)) p.set(x, y, r() < 0.5 ? '#c8bfb2' : '#3e3934');
    }
    p.outline('#26221e');
    return { c: p.canvas(), ax: Math.round(W / 2), ay: base };
  }
  S.peaks = [
    massif(11, 38, 30, [[18, 29, 19]], 19),
    massif(23, 42, 28, [[14, 26, 14], [28, 21, 14]], 17),
    massif(37, 30, 20, [[15, 19, 15]], 14),
    massif(51, 42, 34, [[18, 33, 18], [30, 22, 12]], 21),
  ];
  S.veins = {};
  for (const [k, cols] of [['ore', ['#b0602a', '#e08a40']], ['coal', ['#141418', '#2e2e34']], ['gold', ['#e8b820', '#fff090']]]) {
    const p = new Pix(22, 18);
    blobs(p, [{ x: 11, y: 10, r: 7 }, { x: 6, y: 12, r: 4 }, { x: 16, y: 12, r: 4 }], ['#4f4a46', '#6b645e', '#8a827a', '#a89e94']);
    const r2 = rng(k.length * 7);
    for (let n = 0; n < 14; n++) { const x = 4 + Math.floor(r2() * 14), y = 5 + Math.floor(r2() * 10); if (p.get(x, y)) { p.set(x, y, cols[0]); if (r2() < 0.5) p.set(x + 1, y, cols[1]); } }
    p.outline('#221e1a');
    S.veins[k] = { c: p.canvas(), ax: 11, ay: 16 };
  }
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
    const WH = o.wallH || 13, RH = o.ridge || 25, EH = WH - 1, slope = (RH - EH) / 0.44;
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
      if (o.plaster) { // Fachwerk
        if (Math.abs(h - WH / 2) < 0.7 || (t * 16) % 7 < 1.1) return lit ? '#5a3a1e' : '#432a15';
        return lit ? '#eadfc3' : '#c4b897';
      }
      return Math.floor(h) % 3 === 0 ? o.wall[lit ? 1 : 3] : o.wall[lit ? 0 : 2];
    };
    p.poly([P(0.08, 0.06, EH), P(0.92, 0.06, EH), P(0.92, 0.5, RH), P(0.08, 0.5, RH)], roofBack);
    // linke Wand mit Tür
    faceV(p, ox, oy, 0.8, 0.2, 0.8, 0, WH, (u, h) => {
      if (o.plaster && h > 11 && h < 15.5 && Math.abs(u - 0.32) < 0.07) return h < 11.8 ? '#5a3a1e' : '#2c3a58';
      if (u > 0.44 && u < 0.62 && h < 9) return (u < 0.465 || u > 0.595 || h > 8) ? '#5a3a1e' : (h > 4 && h < 5.2 && u > 0.56 ? '#d9b062' : '#3b2414');
      if (h < 2) return '#7a7068';
      return wall(u, h, true);
    });
    // rechte Wand mit Giebel und Fenster
    faceU(p, ox, oy, 0.8, 0.2, 0.8, 0, WH, (v, h) => {
      if (v > 0.38 && v < 0.62 && h > 5 && h < 10) return (v < 0.41 || v > 0.59 || h < 6 || h > 9) ? '#5a3a1e' : (Math.abs(v - 0.5) < 0.02 ? '#5a3a1e' : '#2c3a58');
      if (h < 2) return '#5f5750';
      return wall(v, h, false);
    }, v => RH - 1 - Math.abs(v - 0.5) * slope);
    p.poly([P(0.08, 0.5, RH), P(0.92, 0.5, RH), P(0.92, 0.94, EH), P(0.08, 0.94, EH)], roofFront);
    const a = P(0.92, 0.5, RH), b = P(0.92, 0.94, EH), c = P(0.92, 0.06, EH);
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

  // Baustellen in Größe s (1 oder 2 Kacheln)
  function siteFoundation(s) {
    const ox = 18 * s + 2, oy = 32 + (s - 1) * 24, P = iso(ox, oy), p = new Pix(36 * s + 4, oy + 16 * s + 2), a = 0.15, b = s - 0.15;
    p.poly([P(a, a, 3), P(b, a, 3), P(b, b, 3), P(a, b, 3)], (x, y) => ((x + y * 2) % 7 === 0 ? '#8d8a86' : '#a9a49e'));
    faceV(p, ox, oy, b, a, b, 0, 3, (u, h) => ((u * 16) % 5 < 1 ? '#5f5a56' : '#827c77'));
    faceU(p, ox, oy, b, a, b, 0, 3, (v, h) => ((v * 16) % 5 < 1 ? '#4c4844' : '#6b6661'));
    for (let i = 0; i < 3; i++) { const [x, y] = P(s - 0.05, 0.3 * s, i * 2); p.line(x - 6, y - 3, x + 2, y + 1, i & 1 ? '#c08850' : '#a06c3c'); p.line(x - 6, y - 2, x + 2, y + 2, '#7a4d2a'); }
    p.outline('#21150c');
    return { c: p.canvas(), ax: ox, ay: oy, p, ox, oy, s };
  }
  function siteFrame(s) {
    const base = siteFoundation(s), p = base.p, P = iso(base.ox, base.oy), a = 0.2, b = s - 0.2, m = s / 2, h1 = 14 * s, h2 = 24 * s;
    const post = (u, v) => { const A = P(u, v, 3), B = P(u, v, h1); p.line(A[0], A[1], B[0], B[1], '#8e5f34'); p.line(A[0] + 1, A[1], B[0] + 1, B[1], '#6e4524'); };
    const beam = (A, B) => { A = P(...A); B = P(...B); p.line(A[0], A[1], B[0], B[1], '#a06c3c'); };
    post(a, a); post(b, a); post(a, b); post(b, b);
    beam([a, a, h1], [b, a, h1]); beam([a, b, h1], [b, b, h1]); beam([a, a, h1], [a, b, h1]); beam([b, a, h1], [b, b, h1]);
    for (const u of [a, m, b]) { beam([u, a, h1], [u, m, h2]); beam([u, b, h1], [u, m, h2]); }
    beam([a, m, h2], [b, m, h2]);
    if (s > 1) beam([a, b, h1 / 2], [b, b, h1 / 2]);
    return { c: p.canvas(), ax: base.ox, ay: base.oy };
  }

  const farmHut = () => hut({
    roof: ['#a0522d', '#b8683f', '#8e4725', '#6e3519', '#7a3d1e', '#552812'], wall: PLANKS,
    extras(p, P) {
      for (const [vv, hh] of [[0.35, 0], [0.62, 0], [0.48, 4]]) { // Heuballen
        const [x, y] = P(1.0, vv, hh); p.rect(x - 3, y - 4, 6, 4, '#e0c060'); p.rect(x - 3, y - 4, 6, 1, '#f0d880'); p.line(x - 3, y - 2, x + 2, y - 2, '#b8963a');
      }
      const [sx, sy] = P(0.85, 0.98, 0); // Sense
      p.line(sx, sy, sx + 2, sy - 11, '#7a4d2a'); p.line(sx + 2, sy - 11, sx - 3, sy - 12, '#c9ced6');
    },
  });
  const bakeryHut = () => hut({
    roof: ['#b8432f', '#d0574a', '#a3382a', '#7e2a1e', '#94352a', '#6d241a'], stone: true,
    extras(p, P) {
      const [ox2, oy2] = P(1.0, 0.5, 0); // Backofen-Kuppel
      for (let y = -7; y <= 0; y++) for (let x = -5; x <= 5; x++) if (x * x / 25 + y * y / 49 <= 1) p.set(ox2 + x, oy2 + y, (x + y) % 3 === 0 ? '#8d6e5a' : '#b08a70');
      p.rect(ox2 - 2, oy2 - 3, 4, 3, '#2a1a10'); p.set(ox2 - 1, oy2 - 1, '#f08030'); p.set(ox2, oy2 - 1, '#ffb040');
      const [bx, by] = P(0.75, 0.98, 0); // Brot-Schild
      p.line(bx, by, bx, by - 10, '#5a3a1e'); p.rect(bx - 3, by - 12, 6, 4, '#d9a05a'); p.rect(bx - 2, by - 11, 4, 2, '#a86a2a');
    },
  });

  // Windmühle (2x2). Die Flügel werden im Renderer animiert.
  function mill() {
    const W = 76, H = 112, ox = 38, oy = 78, P = iso(ox, oy), p = new Pix(W, H), a = 0.45, b = 1.55, top = 48;
    const shade = (x, lit) => {
      const t = (x - (ox - 18)) / 36 + (bayer(x, 0) - 0.5) * 0.15;
      return lit ? (t < 0.25 ? '#f4ecda' : t < 0.5 ? '#e6dcc6' : '#d6caae') : (t < 0.75 ? '#bfb398' : '#a89c80');
    };
    const wall = (t, h, lit, x) => {
      if (h < 9) { const row = Math.floor(h / 3), off = (row & 1) * 3; return (h % 3 < 0.9 || ((t * 16 + off) % 6) < 0.9) ? (lit ? '#6f6a66' : '#4f4b48') : (lit ? '#9d978f' : '#726c67'); }
      return null;
    };
    faceV(p, ox, oy, b, a, b, 0, top, (u, h) => {
      if (u > 0.85 && u < 1.15 && h < 12) return (u < 0.88 || u > 1.12 || h > 11) ? '#3a2412' : '#5a3a1e';
      if (Math.abs(u - 0.75) < 0.07 && h > 24 && h < 30) return '#2c3a58';
      if (Math.abs(u - 1.0) < 0.07 && h > 34 && h < 40) return '#2c3a58';
      return wall(u, h, true) || shade(ox + (u - b) * 16, true);
    });
    faceU(p, ox, oy, b, a, b, 0, top, (v, h) => {
      if (Math.abs(v - 1.0) < 0.07 && h > 22 && h < 28) return '#24304a';
      return wall(v, h, false) || ((Math.floor(h) % 6 === 0) ? '#a39780' : '#b4a88c');
    });
    // Kegeldach
    const L = P(a - 0.1, b + 0.1, top), B = P(b + 0.1, b + 0.1, top), Rr = P(b + 0.1, a - 0.1, top), A = P(1, 1, top + 30);
    p.poly([L, B, Rr, A], (x, y) => {
      const t = (x - L[0]) / (Rr[0] - L[0]) + (bayer(x, y) - 0.5) * 0.2, row = Math.floor((y - x * 0.15) / 3) & 1;
      const pal = row ? ['#8a5a32', '#7a4d2a', '#5e3a1f', '#4a2d17'] : ['#9a6a3a', '#8a5a32', '#6e4524', '#563419'];
      return pal[Math.max(0, Math.min(3, Math.floor(t * 4)))];
    });
    p.line(L[0], L[1], B[0], B[1], '#3a2412'); p.line(B[0], B[1], Rr[0], Rr[1], '#3a2412');
    const hub = P(1.0, b + 0.12, top + 4);
    p.rect(Math.round(hub[0]) - 2, Math.round(hub[1]) - 2, 4, 4, '#4a2d17');
    p.outline('#1c120b');
    S.millHub = [hub[0] - ox, hub[1] - oy];
    return { c: p.canvas(), ax: ox, ay: oy };
  }

  const crate = (p, x, y) => { p.rect(x - 3, y - 5, 6, 5, '#b07a45'); p.rect(x - 3, y - 5, 6, 1, '#c8935a'); p.line(x - 3, y - 5, x + 2, y - 1, '#7a4d2a'); };
  const barrel = (p, x, y) => { p.rect(x - 2, y - 6, 5, 6, '#8a5a32'); p.rect(x - 2, y - 4, 5, 1, '#4a4644'); p.rect(x - 2, y - 7, 5, 1, '#a8743f'); };
  const warehouseHut = () => hut({
    roof: ['#7a5a3a', '#8e6a46', '#6a4e32', '#4e3824', '#5a4029', '#3a2a1a'], wall: PLANKS,
    extras(p, P) {
      let [x, y] = P(1.0, 0.3, 0); crate(p, x, y); [x, y] = P(1.0, 0.55, 0); barrel(p, x, y); [x, y] = P(1.0, 0.42, 5); crate(p, x, y);
      [x, y] = P(1.0, 0.8, 0); p.rect(x - 2, y - 5, 5, 5, '#ece6d8'); p.rect(x - 1, y - 6, 3, 1, '#c8c0b0');
    },
  });
  const warehouse2 = () => hut({ // Stufe 2: größeres Fachwerk-Lager mit Lastenaufzug
    roof: ['#9c4a2e', '#b45a3a', '#8a4026', '#6d3020', '#7a3624', '#4e2216'], wall: ['#a87850', '#8a5e3a', '#7a5434', '#5e4028'], wallH: 18, ridge: 30,
    extras(p, P) {
      let [x, y] = P(1.0, 0.25, 0); crate(p, x, y); [x, y] = P(1.0, 0.25, 5); crate(p, x, y);
      [x, y] = P(1.0, 0.5, 0); barrel(p, x, y); [x, y] = P(1.0, 0.72, 0); crate(p, x, y);
      [x, y] = P(1.02, 0.85, 0); p.rect(x - 2, y - 5, 5, 5, '#ece6d8'); p.rect(x - 3, y - 3, 3, 3, '#e0d8c4');
      const [bx, by] = P(0.86, 0.5, 26); p.line(bx, by, bx + 6, by + 3, '#5e3a1f'); p.line(bx + 6, by + 3, bx + 6, by + 12, '#cfcfcf'); p.rect(bx + 4, by + 12, 5, 4, '#b07a45');
    },
  });
  const warehouse3 = () => hut({ // Stufe 3: großes Steinlager mit Kran und Fahne
    roof: ['#4e6a84', '#62809c', '#445c74', '#34485c', '#3c5268', '#24323e'], stone: true, wallH: 22, ridge: 35,
    extras(p, P) {
      for (const [v, h] of [[0.2, 0], [0.42, 0], [0.64, 0], [0.31, 5], [0.53, 5]]) { const [x, y] = P(1.02, v, h); crate(p, x, y); }
      const [bx, by] = P(1.02, 0.88, 0); barrel(p, bx, by);
      const [cx, cy] = P(0.18, 0.9, 0); p.line(cx, cy, cx, cy - 30, '#6e4524'); p.line(cx + 1, cy, cx + 1, cy - 30, '#4e2f17'); // Kran
      p.line(cx, cy - 30, cx - 9, cy - 26, '#8e5f34'); p.line(cx - 9, cy - 26, cx - 9, cy - 16, '#cfcfcf'); p.rect(cx - 11, cy - 16, 5, 4, '#b07a45');
      const [fx, fy] = P(0.5, 0.5, 35); p.line(fx, fy, fx, fy - 8, '#3a2a1a'); p.rect(fx + 1, fy - 8, 5, 3, '#2f6fd1'); p.rect(fx + 1, fy - 7, 5, 1, '#f1d36a');
    },
  });
  const hunterHut = () => hut({
    roof: ['#3d5a2a', '#4e6e36', '#355024', '#26391a', '#2c421e', '#1c2a12'], wall: ['#8e6a46', '#6e4e30', '#6a4e32', '#4e3824'],
    extras(p, P) {
      const [ax, ay] = P(0.8, 0.5, 17); // Geweih am Giebel
      p.rect(ax - 1, ay, 3, 2, '#7a5030'); p.line(ax - 1, ay, ax - 4, ay - 4, '#e8dcc0'); p.line(ax + 1, ay, ax + 4, ay - 4, '#e8dcc0'); p.set(ax - 3, ay - 2, '#e8dcc0'); p.set(ax + 3, ay - 2, '#e8dcc0');
      const [fx, fy] = P(1.0, 0.55, 0); // Fell auf Rahmen
      p.line(fx - 4, fy, fx - 4, fy - 9, '#5e3a1f'); p.line(fx + 3, fy, fx + 3, fy - 9, '#5e3a1f'); p.rect(fx - 3, fy - 8, 6, 6, '#a87a48'); p.rect(fx - 2, fy - 7, 4, 4, '#c0905a');
    },
  });
  const cowfarmHut = () => hut({
    roof: ['#6a6a72', '#80808a', '#5e5e66', '#46464e', '#505058', '#34343a'], wall: ['#b8402e', '#963222', '#8e2e20', '#6e2216'],
    extras(p, P) {
      for (const v of [0.15, 0.45, 0.75]) { const [x, y] = P(1.02, v, 0); p.line(x, y, x, y - 5, '#e8dcc0'); }
      const [a, b] = P(1.02, 0.15, 3), [c, d] = P(1.02, 0.75, 3); p.line(a, b, c, d, '#e8dcc0');
      const [mx, my] = P(0.85, 1.0, 0); p.rect(mx - 1, my - 5, 3, 5, '#c9ced6'); p.rect(mx - 1, my - 6, 3, 1, '#9aa0a8');
    },
  });
  const dairyHut = () => hut({
    roof: ['#c0703a', '#d8884a', '#a86030', '#7a4422', '#8a4e28', '#5a3216'], wall: ['#ece2c8', '#cfc2a2', '#c4b894', '#a89a76'],
    extras(p, P) {
      for (const [v, h] of [[0.35, 0], [0.6, 0], [0.48, 3]]) {
        const [x, y] = P(1.0, v, h); p.rect(x - 3, y - 3, 6, 3, '#f0c040'); p.rect(x - 3, y - 3, 6, 1, '#f8d870'); p.set(x + 2, y - 1, '#c89820');
      }
    },
  });
  const donkeyHut = () => hut({
    roof: ['#d6ae4f', '#e8c565', '#c99f45', '#9b7a32', '#ad8a3a', '#8a6a2a'], wall: ['#a89070', '#887050', '#7a6448', '#5e4c36'],
    extras(p, P) {
      const [x, y] = P(1.0, 0.55, 0); p.rect(x - 4, y - 3, 8, 3, '#7a4d2a'); p.rect(x - 3, y - 3, 6, 1, '#4a8ac0'); // Tränke
      for (const v of [0.1, 0.9]) { const [fx, fy] = P(1.02, v, 0); p.line(fx, fy, fx, fy - 6, '#6e4524'); }
      const [hx, hy] = P(0.85, 1.0, 0); p.rect(hx - 3, hy - 4, 6, 4, '#e0c060'); p.rect(hx - 3, hy - 4, 6, 1, '#f0d880');
    },
  });

  // --- Bergbau & Handwerk ---
  function mine(res) {
    const ox = 20, oy = 32, P = iso(ox, oy), p = new Pix(40, 50);
    blobs(p, [{ x: 20, y: 30, r: 13 }, { x: 13, y: 33, r: 9 }, { x: 28, y: 33, r: 9 }], ['#4a4440', '#5e5752', '#756d66', '#8d847b', '#a59b90']);
    for (let y = 0; y < 50; y++) for (let x = 0; x < 40; x++) if (p.get(x, y) && y > 45) p.set(x, y, null);
    p.poly([[13, 46], [13, 33], [20, 29], [27, 33], [27, 46]], '#1a1410'); // Stollen
    p.line(13, 46, 13, 32, '#7a4d2a'); p.line(14, 46, 14, 32, '#5e3a1f'); p.line(27, 46, 27, 32, '#7a4d2a'); p.line(26, 46, 26, 32, '#5e3a1f'); p.line(12, 31, 28, 31, '#8e5f34'); p.line(12, 32, 28, 32, '#6e4726');
    p.line(17, 46, 22, 44, '#8a8a8a'); p.line(19, 46, 24, 44, '#8a8a8a'); // Schienen
    const c = res === 'coal' ? ['#1e1e22', '#3a3a40'] : res === 'gold' ? ['#d8a820', '#f8e060'] : ['#8a4a2a', '#b06a3a'];
    p.rect(29, 41, 7, 4, '#6e4726'); p.rect(30, 39, 5, 2, c[0]); p.set(31, 38, c[1]); p.set(33, 39, c[1]); p.set(30, 45, '#2a2a2a'); p.set(35, 45, '#2a2a2a');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: ox, ay: oy };
  }
  const smelterHut = () => hut({
    roof: ['#5e5a58', '#787270', '#504c4a', '#3a3634', '#46423f', '#2a2624'], stone: true,
    extras(p, P) {
      const [cx, cy] = P(0.3, 0.3, 20); p.rect(cx - 2, cy - 14, 5, 16, '#7a7470'); p.rect(cx - 2, cy - 14, 5, 2, '#4a4644'); p.rect(cx - 2, cy - 15, 5, 1, '#ff8a30');
      const [fx, fy] = P(1.0, 0.5, 0); for (let y = -6; y <= 0; y++) for (let x = -4; x <= 4; x++) if (x * x / 16 + y * y / 36 <= 1) p.set(fx + x, fy + y, '#8d8784');
      p.rect(fx - 2, fy - 3, 4, 3, '#ff7a20'); p.set(fx - 1, fy - 2, '#ffd060'); p.set(fx, fy - 1, '#ffe090');
    },
  });
  const smithHut = () => hut({
    roof: ['#4a4a52', '#5e5e68', '#40404a', '#30303a', '#383842', '#22222a'], wall: ['#8e6a46', '#6e4e30', '#6a4e32', '#4e3824'],
    extras(p, P) {
      const [ax, ay] = P(1.0, 0.5, 0); p.rect(ax - 1, ay - 3, 3, 3, '#4a4644'); p.rect(ax - 3, ay - 5, 7, 2, '#5e5e68'); p.set(ax + 3, ay - 5, '#8a8a92'); // Amboss
      const [hx, hy] = P(0.82, 0.25, 0); p.line(hx, hy, hx + 1, hy - 8, '#7a4d2a'); p.rect(hx - 1, hy - 10, 4, 2, '#8a9099');
    },
  });
  function wellSprite() {
    const ox = 20, oy = 32, P = iso(ox, oy), p = new Pix(40, 50);
    for (let y = 0; y < 50; y++) for (let x = 0; x < 40; x++) { // runder Steinring
      const dx = (x + 0.5 - 20) / 11, dy = (y + 0.5 - 40) / 5.5;
      if (dx * dx + dy * dy <= 1) p.set(x, y, dx * dx + dy * dy < 0.55 ? '#2a5a8a' : ((x + y) % 4 === 0 ? '#6f6a66' : '#9d978f'));
    }
    for (let y = 40; y < 45; y++) for (let x = 0; x < 40; x++) { const dx = (x + 0.5 - 20) / 11; if (Math.abs(dx) <= 1 && y < 40 + 5.5 * Math.sqrt(1 - dx * dx) + 3) if (!p.get(x, y) || y > 42) p.set(x, y, (x % 4 === 0 || y === 43) ? '#5e5a56' : '#827c77'); }
    p.line(10, 40, 10, 22, '#6e4524'); p.line(30, 40, 30, 22, '#6e4524'); p.line(10, 26, 30, 26, '#8e5f34');
    p.poly([[6, 23], [20, 14], [34, 23], [20, 25]], (x, y) => ((x + y) % 3 ? '#a0522d' : '#8e4725'));
    p.line(20, 26, 20, 33, '#cfcfcf'); p.rect(18, 33, 4, 3, '#8a5a32');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: ox, ay: oy };
  }
  const breweryHut = () => hut({
    roof: ['#3f7a5a', '#55926e', '#356a4c', '#285038', '#2e5a40', '#1c3a28'], wall: PLANKS,
    extras(p, P) { for (const [v, h] of [[0.3, 0], [0.62, 0], [0.46, 6]]) { const [x, y] = P(1.0, v, h); barrel(p, x, y); } },
  });
  const house1 = () => hut({
    roof: ['#d6ae4f', '#e8c565', '#c99f45', '#9b7a32', '#ad8a3a', '#8a6a2a'], wall: ['#d8c8a0', '#b8a880', '#a89870', '#887850'],
    extras(p, P) { const [x, y] = P(0.98, 0.5, 4); p.rect(x - 2, y - 1, 5, 2, '#7a4d2a'); p.set(x - 1, y - 2, '#e05050'); p.set(x + 1, y - 2, '#f0e060'); },
  });
  const house2 = () => hut({
    roof: ['#b8432f', '#d0574a', '#a3382a', '#7e2a1e', '#94352a', '#6d241a'], plaster: true, wallH: 20, ridge: 32,
    extras(p, P) {
      const [cx, cy] = P(0.3, 0.3, 26); p.rect(cx - 1, cy - 8, 4, 9, '#8d8784'); p.rect(cx - 1, cy - 8, 4, 1, '#5e5a58');
      const [x, y] = P(0.98, 0.5, 6); p.rect(x - 2, y - 1, 5, 2, '#7a4d2a'); p.set(x - 1, y - 2, '#e05050'); p.set(x + 1, y - 2, '#e070c0');
    },
  });
  const sheepHut = () => hut({
    roof: ['#c9b48a', '#dcc89c', '#b8a378', '#8e7c58', '#9c8a64', '#6e5e40'], wall: PLANKS,
    extras(p, P) {
      for (const v of [0.1, 0.5, 0.9]) { const [x, y] = P(1.02, v, 0); p.line(x, y, x, y - 5, '#8e5f34'); }
      const [x, y] = P(1.0, 0.3, 0); p.rect(x - 2, y - 4, 5, 4, '#f2f0ea'); p.set(x, y - 2, '#d8d4cc');
    },
  });
  const weaverHut = () => hut({
    roof: ['#7a5aa0', '#9070b8', '#6a4c8c', '#4e3868', '#583e74', '#3a2850'], wall: PLANKS,
    extras(p, P) {
      for (const [v, col] of [[0.3, '#c0392b'], [0.5, '#2f6fd1'], [0.7, '#e8c040']]) { const [x, y] = P(1.0, v, 0); p.rect(x - 1, y - 6, 3, 6, col); p.set(x, y - 6, '#f0f0f0'); }
    },
  });

  // --- Militär, Hafen, Handel, ferne Insel ---
  function watchtower() {
    const ox = 20, oy = 50, P = iso(ox, oy), p = new Pix(40, 68);
    faceV(p, ox, oy, 0.8, 0.2, 0.8, 0, 26, (u, h) => {
      if (u > 0.42 && u < 0.6 && h < 8) return h > 7 ? '#3a2412' : '#5a3a1e';
      if (Math.abs(u - 0.5) < 0.05 && h > 14 && h < 19) return '#1a1410';
      const row = Math.floor(h / 3), off = (row & 1) * 3;
      return (h % 3 < 0.9 || ((u * 16 + off) % 6) < 0.9) ? '#6f6a66' : '#a8a29a';
    });
    faceU(p, ox, oy, 0.8, 0.2, 0.8, 0, 26, (v, h) => {
      if (Math.abs(v - 0.5) < 0.05 && h > 14 && h < 19) return '#100c08';
      const row = Math.floor(h / 3), off = (row & 1) * 3;
      return (h % 3 < 0.9 || ((v * 16 + off) % 6) < 0.9) ? '#4f4b48' : '#7e7873';
    });
    p.poly([P(0.1, 0.1, 26), P(0.9, 0.1, 26), P(0.9, 0.9, 26), P(0.1, 0.9, 26)], '#8e5f34'); // Plattform
    faceV(p, ox, oy, 0.9, 0.1, 0.9, 26, 29, () => '#a06c3c'); faceU(p, ox, oy, 0.9, 0.1, 0.9, 26, 29, () => '#6e4726');
    for (const [u, v] of [[0.12, 0.88], [0.88, 0.88], [0.88, 0.12]]) { const a = P(u, v, 29), b = P(u, v, 36); p.line(a[0], a[1], b[0], b[1], '#5e3a1f'); }
    const apex = P(0.5, 0.5, 46);
    p.poly([P(0.02, 0.98, 36), P(0.98, 0.98, 36), apex], '#b8432f'); p.poly([P(0.98, 0.98, 36), P(0.98, 0.02, 36), apex], '#8a3022');
    p.line(apex[0], apex[1], apex[0], apex[1] - 8, '#3a2a1a'); p.rect(apex[0] + 1, apex[1] - 8, 6, 3, '#2f6fd1'); p.rect(apex[0] + 1, apex[1] - 7, 6, 1, '#f1d36a');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: ox, ay: oy };
  }
  const harborHut = (roof, flag) => hut({
    roof, wall: ['#b3a58c', '#958870', '#867a66', '#6c6252'],
    extras(p, P) {
      const [ax, ay] = P(1.0, 0.45, 0); // Anker
      p.line(ax, ay - 8, ax, ay - 1, '#3a3a40'); p.line(ax - 3, ay - 2, ax + 3, ay - 2, '#3a3a40'); p.set(ax - 3, ay - 3, '#3a3a40'); p.set(ax + 3, ay - 3, '#3a3a40'); p.rect(ax - 1, ay - 9, 3, 1, '#5a5a62');
      const [rx, ry] = P(1.0, 0.8, 0); p.rect(rx - 2, ry - 3, 5, 3, '#c8a060'); p.rect(rx - 1, ry - 4, 3, 1, '#a88040'); // Tau
      if (flag) { const [fx, fy] = P(0.5, 0.5, 25); p.line(fx, fy, fx, fy - 9, '#3a2a1a'); p.rect(fx + 1, fy - 9, 5, 3, flag); }
    },
  });
  const marketHut = () => hut({
    roof: ['#f3e6c4', '#ffffff', '#c0392b', '#a0301f', '#e8dcc0', '#7a2a1a'], wall: PLANKS, wallH: 9, ridge: 20,
    extras(p, P) {
      for (const [v, col] of [[0.25, '#5aa845'], [0.5, '#e05050'], [0.75, '#f0c040']]) { const [x, y] = P(1.0, v, 0); p.rect(x - 2, y - 3, 5, 3, '#8a5a32'); p.rect(x - 2, y - 5, 5, 2, col); p.set(x - 1, y - 5, '#ffffff'); }
    },
  });
  const spiceHut = () => hut({
    roof: ['#c87a2a', '#e0923a', '#b06a22', '#8a5018', '#9a5a1e', '#6a3a10'], wall: ['#d8c8a0', '#b8a880', '#a89870', '#887850'],
    extras(p, P) {
      for (const [v, col] of [[0.25, '#d03020'], [0.5, '#e08a20'], [0.75, '#c03060']]) { const [x, y] = P(1.02, v, 0); p.rect(x - 1, y - 3, 3, 3, '#a0522d'); p.rect(x - 2, y - 7, 5, 4, '#3f8a35'); p.set(x - 1, y - 6, col); p.set(x + 1, y - 5, col); }
    },
  });
  const house3 = () => hut({
    roof: ['#4e6a84', '#62809c', '#445c74', '#34485c', '#3c5268', '#24323e'], stone: true, wallH: 24, ridge: 36,
    extras(p, P) {
      const [cx, cy] = P(0.3, 0.3, 30); p.rect(cx - 1, cy - 8, 4, 9, '#8d8784'); p.rect(cx - 1, cy - 8, 4, 1, '#5e5a58');
      const [bx, by] = P(0.98, 0.5, 12); p.rect(bx - 3, by - 1, 7, 2, '#5a3a1e'); p.set(bx - 2, by - 2, '#e05050'); p.set(bx, by - 2, '#f0e060'); p.set(bx + 2, by - 2, '#e070c0'); // Balkon
      const [gx, gy] = P(0.86, 0.5, 30); p.rect(gx - 1, gy, 3, 2, '#f1d36a');
    },
  });

  S.buildings = { hq: hq(), lumberjack: lumberHut(), forester: foresterHut(), quarry: quarryHut(), fisher: fisherHut(),
    farm: farmHut(), mill: mill(), bakery: bakeryHut(), warehouse: warehouseHut(), warehouse2: warehouse2(), warehouse3: warehouse3(), hunter: hunterHut(),
    cowfarm: cowfarmHut(), dairy: dairyHut(), donkeyfarm: donkeyHut(),
    coalmine: mine('coal'), oremine: mine('ore'), smelter: smelterHut(), toolsmith: smithHut(), well: wellSprite(), brewery: breweryHut(),
    house: house1(), house2: house2(), house3: house3(),
    watchtower: watchtower(), harbor: harborHut(['#3f7fa0', '#5598ba', '#367090', '#285670', '#2f6180', '#1f455a'], null),
    kontor: harborHut(['#8a3a8a', '#a050a0', '#783078', '#5a225a', '#682868', '#3a143a'], '#f1d36a'), market: marketHut(),
    goldmine: mine('gold'), spicefarm: spiceHut(), sheepfarm: sheepHut(), weaver: weaverHut() };
  S.sites = { 1: [siteFoundation(1), siteFrame(1)], 2: [siteFoundation(2), siteFrame(2)] };

  // ---------- Weizenfelder ----------
  function field(stage) {
    const p = new Pix(32, 24);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!diamondIn(x, y)) continue;
      const a = (x + 0.5 - 16) / 16, b = (y + 0.5) / 8, v = (b - a) / 2;
      const furrow = Math.floor(v * 10) % 2 === 0;
      p.set(x, y + 8, furrow ? '#6e4a2a' : (R() < 0.2 ? '#9a6a40' : '#86592f'));
    }
    if (stage !== 'sown') {
      for (let gy = 0; gy < 16; gy += 2) for (let gx = (gy % 4) / 2; gx < 32; gx += 3) {
        if (!diamondIn(gx, gy) || Math.abs(gx + 0.5 - 16) / 16 + Math.abs(gy + 0.5 - 8) / 8 > 0.85) continue;
        const x = gx, y = gy + 8;
        if (stage === 'growing') { p.set(x, y, '#6cb047'); p.set(x, y - 1, '#86c45a'); }
        else if (stage === 'stubble') p.set(x, y, '#c8a850');
        else { // reif
          const h = 4 + ((gx * 7 + gy) % 3);
          for (let k = 0; k < h; k++) p.set(x, y - k, k > h - 3 ? '#f0d070' : '#d8b048');
          p.set(x + 1, y - h + 1, '#e8c060');
        }
      }
    }
    return p.canvas();
  }
  S.field = { sown: field('sown'), growing: field('growing'), ripe: field('ripe'), stubble: field('stubble') };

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
    farmer:      { H: '#e0c060', T: '#b04a3a', D: '#8a3a2e', P: '#4a5a8a' },
    carrier:     { H: '#4a2e18', T: '#8a6a4a', D: '#6e5236', P: '#4a3b2a' },
    hunter:      { H: '#4e6e36', T: '#5a7a3a', D: '#465e2c', P: '#5a4632' },
    scout:       { H: '#2f5a2a', T: '#3f6a34', D: '#2a4a24', P: '#5a4632' },
    shepherd:    { H: '#8e6a46', T: '#6a8a4a', D: '#506a38', P: '#5a4632' },
    herder:      { H: '#a87a48', T: '#e8dcc0', D: '#c8b898', P: '#4a5a8a' },
    cheesemaker: { H: '#f0c040', T: '#e8e4dc', D: '#c8c0b0', P: '#5a4632' },
    breeder:     { H: '#7a5a3a', T: '#7a8a5a', D: '#5e6c44', P: '#4a3b2a' },
    miller:      { H: '#e8e4dc', T: '#d8d2c4', D: '#b8b0a0', P: '#6a5a4a' },
    baker:       { H: '#f4f4f0', T: '#f0ece2', D: '#cfc8b8', P: '#4a4644' },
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
    scytheUp: p => { p.line(10, 11, 12, 2, '#7a4d2a'); p.line(12, 2, 7, 1, '#d8dce0'); p.set(6, 2, '#d8dce0'); },
    scytheDown: p => { p.line(10, 10, 14, 14, '#7a4d2a'); p.line(14, 14, 15, 9, '#d8dce0'); p.set(15, 8, '#d8dce0'); },
    wheat: p => { for (let i = 0; i < 4; i++) p.line(2 + i, 11, 4 + i, 4, i & 1 ? '#d8b048' : '#c8a040'); p.rect(3, 3, 5, 2, '#f0d070'); p.line(2, 9, 7, 9, '#8a6a2a'); },
    flour: p => { p.rect(1, 6, 7, 6, '#ece6d8'); p.rect(1, 6, 7, 1, '#ffffff'); p.rect(2, 5, 5, 1, '#c8c0b0'); p.set(4, 8, '#b8b0a0'); },
    rod: p => { p.line(10, 10, 15, 2, '#7a4d2a'); },
    log: p => { p.rect(1, 8, 11, 3, '#8a5a32'); p.rect(1, 10, 11, 1, '#5e3a1f'); p.rect(11, 8, 2, 3, '#d8b67a'); p.set(12, 9, '#a8743f'); },
    planks: p => { p.rect(1, 8, 12, 2, '#c08850'); p.rect(1, 10, 12, 1, '#8e5f34'); },
    stone: p => { p.rect(2, 7, 6, 4, '#8a919b'); p.rect(2, 7, 6, 1, '#adb3ba'); p.rect(6, 9, 2, 2, '#6b727e'); },
    fish: p => { p.rect(12, 11, 3, 2, '#9fb6c8'); p.set(15, 11, '#6a8296'); p.set(15, 13, '#6a8296'); p.set(12, 11, '#dfe8ef'); p.line(12, 10, 12, 11, '#3a2a1a'); },
    bowDraw: p => { p.line(13, 3, 15, 7, '#7a4d2a'); p.line(15, 8, 13, 13, '#7a4d2a'); p.line(13, 4, 11, 8, '#e8e8e8'); p.line(11, 8, 13, 12, '#e8e8e8'); p.line(9, 8, 16, 8, '#c8a060'); p.set(16, 8, '#c9ced6'); },
    bowRelease: p => { p.line(13, 3, 15, 7, '#7a4d2a'); p.line(15, 8, 13, 13, '#7a4d2a'); p.line(13, 4, 13, 12, '#e8e8e8'); },
    bucket: p => { p.rect(11, 12, 4, 4, '#9aa0a8'); p.rect(11, 12, 4, 1, '#ffffff'); },
    bucket2: p => { p.rect(11, 12, 4, 4, '#9aa0a8'); p.rect(11, 12, 4, 1, '#ffffff'); p.set(13, 10, '#ffffff'); },
    meat: p => { p.rect(2, 7, 6, 4, '#c0504a'); p.rect(2, 7, 6, 1, '#e07a70'); p.line(7, 9, 9, 9, '#f0e8d8'); p.set(10, 8, '#f0e8d8'); p.set(10, 10, '#f0e8d8'); },
    milk: p => { p.rect(11, 11, 4, 5, '#9aa0a8'); p.rect(11, 11, 4, 1, '#ffffff'); p.line(11, 10, 14, 10, '#6a7078'); },
    cheese: p => { p.rect(1, 8, 7, 3, '#f0c040'); p.rect(1, 8, 7, 1, '#f8d870'); p.set(3, 9, '#c89820'); p.set(6, 10, '#c89820'); },
    bread: p => { p.rect(2, 8, 6, 3, '#c07a3a'); p.rect(3, 7, 4, 1, '#d8985a'); p.set(4, 8, '#f0d0a0'); },
    crate: p => { p.rect(1, 6, 7, 6, '#b07a45'); p.rect(1, 6, 7, 1, '#c8935a'); p.line(1, 6, 7, 11, '#7a4d2a'); },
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
      walk: walk(), carry: { log: walk('log'), wood: walk('log'), planks: walk('planks'), stone: walk('stone'), fish: walk('fish'), sapling: walk('sapling'), wheat: walk('wheat'), flour: walk('flour'),
        meat: walk('meat'), milk: walk('milk'), cheese: walk('cheese'), bread: walk('bread'), crate: walk('crate') },
      shoot: pair('bowDraw', 'bowRelease'), milk: pair('bucket', 'bucket2'),
      chop: pair('axeUp', 'axeDown'), hammer: pair('hammerUp', 'hammerDown'), pick: pair('pickUp', 'pickDown'),
      dig: pair('shovelUp', 'shovelDown'), fish: pair('rod', 'rod'), scythe: pair('scytheUp', 'scytheDown'),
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

  // ---------- Tiere ----------
  function animal(rows, pal, w, h) {
    const p = new Pix(w + 2, h + 2);
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') p.set(x + 1, y + 1, pal[ch]); }));
    p.outline('#1a120c');
    return { c: p.canvas(), ax: Math.round((w + 2) / 2), ay: h + 1 };
  }
  const DEER = ['...........a.a', '..........aa.a', '...........HH.', '..........HHHE', 'BBBBBBBBBBHH..', 'BBBBBBBBBBB...', 'WBBBBBBBBBB...', '.DDDDDDDDD....'];
  const DEER_PAL = { a: '#e8dcc0', H: '#a87a48', E: '#1a1a1a', B: '#9a6a3a', D: '#7a5030', W: '#f0e8d8', L: '#7a5030', F: '#3a2a1a' };
  const COW = ['...........k..k.', '...........WWWW.', '.WWWKKWWWWWWWWEW', 'WWWKKKWWWKKWWWWW', 'WWWWKWWWWKKWWPP.', 'WKKWWWWWWWWWW...', '.WWWWWWWWWWW....', '.WW.UU....WW....'];
  const COW_PAL = { k: '#3a3a3a', W: '#f2f0ea', K: '#2a2a2a', E: '#1a1a1a', P: '#e8a0a0', U: '#f0b0b0', L: '#d8d4cc', F: '#3a2a1a' };
  const DONKEY = ['..........e.e.', '..........eGe.', '..........GGGG', 'M.........GGGE', 'MGGGGGGGGGGGM.', '.GGGGGGGGGGG..', '.gGGGGGGGGGg..', '..gggggggggg..'];
  const DONKEY_PAL = { e: '#5e5e66', G: '#8a8a92', g: '#a8a8b0', M: '#4a4a52', E: '#1a1a1a', L: '#6a6a72', F: '#2a2a2a', S: '#a8743f', s: '#8a5a32' };
  const legs = (w, a, b, A) => A
    ? ['.'.repeat(a) + 'L.L' + '.'.repeat(b - a - 3) + 'L.L' + '.'.repeat(w - b - 3), '.'.repeat(a) + 'L.L' + '.'.repeat(b - a - 3) + 'L.L' + '.'.repeat(w - b - 3), '.'.repeat(a) + 'F.F' + '.'.repeat(b - a - 3) + 'F.F' + '.'.repeat(w - b - 3)]
    : ['.'.repeat(a + 1) + 'LL' + '.'.repeat(b - a - 2) + 'LL' + '.'.repeat(w - b - 3), '.'.repeat(a + 1) + 'L' + '.'.repeat(b - a) + 'L' + '.'.repeat(w - b - 3), '.'.repeat(a + 1) + 'F' + '.'.repeat(b - a) + 'F' + '.'.repeat(w - b - 3)];
  const withBags = rows => rows.map((r, y) => (y >= 3 && y <= 6 ? r.slice(0, 3) + (y === 3 ? 'SSSSSS' : 'SsSSsS') + r.slice(9) : r));
  const SHEEP = ['............', '.WWWWWWW.KK.', 'WWWWWWWWWKKE', 'WwWWWwWWWKK.', 'WWWWWWWWW...', '.WwWWWWwW...'];
  const SHEEP_PAL = { W: '#f4f2ec', w: '#d8d4cc', K: '#2a2a2a', E: '#f0f0f0', L: '#2a2a2a', F: '#1a1a1a' };
  S.animals = {
    sheep: [animal([...SHEEP, ...legs(12, 1, 6, true)], SHEEP_PAL, 12, 9), animal([...SHEEP, ...legs(12, 1, 6, false)], SHEEP_PAL, 12, 9)],
    deer: [animal([...DEER, ...legs(14, 1, 8, true)], DEER_PAL, 14, 11), animal([...DEER, ...legs(14, 1, 8, false)], DEER_PAL, 14, 11)],
    cow: [animal([...COW, ...legs(16, 1, 10, true)], COW_PAL, 16, 11), animal([...COW, ...legs(16, 1, 10, false)], COW_PAL, 16, 11)],
    donkey: [animal([...DONKEY, ...legs(14, 2, 9, true)], DONKEY_PAL, 14, 11), animal([...DONKEY, ...legs(14, 2, 9, false)], DONKEY_PAL, 14, 11)],
    donkeyLoaded: [animal([...withBags(DONKEY), ...legs(14, 2, 9, true)], DONKEY_PAL, 14, 11), animal([...withBags(DONKEY), ...legs(14, 2, 9, false)], DONKEY_PAL, 14, 11)],
    deerDead: animal(['..............', '..............', '.BBBBBBBBBBHHE', 'WBBBBBBBBBBHH.', '.DDDDDDDDDD.aa', 'LL..LL........'], DEER_PAL, 14, 6),
  };

  // ---------- Schiff & Vögel ----------
  S.ship = (() => {
    const p = new Pix(34, 34);
    p.poly([[2, 24], [32, 24], [27, 31], [7, 31]], (x, y) => (y === 26 ? '#d8b67a' : y < 27 ? '#8a5a32' : '#5e3a1f')); // Rumpf
    p.line(17, 24, 17, 3, '#4e2f17');
    p.poly([[18, 4], [30, 21], [18, 21]], (x, y) => ((y - 4) % 6 < 2 ? '#2f6fd1' : '#f4f0e6'));
    p.poly([[16, 7], [6, 21], [16, 21]], (x, y) => ((y - 4) % 6 < 2 ? '#2f6fd1' : '#e8e2d4'));
    p.rect(18, 1, 6, 3, '#c0392b');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: 17, ay: 29 };
  })();
  S.bird = [0, 1].map(f => { const p = new Pix(7, 4); if (f) { p.line(0, 0, 3, 2, '#2a2a30'); p.line(3, 2, 6, 0, '#2a2a30'); } else { p.line(0, 2, 3, 1, '#2a2a30'); p.line(3, 1, 6, 2, '#2a2a30'); } return p.canvas(); });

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
    wheat: icon(p => { for (let i = 0; i < 3; i++) { p.line(4 + i * 3, 13, 5 + i * 2, 5, '#b8963a'); p.rect(4 + i * 2, 1, 3, 5, '#e8c060'); p.set(5 + i * 2, 2, '#f8e090'); } }),
    flour: icon(p => { p.rect(2, 4, 10, 9, '#ece6d8'); p.rect(2, 4, 10, 1, '#ffffff'); p.rect(4, 2, 6, 2, '#c8c0b0'); p.rect(5, 7, 4, 3, '#b8b0a0'); }),
    bread: icon(p => { blobs(p, [{ x: 7, y: 8, r: 5.5 }, { x: 4, y: 9, r: 3.5 }, { x: 10, y: 9, r: 3.5 }], ['#8a4a1a', '#b06a2a', '#d0904a', '#e8b06a']); p.line(5, 6, 6, 8, '#f0d0a0'); p.line(8, 5, 9, 7, '#f0d0a0'); }),
    meat: icon(p => { blobs(p, [{ x: 6, y: 7, r: 5 }], ['#8a2a24', '#b0403a', '#d0605a', '#e88a80']); p.rect(10, 9, 3, 2, '#f0e8d8'); p.set(13, 8, '#f0e8d8'); p.set(13, 11, '#f0e8d8'); }),
    milk: icon(p => { p.rect(3, 3, 8, 10, '#c9ced6'); p.rect(3, 3, 8, 2, '#ffffff'); p.rect(4, 1, 6, 2, '#9aa0a8'); p.rect(4, 7, 6, 3, '#4a8ac0'); }),
    cheese: icon(p => { p.poly([[1, 6], [12, 2], [13, 11], [1, 12]], '#f0c040'); p.line(1, 6, 12, 2, '#f8d870'); p.set(5, 8, '#c89820'); p.set(9, 9, '#c89820'); p.set(7, 5, '#c89820'); }),
    food: icon(p => { p.poly([[1, 6], [13, 6], [11, 13], [3, 13]], '#a8743f'); p.line(2, 9, 12, 9, '#7a4d2a'); p.rect(3, 3, 5, 3, '#d0904a'); p.rect(8, 2, 4, 4, '#f0c040'); }),
    donkey: icon(p => { p.rect(2, 5, 8, 5, '#8a8a92'); p.rect(9, 2, 3, 5, '#8a8a92'); p.set(9, 1, '#5e5e66'); p.set(11, 1, '#5e5e66'); p.set(11, 4, '#1a1a1a'); p.rect(3, 10, 1, 3, '#5e5e66'); p.rect(8, 10, 1, 3, '#5e5e66'); p.rect(4, 5, 4, 3, '#a8743f'); }),
    tree: icon(p => { p.line(7, 13, 7, 8, '#6e4524'); blobs(p, [{ x: 7, y: 5.5, r: 5 }], ['#1f4d22', '#2d6a2c', '#3f8a35', '#5aa845', '#7cc45a']); }),
    water: icon(p => { p.rect(1, 4, 12, 8, '#3485c4'); for (const y of [6, 9]) for (let x = 2; x < 12; x += 4) { p.set(x, y, '#9fd0f0'); p.set(x + 1, y - 1, '#9fd0f0'); } }),
    deer: icon(p => { p.rect(2, 6, 8, 4, '#9a6a3a'); p.rect(9, 3, 3, 4, '#a87a48'); p.line(9, 2, 8, 0, '#e8dcc0'); p.line(11, 2, 12, 0, '#e8dcc0'); p.set(11, 4, '#1a1a1a'); for (const x of [3, 5, 8, 9]) p.rect(x, 10, 1, 3, '#7a5030'); }),
    cow: icon(p => { p.rect(1, 5, 10, 5, '#f2f0ea'); p.rect(3, 6, 2, 2, '#2a2a2a'); p.rect(7, 5, 2, 2, '#2a2a2a'); p.rect(10, 3, 3, 4, '#f2f0ea'); p.set(12, 6, '#e8a0a0'); p.set(10, 2, '#3a3a3a'); p.set(12, 2, '#3a3a3a'); for (const x of [2, 4, 8, 10]) p.rect(x, 10, 1, 3, '#d8d4cc'); }),
    rock: icon(p => blobs(p, [{ x: 7, y: 8, r: 5.5 }, { x: 3, y: 10, r: 3 }], ['#4f5560', '#6b727e', '#8a919b', '#adb3ba'])),
    field: icon(p => { p.poly([[0, 9], [7, 5], [14, 9], [7, 13]], '#86592f'); for (let i = 0; i < 4; i++) p.line(3 + i * 2, 9 - i, 3 + i * 2, 5 - i, '#e8c060'); }),
    sapling: icon(p => { p.rect(5, 10, 5, 3, '#a0522d'); p.line(7, 10, 7, 5, '#6e4524'); p.rect(4, 3, 3, 3, '#5aa845'); p.rect(8, 2, 3, 3, '#7cc45a'); }),
    clock: icon(p => { for (let a = 0; a < 40; a++) p.set(Math.round(7 + Math.cos(a / 40 * 6.283) * 5.5), Math.round(7 + Math.sin(a / 40 * 6.283) * 5.5), '#3a2a1a'); for (let y = 3; y < 12; y++) for (let x = 3; x < 12; x++) if ((x - 7) ** 2 + (y - 7) ** 2 < 25) p.set(x, y, '#f3e6c4'); p.line(7, 7, 7, 3, '#3a2a1a'); p.line(7, 7, 10, 8, '#c0392b'); }),
    storage: icon(p => { p.rect(1, 6, 12, 7, '#b07a45'); p.poly([[0, 7], [7, 1], [14, 7]], '#7a5a3a'); p.rect(5, 8, 4, 5, '#3a2412'); }),
    tools: icon(p => { p.line(2, 12, 9, 5, '#7a4d2a'); p.rect(8, 2, 5, 3, '#8a9099'); p.line(12, 12, 5, 5, '#7a4d2a'); p.line(3, 4, 6, 1, '#c9ced6'); p.line(3, 4, 6, 7, '#c9ced6'); }),
    ore: icon(p => { blobs(p, [{ x: 7, y: 8, r: 5.5 }], ['#4f4a46', '#6b645e', '#8a827a', '#a89e94']); for (const [x, y] of [[5, 6], [8, 8], [6, 10], [9, 5]]) { p.set(x, y, '#e08a40'); p.set(x + 1, y, '#b0602a'); } }),
    coal: icon(p => blobs(p, [{ x: 5, y: 9, r: 4 }, { x: 10, y: 9, r: 3.5 }, { x: 8, y: 5, r: 3.5 }], ['#0e0e12', '#1e1e24', '#34343c', '#50505a'])),
    iron: icon(p => { for (const [x, y] of [[1, 8], [6, 8], [3.5, 4]]) { p.poly([[x, y + 4], [x + 1.5, y], [x + 7, y], [x + 8.5, y + 4]], '#8a94a0'); p.line(Math.round(x + 2), y + 1, Math.round(x + 6), y + 1, '#c8d0d8'); } }),
    beer: icon(p => { p.rect(3, 4, 7, 9, '#e0a030'); p.rect(3, 2, 7, 3, '#f8f4e8'); p.rect(10, 6, 2, 1, '#c8c0b0'); p.rect(11, 6, 1, 5, '#c8c0b0'); p.rect(10, 10, 2, 1, '#c8c0b0'); p.line(5, 6, 5, 11, '#f0c060'); }),
    wool: icon(p => { blobs(p, [{ x: 7, y: 7, r: 5.5 }], ['#c8c4bc', '#e0dcd4', '#f4f2ec', '#ffffff']); p.line(3, 6, 10, 9, '#c8c4bc'); p.line(4, 10, 11, 5, '#c8c4bc'); }),
    cloth: icon(p => { p.rect(1, 5, 12, 3, '#c0392b'); p.rect(1, 8, 12, 3, '#a0301f'); p.rect(1, 5, 12, 1, '#e05a4a'); p.rect(2, 3, 10, 2, '#2f6fd1'); }),
    sheep: icon(p => { blobs(p, [{ x: 6, y: 7, r: 4.5 }], ['#d8d4cc', '#f4f2ec', '#ffffff']); p.rect(10, 4, 3, 4, '#2a2a2a'); for (const x of [3, 5, 7, 9]) p.rect(x, 11, 1, 2, '#2a2a2a'); }),
    house: icon(p => { p.rect(2, 7, 10, 6, '#d8c8a0'); p.poly([[0, 8], [7, 1], [14, 8]], '#b8432f'); p.rect(6, 9, 3, 4, '#5a3a1e'); p.rect(3, 9, 2, 2, '#2c3a58'); }),
    citizen: icon(p => { p.rect(5, 1, 4, 4, '#f0c090'); p.rect(4, 0, 6, 2, '#2a2a2a'); p.rect(3, 6, 8, 5, '#7a3aa0'); p.rect(3, 6, 8, 1, '#e8c040'); p.rect(4, 11, 2, 2, '#3a2a1a'); p.rect(8, 11, 2, 2, '#3a2a1a'); }),
    oreVein: icon(p => { blobs(p, [{ x: 7, y: 8, r: 5.5 }], ['#4f4a46', '#6b645e', '#8a827a']); p.set(5, 6, '#e08a40'); p.set(8, 9, '#e08a40'); p.set(9, 5, '#e08a40'); }),
    coalVein: icon(p => { blobs(p, [{ x: 7, y: 8, r: 5.5 }], ['#4f4a46', '#6b645e', '#8a827a']); p.rect(5, 6, 2, 2, '#141418'); p.rect(8, 9, 2, 1, '#141418'); }),
    star: icon(p => p.poly([[7, 0], [9, 5], [14, 5], [10, 8], [12, 13], [7, 10], [2, 13], [4, 8], [0, 5], [5, 5]], '#f2c94c')),
    gold: icon(p => { blobs(p, [{ x: 7, y: 7, r: 5.5 }], ['#a87810', '#d8a820', '#f0c840', '#fff090']); p.line(6, 5, 6, 9, '#a87810'); p.line(8, 5, 8, 9, '#a87810'); }),
    spice: icon(p => { p.poly([[3, 4], [11, 4], [12, 13], [2, 13]], '#c8a060'); p.rect(3, 3, 8, 2, '#a88040'); p.rect(4, 6, 6, 3, '#d03020'); p.set(5, 7, '#f08030'); p.set(8, 6, '#f08030'); }),
    goldVein: icon(p => { blobs(p, [{ x: 7, y: 8, r: 5.5 }], ['#4f4a46', '#6b645e', '#8a827a']); p.set(5, 6, '#f0c840'); p.set(8, 9, '#f0c840'); p.set(9, 5, '#fff090'); }),
    fog: icon(p => { for (let y = 2; y < 12; y++) for (let x = 1; x < 13; x++) if ((x + y) % 2 === 0) p.set(x, y, '#3a4a6a'); p.rect(4, 5, 6, 4, '#c8d0d8'); }),
    tower: icon(p => { p.rect(4, 5, 6, 8, '#9d978f'); p.poly([[2, 6], [7, 0], [12, 6]], '#b8432f'); p.rect(6, 9, 2, 4, '#3a2412'); }),
    ship: icon(p => { p.poly([[1, 10], [13, 10], [11, 13], [3, 13]], '#8a5a32'); p.line(7, 10, 7, 1, '#4e2f17'); p.poly([[8, 2], [12, 9], [8, 9]], '#f4f0e6'); p.poly([[6, 3], [2, 9], [6, 9]], '#e8e2d4'); }),
    list: icon(p => { for (const y of [2, 6, 10]) { p.rect(1, y, 2, 2, '#f2c94c'); p.rect(4, y, 9, 2, '#f3e6c4'); } }),
    warn: icon(p => { p.poly([[7, 0], [14, 13], [0, 13]], '#f2c94c'); p.rect(6, 4, 2, 5, '#3a2a1a'); p.rect(6, 10, 2, 2, '#3a2a1a'); }),
    market: icon(p => { p.rect(2, 7, 10, 6, '#b07a45'); for (let x = 1; x < 13; x++) p.rect(x, 3, 1, 4, x % 4 < 2 ? '#c0392b' : '#f3e6c4'); }),
    pause: icon(p => { p.rect(3, 2, 3, 10, '#f3e6c4'); p.rect(8, 2, 3, 10, '#f3e6c4'); }),
    demolish: icon(p => { p.line(2, 12, 9, 5, '#7a4d2a'); p.line(3, 12, 10, 5, '#5e3a1f'); p.poly([[6, 3], [10, 1], [13, 4], [11, 8]], '#8a9099'); p.line(1, 1, 5, 5, '#e05050'); p.line(5, 1, 1, 5, '#e05050'); }),
    road: icon(p => { p.poly([[1, 13], [5, 1], [9, 1], [13, 13]], '#b8946a'); p.line(7, 3, 7, 4, '#f3e6c4'); p.line(7, 7, 7, 8, '#f3e6c4'); p.line(7, 11, 7, 12, '#f3e6c4'); }),
    sound: icon(p => { p.rect(2, 5, 3, 4, '#ddd'); p.poly([[5, 5], [9, 1], [9, 13], [5, 9]], '#ddd'); }),
    mute: icon(p => { p.rect(2, 5, 3, 4, '#888'); p.poly([[5, 5], [9, 1], [9, 13], [5, 9]], '#888'); p.line(10, 4, 13, 10, '#e05050'); }),
  };
  // Icons zusätzlich als Bilder für das Zeichnen auf der Karte
  S.iconImg = {};
  for (const [k, url] of Object.entries(S.icons)) { const img = new Image(); img.src = url; S.iconImg[k] = img; }
  // Sprechblase für Warnungen über Gebäuden
  S.bubble = (() => {
    const p = new Pix(20, 22);
    for (let y = 1; y < 18; y++) for (let x = 1; x < 19; x++) if (!((x < 3 || x > 16) && (y < 3 || y > 15))) p.set(x, y, '#fbf3dc');
    p.rect(8, 18, 4, 1, '#fbf3dc'); p.rect(9, 19, 2, 1, '#fbf3dc');
    p.outline('#2a1a0c');
    return p.canvas();
  })();
  // Ausbaustufen der Lager: Anbau (Stufe 2) und Wachturm (Stufe 3)
  S.annex = (() => {
    const ox = 12, oy = 14, P = iso(ox, oy), p = new Pix(26, 30);
    faceV(p, ox, oy, 0.7, 0, 0.7, 0, 9, (u, h) => (u > 0.25 && u < 0.45 && h < 7 ? '#3a2412' : Math.floor(h) % 3 === 0 ? '#a06c3c' : '#c08850'));
    faceU(p, ox, oy, 0.7, 0, 0.7, 0, 9, (v, h) => (Math.floor(h) % 3 === 0 ? '#6e4726' : '#8e5f34'), v => 9 + v * 6);
    p.poly([P(-0.08, -0.08, 9), P(0.78, -0.08, 9), P(0.78, 0.78, 13.5), P(-0.08, 0.78, 13.5)], (x, y) => (((y - x * 0.5) | 0) % 3 === 0 ? '#5e5a58' : '#7a7470'));
    const [cx, cy] = P(0.85, 0.35, 0); p.rect(cx - 2, cy - 4, 5, 4, '#b07a45'); p.rect(cx - 2, cy - 4, 5, 1, '#c8935a');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: ox, ay: oy };
  })();
  S.tower = (() => {
    const p = new Pix(18, 40);
    for (const x of [4, 12]) { p.line(x, 38, x, 12, '#6e4524'); p.line(x + 1, 38, x + 1, 12, '#4e2f17'); }
    for (let y = 18; y < 38; y += 7) { p.line(4, y, 13, y + 5, '#8e5f34'); p.line(13, y, 4, y + 5, '#8e5f34'); }
    p.rect(2, 10, 14, 3, '#a06c3c'); p.rect(2, 12, 14, 1, '#6e4726');
    p.poly([[1, 10], [9, 1], [17, 10]], (x, y) => (x < 9 ? '#b8432f' : '#8a3022'));
    p.line(9, 1, 9, -4, '#3a2a1a'); p.rect(10, 0, 5, 3, '#2f6fd1'); p.rect(10, 1, 5, 1, '#f1d36a');
    p.outline('#1c120b');
    return { c: p.canvas(), ax: 9, ay: 38 };
  })();
  S.buildingPreview = type => S.buildings[type].c.toDataURL();
})();
