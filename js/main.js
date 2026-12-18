import * as THREE from 'three';
import { CSS3DRenderer } from 'three/addons/CSS3DRenderer.js';
import { buildWorld, LAYOUT, bayZ } from './world.js';
import { Envelope } from './envelope.js';
import { initCardBehaviours, placeCards, loadMap } from './cards.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const START = new THREE.Vector3(0, 2.7, 16);
const L = LAYOUT.cardInset;
const STATIONS = [
  { key: 'hero', pos: [0, 4.75, LAYOUT.gateZ + 0.3], yaw: 0, dist: 10.5, camDy: -1.35, fill: 0.84, fillH: 0.55, maxW: 4.9 },
  { key: 'invite', pos: [-L, 2.95, bayZ(2)], yaw: Math.PI / 2, dist: 4.3, fill: 0.86, fillH: 0.86, maxW: 2.6, chains: true },
  { key: 'memory', pos: [L, 3.0, bayZ(5)], yaw: -Math.PI / 2, dist: 4.3, fill: 0.84, fillH: 0.6, maxW: 2.6, chains: true },
  { key: 'date', pos: [0, 2.6, -44], yaw: 0, dist: 4.3, fill: 0.88, fillH: 0.8, maxW: 3.0, after: { x: 0, dy: 1.7 } },
  { key: 'countdown', pos: [-L, 3.0, bayZ(10)], yaw: Math.PI / 2, dist: 4.3, fill: 0.88, fillH: 0.6, maxW: 2.6, chains: true },
  { key: 'venue', pos: [L, 2.95, bayZ(13)], yaw: -Math.PI / 2, dist: 4.3, fill: 0.86, fillH: 0.86, maxW: 2.6, chains: true },
  { key: 'dua', pos: [0, 3.3, -82], yaw: 0, dist: 4.8, fill: 0.86, fillH: 0.7, maxW: 3.5, after: { x: 3.4, dy: 0.3 } },
  { key: 'final', pos: [0, 3.0, LAYOUT.pavilionZ + 0.9], yaw: 0, dist: 5.0, fill: 0.86, fillH: 0.84, maxW: 2.9 },
];
const stationIndex = (i) => 1 + 2 * i;
const LAST = stationIndex(STATIONS.length - 1);

function fontsReady() {
  const wait = Promise.all([
    document.fonts.load('500 40px "Markazi Text"', '\uFDFD'),
    document.fonts.load('40px "Pinyon Script"'),
    document.fonts.load('20px "Cormorant Garamond"'),
    document.fonts.load('italic 20px "Cormorant Garamond"'),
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
  $('#open-btn').addEventListener('click', () => body.classList.add('opened'), { once: true });
}

/* ---------------- 3D ---------------- */

async function start() {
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

  const state = { phase: 'sealed', p: 0, target: 0, dir: 1, touched: false };
  const pointer = new THREE.Vector2(), pointerSmooth = new THREE.Vector2();

  const behaviours = initCardBehaviours({
    onDateRevealed: () => {
      const it = cards.items[3];
      world.burst(it.anchor.clone().add(new THREE.Vector3(0, 0.4, 0.3)), { count: 220, speed: 2.1, spread: 1.2, up: 0.7 });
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
    if (Math.abs(i - VENUE) <= 1) loadMap();
  };

  function goTo(i) {
    if (state.phase !== 'journey') return;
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
    if (state.phase !== 'sealed') return;
    state.phase = 'opening';
    body.classList.add('opening');
    const bgm = $('#bgm');
    bgm.volume = 0.6;
    bgm.play().then(() => {
      const m = $('#music');
      m.hidden = false; m.setAttribute('aria-pressed', 'true'); m.setAttribute('aria-label', 'Pause music');
    }).catch(() => {});
    const tl = envelope.open({ reduced });
    const fly = { p: 0 };
    tl.to(fly, {
      p: stationIndex(0), duration: reduced ? 0.8 : 3.1, ease: 'power2.inOut',
      onUpdate: () => { state.p = state.target = fly.p; },
    }, reduced ? 0.3 : 1.0);
    if (!reduced) tl.to(renderer, { toneMappingExposure: 1.22, duration: 0.7, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.5);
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

  $('#music').addEventListener('click', () => {
    const bgm = $('#bgm'), m = $('#music');
    if (bgm.paused) { bgm.play(); m.setAttribute('aria-pressed', 'true'); m.setAttribute('aria-label', 'Pause music'); }
    else { bgm.pause(); m.setAttribute('aria-pressed', 'false'); m.setAttribute('aria-label', 'Play music'); }
  });

  /* input */
  let snapTimer = 0;
  const firstMove = () => {
    if (state.touched) return;
    state.touched = true;
    $('#scroll-hint').classList.add('gone');
  };
  function nudge(delta) {
    if (state.phase !== 'journey') return;
    if (reduced) {
      if (Math.abs(delta) < 0.25 || nudge.lock) return;
      nudge.lock = true; setTimeout(() => (nudge.lock = false), 700);
      firstMove();
      return goTo(nearestStation() + Math.sign(delta));
    }
    firstMove();
    state.dir = Math.sign(delta) || state.dir;
    state.target = Math.max(stationIndex(0), Math.min(LAST, state.target + delta));
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snap, 170);
  }
  function snap() {
    const s = (state.target - 1) / 2;
    const fl = Math.floor(s), fr = s - fl;
    if (fr < 0.001) return;
    const i = state.dir > 0 ? (fr > 0.16 ? fl + 1 : fl) : (fr < 0.84 ? fl : fl + 1);
    goTo(i);
  }
  const blocked = (e) => !!e.target.closest?.('.foil, input, textarea, select');

  addEventListener('wheel', (e) => {
    if (blocked(e)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
    const dy = e.deltaY * unit;
    if (state.phase === 'sealed') { if (dy > 20) openEnvelope(); return; }
    nudge(Math.max(-1.2, Math.min(1.2, dy * 0.0042)));
  }, { passive: false });

  let touchY = null, touchStartY = 0;
  addEventListener('touchstart', (e) => {
    if (blocked(e)) { touchY = null; return; }
    touchY = touchStartY = e.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (touchY === null) return;
    const y = e.touches[0].clientY;
    if (state.phase === 'sealed') {
      if (touchStartY - y > 40) { touchY = null; openEnvelope(); }
      return;
    }
    nudge((touchY - y) * 0.0085);
    touchY = y;
  }, { passive: true });
  addEventListener('touchend', () => { if (touchY !== null && state.phase === 'journey' && !reduced) { clearTimeout(snapTimer); snap(); } touchY = null; });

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
    if (document.hidden) return;

    if (state.phase === 'journey' && !reduced) {
      const diff = state.target - state.p;
      let step = diff * (1 - Math.exp(-dt * 2.6));
      const max = dt * 3.2;
      step = Math.max(-max, Math.min(max, step));
      state.p = Math.abs(diff) < 1e-4 ? state.target : state.p + step;
    }
    const st = Math.max(0, Math.min(STATIONS.length - 1, Math.round((state.p - 1) / 2)));
    if (state.phase === 'journey') setCurrent(st);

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
    if (!shown) { shown = true; requestAnimationFrame(() => body.classList.remove('is-loading')); }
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
  }
  renderer.setAnimationLoop(frame);
  if (params.has('open') && jump < 0) setTimeout(openEnvelope, 600);

  window.__invite = { state, goTo, camera, scene, renderer };
}

start().catch((err) => {
  console.error(err);
  flatMode();
});
