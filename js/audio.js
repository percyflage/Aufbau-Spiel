// Kleine synthetische Soundeffekte (WebAudio, keine Dateien nötig)
(function () {
  let ac = null;
  G.muted = false;
  G.unlockAudio = () => {
    if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* kein Audio */ }
    if (ac && ac.state === 'suspended') ac.resume();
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
  G.sfx = name => { if (!G.muted && ac && ac.state === 'running' && FX[name]) FX[name](); };
})();
