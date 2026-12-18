// Watercolour-style florals for the Welcome slide: a gold ring that draws itself around the names, two vintage
// bouquets of cream and dusty-pink peonies, roses and white blossoms that bloom on it, and a few butterflies.
// Everything is plain SVG so it works in the 3D page and in the flat fallback alike.

let uid = 0;

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function radial(defs, stops, cx, cy, r) {
  const id = `fl${uid++}`;
  defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops
    .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`);
  return `url(#${id})`;
}

// a rounded petal pointing up from (0,0), length l, half-width w; `tip` > 0 makes it pointed
function petalPath(l, w, tip = 0) {
  const t = l * (1 + tip * 0.08);
  return `M0 0C${-w * 0.9} ${-l * 0.28} ${-w * 1.15} ${-l * 0.78} ${-w * (0.45 - tip * 0.3)} ${-l * 0.97}`
    + `Q0 ${-t * 1.06} ${w * (0.45 - tip * 0.3)} ${-l * 0.97}C${w * 1.15} ${-l * 0.78} ${w * 0.9} ${-l * 0.28} 0 0Z`;
}

function flower(defs, x, y, r, kind, seed) {
  const rnd = rand(seed);
  const pal = {
    peony: [[0, '#B8616A'], [0.35, '#D6939A'], [0.75, '#EDC6C3'], [1, '#F8E4DF']],
    blush: [[0, '#C98E86'], [0.4, '#E4B9AE'], [0.8, '#F4DDD3'], [1, '#FBEFE8']],
    cream: [[0, '#D9B98C'], [0.35, '#EBD6B4'], [0.75, '#F6EAD6'], [1, '#FFF9EE']],
    dahlia: [[0, '#C9746A'], [0.35, '#E3A497'], [0.75, '#F3D0C4'], [1, '#FCEDE6']],
  }[kind];
  const fill = radial(defs, pal, 0, 0, r * 1.05);
  const rings = kind === 'dahlia'
    ? [[16, 1, 0.16, 1], [13, 0.78, 0.17, 1], [10, 0.56, 0.2, 1], [7, 0.36, 0.25, 0.6]]
    : [[9, 1, 0.42, 0], [8, 0.8, 0.42, 0], [7, 0.6, 0.45, 0], [6, 0.4, 0.5, 0]];
  let out = '';
  rings.forEach(([n, lk, wk, tip], ri) => {
    const off = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = (off + (i / n) * Math.PI * 2) * (180 / Math.PI);
      const l = r * lk * (0.92 + rnd() * 0.12);
      const w = r * wk * (0.9 + rnd() * 0.2) * (kind === 'dahlia' ? 1 : 1.1);
      out += `<path d="${petalPath(l, w, tip)}" transform="rotate(${a.toFixed(1)})" fill="${fill}"`
        + ` stroke="rgba(255,255,255,${0.35 + ri * 0.1})" stroke-width="${(r * 0.012).toFixed(2)}"/>`;
    }
  });
  // centre
  if (kind === 'dahlia') {
    out += `<circle r="${r * 0.14}" fill="#E8A24A"/>`;
    for (let i = 0; i < 14; i++) {
      const a = rnd() * 6.28, d = rnd() * r * 0.12;
      out += `<circle cx="${(Math.cos(a) * d).toFixed(1)}" cy="${(Math.sin(a) * d).toFixed(1)}" r="${(r * 0.022).toFixed(2)}" fill="#9C5A1E"/>`;
    }
  } else {
    const heart = kind === 'cream' ? [[0, '#C79A5E'], [1, '#EBD3A8']] : [[0, '#A9505C'], [1, '#DDA0A2']];
    out += `<circle r="${r * 0.2}" fill="${radial(defs, heart, 0, 0, r * 0.2)}"/>`;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + rnd();
      out += `<circle cx="${(Math.cos(a) * r * 0.11).toFixed(1)}" cy="${(Math.sin(a) * r * 0.11).toFixed(1)}" r="${(r * 0.03).toFixed(2)}" fill="#F3C56A"/>`;
    }
  }
  return `<g transform="translate(${x} ${y}) scale(1 .86)"><g class="bloom">${out}</g></g>`;
}

