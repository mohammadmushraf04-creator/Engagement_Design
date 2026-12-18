// Fireworks for the moment the date is revealed. Shells climb from the bottom of the screen on glittering
// trails, burst into peonies, rings and drooping gold willows, crackle, and fall away under gravity.
// They are drawn on a full-screen 2D canvas above the cards, so they show over and around the date card,
// with a soft synthesized whoosh, boom and crackle for each shell.

const PALETTES = [
  ['#FFD98A', '#FFC24B', '#FFF0C4'], // gold
  ['#FF9DB4', '#FFD0DB', '#FFE6BF'], // rose
  ['#FFFFFF', '#FFF1CF', '#FFD47E'], // ivory and gold
  ['#8FE0FF', '#D6F5FF', '#FFE3A0'], // pale blue, echoing the pool
  ['#D7A8FF', '#F2E3FF', '#FFD98A'], // lilac
  ['#9CF2C2', '#E2FFF0', '#FFE3A0'], // mint
];

const sprites = new Map();
function sprite(color) {
  if (sprites.has(color)) return sprites.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.45, color + '55');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, c);
  return c;
}

/* ---------------- sound ---------------- */

let ac = null, noise = null, master = null;

// Call during a tap or click, so browsers that need a gesture let the fireworks make sound later.
export function primeAudio() {
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.55;
      master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
}

function noiseVoice({ at, dur, type, freq, freqTo, q = 1, gain, attack = 0.004 }) {
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, at + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(master);
  src.start(at, Math.random() * 1.5);
  src.stop(at + dur + 0.05);
}

const sfx = {
  launch(dur) {
    if (!ac) return;
    noiseVoice({ at: ac.currentTime, dur, type: 'bandpass', freq: 900, freqTo: 2600, q: 2.2, gain: 0.05, attack: 0.25 });
  },
  boom(size) {
    if (!ac) return;
    const t = ac.currentTime;
    noiseVoice({ at: t, dur: 1.4 * size, type: 'lowpass', freq: 1400, freqTo: 120, q: 0.7, gain: 0.5 * size });
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45 * size, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.65);
  },
  crackle(n, delay) {
    if (!ac) return;
    const t = ac.currentTime + delay;
    for (let i = 0; i < n; i++) {
      noiseVoice({ at: t + Math.random() * 0.7, dur: 0.035 + Math.random() * 0.04, type: 'highpass', freq: 2500 + Math.random() * 2500, gain: 0.08 + Math.random() * 0.08, attack: 0.002 });
    }
  },
};

/* ---------------- show ---------------- */

let running = null;

