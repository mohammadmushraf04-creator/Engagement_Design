import * as THREE from 'three';
import { CSS3DRenderer } from 'three/addons/CSS3DRenderer.js';
import { buildWorld, LAYOUT, bayZ } from './world.js';
import { Envelope, OPENING } from './envelope.js';
import { launchFireworks } from './fireworks.js';
import { initCardBehaviours, placeCards, loadMap } from './cards.js';
import { initMusic, playMusic, offerMusic, musicPaused } from './music.js';
import { initFlorals, throwFlowers } from './florals.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
// matches when the "turn your phone upright" screen covers everything; the 3D scene rests meanwhile
const sideways = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');

const START = new THREE.Vector3(0, 2.7, 16);
const L = LAYOUT.cardInset;
const STATIONS = [
  { key: 'hero', pos: [0, 4.75, LAYOUT.gateZ + 0.3], yaw: 0, dist: 10.5, camDy: -1.35, fill: 0.84, fillH: 0.55, maxW: 4.9 },
  { key: 'invite', pos: [-L, 2.95, bayZ(2)], yaw: Math.PI / 2, dist: 4.3, fill: 0.86, fillH: 0.86, maxW: 2.6, chains: true },
  { key: 'date', pos: [0, 2.6, -44], yaw: 0, dist: 4.3, fill: 0.88, fillH: 0.8, maxW: 3.0, after: { x: 0, dy: 1.7 } },
  { key: 'countdown', pos: [-L, 3.0, bayZ(10)], yaw: Math.PI / 2, dist: 4.3, fill: 0.88, fillH: 0.6, maxW: 2.6, chains: true },
  { key: 'venue', pos: [L, 2.95, bayZ(13)], yaw: -Math.PI / 2, dist: 4.3, fill: 0.86, fillH: 0.86, maxW: 2.6, chains: true },
  { key: 'dua', pos: [0, 3.3, -82], yaw: 0, dist: 4.8, fill: 0.86, fillH: 0.7, maxW: 2.6, after: { x: 3.4, dy: 0.3 } },
  { key: 'final', pos: [0, 3.0, LAYOUT.pavilionZ + 0.9], yaw: 0, dist: 5.0, fill: 0.86, fillH: 0.84, maxW: 2.9 },
];
const stationIndex = (i) => 1 + 2 * i;
const LAST = stationIndex(STATIONS.length - 1);