function leaf(defs, x, y, len, angle, delay, tone = 0) {
  const w = len * 0.26;
  const fill = radial(defs, tone
    ? [[0, '#7D8F6C'], [1, '#C3CCAE']]
    : [[0, '#66795A'], [1, '#AEBB97']], 0, -len * 0.3, len);
  return `<g transform="translate(${x} ${y}) rotate(${angle})"><g class="grow" style="--d:${delay}s">`
    + `<path d="M0 0Q${w} ${-len * 0.42} 0 ${-len}Q${-w} ${-len * 0.42} 0 0Z" fill="${fill}"/>`
    + `<path d="M0 0L0 ${-len * 0.92}" stroke="rgba(240,246,226,.7)" stroke-width="${len * 0.02}"/></g></g>`;
}

function sprig(x, y, angle, delay) {
  let out = `<g transform="translate(${x} ${y}) rotate(${angle})"><g class="grow" style="--d:${delay}s">`
    + '<path d="M0 0C2 -10 -2 -22 1 -34" fill="none" stroke="#B89A55" stroke-width="1.1"/>';
  for (const [dx, dy, r] of [[1, -34, 2.6], [-4, -24, 2], [4, -16, 2], [-3, -9, 1.6]]) {
    out += `<circle cx="${dx}" cy="${dy}" r="${r}" fill="#FFF7EC" stroke="#D7B97A" stroke-width=".7"/>`;
  }
  return out + '</g></g>';
}

