// Invitation cards: real HTML placed in the 3D courtyard, plus their interactive parts.
import * as THREE from 'three';
import { CSS3DObject } from 'three/addons/CSS3DRenderer.js';
import { archCardPath } from './arch.js';
import { primeAudio } from './fireworks.js';

export const EVENT = {
  title: 'Mehfil-e-Mangni of Owaisuddin & Rumaisa',
  start: '2027-01-07T21:00:00+05:30',
  startUTC: '20270107T153000Z',
  endUTC: '20270107T183000Z',
  location: 'Rhodium 7 Convention Hall, Pillar No. 245, Rajendra Nagar, Hyderabad',
  details: 'With the blessings of Allah, you are cordially invited to the Mehfil-e-Mangni of Mohammed Owaisuddin and Rumaisa Ali.',
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const SVGNS = 'http://www.w3.org/2000/svg';

/* ---------------- shared decoration ---------------- */

function drawArchFrame(card) {
  const svg = card.querySelector('.arch-frame');
  const w = card.offsetWidth, h = card.offsetHeight;
  if (!w || !h || (svg.dataset.w === String(w) && svg.dataset.h === String(h))) return;
  svg.dataset.w = w; svg.dataset.h = h;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  svg.innerHTML = `
    <defs>
      <linearGradient id="archGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#A47F3B"/><stop offset=".5" stop-color="#D9B972"/><stop offset="1" stop-color="#9A7533"/>
      </linearGradient>
      <radialGradient id="archPaper" cx=".5" cy=".15" r=".9">
        <stop offset="0" stop-color="#FFFEFB"/><stop offset=".7" stop-color="#FBF7EF"/><stop offset="1" stop-color="#F3EBDD"/>
      </radialGradient>
    </defs>
    <path d="${archCardPath(w, h, 0)}" fill="url(#archPaper)"/>
    <path d="${archCardPath(w, h, 10)}" fill="none" stroke="url(#archGold)" stroke-width="1.3"/>
    <path d="${archCardPath(w, h, 15)}" fill="none" stroke="url(#archGold)" stroke-width=".6" opacity=".7"/>`;
  const crown = document.createElementNS(SVGNS, 'path');
  const cx = w / 2, cy = 4;
  crown.setAttribute('d', `M${cx} ${cy - 3} l3 6 l6 3 l-6 3 l-3 6 l-3 -6 l-6 -3 l6 -3 z`);
  crown.setAttribute('fill', 'url(#archGold)');
  svg.appendChild(crown);
}

function addCorners() {
  for (const p of document.querySelectorAll('.paper')) {
    if (p.querySelector('.corners')) continue;
    const c = document.createElement('span');
    c.className = 'corners';
    c.setAttribute('aria-hidden', 'true');
    p.prepend(c);
  }
}

/* ---------------- scratch to reveal ---------------- */

function paintFoil(cv) {
  const g = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#B38B44'); grad.addColorStop(0.35, '#E8CF8F'); grad.addColorStop(0.5, '#F7E7B6');
  grad.addColorStop(0.65, '#D2B068'); grad.addColorStop(1, '#A47D38');
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // fine diamond lattice pressed into the foil
  g.strokeStyle = 'rgba(255, 248, 225, 0.35)'; g.lineWidth = 1;
  for (let i = -h; i < w + h; i += 14) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
    g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
  }
  g.fillStyle = 'rgba(255, 252, 238, 0.9)';
  g.font = `${Math.round(h * 0.2)}px serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('\u2726', w / 2, h / 2);
}

// Each tile gives way after three scratches or taps. Every stroke also sweeps a band of foil away, so the
// progress shows however short the scratch was: the first clears the top, the second the bottom, and the
// third lifts the rest. Scratching most of a tile clean by hand reveals it too.
const BANDS = [0.2, 0.8];

function setupScratch(section, onAllRevealed) {
  const tiles = [...section.querySelectorAll('.tile')];
  let done = 0;
  const finish = () => {
    section.classList.add('revealed');
    section.querySelector('#date-hint').textContent = 'In sha Allah, we will see you there';
    onAllRevealed?.();
  };
  const reveal = (tile) => {
    if (tile.classList.contains('scratched')) return;
    tile.classList.add('scratched');
    if (++done === tiles.length) finish();
  };
  for (const tile of tiles) {
    const cv = tile.querySelector('.foil');
    cv.width = 176; cv.height = 192;
    const g = cv.getContext('2d', { willReadFrequently: true });
    paintFoil(cv);
    let drawing = false, last = null, n = 0, strokes = 0;
    const at = (e) => ({ x: (e.offsetX * cv.width) / (cv.clientWidth || 88), y: (e.offsetY * cv.height) / (cv.clientHeight || 96) });
    const cut = (a, b, width = 50) => {
      g.globalCompositeOperation = 'destination-out';
      g.lineCap = 'round'; g.lineWidth = width;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    };
    const sweep = (k) => {
      const y = BANDS[k] * cv.height, t0 = performance.now();
      const wave = (x) => ({ x, y: y + Math.sin(x * 0.08 + k * 2.4) * 8 });
      let x0 = -24;
      const run = (now) => {
        const t = Math.min(1, (now - t0) / 280);
        const x1 = -24 + (1 - (1 - t) * (1 - t)) * (cv.width + 48);
        for (let x = x0; x < x1; x += 5) cut(wave(x), wave(Math.min(x + 5, x1)), 72);
        x0 = x1;
        if (t < 1) requestAnimationFrame(run);
      };
      requestAnimationFrame(run);
    };
    const check = () => {
      const data = g.getImageData(0, 0, cv.width, cv.height).data;
      let clear = 0, total = 0;
      for (let i = 3; i < data.length; i += 4 * 9) { total++; if (data[i] < 40) clear++; }
      if (clear / total > 0.6) reveal(tile);
    };
    cv.addEventListener('pointerdown', (e) => {
      primeAudio();
      drawing = true; last = at(e); cut(last, last, 58);
      cv.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = at(e); cut(last, p); last = p;
      if (++n % 5 === 0) check();
    });
    const stop = () => {
      if (!drawing) return;
      drawing = false;
      if (++strokes >= 3) return reveal(tile);
      sweep(strokes - 1);
      check();
    };
    cv.addEventListener('pointerup', stop);
    cv.addEventListener('pointercancel', stop);
  }
  section.querySelector('.reveal-all').addEventListener('click', () => { primeAudio(); tiles.forEach(reveal); });
}

/* ---------------- countdown ---------------- */

function setupCountdown(section) {
  const target = Date.parse(EVENT.start);
  const out = Object.fromEntries([...section.querySelectorAll('[data-u]')].map((el) => [el.dataset.u, el]));
  const timer = section.querySelector('.count');
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => {
    const d = target - Date.now();
    if (d <= 0) {
      timer.classList.add('arrived');
      timer.innerHTML = '<p class="arrived-text">Alhamdulillah, the day is here</p>';
      return false;
    }
    const days = Math.floor(d / 864e5), hours = Math.floor((d / 36e5) % 24);
    const mins = Math.floor((d / 6e4) % 60), secs = Math.floor((d / 1e3) % 60);
    out.d.textContent = pad(days); out.h.textContent = pad(hours);
    out.m.textContent = pad(mins); out.s.textContent = pad(secs);
    timer.setAttribute('aria-label', `${days} days, ${hours} hours and ${mins} minutes to go`);
    return true;
  };
  if (tick()) { const id = setInterval(() => { if (!tick()) clearInterval(id); }, 1000); }
}

/* ---------------- actions ---------------- */

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.id);
  toast.id = setTimeout(() => t.classList.remove('show'), 2600);
}

function setupActions({ onReplay }) {
  const cal = document.getElementById('cal-btn');
  const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  if (apple) {
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mehfil-e-Mangni//Invitation//EN', 'BEGIN:VEVENT',
      'UID:mehfil-e-mangni-20270107-owaisuddin-rumaisa', 'DTSTAMP:20261218T000000Z',
      `DTSTART:${EVENT.startUTC}`, `DTEND:${EVENT.endUTC}`,
      `SUMMARY:${EVENT.title}`, `LOCATION:${EVENT.location.replace(/,/g, '\\,')}`,
      `DESCRIPTION:${EVENT.details.replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    cal.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    cal.download = 'mehfil-e-mangni.ics';
  } else {
    const q = new URLSearchParams({
      action: 'TEMPLATE', text: EVENT.title, dates: `${EVENT.startUTC}/${EVENT.endUTC}`,
      location: EVENT.location, details: EVENT.details,
    });
    cal.href = `https://calendar.google.com/calendar/render?${q}`;
    cal.target = '_blank'; cal.rel = 'noopener';
  }

  const url = location.href.split(/[?#]/)[0];
  document.getElementById('share-btn').addEventListener('click', async () => {
    const data = { title: EVENT.title, text: 'You are invited to the Mehfil-e-Mangni of Owaisuddin & Rumaisa', url };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* dismissed */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); toast('Invitation link copied'); }
    catch { toast(url); }
  });
  document.getElementById('replay-btn').addEventListener('click', () => onReplay?.());
}

