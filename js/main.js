// Start & Spielschleife
(function () {
  const W = G.world, st = G.state;
  const params = new URLSearchParams(location.search);
  G.speed = Math.max(0.1, Math.min(20, Number(params.get('speed')) || 1)); // ?speed=5 zum Testen

  W.generate();
  W.buildTerrain();
  G.initGame();
  G.resize();
  window.addEventListener('resize', G.resize);

  // Kamera auf das Hauptquartier (leicht Richtung Wald)
  const [hx, hy] = W.toWorld(W.hqPos[0] + 2, W.hqPos[1] + 1.5);
  G.cam.x = hx; G.cam.y = hy;
  G.cam.z = Math.min(window.innerWidth, window.innerHeight) < 600 ? 2 : 3;

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000) * G.speed; last = now;
    for (let t = dt; t > 0; t -= 0.05) G.update(Math.min(0.05, t));
    G.render();
    G.ui.update();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  st.ready = true;
})();