/** Fill the Welcome slide's wreath SVG (viewBox -30 -10 460 440, ring centred at 200,190). */
export function drawWreath(svg) {
  if (!svg || svg.dataset.drawn) return;
  svg.dataset.drawn = '1';
  const defs = [];
  const cx = 200, cy = 190, R = 172;
  let body = '';
  body += `<circle class="ring" cx="${cx}" cy="${cy}" r="${R}" pathLength="1" fill="none" stroke="url(#wreathGold)" stroke-width="2.2"/>`;
  body += `<circle class="ring ring2" cx="${cx}" cy="${cy}" r="${R - 7}" pathLength="1" fill="none" stroke="url(#wreathGold)" stroke-width=".8" opacity=".75"/>`;

  // two corner bouquets on the lower ring, as in the reference: leaves and sprigs fanning out, a trailing vine,
  // and peonies, roses and small white blossoms clustered over the gold line
  const bouquet = (ang, side, seedBase, dBase) => {
    const bx = cx + Math.cos(ang) * R, by = cy + Math.sin(ang) * R;
    let g = '';
    for (let i = 0; i < 11; i++) {
      const spread = -70 + i * 15 + side * 20;
      const len = 30 + ((i * 37) % 17);
      g += leaf(defs, (bx + Math.cos((spread - 90) * Math.PI / 180) * 18).toFixed(1),
        (by + Math.sin((spread - 90) * Math.PI / 180) * 18).toFixed(1), len, spread.toFixed(1), (dBase - 0.3 + i * 0.04).toFixed(2), i % 2);
    }
    g += sprig(bx - side * 34, by - 34, -side * 40, dBase + 0.3);
    g += sprig(bx + side * 30, by - 40, side * 30, dBase + 0.35);
    // trailing vine hanging below the bouquet
    let vine = `M${bx} ${by + 10}`;
    for (let k = 1; k <= 4; k++) vine += ` Q${bx + side * (k % 2 ? 14 : -6)} ${by + 10 + k * 16 - 8} ${bx + side * 4 * k} ${by + 10 + k * 16}`;
    g += `<g class="vine" style="--d:${dBase + 0.2}s"><path d="${vine}" fill="none" stroke="#7D8F6C" stroke-width="1.1"/>`;
    for (let k = 1; k <= 4; k++) {
      const vx = bx + side * 4 * k, vy = by + 10 + k * 16;
      g += `<ellipse cx="${vx + side * 5}" cy="${vy - 3}" rx="5" ry="2.4" transform="rotate(${side * 35} ${vx} ${vy})" fill="#9DAA86"/>`;
    }
    g += `<circle cx="${bx + side * 16}" cy="${by + 76}" r="3.2" fill="#E7B9B1"/></g>`;
    const fl = [
      [bx - side * 26, by - 8, 30, 'cream', seedBase, dBase],
      [bx + side * 22, by - 14, 34, side < 0 ? 'blush' : 'peony', seedBase + 1, dBase + 0.12],
      [bx + side * 2, by + 18, 24, 'dahlia', seedBase + 2, dBase + 0.22],
    ];
    for (const [x, y, r, kind, seed, d] of fl) g += `<g style="--d:${d}s" class="bloom-wrap">${flower(defs, x, y, r, kind, seed)}</g>`;
    for (const [dx, dy, d] of [[-side * 50, 8, 0.4], [side * 48, 10, 0.45], [side * 6, -32, 0.5], [-side * 20, 30, 0.55]]) {
      g += `<g style="--d:${(dBase + d).toFixed(2)}s" class="bloom-wrap"><g transform="translate(${bx + dx} ${by + dy})"><g class="bloom">`;
      for (let i = 0; i < 5; i++) g += `<ellipse cx="0" cy="-5" rx="3.6" ry="5.6" transform="rotate(${i * 72})" fill="#FFFDF8" stroke="#E6CFC4" stroke-width=".6"/>`;
      g += '<circle r="2.2" fill="#E2B862"/></g></g></g>';
    }
    // a couple of rosebuds
    for (const [dx, dy] of [[-side * 40, -30], [side * 52, -22]]) {
      g += `<g style="--d:${(dBase + 0.6).toFixed(2)}s" class="bloom-wrap"><g transform="translate(${bx + dx} ${by + dy})"><g class="bloom">`
        + '<path d="M0 6C-5 2 -5 -5 0 -8C5 -5 5 2 0 6Z" fill="#D9A3A0"/><path d="M-4 5Q0 9 4 5L0 2Z" fill="#8C9C77"/></g></g></g>';
    }
    return g;
  };
  body += bouquet(Math.PI * 0.74, -1, 21, 1.0);
  body += bouquet(Math.PI * 0.26, 1, 31, 1.25);

  svg.innerHTML = `<defs>
      <linearGradient id="wreathGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#A47F3B"/><stop offset=".45" stop-color="#E2C47E"/><stop offset=".7" stop-color="#B08A43"/><stop offset="1" stop-color="#8E6A2C"/>
      </linearGradient>${defs.join('')}</defs>${body}`;
}

const BUTTERFLY_COLOURS = [['#3E8FC9', '#9FD3F2'], ['#E07A3F', '#F7C58A'], ['#7C6AC9', '#C7B8F2']];

