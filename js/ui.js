// Oberfläche: Rohstoffleiste, Aufgaben, Baumenü, Platzierung, Infofenster
(function () {
  const W = G.world, S = G.SPR, st = G.state;
  const $ = id => document.getElementById(id);
  const ui = (G.ui = { placing: null, quest: 0 });

  const icon = (name, cls = 'ico') => `<img class="${cls}" src="${S.icons[name]}" alt="">`;
  const costHtml = cost => Object.entries(cost).map(([k, v]) =>
    `<span class="cost ${st.res[k] >= v ? '' : 'short'}">${icon(k)}${v}</span>`).join('');
  const show = (el, on) => {
    el.classList.toggle('hidden', !on);
    document.body.classList.toggle('sheet-open', ['buildMenu', 'info', 'placeBar'].some(id => !$(id).classList.contains('hidden')));
  };

  // ---------- Rohstoffleiste ----------
  const resEl = $('res');
  resEl.innerHTML =
    Object.keys(G.RESOURCES).map(k => `<div class="pill panel" title="${G.RESOURCES[k].name}">${icon(k)}<b id="r-${k}">0</b></div>`).join('') +
    `<div class="pill panel" title="Freie Bewohner">${icon('resident')}<b id="r-res">0</b></div>` +
    `<div class="pill panel" title="Freie Handwerker">${icon('builder')}<b id="r-bld">0</b></div>`;
  const setText = (id, t) => { const el = $(id); if (el.textContent !== String(t)) el.textContent = t; };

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
  function fillMenu() {
    cards.innerHTML = '';
    for (const [type, def] of Object.entries(G.BUILDINGS)) {
      if (!def.buildable) continue;
      const ok = G.canAfford(type), c = document.createElement('button');
      c.className = 'card' + (ok ? '' : ' disabled');
      c.innerHTML = `<img class="prev" src="${S.buildingPreview(type)}" alt=""><div class="ctext"><b>${def.name}</b><small>${def.desc}</small><div>${costHtml(def.cost)}</div></div>`;
      c.onclick = () => { if (!ok) { G.sfx('error'); return; } G.sfx('click'); show(menu, false); startPlacing(type); };
      cards.appendChild(c);
    }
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
  function closeInfo() { show(info, false); st.selected = null; }
  $('infoClose').onclick = closeInfo;
  function updateInfo() {
    const b = st.selected; if (!b || info.classList.contains('hidden')) return;
    const def = G.BUILDINGS[b.type];
    let h = `<div class="ihead"><img class="prev" src="${S.buildingPreview(b.type)}" alt=""><div><b>${def.name}</b>`;
    if (b.type === 'hq') {
      h += `<small>Herz deiner Siedlung. Hier wohnen Bewohner und Handwerker.</small></div></div>
        <div class="row">${icon('resident')} Freie Bewohner: <b>${st.residents}</b></div>
        <div class="row">${icon('builder')} Freie Handwerker: <b>${st.builders}</b></div>
        <div class="row">${icon('resident')} Bevölkerung: <b>${G.population()} / ${G.CFG.MAX_POP}</b></div>
        <div class="row">${icon('bread')} Brot: <b>${st.res.bread}</b> – neuer Bewohner ab <b>${G.birthNeed()}</b> Brot</div>
        <div class="row" style="flex-wrap:wrap">${Object.keys(G.RESOURCES).map(k => `${icon(k)} ${G.RESOURCES[k].name}: <b>${st.res[k]}</b>`).join(' &nbsp; ')}</div>`;
    } else {
      h += `<small>${b.status || ''}</small></div></div>`;
      if (b.state === 'site') h += `<div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
      else {
        h += `<div class="row">${icon('resident')} Arbeiter: <b>${b.workerHome ? def.jobName : b.worker ? 'zieht ein…' : 'keiner'}</b></div>`;
        h += def.produces ? `<div class="row">${icon(def.produces)} Geliefert: <b>${b.produced} ${G.RESOURCES[def.produces].name}</b></div>`
          : `<div class="row">${icon('forester')} Gepflanzte Bäume: <b>${b.produced}</b></div>`;
        if (b.type === 'farm') h += `<div class="row">${icon('wheat')} Felder: <b>${[...W.nature.values()].filter(n => n.kind === 'field' && n.owner === b.id).length} / ${def.maxFields}</b></div>`;
        if (def.localStock) h += `<div class="row">${icon(def.produces)} Im Lager: <b>${b.stock}</b> (zum Abholen)</div>`;
        if (b.workerHome && b.worker) {
          const u = b.worker, t = Math.max(0, Math.ceil(u.food));
          h += `<div class="row">${icon('bread')} ${G.isHungry(u) ? '<b style="color:#ff9a7a">Hungrig</b> – arbeitet langsamer' : `Satt (noch ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')})`}</div>`;
        }
      }
    }
    if (b.type !== 'hq') h += `<button class="btn danger" id="infoDemolish">${info._confirm === b.id ? 'Sicher? Nochmal tippen' : 'Abreißen'}</button>`;
    if (info._h !== h) {
      $('infoBody').innerHTML = h; info._h = h;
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
    for (const k in G.RESOURCES) setText('r-' + k, st.res[k]);
    setText('r-res', st.residents); setText('r-bld', st.builders);
    updateQuest(); updateInfo();
    if (!menu.classList.contains('hidden') && menu._res !== JSON.stringify(st.res)) { menu._res = JSON.stringify(st.res); fillMenu(); }
  };
})();