function fontsReady() {
  const wait = Promise.all([
    document.fonts.load('500 40px "Markazi Text"', '\uFDFD'),
    document.fonts.load('700 40px "Amiri"', 'بسم الله'),
    document.fonts.load('40px "Pinyon Script"'),
    document.fonts.load('20px "Cormorant Garamond"'),
    document.fonts.load('italic 20px "Cormorant Garamond"'),
    document.fonts.load('400 16px "EB Garamond"'),
    document.fonts.load('600 14px "EB Garamond"'),
    document.fonts.load('italic 500 20px "EB Garamond"'),
  ]).catch(() => {});
  return Promise.race([wait, new Promise((r) => setTimeout(r, 4000))]);
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/* ---------------- fallback: a plain scrolling page ---------------- */

function flatMode() {
  body.classList.add('flat');
  body.classList.remove('is-loading');
  initCardBehaviours({ onReplay: () => scrollTo({ top: 0, behavior: 'smooth' }) });
  loadMap();
  $('#open-btn').addEventListener('click', () => { body.classList.add('opened'); playMusic(); throwFlowers(); }, { once: true });
}

/* ---------------- 3D ---------------- */

async function start() {
  initMusic();
  initFlorals();
  await fontsReady();
  if (!webglAvailable() || params.has('flat')) return flatMode();

  const quality = coarse || innerWidth < 760 ? 'low' : 'high';
  const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (quality === 'high') {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  const css = new CSS3DRenderer();
  css.setSize(innerWidth, innerHeight);
  $('#stations').appendChild(css.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 420);
  const fovFor = (a) => (a < 0.8 ? 60 : a < 1.2 ? 52 : 45);
  camera.fov = fovFor(camera.aspect);
  camera.updateProjectionMatrix();

  const world = buildWorld({ scene, renderer, quality });
  world.jali.position.set(0, 3.4, -84.5);
  world.jali.scale.setScalar(0.82);

  /* camera path through every station */
  const cams = [START.clone()], looks = [new THREE.Vector3(START.x, START.y, START.z - 10)];
  STATIONS.forEach((s, i) => {
    const anchor = new THREE.Vector3(...s.pos);
    const facing = new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    const cam = anchor.clone().addScaledVector(facing, s.dist);
    cam.y += s.camDy || 0;
    if (i > 0) {
      const prev = cams[cams.length - 1];
      const before = STATIONS[i - 1].after;
      const w = prev.clone().lerp(cam, 0.5);
      w.x = before ? before.x : w.x * 0.2;
      w.y = Math.max(prev.y, cam.y) + 0.45 + (before ? before.dy : 0);
      cams.push(w);
      looks.push(new THREE.Vector3(w.x * 0.4, 2.7, w.z - 18));
    }
    cams.push(cam);
    looks.push(anchor);
  });
  const camCurve = new THREE.CatmullRomCurve3(cams, false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(looks, false, 'centripetal');
  const N = cams.length;

  const cards = placeCards({ scene, stations: STATIONS, goldMaterial: world.mats.gold });
  const VENUE = STATIONS.findIndex((s) => s.key === 'venue');
  const envelope = new Envelope({ scene, world, quality });

  const state = { phase: 'sealed', p: 0, target: 0, touched: false };
  let warming = true;
  const pointer = new THREE.Vector2(), pointerSmooth = new THREE.Vector2();

  const behaviours = initCardBehaviours({
    onDateRevealed: () => {
      const it = cards.items[STATIONS.findIndex((st) => st.key === 'date')];
      world.burst(it.anchor.clone().add(new THREE.Vector3(0, 0.4, 0.3)), { count: 220, speed: 2.1, spread: 1.2, up: 0.7 });
      if (reduced) return;
      // each shell that bursts briefly lights up the courtyard too
      launchFireworks({
        sound: !musicPaused(),
        onBurst: (strength) => {
          const gsap = window.gsap;
          gsap.killTweensOf(renderer, 'toneMappingExposure');
          gsap.fromTo(renderer, { toneMappingExposure: 1 + 0.22 * strength }, { toneMappingExposure: 1, duration: 0.9, ease: 'power2.out' });
        },
      });
    },
    onReplay: () => { location.href = location.pathname; },
  });

  /* beads */
  const beadList = $('#beads ol');
  STATIONS.forEach((s, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.i = i;
    b.innerHTML = `<span class="bead-label">${document.querySelector(`[data-key="${s.key}"]`).dataset.label}</span>`;
    b.setAttribute('aria-label', document.querySelector(`[data-key="${s.key}"]`).dataset.label);
    b.addEventListener('click', () => goTo(i));
    li.appendChild(b);
    beadList.appendChild(li);
  });
  const beads = [...beadList.querySelectorAll('button')];
  let current = -1;
  const setCurrent = (i) => {
    if (i === current) return;
    current = i;
    beads.forEach((b, j) => {
      if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('seen', j < i);
    });
    if (i > 0) firstMove();
    $('#scroll-hint').classList.toggle('end', i === STATIONS.length - 1);
  };

  function goTo(i) {
    if (state.phase !== 'journey' || warming) return;
    i = Math.max(0, Math.min(STATIONS.length - 1, i));
    const target = stationIndex(i);
    if (reduced) {
      $('#veil').classList.add('show');
      setTimeout(() => { state.p = state.target = target; $('#veil').classList.remove('show'); }, 260);
    } else {
      state.target = target;
    }
  }
  const nearestStation = () => Math.round((state.target - 1) / 2);

  /* layout */
  function layout() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    css.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    world.setReflection(w, h);
    behaviours.redrawArch();
    cards.layout(camera);
    if (state.phase === 'sealed') {
      envelope.layout(camera, START);
      placeGateHint();
    }
  }
  function placeGateHint() {
    camera.position.copy(START);
    camera.lookAt(START.x, START.y, START.z - 10);
    camera.updateMatrixWorld();
    envelope.group.updateMatrixWorld(true);
    const s = envelope.sealScreen(camera);
    if (!s) return;
    const gate = $('#gate');
    gate.style.setProperty('--sx', `${s.x}px`);
    gate.style.setProperty('--sy', `${s.y}px`);
    gate.style.setProperty('--sr', `${s.r}px`);
  }

  /* opening */
  function openEnvelope() {
    if (state.phase !== 'sealed' || warming) return;
    state.phase = 'opening';
    body.classList.add('opening');
    playMusic();
    const tl = envelope.open({ reduced });
    const fly = { p: 0 };
    tl.to(fly, {
      p: stationIndex(0), duration: reduced ? 0.8 : 3.2, ease: 'power2.inOut',
      onUpdate: () => { state.p = state.target = fly.p; },
    }, reduced ? 0.6 : OPENING.fly);
    if (!reduced) tl.to(renderer, { toneMappingExposure: 1.22, duration: 0.8, yoyo: true, repeat: 1, ease: 'sine.inOut' }, OPENING.light + 0.5);
    tl.call(throwFlowers, null, reduced ? 0.6 : OPENING.light + 1.6);
    tl.call(() => {
      state.phase = 'journey';
      envelope.dispose();
      body.classList.remove('opening');
      body.classList.add('opened');
      $('#gate').hidden = true;
      $('#beads').hidden = false;
      const hint = $('#scroll-hint');
      hint.querySelector('.sh-text').textContent = coarse ? 'Swipe up to begin' : 'Scroll to begin';
      hint.hidden = false;
      setCurrent(0);
      beads[0].focus({ preventScroll: true });
      beads[0].blur();
    });
  }
  $('#open-btn').addEventListener('click', openEnvelope);
  $('#next-btn').addEventListener('click', () => step(1));


  /* input: one scroll or swipe moves exactly one station */
  const firstMove = () => {
    if (state.touched) return;
    state.touched = true;
    $('#scroll-hint').classList.add('gone');
  };
  const step = (dir) => {
    if (state.phase !== 'journey' || !dir) return;
    firstMove();
    goTo(nearestStation() + dir);
  };
  const blocked = (e) => !!e.target.closest?.('.foil, input, textarea, select');

  // A wheel or trackpad gesture is a run of events with no pause longer than 220 ms. Only the first 50 px of a
  // gesture count; the rest of it, including a trackpad's momentum tail, is ignored. A sharp surge on top of a
  // fading tail is a new flick, so it counts as a new gesture once the last step has had time to land.
  const wheel = { acc: 0, last: 0, prev: 0, armed: true, lockUntil: 0 };
  addEventListener('wheel', (e) => {
    if (blocked(e)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
    const dy = e.deltaY * unit;
    if (state.phase === 'sealed') { if (dy > 20) openEnvelope(); return; }
    const now = performance.now(), mag = Math.abs(dy);
    // nothing counts until the camera has arrived at the station it is heading for
    if (Math.abs(state.target - state.p) > 0.3) { wheel.armed = false; wheel.last = now; wheel.prev = mag; return; }
    const fresh = now - wheel.last > 220 || (now > wheel.lockUntil && mag > 30 && mag > wheel.prev * 2.5);
    wheel.last = now; wheel.prev = mag;
    if (fresh) { wheel.acc = 0; wheel.armed = true; }
    if (!wheel.armed) return;
    wheel.acc += dy;
    if (Math.abs(wheel.acc) >= 50) {
      wheel.armed = false;
      wheel.lockUntil = now + 700;
      step(Math.sign(wheel.acc));
    }
  }, { passive: false });

  // A swipe pulls the camera a little way as the finger moves, then on release either carries on to the next
  // station or settles back, however hard the flick.
  let drag = null;
  addEventListener('touchstart', (e) => {
    if (blocked(e) || e.touches.length > 1) { drag = null; return; }
    drag = { y0: e.touches[0].clientY, t0: performance.now(), dy: 0, from: nearestStation() };
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!drag) return;
    drag.dy = drag.y0 - e.touches[0].clientY;
    if (state.phase === 'sealed') {
      if (drag.dy > 40) { drag = null; openEnvelope(); }
      return;
    }
    if (state.phase !== 'journey' || reduced) return;
    const pull = Math.max(-0.4, Math.min(0.4, drag.dy * 0.0035));
    state.target = Math.max(stationIndex(0), Math.min(LAST, stationIndex(drag.from) + pull));
  }, { passive: true });
  const endDrag = () => {
    if (!drag) return;
    const { dy, t0, from } = drag;
    drag = null;
    if (state.phase !== 'journey') return;
    const flick = Math.abs(dy) > 18 && Math.abs(dy) / (performance.now() - t0) > 0.35;
    const dir = Math.abs(dy) > 50 || flick ? Math.sign(dy) : 0;
    if (dir) { firstMove(); goTo(from + dir); } else if (!reduced) goTo(from);
  };
  addEventListener('touchend', endDrag);
  addEventListener('touchcancel', endDrag);

  addEventListener('keydown', (e) => {
    if (state.phase !== 'journey') return;
    const onControl = e.target.closest?.('button, a, input, textarea, select');
    const next = ['ArrowDown', 'PageDown', 'ArrowRight'].includes(e.key) || (e.key === ' ' && !onControl);
    const prev = ['ArrowUp', 'PageUp', 'ArrowLeft'].includes(e.key);
    if (next || prev || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      firstMove();
      if (e.key === 'Home') goTo(0);
      else if (e.key === 'End') goTo(STATIONS.length - 1);
      else goTo(nearestStation() + (next ? 1 : -1));
    }
  });

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
  });
  addEventListener('resize', () => { clearTimeout(layout.t); layout.t = setTimeout(layout, 120); });

  /* frame loop */
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dirV = new THREE.Vector3();
  const timer = new THREE.Timer();
  timer.connect?.(document);
  let shown = false;

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();
    if (document.hidden || (sideways.matches && !warming)) return;

    if (state.phase === 'journey' && !reduced) {
      const diff = state.target - state.p;
      // ease in on the station, but finish the last few millimetres at a gentle constant pace instead of
      // creeping for seconds: every frame the camera moves, the browser repaints the cards at a new size
      const max = dt * 3.2, min = dt * 0.12;
      const step = Math.sign(diff) * Math.min(max, Math.max(min, Math.abs(diff) * (1 - Math.exp(-dt * 2.6))));
      state.p = Math.abs(diff) <= min ? state.target : state.p + step;
    }
    const st = Math.max(0, Math.min(STATIONS.length - 1, Math.round((state.p - 1) / 2)));
    if (state.phase === 'journey' && !warming) {
      setCurrent(st);
      // the map is a heavy embed: fetch it only while the camera is standing still, next to or at the venue
      if (state.p === state.target && Math.abs(st - VENUE) <= 1) loadMap();
    }

    pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 3));
    const u = Math.max(0, Math.min(1, state.p / (N - 1)));
    camCurve.getPoint(u, camPos);
    lookCurve.getPoint(u, lookAt);
    if (state.phase !== 'sealed') {
      dirV.subVectors(lookAt, camPos).normalize();
      right.crossVectors(dirV, up).normalize();
      const k = reduced ? 0 : 1;
      camPos.addScaledVector(right, pointerSmooth.x * 0.16 * k).addScaledVector(up, pointerSmooth.y * 0.09 * k + Math.sin(t * 0.7) * 0.015 * k);
      lookAt.addScaledVector(right, pointerSmooth.x * 0.08 * k);
    }
    camera.position.copy(camPos);
    camera.lookAt(lookAt);

    if (state.phase !== 'journey' && envelope.seal !== undefined) envelope.update(t, dt, pointerSmooth);
    world.update(t, dt, camera);
    cards.update(state.p, camera);

    renderer.render(scene, camera);
    css.render(scene, camera);
    if (!shown && !warming) { shown = true; requestAnimationFrame(() => body.classList.remove('is-loading')); }
  }

  // The first time a browser draws each card (and each 3D material) it does one-off setup work that can stall a
  // phone for a second or more, mid-journey. Visit every station for a couple of frames behind the loader so all
  // of that is paid before anything moves.
  async function warmUp() {
    const keep = { p: state.p, target: state.target };
    body.classList.add('warming');
    const frames = (n) => new Promise((r) => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
    // stay at a station until the browser has caught up: two quick frames in a row, or 1.2 s at most
    const settled = () => new Promise((r) => {
      let last = performance.now(), quick = 0, n = 0;
      const t0 = last;
      const f = (now) => {
        quick = now - last < 45 && n > 1 ? quick + 1 : 0;
        last = now; n++;
        if (quick >= 2 || now - t0 > 1200) r(now - t0); else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    window.__warm = [];
    // build every material's shader now, including ones that only appear later (opening glow, far stations)
    try {
      await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 4000))]);
    } catch { /* compiled on first use instead */ }
    window.__warm.push(Math.round(await settled()));
    const t0 = performance.now();
    for (let i = 0; i < STATIONS.length && performance.now() - t0 < 6000; i++) {
      state.p = state.target = stationIndex(i);
      window.__warm.push(Math.round(await settled()));
    }
    state.p = keep.p; state.target = keep.target;
    await frames(1);
    body.classList.remove('warming');
    warming = false;
  }

  layout();
  // deep link straight to a station, e.g. ?s=venue (skips the envelope)
  const jump = STATIONS.findIndex((s) => s.key === params.get('s'));
  if (jump >= 0) {
    state.phase = 'journey';
    envelope.dispose();
    $('#gate').hidden = true;
    $('#beads').hidden = false;
    body.classList.add('opened');
    state.p = state.target = stationIndex(jump);
    state.touched = true;
    offerMusic();
  }
  renderer.setAnimationLoop(frame);
  await warmUp();
  if (params.has('open') && jump < 0) setTimeout(openEnvelope, 600);

  window.__invite = { state, goTo, camera, scene, renderer };
}

start().catch((err) => {
  console.error(err);
  flatMode();
});