/** A few butterflies that flutter around the wreath. */
export function addButterflies(host, count = 3) {
  if (!host || host.querySelector('.butterfly')) return;
  for (let i = 0; i < count; i++) {
    const [a, b] = BUTTERFLY_COLOURS[i % BUTTERFLY_COLOURS.length];
    const el = document.createElement('span');
    el.className = `butterfly b${i}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<svg viewBox="-20 -16 40 32"><defs><linearGradient id="bf${i}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
      <g class="wing l"><path d="M0 0C-6 -14 -20 -16 -18 -4C-17 2 -8 2 0 0Z" fill="url(#bf${i})"/><path d="M0 1C-4 4 -14 9 -11 13C-8 15 -2 8 0 1Z" fill="url(#bf${i})" opacity=".85"/></g>
      <g class="wing r"><path d="M0 0C6 -14 20 -16 18 -4C17 2 8 2 0 0Z" fill="url(#bf${i})"/><path d="M0 1C4 4 14 9 11 13C8 15 2 8 0 1Z" fill="url(#bf${i})" opacity=".85"/></g>
      <path d="M0 -6L0 9" stroke="#3B2A1C" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    host.appendChild(el);
  }
}

export function initFlorals() {
  drawWreath(document.querySelector('.hero-wreath .wreath'));
  addButterflies(document.querySelector('.hero-wreath'));
}

const TOSS_KINDS = ['peony', 'blush', 'cream', 'dahlia', 'blossom', 'petal', 'petal', 'bud'];

function tossItem(kind, seed) {
  const defs = [];
  let g;
  if (kind === 'blossom') {
    g = '';
    for (let i = 0; i < 5; i++) g += `<ellipse cx="0" cy="-16" rx="11" ry="17" transform="rotate(${i * 72})" fill="#FFFDF8" stroke="#E6CFC4" stroke-width="1.2"/>`;
    g += '<circle r="7" fill="#E2B862"/>';
  } else if (kind === 'petal') {
    const col = ['#F2CFCB', '#F8E6D6', '#E7B4B0', '#FFF6EA'][seed % 4];
    g = `<path d="M0 30C-26 10 -24 -24 0 -32C24 -24 26 10 0 30Z" fill="${col}" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/>`;
  } else if (kind === 'bud') {
    g = '<path d="M0 22C-16 8 -15 -16 0 -26C15 -16 16 8 0 22Z" fill="#D9A3A0"/><path d="M-13 18Q0 32 13 18L0 8Z" fill="#8C9C77"/>'
      + '<path d="M0 24L0 46" stroke="#7D8F6C" stroke-width="3"/>';
  } else {
    g = flower(defs, 0, 0, 40, kind, seed).replace('<g class="bloom">', '<g>');
  }
  return `<svg viewBox="-50 -50 100 100"><defs>${defs.join('')}</defs>${g}</svg>`;
}

/** Throw a shower of flowers and petals out from the middle of the screen, as when the envelope opens. */
export function throwFlowers(count = 34) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'flower-toss';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const rnd = rand(Date.now() % 100000);
  const W = innerWidth, H = innerHeight;
  const unit = Math.min(W, H);
  let longest = 0;
  for (let i = 0; i < count; i++) {
    const kind = TOSS_KINDS[i % TOSS_KINDS.length];
    const el = document.createElement('span');
    const size = unit * (kind === 'petal' ? 0.06 + rnd() * 0.04 : 0.11 + rnd() * 0.08);
    el.style.width = el.style.height = `${size}px`;
    el.innerHTML = tossItem(kind, i * 7 + 3);
    layer.appendChild(el);
    // thrown up and out from the centre, then falling past the bottom of the screen
    const ang = -Math.PI / 2 + (rnd() - 0.5) * Math.PI * 1.5;
    const reach = unit * (0.35 + rnd() * 0.45);
    const px = Math.cos(ang) * reach, py = Math.sin(ang) * reach;
    const endX = px * 1.35 + (rnd() - 0.5) * unit * 0.2;
    const endY = H * 0.75 + rnd() * H * 0.3;
    const spin = (rnd() - 0.5) * 900;
    const dur = 2600 + rnd() * 1500;
    const delay = rnd() * 260;
    longest = Math.max(longest, dur + delay);
    el.animate([
      { transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 0 },
      { transform: `translate(calc(-50% + ${px * 0.6}px), calc(-50% + ${py * 0.6}px)) scale(1) rotate(${spin * 0.25}deg)`, opacity: 1, offset: 0.18 },
      { transform: `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) scale(1) rotate(${spin * 0.45}deg)`, opacity: 1, offset: 0.36 },
      { transform: `translate(calc(-50% + ${endX}px), calc(-50% + ${endY}px)) scale(.9) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: dur, delay, easing: 'cubic-bezier(.25, .6, .45, 1)', fill: 'both' });
  }
  setTimeout(() => layer.remove(), longest + 200);
}
