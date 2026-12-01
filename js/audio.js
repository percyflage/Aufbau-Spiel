// Kleine synthetische Soundeffekte (WebAudio, keine Dateien nötig)
(function () {
  let ac = null;
  G.muted = false;
  G.unlockAudio = () => {
    if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* kein Audio */ }
    if (ac && ac.state === 'suspended') ac.resume();
    if (ac && M.on) M.start();
  };
  function tone(freq, dur, type = 'square', vol = 0.08, slide = 0) {
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, freq) {
    const t = ac.currentTime, len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.buffer = buf; s.connect(f).connect(g).connect(ac.destination); s.start(t);
  }
  const FX = {
    chop: () => { noise(0.08, 0.5, 900); tone(180, 0.06, 'triangle', 0.08, -60); },
    hammer: () => { tone(620, 0.05, 'square', 0.04); noise(0.04, 0.25, 2500); },
    fall: () => { noise(0.5, 0.35, 300); tone(120, 0.4, 'triangle', 0.08, -70); },
    place: () => { tone(330, 0.08, 'square', 0.05); setTimeout(() => ac && tone(440, 0.1, 'square', 0.05), 70); },
    done: () => [523, 659, 784].forEach((f, i) => setTimeout(() => ac && tone(f, 0.12, 'square', 0.045), i * 90)),
    coin: () => { tone(880, 0.06, 'square', 0.035); setTimeout(() => ac && tone(1320, 0.08, 'square', 0.035), 60); },
    pick: () => { tone(1400, 0.05, 'square', 0.035); noise(0.05, 0.3, 3500); },
    dig: () => noise(0.12, 0.35, 500),
    splash: () => { noise(0.3, 0.3, 1200); tone(500, 0.15, 'sine', 0.05, 300); },
    click: () => tone(700, 0.03, 'square', 0.03),
    error: () => tone(160, 0.15, 'sawtooth', 0.05),
  };
  // ---------- Hintergrundmusik: ruhige Laute-Melodie mit Begleitung (prozedural) ----------
  const M = (G.music = { on: true, timer: null, next: 0, step: 0, gain: null });
  try { const v = localStorage.getItem('inselsiedler-music'); if (v === '0') M.on = false; } catch (e) { /* egal */ }
  const NOTE = n => 220 * Math.pow(2, n / 12); // n Halbtöne über A3
  const CHORDS = [[3, 7, 10], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]]; // C, Am, F, G
  const SCALE = [3, 5, 7, 10, 12, 15, 17, 19]; // C-Dur-Pentatonik
  let mel = 4;
  function pluck(f, t, dur, vol, type = 'triangle') {
    const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); lp.type = 'lowpass'; lp.frequency.value = 1800;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(M.gain); o.start(t); o.stop(t + dur + 0.05);
  }
  function schedule() {
    if (!ac || !M.on || ac.state !== 'running') return;
    const beat = 0.42; // ca. 72 Schläge pro Minute, Achtel
    while (M.next < ac.currentTime + 0.6) {
      const t = M.next, bar = Math.floor(M.step / 8) % 4, chord = CHORDS[bar], pos = M.step % 8;
      if (pos === 0) { for (const n of chord) pluck(NOTE(n - 12), t, beat * 7.5, 0.05, 'sine'); pluck(NOTE(chord[0] - 24), t, beat * 4, 0.07, 'sine'); }
      if (pos === 4) pluck(NOTE(chord[0] - 24), t, beat * 3.5, 0.05, 'sine');
      if (pos % 2 === 0 || Math.random() < 0.3) { // Melodie wandert über die Pentatonik
        if (Math.random() < 0.8) { mel = Math.max(0, Math.min(SCALE.length - 1, mel + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.7 ? 1 : 2))); pluck(NOTE(SCALE[mel]), t, beat * 2.2, 0.06); }
      }
      M.next += beat; M.step++;
    }
  }
  M.start = () => {
    if (!ac || M.timer) return;
    M.gain = ac.createGain(); M.gain.gain.value = 0.35; M.gain.connect(ac.destination);
    M.next = ac.currentTime + 0.1; M.timer = setInterval(schedule, 200);
  };
  M.toggle = () => {
    M.on = !M.on;
    try { localStorage.setItem('inselsiedler-music', M.on ? '1' : '0'); } catch (e) { /* egal */ }
    if (M.gain) M.gain.gain.value = M.on ? 0.35 : 0;
    if (M.on) { M.start(); M.next = ac ? ac.currentTime + 0.1 : 0; }
  };
  G.sfx = name => { if (!G.muted && ac && ac.state === 'running' && FX[name]) FX[name](); };
})();
