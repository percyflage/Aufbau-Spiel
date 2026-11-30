// Oberfläche: Rohstoffleiste, Aufgaben, Baumenü, Platzierung, Infofenster
(function () {
  const W = G.world, S = G.SPR, st = G.state;
  const $ = id => document.getElementById(id);
  const ui = (G.ui = { placing: null, quest: 0 });

  const icon = (name, cls = 'ico') => `<img class="${cls}" src="${S.icons[name]}" alt="">`;
  const costHtml = cost => Object.entries(cost).map(([k, v]) =>
    `<span class="cost ${G.available(k) >= v ? '' : 'short'}">${icon(k)}${v}</span>`).join('');
  const fmtS = t => `${Math.round(t * 10) / 10} s`.replace('.', ',');
  const SRC = { tree: 'Bäume', rock: 'Stein in Felsen', water: 'Uferfelder', deer: 'Wild', sapling: 'freie Felder zum Pflanzen', field: 'freie Felder für Äcker', cow: 'Kühe (kommen mit)' };
  // Rezept-Zeile: was wird woraus gemacht und wie lange dauert es
  function recipeHtml(def) {
    if (!def.job) return '';
    const out = def.produces === 'donkey' ? icon('donkey') : def.produces ? icon(def.produces) : icon('tree');
    let h = '<span class="recipe">';
    if (def.input) h += `${def.inputPer || 1}× ${icon(def.input)} <i>→</i> 1× ${out}`;
    else h += `${icon(def.from[0])} <i>→</i> 1× ${out}`;
    h += ` <span class="rtime">${icon('clock')}${fmtS(def.workTime)}${def.input ? '' : ' + Weg'}</span></span>`;
    return h;
  }
  ui.recipeHtml = recipeHtml;
  const show = (el, on) => {
    el.classList.toggle('hidden', !on);
    document.body.classList.toggle('sheet-open', ['buildMenu', 'info', 'placeBar', 'store'].some(id => !$(id).classList.contains('hidden')));
  };

  // ---------- Rohstoffleiste ----------
  const resEl = $('res');
  // Baumaterialien einzeln, Nahrung als Summe; Antippen öffnet das Lager
  resEl.innerHTML =
    Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].cat === 'material').map(k => `<button class="pill panel" title="${G.RESOURCES[k].name}">${icon(k)}<b id="r-${k}">0</b></button>`).join('') +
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
      return `<div class="srow">${icon(k)}<span class="sname">${r.name}${r.food ? ` <small>sättigt ${Math.round(r.food / 60 * 10) / 10} min</small>` : ''}</span><b>${st.res[k]}<small> / ${G.capacity()}</small></b>${w ? `<small class="wait">+${w} an Betrieben</small>` : '<small class="wait"></small>'}</div>`;
    };
    const keys = c => Object.keys(G.RESOURCES).filter(k => G.RESOURCES[k].cat === c);
    let h = '';
    for (const [c, name] of Object.entries(G.RES_CATS)) {
      h += `<h3>${name}</h3>`;
      if (c === 'food') {
        h += `<div class="ssub">Essbar</div>` + keys(c).filter(k => G.RESOURCES[k].food).map(row).join('');
        h += `<div class="ssub">Zutaten</div>` + keys(c).filter(k => !G.RESOURCES[k].food).map(row).join('');
      } else h += keys(c).map(row).join('');
    }
    h = `<p class="snote" style="margin:0 0 6px">Platz pro Rohstoff: <b>${G.capacity()}</b> – mehr durch Ausbau im Hauptquartier oder durch Lagerhäuser.</p>` + h;
    h += `<p class="snote">„An Betrieben“ = fertige Waren, die noch auf einen Träger warten. Erst im Lager sind sie nutzbar.</p>`;
    if (store._h !== h) { $('storeBody').innerHTML = h; store._h = h; }
  }

  // ---------- Ton ----------
  const sndBtn = $('sound');
  const drawSnd = () => { sndBtn.innerHTML = icon(G.muted ? 'mute' : 'sound'); };
  drawSnd();
  sndBtn.onclick = () => { G.unlockAudio(); G.muted = !G.muted; drawSnd(); };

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
      const ok = G.canAfford(type), c = document.createElement('button');
      c.className = 'card' + (ok ? '' : ' disabled');
      c.innerHTML = `<img class="prev" src="${S.buildingPreview(type)}" alt=""><div class="ctext"><b>${def.name}</b><small>${def.desc}</small>${recipeHtml(def)}<div class="costrow"><small>Kosten:</small>${costHtml(def.cost)}</div></div>`;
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
    hint.textContent = 'Tippe auf ein freies Grasfeld. Der gestrichelte Kreis zeigt die Reichweite.';
  }
  function setPlace(x, y) {
    const p = ui.placing; p.x = x; p.y = y; p.valid = G.canPlace(p.type, x, y);
    $('placeOk').disabled = !p.valid;
    const def = G.BUILDINGS[p.type], n = G.countSources(p.type, x, y);
    if (n == null) return;
    hint.innerHTML = (p.valid ? '' : 'Hier kann nicht gebaut werden. ') +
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
  function closeInfo() { show(info, false); st.selected = null; if (typeof store !== 'undefined') show(store, false); }
  $('infoClose').onclick = closeInfo;
  function updateInfo() {
    const b = st.selected; if (!b || info.classList.contains('hidden')) return;
    const def = G.BUILDINGS[b.type];
    let h = `<div class="ihead"><img class="prev" src="${S.buildingPreview(b.type)}" alt=""><div><b>${def.name}</b>`;
    if (def.storage && b.state === 'site') {
      h += `<small>${b.status}</small></div></div><div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
    } else if (def.storage) {
      const L = G.storageLevel(b), N = def.levels[b.level];
      h += `<small>${b.type === 'hq' ? 'Herz deiner Siedlung und Hauptlager.' : 'Zusätzliches Lager.'} Stufe ${b.level} von ${def.levels.length}</small></div></div>
        <div class="row">${icon('storage')} Platz: <b>${L.cap}</b> pro Rohstoff &nbsp; ${icon('resident')} Wohnplätze: <b>${L.house}</b></div>
        <div class="row">${icon('resident')} Freie Träger hier: <b>${b.idle}</b> &nbsp; ${icon('donkey')} Esel: <b>${b.donk}</b></div>`;
      if (b.type === 'hq') h += `<div class="row">${icon('builder')} Freie Handwerker: <b>${st.builders}</b></div>
        <div class="row">${icon('resident')} Bevölkerung: <b>${G.population()} / ${G.popCap()}</b></div>
        <div class="row">${icon('food')} Nahrung: <b>${Math.floor(G.foodUnits())}</b> – neuer Bewohner ab <b>${G.birthNeed()}</b> <small>(in Brot gerechnet)</small></div>`;
      if (b.upgrading) h += `<div class="bar"><i style="width:${Math.round(b.upProgress * 100)}%"></i></div><div class="row">${b.builder ? 'Wird ausgebaut' : 'Wartet auf einen Handwerker'}: <b>${Math.round(b.upProgress * 100)}%</b></div>`;
      else if (N) {
        const ok = Object.entries(N.cost).every(([k, v]) => G.available(k) >= v);
        h += `<button class="btn ok up" id="infoUpgrade" ${ok ? '' : 'disabled'}>Ausbauen auf Stufe ${b.level + 1}: ${costHtml(N.cost)}</button>
          <div class="row"><small>Danach: ${N.cap} Platz pro Rohstoff, ${N.house} Wohnplätze</small></div>`;
      } else h += `<div class="row"><small>Höchste Stufe erreicht.</small></div>`;
    } else {
      h += `<small>${b.status || ''}</small></div></div>`;
      if (b.state === 'site') h += `<div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
      else {
        h += `<div class="row">${icon('resident')} Arbeiter: <b>${b.workerHome ? def.jobName : b.worker ? 'zieht ein…' : 'keiner'}</b></div>`;
        if (def.produces === 'donkey') h += `<div class="row">${icon('donkey')} Gezüchtete Esel: <b>${b.produced}</b> &nbsp; (alle: ${G.totalDonkeys()} / ${G.CFG.MAX_DONKEYS})</div>`;
        else h += def.produces ? `<div class="row">${icon(def.produces)} Hergestellt: <b>${b.produced} ${G.RESOURCES[def.produces].name}</b></div>`
          : `<div class="row">${icon('forester')} Gepflanzte Bäume: <b>${b.produced}</b></div>`;
        h += `<div class="row">${recipeHtml(def)}</div>`;
        if (def.from && !def.input) { const n = G.countSources(b.type, b.x, b.y); h += `<div class="row">${icon(def.from[0])} Im Bereich: <b class="${n ? '' : 'bad'}">${n} ${SRC[def.from[0]]}</b></div>`; }
        if (def.input) h += `<div class="row">${icon(def.input)} Vorrat: <b>${b.inn} ${G.RESOURCES[def.input].name}</b>${b.innInc ? ` (+${b.innInc} unterwegs)` : ''}</div>`;
        if (def.produces && def.produces !== 'donkey') h += `<div class="row">${icon(def.produces)} Wartet auf Träger: <b>${b.out}</b> / ${G.CFG.OUT_MAX}</div>`;
        if (b.type === 'farm') h += `<div class="row">${icon('wheat')} Felder: <b>${[...W.nature.values()].filter(n => n.kind === 'field' && n.owner === b.id).length} / ${def.maxFields}</b></div>`;
        if (b.workerHome && b.worker) {
          const u = b.worker, t = Math.max(0, Math.ceil(u.food));
          h += `<div class="row">${icon('bread')} ${G.isHungry(u) ? '<b style="color:#ff9a7a">Hungrig</b> – arbeitet langsamer' : `Satt (noch ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')})`}</div>`;
        }
      }
    }
    if (b.storeFull && b.out > 0) h += `<div class="row"><b class="bad">Lager voll!</b>&nbsp;Baue das Lager aus oder ein neues Lagerhaus.</div>`;
    if (b.type !== 'hq') h += `<button class="btn danger" id="infoDemolish">${info._confirm === b.id ? 'Sicher? Nochmal tippen' : 'Abreißen'}</button>`;
    if (info._h !== h) {
      $('infoBody').innerHTML = h; info._h = h;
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

  // ---------- pro Frame ----------
  ui.update = function () {
    setText('r-wood', st.res.wood); setText('r-stone', st.res.stone); setText('r-food', G.foodCount());
    setText('r-res', G.freeResidents()); setText('r-bld', st.builders); setText('r-donk', G.totalDonkeys());
    updateQuest(); updateInfo();
    if (!store.classList.contains('hidden')) fillStore();
    if (!menu.classList.contains('hidden') && menu._res !== JSON.stringify(st.res)) { menu._res = JSON.stringify(st.res); fillMenu(); }
  };
})();
