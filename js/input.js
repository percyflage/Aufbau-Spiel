// Steuerung: Touch (Wischen, Pinch-Zoom, Tippen) und Maus (Ziehen, Mausrad, Klick)
(function () {
  const cvs = document.getElementById('game'), cam = G.cam;
  const ptrs = new Map();
  let drag = null, pinch = null;

  function zoomAt(sx, sy, z) {
    const [wx, wy] = G.screenToWorld(sx, sy), [vw, vh] = G.viewSize();
    cam.z = Math.max(G.CFG.MIN_ZOOM, Math.min(G.CFG.MAX_ZOOM, z));
    cam.x = wx - (sx - vw / 2) / cam.z; cam.y = wy - (sy - vh / 2) / cam.z;
    G.clampCam();
  }
  G.zoomBy = f => { const [vw, vh] = G.viewSize(); zoomAt(vw / 2, vh / 2, cam.z * f); };

  function startDrag(p) { drag = { sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, moved: false, t: performance.now() }; }

  cvs.addEventListener('pointerdown', e => {
    G.unlockAudio();
    cvs.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (ptrs.size === 1) { startDrag(ptrs.get(e.pointerId)); pinch = null; }
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, w: G.screenToWorld(mx, my) };
      if (drag) drag.moved = true;
    }
  });
  cvs.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) { if (e.pointerType === 'mouse') G.ui.hover(e.clientX, e.clientY); return; }
    const p = ptrs.get(e.pointerId); p.x = e.clientX; p.y = e.clientY;
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [vw, vh] = G.viewSize();
      cam.z = Math.max(G.CFG.MIN_ZOOM, Math.min(G.CFG.MAX_ZOOM, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
      cam.x = pinch.w[0] - (mx - vw / 2) / cam.z; cam.y = pinch.w[1] - (my - vh / 2) / cam.z;
      G.clampCam();
    } else if (drag) {
      const dx = p.x - drag.sx, dy = p.y - drag.sy;
      if (Math.hypot(dx, dy) > (p.type === 'mouse' ? 4 : 10)) drag.moved = true;
      if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; G.clampCam(); }
      if (p.type === 'mouse') G.ui.hover(p.x, p.y);
    }
  });
  function end(e) {
    if (!ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0) {
      if (drag && !drag.moved && e.type === 'pointerup') G.ui.tap(p.x, p.y, p.type);
      drag = null; pinch = null;
    } else if (ptrs.size === 1) { // von Pinch zurück auf einen Finger
      pinch = null; startDrag([...ptrs.values()][0]); drag.moved = true;
    }
  }
  cvs.addEventListener('pointerup', end);
  cvs.addEventListener('pointercancel', end);
  cvs.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, cam.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  cvs.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    const step = 40 / cam.z;
    if (e.key === 'Escape') G.ui.cancelPlacing();
    else if (e.key === 'ArrowLeft' || e.key === 'a') cam.x -= step;
    else if (e.key === 'ArrowRight' || e.key === 'd') cam.x += step;
    else if (e.key === 'ArrowUp' || e.key === 'w') cam.y -= step;
    else if (e.key === 'ArrowDown' || e.key === 's') cam.y += step;
    else if (e.key === '+') G.zoomBy(1.2);
    else if (e.key === '-') G.zoomBy(1 / 1.2);
    G.clampCam();
  });
})();
