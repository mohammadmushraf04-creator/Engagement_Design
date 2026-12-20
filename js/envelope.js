// The opening moment: a full-screen embossed envelope closed with a Bismillah seal.
// Tapping it lights the seal, sends a gold shimmer up through the embossed flowers and lets light leak out
// along the folds. Then the top flap slowly unfolds toward the guest, carrying the seal with it, and the
// side covers and the bottom one follow in turn, each flexing a little like real paper.
import * as THREE from 'three';
import * as T from './textures.js';

// Seconds into the opening timeline at which main.js starts each of its own effects.
export const OPENING = { light: 1.5, fly: 4.0 };

function blobShape(R) {
  const s = new THREE.Shape();
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = R * (1 + 0.035 * Math.sin(a * 7 + 0.4) + 0.025 * Math.sin(a * 11 + 2.1) + 0.015 * Math.sin(a * 17));
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return s;
}

// Split a convex polygon into a fine triangle mesh, so a cover can bend as it swings.
function tessellate(poly, n) {
  const out = [];
  for (let k = 1; k < poly.length - 1; k++) {
    const a = poly[0], b = poly[k], c = poly[k + 1];
    const P = (i, j) => [
      a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / n,
      a[1] + ((b[1] - a[1]) * i + (c[1] - a[1]) * j) / n,
    ];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i; j++) {
        out.push(P(i, j), P(i + 1, j), P(i, j + 1));
        if (j < n - i - 1) out.push(P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
      }
    }
  }
  return out;
}

