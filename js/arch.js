// Mughal arch outlines shared by the 3D colonnade and the arch-shaped paper card.
// All functions return arrays of {x, y} points, y up, x centred on 0.

// A two-centred pointed arch from (-halfW, spring) over the apex (0, spring + rise)
// to (halfW, spring). Returned as a function of t in [0, 1].
function pointedCurve(halfW, spring, rise) {
  const e = (rise * rise - halfW * halfW) / (2 * halfW); // centre offset
  const r = halfW + e;
  const apexAngle = Math.atan2(rise, -e);
  return (t) => {
    const left = t <= 0.5;
    const s = left ? t / 0.5 : (1 - t) / 0.5;
    const a = Math.PI + (apexAngle - Math.PI) * s;
    const x = e + r * Math.cos(a);
    const y = spring + r * Math.sin(a);
    return { x: left ? x : -x, y };
  };
}

// Plain pointed arch with vertical jambs, from (-halfW, base) to (halfW, base).
export function pointedArch({ halfW, spring, rise, base = 0, steps = 32 }) {
  const curve = pointedCurve(halfW, spring, rise);
  const pts = [{ x: -halfW, y: base }];
  for (let i = 0; i <= steps; i++) pts.push(curve(i / steps));
  pts.push({ x: halfW, y: base });
  return pts;
}

// Cusped (multifoil) Mughal arch: the pointed curve is broken into lobes that bulge
// outward, meeting in small cusps. The middle lobe keeps a pointed crown.
export function archOutline({ halfW, spring, rise, lobes = 7, cusp = 0.15, base = 0, steps = 10 }) {
  const curve = pointedCurve(halfW, spring, rise);
  const centre = { x: 0, y: spring };
  const pts = [{ x: -halfW, y: base }, curve(0)];
  const mid = Math.floor(lobes / 2);

  const bulge = (a, b, depth) => {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    if (nx * (mx - centre.x) + ny * (my - centre.y) < 0) { nx = -nx; ny = -ny; }
    const d = Math.hypot(b.x - a.x, b.y - a.y) * depth;
    return { x: mx + nx * d * 2, y: my + ny * d * 2 };
  };
  const quad = (a, c, b) => {
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      pts.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
    }
  };

  for (let k = 0; k < lobes; k++) {
    const a = curve(k / lobes), b = curve((k + 1) / lobes);
    if (lobes % 2 === 1 && k === mid) {
      // pointed crown: two half-lobes meeting slightly above the apex
      const apex = curve(0.5);
      const crown = { x: 0, y: apex.y + Math.hypot(b.x - a.x, b.y - a.y) * cusp * 0.9 };
      quad(a, bulge(a, crown, cusp * 0.7), crown);
      quad(crown, bulge(crown, b, cusp * 0.7), b);
    } else {
      quad(a, bulge(a, b, cusp), b);
    }
  }
  pts.push({ x: halfW, y: base });
  return pts;
}

// SVG path for an arch-topped card of width w and height h (px, y down).
export function archCardPath(w, h, inset = 0, archRatio = 0.62) {
  const halfW = w / 2 - inset;
  const rise = halfW * archRatio;
  // leave room for the crown point that rises a little above the apex
  const spring = h - inset - rise - halfW * 0.07;
  const pts = archOutline({ halfW, spring, rise, lobes: 7, cusp: 0.12, base: inset, steps: 8 });
  const toSvg = (p) => `${(p.x + w / 2).toFixed(2)},${(h - p.y).toFixed(2)}`;
  return 'M' + pts.map(toSvg).join(' L') + ' Z';
}