/* ---------------- public ---------------- */

export function initCardBehaviours({ onDateRevealed, onReplay }) {
  addCorners();
  const card = document.querySelector('.arch-card');
  drawArchFrame(card);
  setupScratch(document.querySelector('.st-date'), onDateRevealed);
  setupCountdown(document.querySelector('.st-count'));
  setupActions({ onReplay });
  return { redrawArch: () => drawArchFrame(card) };
}

export function loadMap() {
  const map = document.querySelector('.st-venue .map');
  const frame = map?.querySelector('iframe');
  if (frame && !frame.src) frame.src = map.dataset.src;
}

// Place each section in the scene and keep it sized to the viewport.
export function placeCards({ scene, stations, goldMaterial }) {
  const els = [...document.querySelectorAll('.station')];
  const chainGeo = new THREE.CylinderGeometry(0.01, 0.01, 1, 5);
  chainGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE.TorusGeometry(0.035, 0.01, 6, 14);
  const items = els.map((el, i) => {
    const s = stations[i];
    const obj = new CSS3DObject(el);
    obj.position.set(...s.pos);
    obj.rotation.y = s.yaw;
    scene.add(obj);
    const facing = new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    const chains = [];
    if (s.chains) {
      for (let c = 0; c < 2; c++) {
        const chain = new THREE.Mesh(chainGeo, goldMaterial);
        const ring = new THREE.Mesh(ringGeo, goldMaterial);
        ring.rotation.y = s.yaw;
        scene.add(chain, ring);
        chains.push({ chain, ring });
      }
    }
    return { el, obj, s, facing, chains, opacity: -1, anchor: new THREE.Vector3(...s.pos) };
  });

  const tmp = new THREE.Vector3();
  return {
    items,
    layout(camera) {
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      for (const it of items) {
        const { el, obj, s } = it;
        const w = el.offsetWidth || 360, h = el.offsetHeight || 500;
        const Hv = 2 * s.dist * tan, Wv = Hv * camera.aspect;
        const k = Math.min((s.fill * Wv) / w, (s.fillH * Hv) / h, s.maxW / w);
        obj.scale.setScalar(k);
        it.worldW = w * k; it.worldH = h * k;
        if (it.chains.length) {
          const top = s.pos[1] + it.worldH / 2;
          const height = Math.max(0.05, (s.hangFrom ?? 5.25) - top);
          const along = new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
          it.chains.forEach(({ chain, ring }, c) => {
            const off = (c ? 1 : -1) * it.worldW * 0.32;
            chain.position.set(s.pos[0], top + 0.03, s.pos[2]).addScaledVector(along, off);
            chain.scale.set(1, height, 1);
            ring.position.set(s.pos[0], top + 0.02, s.pos[2]).addScaledVector(along, off);
          });
        }
      }
    },
    // Fade each card in as the camera arrives at its station, and out before the camera can pass through it.
    update(p, camera) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const d = Math.abs(p - (1 + 2 * i)) / 2;
        let a = clamp01(1 - (d - 0.1) / 0.32);
        const ahead = tmp.copy(camera.position).sub(it.anchor).dot(it.facing);
        a *= clamp01((ahead - 0.6) / 1.2);
        a = Math.round(a * 100) / 100;
        if (a !== it.opacity) {
          it.opacity = a;
          it.el.style.opacity = a;
          it.obj.visible = a > 0.01;
          it.el.classList.toggle('is-live', a > 0.6);
          for (const { chain, ring } of it.chains) { chain.visible = ring.visible = true; }
        }
      }
    },
  };
}
