// Start & Spielschleife
(function () {
  const W = G.world, st = G.state;
  const params = new URLSearchParams(location.search);
  G.speed = Math.max(0.1, Math.min(20, Number(params.get('speed')) || 1)); // ?speed=5 zum Testen
  const fresh = params.has('neu'); // ?neu = Spielstand ignorieren

  W.generate();
  // Kamera auf das Hauptquartier (leicht Richtung Wald)
  const [hx, hy] = W.toWorld(W.hqPos[0] + 2, W.hqPos[1] + 1.5);
  G.cam.x = hx; G.cam.y = hy;
  G.cam.z = Math.min(window.innerWidth, window.innerHeight) < 600 ? 2 : 3;
  G.loaded = !fresh && G.loadGame();
  if (!G.loaded) G.initGame();
  W.buildTerrain();
  G.resize();
  window.addEventListener('resize', G.resize);

  // Automatisch speichern: regelmäßig und wenn die Seite in den Hintergrund geht
  let saveT = 0;
  const save = () => { if (!G.noSave) G.saveGame(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  let last = performance.now();
  function frame(now) {
    const real = Math.min(0.1, (now - last) / 1000); last = now;
    const dt = real * G.speed;
    for (let t = dt; t > 0; t -= 0.05) G.update(Math.min(0.05, t));
    G.render();
    G.ui.update();
    saveT += real; if (saveT > G.CFG.AUTOSAVE) { saveT = 0; save(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  st.ready = true;
})();
