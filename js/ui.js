// Oberfläche: Rohstoffleiste, Aufgaben, Baumenü, Platzierung, Infofenster
(function () {
  const W = G.world, S = G.SPR, st = G.state;
  const $ = id => document.getElementById(id);
  const ui = (G.ui = { placing: null, quest: 0 });

  const icon = (name, cls = 'ico') => `<img class="${cls}" src="${S.icons[name]}" alt="">`;
  const costHtml = cost => Object.entries(cost).map(([k, v]) =>
    `<span class="cost ${G.available(k) >= v ? '' : 'short'}">${icon(k)}${v}</span>`).join('');
  const fmtS = t => `${Math.round(t * 10) / 10} s`.replace('.', ',');
  const SRC = { tree: 'Bäume', rock: 'Stein in Felsen', water: 'Uferfelder', deer: 'Wild', sapling: 'freie Felder zum Pflanzen', field: 'freie Felder für Äcker',
    cow: 'Kühe (kommen mit)', sheep: 'Schafe (kommen mit)', oreVein: 'Erz in Adern', coalVein: 'Kohle in Adern' };
  const resIcon = k => (k === 'food' ? 'food' : k);
  const resName = k => (k === 'food' ? 'Nahrung' : G.RESOURCES[k].name);
  // Rezept-Zeile: was wird woraus gemacht und wie lange dauert es
  function recipeHtml(def) {
    if (!def.job) return '';
    const out = def.produces === 'donkey' ? icon('donkey') : def.produces ? icon(def.produces) : icon('tree');
    let h = '<span class="recipe">';
    const ins = def.inputs ? Object.entries(def.inputs) : null;
    if (ins) h += (ins.length ? ins.map(([k, n]) => `${n}× ${icon(resIcon(k))}`).join(' + ') + (def.vein ? ` + ${icon(def.from[0])}` : '') : def.vein ? icon(def.from[0]) : '–') + ` <i>→</i> ${def.outPer || 1}× ${out}`;
    else h += `${icon(def.from[0])} <i>→</i> 1× ${out}`;
    h += ` <span class="rtime">${icon('clock')}${fmtS(def.workTime)}${ins ? '' : ' + Weg'}</span></span>`;
    return h;
  }
  ui.recipeHtml = recipeHtml;
  const show = (el, on) => {
    el.classList.toggle('hidden', !on);
    document.body.classList.toggle('sheet-open', ['buildMenu', 'info', 'placeBar', 'store', 'gameMenu', 'overview', 'tradeSheet'].some(id => !$(id).classList.contains('hidden')));
  };

  // ---------- Rohstoffleiste ----------
  const resEl = $('res');
  // Baumaterialien einzeln, Nahrung als Summe; Antippen öffnet das Lager
  resEl.innerHTML =
    ['wood', 'stone', 'tools', 'gold'].map(k => `<button class="pill panel" title="${G.RESOURCES[k].name}">${icon(k)}<b id="r-${k}">0</b></button>`).join('') +
    `<button class="pill panel" title="Nahrungsmittel (essbar)">${icon('food')}<b id="r-food">0</b></button>` +
    `<button class="pill panel" title="Freie Bewohner (Träger)">${icon('resident')}<b id="r-res">0</b></button>` +
    `<button class="pill panel" title="Freie Handwerker">${icon('builder')}<b id="r-bld">0</b></button>` +
    `<button class="pill panel" title="Esel">${icon('donkey')}<b id="r-donk">0</b></button>`;
  for (const el of resEl.querySelectorAll('.pill')) el.onclick = () => { G.unlockAudio(); G.sfx('click'); closeInfo(); show(menu, false); fillStore(); show(store, true); };
  const setText = (id, t) => { const el = $(id); if (el.textContent !== String(t)) el.textContent = t; };

  // ---------- Lager-Übersicht ----------
  const store = $('store');
  $('storeClose').onclick = () => show(store, false);
  function fillStore() {
    const row = k => {
      const r = G.RESOURCES[k], w = G.waiting(k);
      const pr = G.flowRate(k, 'p'), cr = G.flowRate(k, 'c'), f1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
      const dm = G.demand(k), fl = (pr || cr ? `<small class="flow"><span class="okn">+${f1(pr)}</span> / <span class="${cr > pr ? 'bad' : ''}">−${f1(cr)}</span> pro Min.</small>` : '') + (dm ? `<small class="flow">Bedarf der Häuser: ${f1(dm)} pro Min.</small>` : '');
      return `<div class="srow">${icon(k)}<span class="sname">${r.name}${r.food ? ` <small>sättigt ${Math.round(r.food / 60 * 10) / 10} min</small>` : ''}${fl}</span>`
        + `<b>${st.res[k]}<small> / ${G.capacity()}</small></b>${w ? `<small class="wait">+${w} an Betrieben</small>` : '<small class="wait"></small>'}</div>`;
    };
    let h = '';
    for (const [c, name] of Object.entries(G.RES_CATS)) {
      h += `<h3>${name}</h3>`;
      for (const [sub, sname] of Object.entries(G.RES_SUBS)) {
        const ks = Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].cat === c && G.RESOURCES[k].sub === sub);
        if (ks.length) h += `<div class="ssub">${sname}</div>` + ks.map(row).join('');
      }
    }
    // Versorgungsbilanz der Wohnhäuser (Anno-Stil)
    const sumP = ks => ks.reduce((a, k) => a + G.flowRate(k, 'p'), 0), FOODK = Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].food);
    const lines = [['food', 'Nahrung (beliebig)', FOODK], ['bread', 'Brot', ['bread']], ['cheese|meat', 'Käse oder Fleisch', ['cheese', 'meat']], ['beer', 'Bier', ['beer']], ['cloth', 'Stoff', ['cloth']], ['spice', 'Gewürze', ['spice']]]
      .map(([k, n, ks]) => [n, G.demand(k), sumP(ks), k]).filter(l => l[1] > 0);
    if (lines.length) {
      const f1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
      h = `<h3>Versorgung der Wohnhäuser</h3>` + lines.map(([n, d, p2, k]) => `<div class="srow vrow">${icon(k === 'food' ? 'food' : k === 'cheese|meat' ? 'cheese' : k)}<span class="sname">${n}<small class="flow">Herstellung ${f1(p2)} · Bedarf ${f1(d)} pro Min.</small></span><b class="${p2 >= d ? 'okn' : 'bad'}">${p2 >= d ? '✓' : '✗'}</b><small class="wait"></small></div>`).join('') + h;
    }
    h = `<p class="snote" style="margin:0 0 6px">Platz pro Rohstoff: <b>${G.capacity()}</b> – mehr durch Ausbau im Hauptquartier oder durch Lagerhäuser.</p>` + h;
    h += `<p class="snote">„An Betrieben“ = fertige Waren, die noch auf einen Träger warten. Erst im Lager sind sie nutzbar.</p>`;
    if (store._h !== h) { $('storeBody').innerHTML = h; store._h = h; }
  }

  // ---------- Geschwindigkeit & Spielmenü ----------
  const spdBtn = $('speedBtn');
  const drawSpd = () => { spdBtn.textContent = `${G.speed}×`; };
  spdBtn.onclick = () => {
    G.unlockAudio(); G.sfx('click');
    const L = G.CFG.SPEEDS, i = L.indexOf(G.speed);
    G.speed = L[(i + 1) % L.length]; drawSpd();
  };
  const gm = $('gameMenu');
  $('menuBtn').innerHTML = '☰';
  $('menuBtn').onclick = () => { G.unlockAudio(); G.sfx('click'); closeInfo(); show(menu, false); gm._h = null; fillGameMenu(); show(gm, true); };
  $('gameMenuClose').onclick = () => show(gm, false);
  function fillGameMenu() {
    const t = G.lastSave ? G.lastSave.toLocaleTimeString('de-DE') : '–';
    const h = `<div class="mrow"><span>Spielgeschwindigkeit</span><div class="seg">${G.CFG.SPEEDS.map(v => `<button class="segb ${G.speed === v ? 'on' : ''}" data-v="${v}">${v}×</button>`).join('')}</div></div>
      <div class="mrow"><span>Ton</span><button class="btn small" id="mSound">${icon(G.muted ? 'mute' : 'sound')} ${G.muted ? 'Aus' : 'An'}</button></div>
      <div class="mrow"><span>Musik<br><small>leise Hintergrundmusik</small></span><button class="btn small" id="mMusic">${G.music && G.music.on ? '♪ An' : '♪ Aus'}</button></div>
      <div class="mrow"><span>Spielstand<br><small>Automatisch gespeichert: ${t}</small></span><button class="btn small ok" id="mSave">Jetzt speichern</button></div>
      <div class="mrow"><span>Neues Spiel<br><small>Der aktuelle Spielstand wird gelöscht.</small></span><button class="btn small danger" id="mNew">${gm._confirm ? 'Sicher? Nochmal tippen' : 'Neu starten'}</button></div>`;
    if (gm._h === h) return;
    $('gameMenuBody').innerHTML = h; gm._h = h;
    for (const b of gm.querySelectorAll('.segb')) b.onclick = () => { G.speed = Number(b.dataset.v); drawSpd(); G.sfx('click'); fillGameMenu(); };
    $('mSound').onclick = () => { G.muted = !G.muted; G.sfx('click'); fillGameMenu(); };
    $('mMusic').onclick = () => { G.unlockAudio(); G.music.toggle(); fillGameMenu(); };
    $('mSave').onclick = () => { G.saveGame(); G.sfx('coin'); fillGameMenu(); };
    $('mNew').onclick = () => {
      if (!gm._confirm) { gm._confirm = true; G.sfx('click'); fillGameMenu(); setTimeout(() => { gm._confirm = false; fillGameMenu(); }, 3000); return; }
      G.noSave = true; G.clearSave(); location.reload();
    };
  }

  // ---------- Zoom-Knöpfe ----------
  $('zoomIn').onclick = () => G.zoomBy(1.25);
  $('zoomOut').onclick = () => G.zoomBy(1 / 1.25);

  // ---------- Baumenü ----------
  const menu = $('buildMenu'), cards = $('cards');
  $('buildBtn').innerHTML = `${icon('builder', 'ico big')}<span>Bauen</span>`;
  $('buildBtn').onclick = () => { G.unlockAudio(); G.sfx('click'); closeInfo(); fillMenu(); show(menu, true); };
  $('menuClose').onclick = () => show(menu, false);
  ui.tab = 'material';
  function fillMenu() {
    cards.innerHTML = '';
    const tabs = document.createElement('div'); tabs.className = 'tabs';
    for (const [c, name] of Object.entries(G.BUILD_CATS)) {
      const t = document.createElement('button');
      t.className = 'tab' + (ui.tab === c ? ' on' : ''); t.textContent = name;
      t.onclick = () => { ui.tab = c; G.sfx('click'); fillMenu(); };
      tabs.appendChild(t);
    }
    cards.appendChild(tabs);
    for (const [type, def] of Object.entries(G.BUILDINGS)) {
      if (!def.buildable || def.cat !== ui.tab) continue;
      const unl = G.isUnlocked(type), ok = unl && G.canAfford(type), c = document.createElement('button');
      c.className = 'card' + (ok ? '' : ' disabled');
      c.innerHTML = `<img class="prev" src="${S.buildingPreview(type)}" alt=""><div class="ctext"><b>${def.name}${unl ? '' : ' 🔒'}</b><small>${def.desc}</small>${def.island === 2 && !G.kontorOf(2) ? '<small class="bad">Erst nach der Expedition zur fernen Insel.</small>' : ''}${recipeHtml(def)}` +
        (unl ? `<div class="costrow"><small>Kosten:</small>${costHtml(def.cost)}</div>` : `<small class="bad">Freigeschaltet ab: ${G.UNLOCKS[def.unlock]}</small>`) + `</div>`;
      c.onclick = () => { if (!ok) { G.sfx('error'); return; } G.sfx('click'); show(menu, false); startPlacing(type); };
      cards.appendChild(c);
    }
    if (ui.tab !== 'logistics') return;
    const r = document.createElement('button'); // Straße
    r.className = 'card';
    r.innerHTML = `<img class="prev" src="${S.road[5].toDataURL()}" alt=""><div class="ctext"><b>Straße</b><small>Auf Straßen laufen alle Figuren schneller. Kostenlos.</small></div>`;
    r.onclick = () => { G.sfx('click'); show(menu, false); startRoad(); };
    cards.appendChild(r);
  }

  // ---------- Abreißen ----------
  $('demolishBtn').innerHTML = icon('demolish', 'ico big');
  $('demolishBtn').onclick = () => { G.unlockAudio(); G.sfx('click'); closeInfo(); show(menu, false); startDemolish(); };
  function startDemolish() {
    ui.demolish = { target: null }; st.selected = null;
    show($('mainBtns'), false); show(placeBar, true);
    $('placeOk').textContent = '✓ Abreißen'; $('placeOk').disabled = true;
    hint.textContent = 'Tippe auf ein Gebäude oder ein Straßenstück. Fertige Gebäude geben die Hälfte der Baukosten zurück.';
  }
  function demolishTap(x, y) {
    const d = ui.demolish, id = W.inside(x, y) ? W.buildingAt[W.idx(x, y)] : -1, b = st.buildings.find(o => o.id === id);
    if (b && b.type !== 'hq') {
      d.target = { b, x: b.x, y: b.y, size: b.size };
      const def = G.BUILDINGS[b.type], k = b.state === 'site' ? 1 : G.CFG.REFUND;
      const back = Object.entries(def.cost).map(([r, v]) => Math.floor(v * k) ? `${Math.floor(v * k)} ${G.RESOURCES[r].name}` : '').filter(Boolean).join(', ');
      hint.textContent = `${def.name} abreißen?${back ? ' Du bekommst ' + back + ' zurück.' : ''}`;
      G.sfx('click');
    } else if (W.isRoad(x, y)) {
      d.target = { road: true, x, y, size: 1 }; hint.textContent = 'Dieses Straßenstück abreißen?'; G.sfx('click');
    } else {
      d.target = null; G.sfx('error');
      hint.textContent = b ? 'Das Hauptquartier kann nicht abgerissen werden.' : 'Hier ist nichts zum Abreißen. Tippe auf ein Gebäude oder eine Straße.';
    }
    $('placeOk').disabled = !d.target;
  }
  function confirmDemolish() {
    const t = ui.demolish && ui.demolish.target; if (!t) return;
    if (t.road) G.demolishRoad(t.x, t.y); else G.demolishBuilding(t.b);
    ui.demolish.target = null; $('placeOk').disabled = true;
    hint.textContent = 'Abgerissen. Tippe auf das Nächste oder ✕ zum Beenden.';
  }

  // ---------- Platzieren ----------
  const placeBar = $('placeBar'), hint = $('placeHint');
  function startPlacing(type) {
    ui.placing = { type, x: null, y: null, valid: false };
    const [vw, vh] = G.viewSize(), [wx, wy] = G.screenToWorld(vw / 2, vh / 2);
    setPlace(...W.toTile(wx, wy));
    st.selected = null;
    show($('mainBtns'), false); show(placeBar, true); $('placeOk').textContent = '✓ Bauen';
    const d = G.BUILDINGS[type];
    hint.textContent = d.terrain === 'coast' ? 'Häfen nur direkt an der Küste (Feld neben Wasser).'
      : d.terrain === 'mountain' ? (d.island === 2 ? 'Goldminen nur im Gebirge der fernen Insel.' : 'Minen gehen nur im Gebirge (graue Felsfelder im Norden).')
      : d.island === 2 ? 'Nur auf der fernen Insel (nach der Expedition).' : 'Tippe auf ein freies Grasfeld. Die gestrichelte Fläche zeigt die Reichweite.';
  }
  function setPlace(x, y) {
    const p = ui.placing; p.x = x; p.y = y; p.valid = G.canPlace(p.type, x, y);
    $('placeOk').disabled = !p.valid;
    const def = G.BUILDINGS[p.type], n = G.countSources(p.type, x, y);
    if (n == null) return;
    hint.innerHTML = (p.valid ? '' : def.island === 2 ? 'Nur auf der fernen Insel! ' : def.terrain === 'mountain' ? 'Nur im Gebirge! ' : 'Hier kann nicht gebaut werden. ') +
      `Im Bereich: <b class="${n ? 'okn' : 'bad'}">${n} ${SRC[def.from[0]]}</b>${n ? '' : ' – hier hätte die Hütte nichts zu tun!'}`;
  }
  function confirmPlace() {
    const p = ui.placing; if (!p) return;
    const b = G.placeBuilding(p.type, p.x, p.y);
    if (!b) { G.sfx('error'); hint.textContent = 'Hier kann nicht gebaut werden.'; return; }
    ui.cancelPlacing(); st.selected = b; openInfo(b);
  }
  ui.cancelPlacing = () => { ui.placing = null; ui.road = null; ui.demolish = null; show(placeBar, false); show($('mainBtns'), true); };
  $('placeOk').onclick = () => (ui.demolish ? confirmDemolish() : ui.road ? confirmRoad() : confirmPlace());

  // ---------- Straßen bauen ----------
  function startRoad() {
    ui.road = { start: null, path: null, bad: null }; st.selected = null;
    show($('mainBtns'), false); show(placeBar, true); $('placeOk').disabled = true; $('placeOk').textContent = '✓ Bauen';
    hint.textContent = 'Tippe auf den Startpunkt der Straße.';
  }
  function roadTap(x, y) {
    const r = ui.road; r.bad = null;
    if (!r.start) {
      if (!W.canRoad(x, y)) { r.bad = [x, y]; G.sfx('error'); hint.textContent = 'Hier geht keine Straße. Wähle ein freies Feld ohne Baum oder Fels.'; return; }
      r.start = [x, y]; r.path = [[x, y]]; G.sfx('click');
      hint.textContent = 'Tippe jetzt auf den Endpunkt. Mit ✓ wird die Straße gebaut.';
    } else roadEnd(x, y, true);
    $('placeOk').disabled = !r.path;
  }
  function roadEnd(x, y, sound) {
    const r = ui.road, p = W.findRoadPath(r.start[0], r.start[1], x, y);
    if (p && p.length <= 40) { r.path = p; r.bad = null; if (sound) G.sfx('click'); hint.textContent = `Straße mit ${p.length} Feldern. Mit ✓ bauen.`; }
    else { r.bad = [x, y]; if (sound) { G.sfx('error'); hint.textContent = 'Bis dorthin kann keine Straße gebaut werden.'; } }
  }
  function confirmRoad() {
    const r = ui.road; if (!r || !r.path) return;
    G.buildRoad(r.path);
    const last = r.path[r.path.length - 1];
    r.start = last; r.path = [last];
    hint.textContent = 'Straße gebaut! Tippe auf ein weiteres Ziel, um sie zu verlängern, oder ✕ zum Beenden.';
  }
  $('placeCancel').onclick = () => { G.sfx('click'); ui.cancelPlacing(); };

  ui.hover = (sx, sy) => {
    const t = W.toTile(...G.screenToWorld(sx, sy));
    if (ui.placing) setPlace(...t);
    else if (ui.road && ui.road.start) { roadEnd(...t, false); $('placeOk').disabled = !ui.road.path; }
  };
  ui.tap = (sx, sy, type) => {
    const [tx, ty] = W.toTile(...G.screenToWorld(sx, sy));
    if (ui.road) { roadTap(tx, ty); return; }
    if (ui.demolish) { demolishTap(tx, ty); return; }
    if (ui.placing) {
      setPlace(tx, ty);
      if (type === 'mouse' && ui.placing.valid) confirmPlace();
      else G.sfx(ui.placing.valid ? 'click' : 'error');
      return;
    }
    const id = W.inside(tx, ty) ? W.buildingAt[W.idx(tx, ty)] : -1;
    const b = st.buildings.find(o => o.id === id);
    if (b) { G.sfx('click'); st.selected = b; openInfo(b); } else { st.selected = null; closeInfo(); }
  };

  // ---------- Infofenster ----------
  const info = $('info');
  function openInfo(b) { show(menu, false); show(info, true); info.dataset.id = b.id; updateInfo(); }
  function closeInfo() { show(info, false); st.selected = null; show(store, false); show(gm, false); show($('overview'), false); show($('tradeSheet'), false); }
  $('infoClose').onclick = closeInfo;
  function updateInfo() {
    const b = st.selected; if (!b || info.classList.contains('hidden')) return;
    const def = G.BUILDINGS[b.type];
    let h = `<div class="ihead"><img class="prev" src="${S.buildingPreview(b.type)}" alt=""><div><b>${def.name}</b>`;
    if (def.harbor && b.state === 'done') {
      const sh = st.ship, k2 = G.kontorOf(2);
      h += `<small>${b.type === 'kontor' ? 'Hafen und Lager auf der fernen Insel.' : 'Heimathafen des Schiffs.'}</small></div></div>`;
      if (b.type === 'kontor') {
        h += `<div class="row">${icon('resident')} Freie Bewohner hier: <b>${b.idle}</b> &nbsp; ${icon('builder')} Handwerker: <b>${b.bld}</b></div>
          <div class="row"><small>Fehlen hier Handwerker oder Arbeiter, bringt das Schiff automatisch welche von der Hauptinsel.</small></div>`;
      } else {
        const stTxt = !sh ? 'kein Schiff' : sh.state === 'idle' ? 'liegt im Hafen' : sh.state === 'out' ? `fährt zur fernen Insel (${sh.people + sh.builders} an Bord)` : 'kehrt zurück';
        h += `<div class="row">${icon('ship')} Schiff: <b>${stTxt}</b></div>`;
        const btn = (id, label, kind) => { const err = G.shipCheck(kind); return `<button class="btn small shipbtn" id="${id}" ${err ? 'disabled' : ''}>${label}</button>${err ? `<div class="row"><small>${err}</small></div>` : ''}`; };
        if (!k2) {
          const E = G.CFG.EXPEDITION;
          h += `<div class="row">Eine <b>Expedition</b> gründet ein Kontor auf der fernen Insel im Südosten. Mit an Bord: ${E.residents} Bewohner und ${E.builders} Handwerker. Kosten: ${costHtml(E.cost)}</div>` + btn('shipExp', icon('ship') + ' Expedition starten', 'expedition');
        } else {
          h += `<div class="row">Ferne Insel: ${icon('resident')} ${G.freeOn(k2.isl)} frei, ${icon('builder')} ${k2.bld} Handwerker</div>`
            + btn('shipSet', icon('ship') + ' 4 Bewohner übersetzen', 'settlers') + btn('shipBld', icon('ship') + ' 1 Handwerker übersetzen', 'builder');
        }
      }
    } else if (def.market && b.state === 'done') {
      h += `<small>Handel mit Gold</small></div></div>
        <div class="row">${icon('gold')} Gold: <b>${st.res.gold}</b></div>
        <button class="btn small ok shipbtn" id="openTrade">${icon('market')} Handeln</button>`;
    } else if (def.storage && b.state === 'site') {
      h += `<small>${b.status}</small></div></div><div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
    } else if (def.storage) {
      const L = G.storageLevel(b), N = def.levels[b.level];
      h += `<small>${b.type === 'hq' ? 'Herz deiner Siedlung und Hauptlager.' : 'Zusätzliches Lager.'} Stufe ${b.level} von ${def.levels.length}</small></div></div>
        <div class="row">${icon('storage')} Platz: <b>${L.cap}</b> pro Rohstoff &nbsp; ${icon('resident')} Wohnplätze: <b>${L.house}</b></div>
        <div class="row">${icon('resident')} Freie Träger hier: <b>${b.idle}</b> &nbsp; ${icon('donkey')} Esel: <b>${b.donk}</b></div>`;
      if (b.type === 'hq') h += `<div class="row">${icon('builder')} Freie Handwerker: <b>${st.builders}</b></div>
        <div class="row">${icon('resident')} Bevölkerung: <b>${G.population()} / ${G.popCap()}</b></div>
        <div class="row"><small>Neue Bewohner ziehen alle ${G.CFG.BIRTH_INTERVAL} s in ein gut versorgtes Wohnhaus, solange Wohnplätze frei sind. Versorgte Häuser gerade: <b>${G.growHouses().length}</b></small></div>`;
      if (b.upgrading) h += `<div class="bar"><i style="width:${Math.round(b.upProgress * 100)}%"></i></div><div class="row">${b.builder ? 'Wird ausgebaut' : 'Wartet auf einen Handwerker'}: <b>${Math.round(b.upProgress * 100)}%</b></div>`;
      else if (N) {
        const ok = Object.entries(N.cost).every(([k, v]) => G.available(k) >= v);
        h += `<button class="btn ok up" id="infoUpgrade" ${ok ? '' : 'disabled'}>Ausbauen auf Stufe ${b.level + 1}: ${costHtml(N.cost)}</button>
          <div class="row"><small>Danach: ${N.cap} Platz pro Rohstoff, ${N.house} Wohnplätze</small></div>`;
      } else h += `<div class="row"><small>Höchste Stufe erreicht.</small></div>`;
    } else if (def.house && b.state === 'done') {
      const T = G.tierDef(b), N = def.tiers[b.tier], ok = v => (v ? '<b class="okn">✓</b>' : '<b class="bad">✗</b>');
      const hp = Math.round((b.happy ?? 0.5) * 100), needIcon = k => (k === 'cheese|meat' ? `${icon('cheese')}/${icon('meat')}` : icon(resIcon(k)));
      const needName = k => (k === 'food' ? 'Nahrung (beliebig)' : k === 'cheese|meat' ? 'Käse oder Fleisch' : G.RESOURCES[k].name);
      const rate = r => `${(Math.round(r * 100) / 100).toString().replace('.', ',')}/min`;
      h += `<small>${T.name} – ${G.houseSlots(b)} Wohnplätze</small></div></div>
        <div class="row">Zufriedenheit der ${T.who}: <b class="${hp >= 50 ? 'okn' : 'bad'}">${hp}%</b></div>
        <div class="bar happy"><i style="width:${hp}%"></i></div>
        <div class="row"><b>Bedürfnisse</b> <small>(werden laufend aus dem Lager verbraucht)</small></div>`;
      for (const n of T.needs) {
        const st2 = b.ok && b.ok[n.k] != null ? b.ok[n.k] : G.needAvail(n.k);
        h += `<div class="row">${n.bonus ? (st2 ? '<b class="okn">✓</b>' : '<b>–</b>') : ok(st2)} ${needIcon(n.k)} ${needName(n.k)} <small>${rate(n.rate)}${n.bonus ? ` · Bonus: +${n.bonus} Plätze` : ''}</small></div>`;
      }
      if (T.tax) h += `<div class="row">${icon('gold')} Zahlt bis zu <b>${T.tax} Gold</b> Steuern pro Minute (je nach Zufriedenheit).</div>`;
      h += `<div class="row"><small>${b.ok && b.ok.food === false ? '<b class="bad">Keine Nahrung!</b> Bewohner ziehen nach und nach weg.' : hp >= 50 ? 'Gut versorgt: hierher ziehen neue Bewohner, solange Wohnplätze frei sind.' : 'Schlecht versorgt: kein Zuzug.'}${b.tier > 1 ? ` Bei 0 % steigt das Haus ab.` : ''}</small></div>`;
      if (N) {
        const req = N.needs.filter(n => !n.bonus);
        h += `<div class="row">Zum <b>${N.name}</b> (${N.slots} Plätze${N.tax ? ', zahlt Steuern' : ''}): 100 % Zufriedenheit und im Lager ${req.map(n => `${ok(G.needAvail(n.k))} ${needIcon(n.k)}`).join(' ')}</div>
          <div class="row"><small>Ausbau kostet: ${costHtml(N.upCost)}</small></div>`;
      }
      h += `<div class="row">${icon('resident')} Bewohner dieses Hauses: <b>${b.pop || 0}</b> &nbsp; davon gerade frei hier: <b>${b.idle}</b></div>`;
    } else {
      h += `<small>${b.status || ''}</small></div></div>`;
      if (b.state === 'site') h += `<div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
      else {
        h += `<div class="row">${icon('resident')} Arbeiter: <b>${b.workerHome ? def.jobName : b.worker ? 'zieht ein…' : 'keiner'}</b></div>`;
        if (def.produces === 'donkey') h += `<div class="row">${icon('donkey')} Gezüchtete Esel: <b>${b.produced}</b> &nbsp; (alle: ${G.totalDonkeys()} / ${G.CFG.MAX_DONKEYS})</div>`;
        else h += def.produces ? `<div class="row">${icon(def.produces)} Hergestellt: <b>${b.produced} ${G.RESOURCES[def.produces].name}</b></div>`
          : `<div class="row">${icon('forester')} Gepflanzte Bäume: <b>${b.produced}</b></div>`;
        h += `<div class="row">${recipeHtml(def)}</div>`;
        if (def.from) { const n = G.countSources(b.type, b.x, b.y); h += `<div class="row">${icon(def.from[0])} Im Bereich: <b class="${n ? '' : 'bad'}">${n} ${SRC[def.from[0]]}</b></div>`; }
        for (const k of Object.keys(def.inputs || {})) h += `<div class="row">${icon(resIcon(k))} Vorrat: <b>${b.inn[k] || 0} ${resName(k)}</b>${b.innInc[k] ? ` (+${b.innInc[k]} unterwegs)` : ''}</div>`;
        if (def.produces && def.produces !== 'donkey') h += `<div class="row">${icon(def.produces)} Wartet auf Träger: <b>${b.out}</b> / ${G.CFG.OUT_MAX}</div>`;
        if (b.type === 'farm') h += `<div class="row">${icon('wheat')} Felder: <b>${[...W.nature.values()].filter(n => n.kind === 'field' && n.owner === b.id).length} / ${def.maxFields}</b></div>`;
      }
    }
    if (b.storeFull && b.out > 0) h += `<div class="row"><b class="bad">Lager voll!</b>&nbsp;Baue das Lager aus oder ein neues Lagerhaus.</div>`;
    if (def.job && b.state === 'done') h += `<div class="ibtns"><button class="btn small prio ${b.prio ? 'on' : ''}" id="infoPrio">${b.prio ? '★ Vorrang an' : '☆ Vorrang'}</button>
      <button class="btn small" id="infoPause">${b.paused ? '▶ Fortsetzen' : '⏸ Pausieren'}</button></div>
      <div class="row"><small>${b.prio ? 'Wird zuerst beliefert und zuerst mit Arbeitern besetzt.' : b.paused ? 'Pausiert: Arbeiter und Werkzeug sind wieder frei.' : 'Vorrang: zuerst beliefern und besetzen. Pause: Arbeiter und Werkzeug werden frei.'}</small></div>`;
    if (b.type !== 'hq') h += `<button class="btn danger" id="infoDemolish">${info._confirm === b.id ? 'Sicher? Nochmal tippen' : 'Abreißen'}</button>`;
    if (info._h !== h) {
      $('infoBody').innerHTML = h; info._h = h;
      const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
      on('shipExp', () => { G.shipOrder('expedition') ? G.sfx('done') : G.sfx('error'); updateInfo(); });
      on('shipSet', () => { G.shipOrder('settlers', 4) ? G.sfx('click') : G.sfx('error'); updateInfo(); });
      on('shipBld', () => { G.shipOrder('builder', 1) ? G.sfx('click') : G.sfx('error'); updateInfo(); });
      on('openTrade', () => { G.sfx('click'); show(info, false); trade._h = null; fillTrade(); show(trade, true); });
      const pb = $('infoPause');
      if (pb) pb.onclick = () => { G.setPaused(b, !b.paused); G.sfx('click'); updateInfo(); };
      const prb = $('infoPrio');
      if (prb) prb.onclick = () => { b.prio = !b.prio; G.sfx('click'); updateInfo(); };
      const upb = $('infoUpgrade');
      if (upb) upb.onclick = () => { if (G.upgradeStorage(b)) updateInfo(); else G.sfx('error'); };
      const btn = $('infoDemolish');
      if (btn) btn.onclick = () => {
        if (info._confirm === b.id) { info._confirm = null; G.demolishBuilding(b); closeInfo(); return; }
        info._confirm = b.id; G.sfx('click'); updateInfo();
        setTimeout(() => { if (info._confirm === b.id) { info._confirm = null; updateInfo(); } }, 3000);
      };
    }
  }

  // ---------- Aufgaben ----------
  const qEl = $('quest');
  $('questHead').onclick = () => qEl.classList.toggle('collapsed');
  function updateQuest() {
    while (ui.quest < G.QUESTS.length && G.QUESTS[ui.quest].done(st)) {
      ui.quest++; G.sfx('done');
      qEl.classList.remove('pop'); void qEl.offsetWidth; qEl.classList.add('pop');
      if (ui.quest === G.QUESTS.length) setTimeout(() => show($('banner'), true), 900);
    }
    const q = G.QUESTS[ui.quest];
    let h = `<div class="qstep">Aufgabe ${Math.min(ui.quest + 1, G.QUESTS.length)} / ${G.QUESTS.length}</div>`;
    if (q) {
      h += `<div>${q.text}</div>`;
      if (q.goal) { const v = Math.min(q.goal, q.progress(st)); h += `<div class="bar"><i style="width:${v / q.goal * 100}%"></i></div><small>${v} / ${q.goal}</small>`; }
    } else h += `<div>Alle Aufgaben erledigt!</div>`;
    if (qEl._h !== h) { $('questBody').innerHTML = h; qEl._h = h; }
  }
  $('bannerClose').onclick = () => show($('banner'), false);

  // ---------- Zu einem Gebäude springen ----------
  function focus(b) {
    const [wx, wy] = W.toWorld(b.x + b.size / 2, b.y + b.size / 2);
    G.cam.x = wx; G.cam.y = wy + 40 / G.cam.z; G.clampCam();
    for (const id of ['overview', 'store', 'gameMenu', 'buildMenu', 'tradeSheet']) show($(id), false);
    st.selected = b; openInfo(b);
  }
  ui.focus = focus;
  const ALERT_TEXT = { tool: 'Kein Werkzeug', worker: 'Keine freien Bewohner', full: 'Betrieb voll', storefull: 'Lager voll', input: 'Zutaten fehlen', none: 'Nichts in Reichweite', paused: 'Pausiert' };
  const alertKind = b => (b.storeFull && b.out > 0 ? 'storefull' : b.alert);
  const alertIcon = (b, k) => { const d = G.BUILDINGS[b.type]; return k === 'tool' ? 'tools' : k === 'worker' ? 'resident' : k === 'storefull' ? 'storage' : k === 'input' ? (b.missing === 'food' ? 'food' : b.missing || 'warn') : k === 'paused' ? 'pause' : k === 'none' ? (d.from ? d.from[0] : 'warn') : (d.produces && G.RESOURCES[d.produces] ? d.produces : 'warn'); };

  // ---------- Engpass-Hinweis oben ----------
  const chip = $('alertChip');
  let alerts = [], alertIdx = 0;
  function computeAlerts() {
    const list = [], push = (prio, text, b, ic) => list.push({ prio, text, b, ic });
    const by = k => st.buildings.filter(b => b.state === 'done' && alertKind(b) === k);
    const tool = by('tool'); if (tool.length) push(10, `Kein Werkzeug (${tool.length})`, tool[0], 'tools');
    const sf = by('storefull'); if (sf.length) push(9, 'Lager voll', sf[0], 'storage');
    const unfed = st.buildings.filter(b => b.type === 'house' && b.state === 'done' && b.ok && b.ok.food === false); if (unfed.length) push(8, `Häuser ohne Nahrung (${unfed.length})`, unfed[0], 'food');
    const unhappy = st.buildings.filter(b => b.type === 'house' && b.state === 'done' && b.tier > 1 && (b.happy ?? 1) < 0.3); if (unhappy.length) push(7.5, `Bedürfnisse fehlen (${unhappy.length})`, unhappy[0], 'house');
    const waiting = st.buildings.filter(b => b.out >= 3);
    if (waiting.length && G.freeResidents() === 0) push(7, 'Träger knapp', waiting.sort((a, c) => c.out - a.out)[0], 'resident');
    const wk = by('worker'); if (wk.length) push(6, `Keine Bewohner (${wk.length})`, wk[0], 'resident');
    const inp = by('input'); if (inp.length) push(5, `Zutaten fehlen (${inp.length})`, inp[0], alertIcon(inp[0], 'input'));
    const none = by('none'); if (none.length) push(4, `Nichts in Reichweite (${none.length})`, none[0], alertIcon(none[0], 'none'));
    return list.sort((a, b) => b.prio - a.prio);
  }
  chip.onclick = () => { if (!alerts.length) return; G.sfx('click'); const a = alerts[alertIdx % alerts.length]; alertIdx++; focus(a.b); };
  function updateChip() {
    alerts = computeAlerts();
    document.body.classList.toggle('has-alert', alerts.length > 0);
    if (!alerts.length) { chip.classList.add('hidden'); return; }
    const a = alerts[0];
    const h = `${icon('warn')}<span>${a.text}</span>${alerts.length > 1 ? `<small>+${alerts.length - 1}</small>` : ''}`;
    if (chip._h !== h) { chip.innerHTML = h; chip._h = h; }
    chip.classList.remove('hidden');
  }

  // ---------- Betriebsübersicht ----------
  const ov = $('overview');
  $('listBtn').innerHTML = icon('list', 'ico big');
  $('listBtn').onclick = () => { G.unlockAudio(); G.sfx('click'); closeInfo(); show(menu, false); ov._h = null; fillOverview(); show(ov, true); };
  $('overviewClose').onclick = () => show(ov, false);
  function fillOverview() {
    const groups = [['Lager & Häfen', b => G.BUILDINGS[b.type].storage], ['Wohnen', b => G.BUILDINGS[b.type].house]]
      .concat(Object.entries(G.BUILD_CATS).map(([c, n]) => [n, b => G.BUILDINGS[b.type].cat === c && !G.BUILDINGS[b.type].house && !G.BUILDINGS[b.type].storage]));
    let h = '';
    for (const [name, test] of groups) {
      const bs = st.buildings.filter(test); if (!bs.length) continue;
      h += `<h3>${name} <small>(${bs.length})</small></h3>`;
      for (const b of bs) {
        const d = G.BUILDINGS[b.type], k = alertKind(b), isle = b.isl !== st.hq.isl ? ' · ferne Insel' : '';
        const txt = b.state === 'site' ? `Baustelle ${Math.round(b.progress * 100)}%` : d.house ? `${d.tiers[b.tier - 1].name} · ${G.houseSlots(b)} Plätze` : (b.status || (d.storage ? 'bereit' : ''));
        h += `<button class="orow" data-id="${b.id}"><img src="${S.buildingPreview(b.type === 'house' && b.tier > 1 ? 'house' + b.tier : b.type)}" alt=""><span><b>${d.name}</b>${b.prio ? ' ★' : ''}<small>${txt}${isle}</small></span>${k ? `<span class="oal">${icon(alertIcon(b, k))}<small>${ALERT_TEXT[k] || ''}</small></span>` : '<span class="oal ok">✓</span>'}</button>`;
      }
    }
    if (!h) h = '<p class="snote">Noch keine Gebäude.</p>';
    if (ov._h === h) return;
    $('overviewBody').innerHTML = h; ov._h = h;
    for (const el of ov.querySelectorAll('.orow')) el.onclick = () => { const b = st.buildings.find(o => o.id === +el.dataset.id); if (b) { G.sfx('click'); focus(b); } };
  }

  // ---------- Markt ----------
  const trade = $('tradeSheet');
  $('tradeClose').onclick = () => show(trade, false);
  function fillTrade() {
    let h = `<p class="snote" style="margin:0 0 8px">${icon('gold')} Gold: <b>${st.res.gold}</b> · Verkaufen bringt den Preis, Kaufen kostet das Doppelte. Automatik: über der Grenze wird verkauft, darunter gekauft (alle ${G.CFG.TRADE_INTERVAL} s).</p>`;
    for (const k of Object.keys(G.PRICES)) {
      const t = st.trade[k] || {}, p = G.price(k);
      h += `<div class="trow">${icon(k)}<span class="tname"><b>${G.RESOURCES[k].name}</b><small>${st.res[k]} im Lager<br>${p}/${p * 2} ${icon('gold')}</small></span>
        <button class="btn small tb" data-k="${k}" data-d="sell" ${st.res[k] > 0 ? '' : 'disabled'}>−5</button>
        <button class="btn small tb ok" data-k="${k}" data-d="buy" ${st.res.gold >= p * 2 ? '' : 'disabled'}>+5</button>
        <label class="tauto">ab<input type="number" inputmode="numeric" min="0" data-k="${k}" data-d="sell" value="${t.sell ?? ''}" placeholder="–" aria-label="Automatisch verkaufen über"></label>
        <label class="tauto">bis<input type="number" inputmode="numeric" min="0" data-k="${k}" data-d="buy" value="${t.buy ?? ''}" placeholder="–" aria-label="Automatisch kaufen unter"></label></div>`;
    }
    h = h.replace('<div class="trow">', '<div class="thead"><span></span><span></span><span>Verk.</span><span>Kauf</span><span>Auto-Verk.</span><span>Auto-Kauf</span></div><div class="trow">');
    if (trade._h === h) return;
    const focused = document.activeElement && trade.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    if (focused) return; // nicht neu zeichnen, während getippt wird
    $('tradeBody').innerHTML = h; trade._h = h;
    for (const el of trade.querySelectorAll('.tb')) el.onclick = () => { const n = G.trade(el.dataset.k, el.dataset.d, 5); G.sfx(n ? 'coin' : 'error'); trade._h = null; fillTrade(); };
    for (const el of trade.querySelectorAll('input')) el.onchange = () => {
      const k = el.dataset.k, v = el.value === '' ? null : Math.max(0, Math.floor(+el.value));
      st.trade[k] = st.trade[k] || {}; st.trade[k][el.dataset.d] = v; trade._h = null;
    };
  }

  // ---------- Minikarte ----------
  const mm = $('minimap'), mg = mm.getContext('2d'), N = W.N;
  mm.width = N * 2 + 4; mm.height = N + 4;
  let mmT = 0;
  const TCOL = ['#2a5a9a', '#e2c47e', '#5d9e3c', '#857c72'];
  function drawMinimap() {
    const img = mg.createImageData(mm.width, mm.height), d = img.data;
    const put = (px, py, c) => { if (px < 0 || py < 0 || px >= mm.width || py >= mm.height) return; const i = (py * mm.width + px) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const cols = TCOL.map(hex), fog = hex('#0c111d'), tree = hex('#2f6e2b'), road = hex('#b8946a'), bld = hex('#ffe38a'), hqc = hex('#ff6a4a'), shipc = hex('#ffffff');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = W.idx(x, y), px = x - y + N + 1, py = ((x + y) >> 1) + 1;
      let c = !W.explored[i] ? fog : W.road[i] ? road : W.buildingAt[i] >= 0 ? (st.hq && W.buildingAt[i] === st.hq.id ? hqc : bld) : W.nature.get(i)?.kind === 'tree' ? tree : cols[W.tiles[i]];
      put(px, py, c); put(px + 1, py, c);
    }
    if (st.ship) { const px = Math.floor(st.ship.x) - Math.floor(st.ship.y) + N + 1, py = ((Math.floor(st.ship.x) + Math.floor(st.ship.y)) >> 1) + 1; put(px, py, shipc); put(px + 1, py, shipc); put(px, py - 1, shipc); }
    mg.putImageData(img, 0, 0);
    // sichtbarer Ausschnitt
    const [vw, vh] = G.viewSize(), toM = (sx, sy) => { const [wx, wy] = G.screenToWorld(sx, sy), [ox] = W.toWorld(0, 0); return [(wx - ox) / 16 + N + 1, (wy - 16) / 16 + 1]; };
    const [ax, ay] = toM(0, 0), [bx, by] = toM(vw, vh);
    mg.strokeStyle = '#ffffff'; mg.lineWidth = 1; mg.strokeRect(Math.round(ax) + 0.5, Math.round(ay) + 0.5, Math.round(bx - ax), Math.round(by - ay));
  }
  mm.addEventListener('pointerdown', e => {
    e.stopPropagation(); G.unlockAudio();
    const r = mm.getBoundingClientRect(), mx = (e.clientX - r.left) * mm.width / r.width, my = (e.clientY - r.top) * mm.height / r.height;
    const [ox] = W.toWorld(0, 0);
    G.cam.x = (mx - N - 1) * 16 + ox; G.cam.y = (my - 1) * 16 + 16; G.clampCam(); drawMinimap();
  });

  // ---------- pro Frame ----------
  ui.update = function () {
    setText('speedBtn', `${G.speed}×`);
    setText('r-wood', st.res.wood); setText('r-stone', st.res.stone); setText('r-tools', st.res.tools); setText('r-food', G.foodCount());
    setText('r-res', G.freeResidents()); setText('r-bld', G.allBuilders()); setText('r-donk', G.totalDonkeys());
    updateQuest(); updateInfo();
    if (!store.classList.contains('hidden')) fillStore();
    if (!gm.classList.contains('hidden')) fillGameMenu();
    if (!ov.classList.contains('hidden')) fillOverview();
    if (!trade.classList.contains('hidden')) fillTrade();
    setText('r-gold', st.res.gold);
    const now = performance.now();
    if (now - mmT > 400) { mmT = now; drawMinimap(); updateChip(); }
    if (!menu.classList.contains('hidden') && menu._res !== JSON.stringify(st.res)) { menu._res = JSON.stringify(st.res); fillMenu(); }
  };
})();