export function launchFireworks({ shells = 9, duration = 5.2, sound = true, onBurst } = {}) {
  if (running) { running.more(shells); return; }
  const cv = document.createElement('canvas');
  cv.className = 'fireworks';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  let W = 0, H = 0, U = 1;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  const size = () => {
    W = innerWidth; H = innerHeight; U = Math.min(W, H) / 800;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  addEventListener('resize', size);
  const loud = sound && !!ac;

  const rockets = [], stars = [], flashes = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  const G = () => 260 * U;

  function schedule(n, over) {
    const times = Array.from({ length: n }, (_, i) => (i / n) * over + rand(-0.15, 0.15));
    // a three-shell finale right at the end
    times.push(over + 0.25, over + 0.35, over + 0.42);
    return times.map((t) => Math.max(0, t)).sort((a, b) => a - b);
  }
  let queue = schedule(shells, duration - 1.4);
  let clock = 0, lastShell = 0;

  function launch() {
    const x = rand(0.12, 0.88) * W;
    const apex = rand(0.1, 0.36) * H;
    const dist = H + 10 - apex;
    const vy = -Math.sqrt(2 * G() * dist);
    rockets.push({
      x, y: H + 10, vx: rand(-40, 40) * U, vy, px: x, py: H + 10,
      pal: PALETTES[(Math.random() * PALETTES.length) | 0],
      kind: Math.random() < 0.22 ? 'willow' : Math.random() < 0.3 ? 'ring' : 'peony',
    });
    if (loud) sfx.launch(-vy / G());
  }

  function burst(r) {
    const n = r.kind === 'willow' ? 110 : r.kind === 'ring' ? 70 : 130;
    const speed = (r.kind === 'willow' ? 150 : 230) * U * rand(0.85, 1.15);
    const tilt = rand(0, Math.PI), squash = rand(0.35, 0.8);
    for (let i = 0; i < n; i++) {
      let vx, vy;
      if (r.kind === 'ring') {
        const a = (i / n) * Math.PI * 2;
        const cx = Math.cos(a), cy = Math.sin(a) * squash;
        vx = (cx * Math.cos(tilt) - cy * Math.sin(tilt)) * speed;
        vy = (cx * Math.sin(tilt) + cy * Math.cos(tilt)) * speed;
      } else {
        // a point on a sphere seen from the front fills the disc, densest at the rim like a real shell
        const a = Math.random() * Math.PI * 2, z = rand(-1, 1), s = Math.sqrt(1 - z * z);
        vx = Math.cos(a) * s * speed; vy = Math.sin(a) * s * speed;
      }
      const willow = r.kind === 'willow';
      stars.push({
        x: r.x, y: r.y, px: r.x, py: r.y, vx, vy,
        life: willow ? rand(2.2, 2.9) : rand(1.3, 1.9), max: 0,
        color: willow ? (Math.random() < 0.7 ? '#FFC55A' : '#FFE7A8') : r.pal[(Math.random() * 2) | 0],
        drag: willow ? 2.3 : 1.55, g: willow ? 0.55 : 0.4, w: willow ? 1.5 : 2.1,
        crackle: !willow && Math.random() < 0.18, twinkle: Math.random() < 0.5,
      });
      stars[stars.length - 1].max = stars[stars.length - 1].life;
    }
    flashes.push({ x: r.x, y: r.y, life: 0.35, color: r.pal[0] });
    const strength = r.kind === 'willow' ? 0.7 : 1;
    onBurst?.(strength);
    if (loud) { sfx.boom(strength * rand(0.8, 1)); if (r.kind !== 'willow') sfx.crackle(r.kind === 'ring' ? 6 : 12, 0.9); }
  }

  let last = performance.now(), raf = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    while (queue.length && queue[0] <= clock) { queue.shift(); launch(); lastShell = clock; }

    // fade what was drawn before, leaving short light trails behind everything that moves
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.8, dt * 60)})`;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.px = r.x; r.py = r.y;
      r.vy += G() * dt; r.x += r.vx * dt; r.y += r.vy * dt;
      g.strokeStyle = 'rgba(255, 226, 160, 0.9)'; g.lineWidth = 2.2 * U + 0.6;
      g.beginPath(); g.moveTo(r.px, r.py); g.lineTo(r.x, r.y); g.stroke();
      // glitter shed by the climbing shell
      if (Math.random() < 0.9) {
        stars.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: rand(-25, 25) * U, vy: rand(10, 60) * U, life: rand(0.3, 0.6), max: 0.6, color: '#FFD98A', drag: 3, g: 0.3, w: 1.1, crackle: false, twinkle: true });
      }
      if (r.vy >= -12 * U) { rockets.splice(i, 1); burst(r); }
    }

    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.life -= dt;
      if (s.life <= 0) {
        if (s.crackle) {
          for (let k = 0; k < 4; k++) stars.push({ x: s.x, y: s.y, px: s.x, py: s.y, vx: rand(-60, 60) * U, vy: rand(-60, 60) * U, life: rand(0.12, 0.3), max: 0.3, color: '#FFFFFF', drag: 4, g: 0.2, w: 1.3, crackle: false, twinkle: false });
        }
        stars.splice(i, 1);
        continue;
      }
      s.px = s.x; s.py = s.y;
      const k = Math.exp(-s.drag * dt);
      s.vx *= k; s.vy = s.vy * k + G() * s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const fade = Math.min(1, s.life / (s.max * 0.55));
      const a = fade * (s.twinkle ? 0.55 + 0.45 * Math.sin(now * 0.04 + i) : 1);
      if (a <= 0.02) continue;
      g.globalAlpha = a;
      g.strokeStyle = s.color; g.lineWidth = s.w * U + 0.4;
      g.beginPath(); g.moveTo(s.px, s.py); g.lineTo(s.x, s.y); g.stroke();
      const r = (s.w * 3.2) * U + 1;
      g.drawImage(sprite(s.color), s.x - r, s.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;

    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt;
      if (f.life <= 0) { flashes.splice(i, 1); continue; }
      const r = 150 * U * (1.4 - f.life);
      g.globalAlpha = (f.life / 0.35) * 0.55;
      g.drawImage(sprite(f.color), f.x - r, f.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;

    if (!queue.length && !rockets.length && !stars.length && !flashes.length && clock - lastShell > 0.5) return stop();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(raf);
    removeEventListener('resize', size);
    cv.classList.add('done');
    setTimeout(() => cv.remove(), 600);
    running = null;
  }

  running = { more: (n) => { queue = queue.concat(schedule(Math.ceil(n / 2), 2).map((t) => t + clock)).sort((a, b) => a - b); } };
  raf = requestAnimationFrame(frame);
}
