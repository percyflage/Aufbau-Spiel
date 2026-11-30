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
  }

  // ---------- Platzieren ----------
  const placeBar = $('placeBar'), hint = $('placeHint');
  function startPlacing(type) {
    ui.placing = { type, x: null, y: null, valid: false };
    const [vw, vh] = G.viewSize(), [wx, wy] = G.screenToWorld(vw / 2, vh / 2);
    setPlace(...W.toTile(wx, wy));
    st.selected = null;
    show($('buildBtn'), false); show(placeBar, true);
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
  ui.cancelPlacing = () => { ui.placing = null; show(placeBar, false); show($('buildBtn'), true); };
  $('placeOk').onclick = confirmPlace;
  $('placeCancel').onclick = () => { G.sfx('click'); ui.cancelPlacing(); };

  ui.hover = (sx, sy) => { if (ui.placing) setPlace(...W.toTile(...G.screenToWorld(sx, sy))); };
  ui.tap = (sx, sy, type) => {
    const [tx, ty] = W.toTile(...G.screenToWorld(sx, sy));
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
        <div class="row">${icon('wood')} Holz: <b>${st.res.wood}</b> &nbsp; ${icon('stone')} Stein: <b>${st.res.stone}</b></div>`;
    } else {
      h += `<small>${b.status || ''}</small></div></div>`;
      if (b.state === 'site') h += `<div class="bar"><i style="width:${Math.round(b.progress * 100)}%"></i></div><div class="row">Baufortschritt: <b>${Math.round(b.progress * 100)}%</b></div>`;
      else {
        h += `<div class="row">${icon('resident')} Arbeiter: <b>${b.workerHome ? 'Holzfäller' : b.worker ? 'zieht ein…' : 'keiner'}</b></div>`;
        h += `<div class="row">${icon('wood')} Geliefertes Holz: <b>${b.produced}</b></div>`;
      }
    }
    if (info._h !== h) { $('infoBody').innerHTML = h; info._h = h; }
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
