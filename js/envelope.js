// The opening moment: a full-screen embossed envelope sealed with the Bismillah.
// Tapping it lights the seal's gold lettering, sends a gold shimmer up through the embossed flowers,
// then lifts the top flap away with the seal on it while the other flaps part and golden light pours out.
import * as THREE from 'three';
import * as T from './textures.js';

const OPEN_ANGLE = 1.85;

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
    // drives the gold shimmer that sweeps up through the embossing
    this.shimmer = { uSweep: { value: -0.3 }, uShimmer: { value: 0 }, uTime: { value: 0 } };
    this.opened = false;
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
    const front = new THREE.MeshStandardMaterial({
      map: tex.color, bumpMap: tex.height, bumpScale: 1.4, roughness: 0.74, envMapIntensity: 0.2,
      emissive: '#FFFFFF', emissiveMap: tex.color, emissiveIntensity: 0.32,
    });
    // A band of gold light that only catches the raised embossing, with a few twinkling glints in it.
    front.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.shimmer);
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
    const lining = new THREE.MeshStandardMaterial({ color: '#D8B36B', metalness: 0.9, roughness: 0.32, side: THREE.BackSide, envMapIntensity: 1.3 });
    this.materials = [front, lining];

    const TL = [-W / 2, H / 2], TR = [W / 2, H / 2], BL = [-W / 2, -H / 2], BR = [W / 2, -H / 2], C = [cx, cy];
    const defs = {
      left: { tri: [TL, BL, C], pivot: [-W / 2, 0], axis: 'y', z: 0, open: OPEN_ANGLE },
      right: { tri: [TR, C, BR], pivot: [W / 2, 0], axis: 'y', z: 0, open: -OPEN_ANGLE },
      bottom: { tri: [BL, BR, C], pivot: [0, -H / 2], axis: 'x', z: 0.004, open: -OPEN_ANGLE },
      top: { tri: [TL, C, TR], pivot: [0, H / 2], axis: 'x', z: 0.008, open: OPEN_ANGLE },
    };
    this.flaps = {};
    for (const [name, d] of Object.entries(defs)) {
      const geo = new THREE.BufferGeometry();
      const pos = [], uv = [];
      for (const [x, y] of d.tri) {
        pos.push(x - d.pivot[0], y - d.pivot[1], 0);
        uv.push((x + W / 2) / W, (y + H / 2) / H);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const hinge = new THREE.Group();
      hinge.position.set(d.pivot[0], d.pivot[1], d.z);
      const paper = new THREE.Mesh(geo, front);
      const gold = new THREE.Mesh(geo, lining);
      gold.position.z = -0.002;
      hinge.add(paper, gold);
      hinge.userData = { axis: d.axis, open: d.open };
      this.group.add(hinge);
      this.flaps[name] = hinge;
    }

    // wax seal
    const R = Math.min(W * 0.215, H * 0.14);
    const depth = R * 0.1, bevel = R * 0.12;
    const sealGeo = new THREE.ExtrudeGeometry(blobShape(R), {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: R * 0.09, bevelSegments: 6, curveSegments: 96,
    });
    const Rt = R * 1.1;
    const p = sealGeo.attributes.position, u = sealGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * Rt) + 0.5, p.getY(i) / (2 * Rt) + 0.5);
    this.sealMat = new THREE.MeshPhysicalMaterial({
      map: this.sealTex.color, bumpMap: this.sealTex.height, bumpScale: 2.2,
      metalness: 0.5, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2,
      emissive: '#FFC35A', emissiveMap: this.sealTex.emissive, emissiveIntensity: 0.15, envMapIntensity: 0.6,
    });
    this.seal = new THREE.Mesh(sealGeo, this.sealMat);
    // the seal sits on the top flap's point, so it lifts away with that flap
    const top = this.flaps.top;
    this.seal.position.set(cx - top.position.x, cy - top.position.y, 0.012 + bevel - top.position.z);
    top.add(this.seal);
    this.sealRadius = R;

    // gold light waiting behind the flaps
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
    const { left, right, top, bottom } = this.flaps;
    if (reduced) {
      tl.to(this.sealMat, { emissiveIntensity: 1.5, duration: 0.3 }, 0);
      for (const f of Object.values(this.flaps)) tl.to(f.rotation, { [f.userData.axis]: f.userData.open, duration: 0.6, ease: 'power2.inOut' }, 0.2);
      tl.to(this.glowMat, { opacity: 0.8, duration: 0.3, yoyo: true, repeat: 1 }, 0.2);
      return tl;
    }
    const centre = this.rays.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -0.2));
    const swing = (f, at, dur) => tl.to(f.rotation, { [f.userData.axis]: f.userData.open, duration: dur, ease: 'power2.inOut' }, at);
    // 1. the seal is pressed and its lettering lights up gold
    tl.to(this.group.rotation, { x: 0, y: 0, duration: 0.5, ease: 'power2.out' }, 0)
      .to(this.seal.scale, { x: 0.94, y: 0.94, z: 0.8, duration: 0.14, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0)
      .to(this.sealMat, { emissiveIntensity: 1.7, duration: 1.0, ease: 'power2.out' }, 0.1)
    // 2. a gold shimmer climbs through the embossed flowers
      .set(this.shimmer.uSweep, { value: -0.2 }, 0.5)
      .to(this.shimmer.uShimmer, { value: 1, duration: 0.35, ease: 'power1.out' }, 0.5)
      .to(this.shimmer.uSweep, { value: 1.25, duration: 1.6, ease: 'sine.inOut' }, 0.5)
      .to(this.shimmer.uShimmer, { value: 0, duration: 0.4, ease: 'power1.in' }, 1.75)
    // 3. the top flap lifts away with the seal and light pours out from inside
      .to(this.glowMat, { opacity: 0.85, duration: 0.9, ease: 'power2.out' }, 2.0)
      .to(this.raysMat, { opacity: 0.55, duration: 0.8, ease: 'power2.out' }, 2.1)
      .call(() => this.world.burst(centre, { count: 90, speed: 0.9, spread: 1.3, up: 0.25 }), null, 2.35)
      .to(this.light, { intensity: 0, duration: 1.2 }, 2.1);
    swing(top, 2.0, 1.7);
    // 4. the side flaps part, then the bottom one drops
    swing(left, 2.45, 1.8); swing(right, 2.45, 1.8);
    swing(bottom, 2.6, 1.8);
    tl.to(this.raysMat, { opacity: 0, duration: 1.2, ease: 'power1.in' }, 3.4)
      .to(this.glowMat, { opacity: 0, duration: 1.4, ease: 'power1.in' }, 3.5);
    return tl;
  }

  clear() {
    if (!this.flaps) return;
    for (const f of Object.values(this.flaps)) { f.children[0].geometry.dispose(); this.group.remove(f); }
    this.seal.geometry.dispose(); this.seal.removeFromParent();
    this.glow.geometry.dispose(); this.group.remove(this.glow);
    this.rays.geometry.dispose(); this.group.remove(this.rays);
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.flaps = null; this.seal = null;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group, this.light);
    this.sealMat?.dispose();
    this.raysMat.map.dispose(); this.raysMat.dispose();
    this.glowMat.map.dispose(); this.glowMat.dispose();
    for (const t of Object.values(this.sealTex)) t.dispose();
  }
}