// A thin line of light, brightest at the seal end, for the glow that leaks out along each fold.
function seamTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 256; x++) {
      const a = Math.exp(-(((y - 15.5) / 5) ** 2)) * (0.15 + 0.85 * (x / 255) ** 1.6);
      const i = (y * 256 + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 214; img.data[i + 2] = 140; img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Bend a cover along its own normal, growing with the square of the distance from its hinge.
function injectBend(sh, bend) {
  Object.assign(sh.uniforms, bend);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
uniform float uBend;
uniform float uBendLen;
uniform float uBendAxis;`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{
  float bd = mix(position.x, position.y, uBendAxis);
  float slope = 2.0 * uBend * bd / uBendLen;
  objectNormal = normalize(mix(vec3(-slope, 0.0, 1.0), vec3(0.0, -slope, 1.0), uBendAxis));
}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float bd = mix(position.x, position.y, uBendAxis);
  transformed.z += uBend * bd * bd / uBendLen;
}`);
}

export class Envelope {
  constructor({ scene, world, quality }) {
    this.scene = scene;
    this.world = world;
    this.quality = quality;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tilt = new THREE.Vector2();
    this.light = new THREE.PointLight('#FFFFFF', 4, 7, 1.3);
    scene.add(this.light);
    this.sealTex = T.sealTextures(this.quality === 'high' ? 1024 : 768);
    this.glowMat = new THREE.MeshBasicMaterial({
      map: T.glowTexture(512), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    this.raysMat = new THREE.MeshBasicMaterial({
      map: T.raysTexture(512), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    // a soft halo that blooms around the seal as it dissolves
    this.haloMat = new THREE.MeshBasicMaterial({
      map: T.glowTexture(256, 'rgba(255, 228, 160, 1)', 'rgba(255, 190, 90, 0)'), transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    this.seamMat = new THREE.MeshBasicMaterial({
      map: seamTexture(), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    // drives the gold shimmer that sweeps up through the embossing
    this.shimmer = { uSweep: { value: -0.3 }, uShimmer: { value: 0 }, uTime: { value: 0 } };
    this.opened = false;
  }

  frontMaterial(map, height, bend) {
    const m = new THREE.MeshStandardMaterial({
      map, bumpMap: height, bumpScale: 1.4, roughness: 0.74, envMapIntensity: 0.2,
      emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: 0.32,
    });
    // A band of gold light that only catches the raised embossing, with a few twinkling glints in it.
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.shimmer);
      injectBend(sh, bend);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform float uSweep;
uniform float uShimmer;
uniform float uTime;
float shHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
float shRaised = smoothstep(0.1, 0.45, texture2D(bumpMap, vMapUv).r);
float shD = (vMapUv.y - uSweep) / 0.11;
float shBand = exp(-shD * shD) * uShimmer;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.56, 0.20), shBand * shRaised * 0.85);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  totalEmissiveRadiance *= 1.0 - shBand * shRaised * 0.7;
  vec2 cell = floor(vMapUv * vec2(150.0, 260.0));
  float glint = step(0.985, shHash(cell + floor(uTime * 9.0)));
  totalEmissiveRadiance += vec3(0.95, 0.66, 0.24) * shBand * (shRaised * 0.45 + glint * 1.8);
}`);
    };
    return m;
  }

  liningMaterial(bend) {
    const m = new THREE.MeshStandardMaterial({ color: '#D8B36B', metalness: 0.9, roughness: 0.32, side: THREE.BackSide, envMapIntensity: 1.3 });
    m.onBeforeCompile = (sh) => injectBend(sh, bend);
    return m;
  }

  layout(camera, camPos, dist = 2.2) {
    if (this.opened) return;
    const vh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const vw = vh * camera.aspect;
    const W = vw * 1.1, H = vh * 1.1;
    if (this.W && Math.abs(W - this.W) < 1e-4 && Math.abs(H - this.H) < 1e-4) return;
    this.clear();
    this.W = W; this.H = H;
    this.group.position.set(camPos.x, camPos.y, camPos.z - dist);
    this.base = this.group.position.clone();

    const cx = 0, cy = H * 0.02;
    const tex = T.envelopeTextures(W, H, cx, cy, this.quality === 'high' ? 2048 : 1400);
    this.textures = [tex.color, tex.height];
    this.materials = [];

    const TL = [-W / 2, H / 2], TR = [W / 2, H / 2], BL = [-W / 2, -H / 2], BR = [W / 2, -H / 2], C = [cx, cy];
    // Every cover unfolds toward the guest, as a real envelope does when it is opened.
    const defs = {
      left: { poly: [TL, BL, C], pivot: [-W / 2, 0], axis: 'y', z: 0, open: -1.75, bendAxis: 0, len: W / 2 },
      right: { poly: [TR, C, BR], pivot: [W / 2, 0], axis: 'y', z: 0, open: 1.75, bendAxis: 0, len: W / 2 },
      bottom: { poly: [BL, BR, C], pivot: [0, -H / 2], axis: 'x', z: 0.004, open: 1.75, bendAxis: 1, len: H / 2 + cy },
      top: { poly: [TL, C, TR], pivot: [0, H / 2], axis: 'x', z: 0.008, open: -1.95, bendAxis: 1, len: H / 2 - cy },
    };
    const n = this.quality === 'high' ? 14 : 10;
    this.flaps = {};
    for (const [name, d] of Object.entries(defs)) {
      const geo = new THREE.BufferGeometry();
      const pos = [], uv = [];
      for (const [x, y] of tessellate(d.poly, n)) {
        pos.push(x - d.pivot[0], y - d.pivot[1], 0);
        uv.push((x + W / 2) / W, (y + H / 2) / H);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const bend = { uBend: { value: 0 }, uBendLen: { value: d.len }, uBendAxis: { value: d.bendAxis } };
      const front = this.frontMaterial(tex.color, tex.height, bend);
      const lining = this.liningMaterial(bend);
      this.materials.push(front, lining);
      const hinge = new THREE.Group();
      hinge.position.set(d.pivot[0], d.pivot[1], d.z);
      const paper = new THREE.Mesh(geo, front);
      const gold = new THREE.Mesh(geo, lining);
      gold.position.z = -0.002;
      hinge.add(paper, gold);
      hinge.userData = { axis: d.axis, open: d.open, bend: bend.uBend };
      this.group.add(hinge);
      this.flaps[name] = hinge;
    }

    // Wax seal, sized from the shorter side of the screen so it stays in proportion on phones and desktops.
    const R = Math.min(W * 0.16, H * 0.092);
    const depth = R * 0.1, bevel = R * 0.12;
    const sealGeo = new THREE.ExtrudeGeometry(blobShape(R), {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: R * 0.09, bevelSegments: 6, curveSegments: 96,
    });
    const Rt = R * 1.1;
    const p = sealGeo.attributes.position, u = sealGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * Rt) + 0.5, p.getY(i) / (2 * Rt) + 0.5);
    if (!this.sealMat) {
      this.sealMat = new THREE.MeshPhysicalMaterial({
        map: this.sealTex.color, bumpMap: this.sealTex.height, bumpScale: 2.2,
        metalness: 0.5, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2,
        emissive: '#FFC35A', emissiveMap: this.sealTex.emissive, emissiveIntensity: 0.15, envMapIntensity: 0.6,
      });
    }
    this.seal = new THREE.Mesh(sealGeo, this.sealMat);
    // the seal sits on the top flap's point, so it rises with that flap as it unfolds
    const top = this.flaps.top;
    this.sealZ = 0.012 + bevel - top.position.z;
    this.seal.position.set(cx - top.position.x, cy - top.position.y, this.sealZ);
    top.add(this.seal);
    this.sealRadius = R;
    this.topLen = H / 2 - cy;
    // warm light around the seal's rim, lying on the paper just under it
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.4, R * 3.4), this.haloMat);
    this.halo.position.z = -bevel - 0.003;
    this.seal.add(this.halo);

    // light leaking out along the four folds before they part
    this.seams = [TL, TR, BL, BR].map((P) => {
      const dx = C[0] - P[0], dy = C[1] - P[1], len = Math.hypot(dx, dy);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.min(W, H) * 0.05), this.seamMat);
      m.position.set((P[0] + C[0]) / 2, (P[1] + C[1]) / 2, 0.0095);
      m.rotation.z = Math.atan2(dy, dx);
      this.group.add(m);
      return m;
    });

    // gold light waiting behind the covers
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.6, H * 1.6), this.glowMat);
    this.glow.position.set(cx, cy, -0.4);
    this.group.add(this.glow);
    const raySize = Math.max(W, H) * 1.5;
    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(raySize, raySize), this.raysMat);
    this.rays.position.set(cx, cy, -0.3);
    this.group.add(this.rays);
  }

  // Screen-space centre and radius of the seal, for positioning the hint and hit area.
  sealScreen(camera) {
    if (!this.seal) return null;
    const c = this.seal.getWorldPosition(new THREE.Vector3());
    const edge = c.clone().add(new THREE.Vector3(this.sealRadius, 0, 0));
    c.project(camera); edge.project(camera);
    const x = (c.x * 0.5 + 0.5) * innerWidth, y = (-c.y * 0.5 + 0.5) * innerHeight;
    const r = Math.abs((edge.x - c.x) * 0.5 * innerWidth);
    return { x, y, r };
  }

  update(t, dt, pointer) {
    if (!this.seal) return;
    const k = 1 - Math.exp(-dt * 4);
    this.tilt.x += (pointer.x - this.tilt.x) * k;
    this.tilt.y += (pointer.y - this.tilt.y) * k;
    if (!this.opened) {
      this.group.rotation.y = this.tilt.x * 0.07;
      this.group.rotation.x = -this.tilt.y * 0.05;
      this.sealMat.emissiveIntensity = 0.03 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2));
    }
    this.shimmer.uTime.value = t;
    if (this.rays) this.rays.rotation.z = t * 0.06;
    // the flap's point moves as the paper flexes, so the seal follows it
    const b = this.flaps?.top.userData.bend.value || 0;
    this.seal.position.z = this.sealZ + b * this.topLen;
    this.seal.rotation.x = Math.atan(-2 * b);
    // a raking light that follows the pointer makes the embossing glint
    this.light.position.set(
      this.base.x + this.tilt.x * this.W * 0.45,
      this.base.y + 0.35 + this.tilt.y * this.H * 0.3,
      this.base.z + 0.9,
    );
  }

  open({ reduced = false } = {}) {
    this.opened = true;
    const gsap = window.gsap;
    const tl = gsap.timeline();
    const { top, left, right, bottom } = this.flaps;
    if (reduced) {
      [top, left, right, bottom].forEach((f, i) => tl.to(f.rotation, { [f.userData.axis]: f.userData.open, duration: 0.5, ease: 'sine.inOut' }, 0.1 + i * 0.12));
      tl.to(this.glowMat, { opacity: 0.8, duration: 0.3, yoyo: true, repeat: 1 }, 0.2);
      return tl;
    }
    // One cover unfolding on its hinge: it starts slowly, its free edge trails behind as it gathers speed
    // (the bend), springs a little past flat as it slows, then rests.
    const unfold = (f, to, at, dur, ease = 'power2.inOut', flex = 0.13) => {
      const b = f.userData.bend;
      tl.to(f.rotation, { [f.userData.axis]: to, duration: dur, ease }, at)
        .to(b, { value: -flex, duration: dur * 0.45, ease: 'sine.inOut' }, at)
        .to(b, { value: flex * 0.3, duration: dur * 0.3, ease: 'sine.inOut' }, at + dur * 0.45)
        .to(b, { value: 0, duration: dur * 0.35, ease: 'sine.out' }, at + dur * 0.75);
    };
    const centre = this.rays.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -0.2));
    const L = OPENING.light;

    // 1. the seal is pressed, its lettering lights up and warm light gathers round its rim,
    //    while a gold shimmer climbs the embossed flowers
    tl.to(this.group.rotation, { x: 0, y: 0, duration: 0.5, ease: 'power2.out' }, 0)
      .to(this.seal.scale, { x: 0.94, y: 0.94, z: 0.8, duration: 0.14, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0)
      .to(this.sealMat, { emissiveIntensity: 1.8, duration: 0.9, ease: 'power2.out' }, 0.1)
      .to(this.haloMat, { opacity: 0.95, duration: 0.9, ease: 'power2.out' }, 0.15)
      .set(this.shimmer.uSweep, { value: -0.2 }, 0.35)
      .to(this.shimmer.uShimmer, { value: 1, duration: 0.3, ease: 'power1.out' }, 0.35)
      .to(this.shimmer.uSweep, { value: 1.25, duration: 1.4, ease: 'sine.inOut' }, 0.35)
      .to(this.shimmer.uShimmer, { value: 0, duration: 0.4, ease: 'power1.in' }, 1.4)
    // 2. light leaks out along the four folds
      .to(this.seamMat, { opacity: 1, duration: 0.9, ease: 'power1.inOut' }, 0.7)
      .to(this.glowMat, { opacity: 0.35, duration: 0.8, ease: 'power1.out' }, 1.0);

    // 3. the top flap slowly unfolds toward the guest, carrying the seal up with it, and light pours out
    unfold(top, -0.72, L, 2.3, 'power2.inOut', 0.1);
    tl.to(this.seamMat, { opacity: 0, duration: 0.9, ease: 'power1.in' }, L + 0.5)
      .to(this.glowMat, { opacity: 0.7, duration: 1.4, ease: 'power2.out' }, L + 0.2)
      .to(this.raysMat, { opacity: 0.38, duration: 1.2, ease: 'power2.out' }, L + 0.5)
      .to(this.sealMat, { emissiveIntensity: 0.6, duration: 1.4, ease: 'sine.inOut' }, L + 0.4)
      .to(this.haloMat, { opacity: 0.55, duration: 1.4, ease: 'sine.inOut' }, L + 0.4)
      .to(this.light, { intensity: 0, duration: 1.8 }, L + 0.6)
      .call(() => this.world.burst(centre, { count: 90, speed: 0.9, spread: 1.3, up: 0.25 }), null, L + 1.6);

    // 4. then the two side covers part, the bottom one drops, and the top flap folds the rest of the way
    unfold(left, left.userData.open, L + 2.0, 1.7);
    unfold(right, right.userData.open, L + 2.15, 1.7);
    unfold(bottom, bottom.userData.open, L + 2.4, 1.7);
    tl.to(top.rotation, { x: top.userData.open, duration: 1.5, ease: 'power2.in' }, L + 2.3)
      .to(this.haloMat, { opacity: 0, duration: 0.8 }, L + 2.3)
      .to(this.raysMat, { opacity: 0, duration: 1.2, ease: 'power1.in' }, OPENING.fly + 0.6)
      .to(this.glowMat, { opacity: 0, duration: 1.4, ease: 'power1.in' }, OPENING.fly + 0.7);
    return tl;
  }

  clear() {
    if (!this.flaps) return;
    for (const f of Object.values(this.flaps)) { f.children[0].geometry.dispose(); this.group.remove(f); }
    this.halo.geometry.dispose();
    this.seal.geometry.dispose(); this.seal.removeFromParent();
    for (const m of this.seams) { m.geometry.dispose(); this.group.remove(m); }
    this.glow.geometry.dispose(); this.group.remove(this.glow);
    this.rays.geometry.dispose(); this.group.remove(this.rays);
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.flaps = null; this.seal = null;
  }

  dispose() {
    this.clear();
    // The light stays in the scene, switched off: taking it out changes the scene's light count, and the renderer
    // would then rebuild the shader of every lit material at once, freezing the page for a second or more.
    this.scene.remove(this.group);
    this.light.intensity = 0;
    this.sealMat?.dispose();
    this.raysMat.map.dispose(); this.raysMat.dispose();
    this.glowMat.map.dispose(); this.glowMat.dispose();
    this.haloMat.map.dispose(); this.haloMat.dispose();
    this.seamMat.map.dispose(); this.seamMat.dispose();
    for (const t of Object.values(this.sealTex)) t.dispose();
  }
}
