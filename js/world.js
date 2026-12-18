// The courtyard: an ivory Mughal colonnade with a reflecting pool, ending at a domed pavilion.
import * as THREE from 'three';
import { Reflector } from 'three/addons/Reflector.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { archOutline, pointedArch } from './arch.js';
import * as T from './textures.js';

export const LAYOUT = {
  wallX: 5.8,           // colonnade wall centre line
  cardInset: 5.42,      // where cards hang inside the side arches
  module: 4.4,          // colonnade bay width
  firstBay: -12,
  bays: 20,
  gateZ: -8,
  pavilionZ: -100,
  pool: { halfW: 1.3, z0: -10.5, z1: -94 },
};
export const bayZ = (k) => LAYOUT.firstBay - k * LAYOUT.module;

const SKY = { zenith: '#E6D8C6', horizon: '#FBE8CB', sun: '#FFE1A6', fog: '#F6E5CB' };

/* ---------------- helpers ---------------- */

function merge(geos) {
  return mergeGeometries(geos.map((g) => {
    let out = g.index ? g.toNonIndexed() : g;
    if (!out.attributes.uv) out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
    return out;
  }));
}

const place = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(s, s, s),
  );
  return geo.clone().applyMatrix4(m);
};

function shapeFrom(pts) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)));
  s.closePath();
  return s;
}

function onionDome(r, h, segments = 32) {
  const prof = [
    [0, 0], [r * 0.98, 0], [r * 1.08, h * 0.12], [r * 1.18, h * 0.3], [r * 1.12, h * 0.48],
    [r * 0.9, h * 0.64], [r * 0.55, h * 0.8], [r * 0.24, h * 0.92], [r * 0.08, h * 0.98], [0, h],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(prof, segments);
}

function finial(h) {
  return merge([
    place(new THREE.SphereGeometry(h * 0.12, 16, 12), 0, h * 0.12),
    place(new THREE.CylinderGeometry(h * 0.025, h * 0.05, h * 0.5, 10), 0, h * 0.45),
    place(new THREE.SphereGeometry(h * 0.08, 14, 10), 0, h * 0.62),
    place(new THREE.SphereGeometry(h * 0.05, 12, 8), 0, h * 0.78),
    place(new THREE.ConeGeometry(h * 0.03, h * 0.22, 8), 0, h * 0.92),
  ]);
}

// An arched bay: wall with a cusped opening, a projecting frame, pilasters, cornice and merlons.
function bayGeometry({ S, WH, D, halfW, spring, rise, lobes = 7, frame = 0.22, merlons = 7 }) {
  const opening = archOutline({ halfW, spring, rise, lobes, cusp: 0.15 });
  const wallPts = [{ x: -S / 2, y: 0 }, ...opening, { x: S / 2, y: 0 }, { x: S / 2, y: WH }, { x: -S / 2, y: WH }];
  const wall = new THREE.ExtrudeGeometry(shapeFrom(wallPts), { depth: D, bevelEnabled: false });
  wall.translate(0, 0, -D / 2);

  const outer = pointedArch({ halfW: halfW + frame, spring, rise: rise + frame * 1.25, steps: 36 });
  const bandPts = [...outer, ...opening.slice().reverse()];
  const band = new THREE.ExtrudeGeometry(shapeFrom(bandPts), { depth: 0.12, bevelEnabled: false });
  band.translate(0, 0, D / 2);

  const marble = [wall, band];
  const pilH = WH - 1.05;
  for (const sx of [-1, 1]) {
    const x = sx * (S / 2 - 0.02);
    marble.push(place(new THREE.CylinderGeometry(0.19, 0.21, pilH, 16), x, pilH / 2, D / 2 + 0.05));
    marble.push(place(new THREE.BoxGeometry(0.62, 0.42, 0.5), x, 0.21, D / 2 + 0.05));
    marble.push(place(new THREE.BoxGeometry(0.56, 0.26, 0.46), x, pilH + 0.13, D / 2 + 0.05));
  }
  marble.push(place(new THREE.BoxGeometry(S, 0.2, 0.26), 0, WH - 0.72, D / 2 + 0.1));
  marble.push(place(new THREE.BoxGeometry(S, 0.34, D + 0.55), 0, WH + 0.17, 0));
  const merlon = new THREE.ExtrudeGeometry(shapeFrom(archOutline({ halfW: 0.16, spring: 0.18, rise: 0.3, lobes: 3, cusp: 0.1, steps: 4 })), { depth: 0.14, bevelEnabled: false });
  for (let i = 0; i < merlons; i++) {
    const x = -S / 2 + (S / merlons) * (i + 0.5);
    marble.push(place(merlon, x, WH + 0.34, D / 2 + 0.12));
  }

  // gold: trim along the opening, spandrel rosettes, a fillet under the cornice
  const trimPts = opening.slice(1, -1).map((p) => new THREE.Vector3(p.x, p.y, D / 2 + 0.125));
  const trim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPts, false, 'centripetal'), trimPts.length * 2, 0.026, 6, false);
  const gold = [trim];
  const ry = spring + rise * 0.82;
  for (const sx of [-1, 1]) {
    const x = sx * (halfW + frame + (S / 2 - halfW - frame) * 0.48);
    gold.push(place(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 20), x, ry, D / 2 + 0.02, Math.PI / 2));
    gold.push(place(new THREE.TorusGeometry(0.2, 0.018, 6, 24), x, ry, D / 2 + 0.03));
  }
  gold.push(place(new THREE.BoxGeometry(S, 0.035, 0.03), 0, WH - 0.6, D / 2 + 0.235));
  return { marble: merge(marble), gold: merge(gold) };
}

function lanternGeometry(chain = 1.0) {
  const glass = new THREE.CylinderGeometry(0.15, 0.12, 0.4, 8);
  const gold = merge([
    place(new THREE.ConeGeometry(0.22, 0.2, 8), 0, 0.3),
    place(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 8), 0, 0.2),
    place(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 8), 0, -0.2),
    place(new THREE.ConeGeometry(0.15, 0.16, 8), 0, -0.29, 0, Math.PI),
    place(new THREE.SphereGeometry(0.035, 8, 6), 0, 0.42),
    place(new THREE.SphereGeometry(0.03, 8, 6), 0, -0.4),
    place(new THREE.CylinderGeometry(0.008, 0.008, chain, 4), 0, 0.42 + chain / 2),
  ]);
  return { glass, gold };
}

function chhatri(r, h) {
  const parts = [place(new THREE.CylinderGeometry(r * 1.15, r * 1.15, h * 0.08, 16), 0, h * 0.04)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(place(new THREE.CylinderGeometry(r * 0.08, r * 0.08, h * 0.5, 8), Math.cos(a) * r * 0.85, h * 0.33, Math.sin(a) * r * 0.85));
  }
  parts.push(place(new THREE.CylinderGeometry(r * 1.2, r * 1.2, h * 0.07, 16), 0, h * 0.61));
  parts.push(place(onionDome(r * 0.85, h * 0.6, 20), 0, h * 0.64));
  return merge(parts);
}

/* ---------------- sky ---------------- */

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: new THREE.Color(SKY.zenith) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      sunCol: { value: new THREE.Color(SKY.sun) },
      sunDir: { value: new THREE.Vector3(0, 0.1, -1).normalize() },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunCol; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, h));
        col = mix(col, horizon * 0.96, smoothstep(0.0, -0.2, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += sunCol * (pow(s, 6.0) * 0.35 + pow(s, 80.0) * 0.6);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/* ---------------- water ---------------- */

const WaterShader = {
  name: 'CourtyardWater',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time: { value: 0 },
    deep: { value: new THREE.Color('#13628E') },
    shallow: { value: new THREE.Color('#62B8D0') },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorld;
    #include <fog_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time; uniform vec3 deep; uniform vec3 shallow;
    varying vec4 vUv; varying vec3 vWorld;
    #include <fog_pars_fragment>
    void main() {
      vec2 w = vec2(
        sin(vWorld.z * 2.3 + time * 1.2) + sin(vWorld.z * 4.1 - time * 0.8 + vWorld.x * 3.0),
        cos(vWorld.z * 1.7 - time * 1.05) + sin(vWorld.x * 5.0 + time * 0.7)
      ) * 0.006;
      vec4 uv = vUv;
      uv.xy += w * uv.w;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      // clear blue water: deeper down the middle, lighter over the shallow edges, with soft light ripples
      float edge = smoothstep(1.3, 0.9, abs(vWorld.x));
      vec3 water = mix(shallow, deep, edge);
      float rip = sin(vWorld.z * 5.0 + time * 1.3 + sin(vWorld.x * 4.0 + time * 0.9) * 1.6) * 0.5 + 0.5;
      water += vec3(0.04, 0.09, 0.1) * rip * rip * edge;
      vec3 col = mix(water, refl * vec3(0.8, 0.93, 1.0), 0.42 * edge + 0.08);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};

/* ---------------- world ---------------- */

/* ---------------- cypress ---------------- */

function hash3(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v),
    L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x, y, z) => 0.55 * valueNoise(x, y, z) + 0.3 * valueNoise(x * 2.13, y * 2.13, z * 2.13) + 0.15 * valueNoise(x * 4.37, y * 4.37, z * 4.37);
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// An Italian cypress: a flame-shaped column, widest a third of the way up, whose surface is pushed out into
// upright foliage clumps by noise. Vertex colours darken the hollows and the base and warm the clump tips.
function cypressGeometry(seed, radial, rings) {
  const H = 6.4, R = 0.8, y0 = 0.3;
  const pos = [], col = [], uv = [], idx = [];
  const dark = new THREE.Color('#283A1E'), mid = new THREE.Color('#4C6232'), tip = new THREE.Color('#8C9655');
  const c = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const y = y0 + t * H;
    const r = R * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8) * (0.5 + 0.5 * smooth(0, 0.2, t));
    const lean = 0.07 * Math.sin(y * 0.55 + seed) * t;
    for (let i = 0; i <= radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      const n = fbm(cx * 1.7 + seed * 3.1, y * 1.05, cz * 1.7 + seed * 1.7);
      const d = n - 0.5 + 0.35 * (valueNoise(cx * 4.6 + seed, y * 3.4, cz * 4.6 - seed) - 0.5);
      const rr = Math.max(0, r * (1 + 0.62 * d) + 0.1 * d * Math.min(1, r * 3));
      pos.push(cx * rr + lean, y, cz * rr + lean * 0.6);
      uv.push((i / radial) * 3, t * 9);
      c.copy(dark).lerp(mid, smooth(0.32, 0.6, n)).lerp(tip, smooth(0.6, 0.85, n) * (0.55 + 0.45 * t));
      c.multiplyScalar((0.72 + 0.28 * smooth(0, 0.35, t)) * (0.93 + 0.14 * hash3(i, j, seed)));
      col.push(c.r, c.g, c.b);
    }
  }
  const row = radial + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < radial; i++) {
    const a = j * row + i, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildWorld({ scene, renderer, quality }) {
  const high = quality === 'high';
  const updaters = [];

  scene.fog = new THREE.Fog(SKY.fog, 30, 230);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMaterial());
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // environment for metals: the same sky plus a few warm panels
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial()));
  const panel = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.3, 2.2) });
  for (const [x, y, z, s] of [[0, 18, -30, 18], [-30, 10, 10, 10], [26, 14, 6, 8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.6), panel);
    m.position.set(x, y, z); m.lookAt(0, 0, 0);
    envScene.add(m);
  }
  const floorEnv = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: '#C9B28A' }));
  floorEnv.rotation.x = -Math.PI / 2; floorEnv.position.y = -4;
  envScene.add(floorEnv);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  pmrem.dispose();

  // light
  const hemi = new THREE.HemisphereLight('#FFFCF7', '#E4D6BE', 1.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFEBD0', 2.3);
  const sunOffset = new THREE.Vector3(-22, 30, -26);
  sun.position.copy(sunOffset);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#FFFAF2', 0.9);
  fill.position.set(6, 9, 20);
  scene.add(fill);
  if (high) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 110;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }

  // materials
  const marbleMap = T.marbleTexture(512, 3);
  marbleMap.repeat.set(0.22, 0.22);
  const mats = {
    marble: new THREE.MeshStandardMaterial({ color: '#FBF6EE', map: marbleMap, roughness: 0.48, envMapIntensity: 0.55 }),
    stone: new THREE.MeshStandardMaterial({ color: '#EFE5D4', map: marbleMap, roughness: 0.6, envMapIntensity: 0.4 }),
    gold: new THREE.MeshStandardMaterial({ color: '#D9B46A', metalness: 1, roughness: 0.26, envMapIntensity: 1.25 }),
    glass: new THREE.MeshStandardMaterial({ color: '#FFE3A8', emissive: '#FFB955', emissiveIntensity: 2.2, roughness: 0.3 }),
    cypress: new THREE.MeshStandardMaterial({ vertexColors: true, map: T.foliageTexture(), bumpMap: T.foliageTexture(true), bumpScale: 2.2, roughness: 0.95 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#8A7458', roughness: 1 }),
    lawn: new THREE.MeshStandardMaterial({ color: '#CDC8A3', roughness: 1 }),
  };

  const shadowy = (m) => { if (high) { m.castShadow = true; m.receiveShadow = true; } return m; };

  /* floor with a pool cut-out */
  const { pool } = LAYOUT;
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-6.4, -40); floorShape.lineTo(6.4, -40); floorShape.lineTo(6.4, 118); floorShape.lineTo(-6.4, 118); floorShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-pool.halfW, -pool.z0); hole.lineTo(pool.halfW, -pool.z0); hole.lineTo(pool.halfW, -pool.z1); hole.lineTo(-pool.halfW, -pool.z1); hole.closePath();
  floorShape.holes.push(hole);
  const floorGeo = new THREE.ShapeGeometry(floorShape);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMap = T.floorTexture(1024);
  floorMap.repeat.set(1 / 8, 1 / 8);
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.3, envMapIntensity: 0.5 }));
  if (high) floor.receiveShadow = true;
  scene.add(floor);

  // gardens beyond the walls and a wide plaza in front of the gate
  const lawnGeo = new THREE.PlaneGeometry(120, 260);
  lawnGeo.rotateX(-Math.PI / 2);
  for (const sx of [-1, 1]) {
    const lawn = new THREE.Mesh(lawnGeo, mats.lawn);
    lawn.position.set(sx * (6.4 + 60), -0.01, -40);
    if (high) lawn.receiveShadow = true;
    scene.add(lawn);
  }
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(120, 40).rotateX(-Math.PI / 2), floor.material);
  plaza.position.set(0, -0.005, 20);
  scene.add(plaza);

  /* reflecting pool */
  const poolLen = pool.z0 - pool.z1;
  const poolZ = (pool.z0 + pool.z1) / 2;
  const dpr = Math.min(window.devicePixelRatio, 2);
  const water = new Reflector(new THREE.PlaneGeometry(pool.halfW * 2, poolLen), {
    shader: WaterShader,
    textureWidth: Math.round(window.innerWidth * dpr * (high ? 0.6 : 0.4)),
    textureHeight: Math.round(window.innerHeight * dpr * (high ? 0.6 : 0.4)),
    clipBias: 0.003,
    multisample: high ? 4 : 0,
  });
  Object.assign(water.material.uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.fog));
  water.material.fog = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.16, poolZ);
  scene.add(water);
  updaters.push((t) => { water.material.uniforms.time.value = t; });

  const coping = [];
  for (const sx of [-1, 1]) {
    coping.push(place(new THREE.BoxGeometry(0.26, 0.08, poolLen + 0.52), sx * (pool.halfW + 0.13), 0.04, poolZ));
    coping.push(place(new THREE.BoxGeometry(0.04, 0.4, poolLen), sx * (pool.halfW + 0.02), -0.2, poolZ));
  }
  for (const z of [pool.z0, pool.z1]) {
    coping.push(place(new THREE.BoxGeometry(pool.halfW * 2 + 0.52, 0.08, 0.26), 0, 0.04, z + Math.sign(z - poolZ) * 0.13));
  }
  scene.add(new THREE.Mesh(merge(coping), mats.marble));
  const goldLines = [];
  for (const sx of [-1, 1]) goldLines.push(place(new THREE.BoxGeometry(0.03, 0.01, poolLen + 0.3), sx * (pool.halfW + 0.2), 0.085, poolZ));
  scene.add(new THREE.Mesh(merge(goldLines), mats.gold));

  // inlay strips beside the pool
  const inlayMap = T.inlayTexture();
  inlayMap.repeat.set(1, poolLen / 2.6);
  const inlayMat = new THREE.MeshStandardMaterial({ map: inlayMap, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 0.5 });
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.62, poolLen).rotateX(-Math.PI / 2), inlayMat);
    strip.position.set(sx * (pool.halfW + 0.62), 0.004, poolZ);
    if (high) strip.receiveShadow = true;
    scene.add(strip);
  }

  // small gold fountain heads along the pool
  const fountains = [];
  for (let z = pool.z0 - 3; z > pool.z1 + 2; z -= 7.5) {
    fountains.push(place(new THREE.CylinderGeometry(0.08, 0.14, 0.12, 12), 0, -0.1, z));
    fountains.push(place(new THREE.SphereGeometry(0.07, 12, 8), 0, -0.02, z));
  }
  scene.add(new THREE.Mesh(merge(fountains), mats.gold));

  /* colonnade */
  const bay = bayGeometry({ S: LAYOUT.module, WH: 7.2, D: 0.9, halfW: 1.45, spring: 3.5, rise: 2.0 });
  const nBays = LAYOUT.bays * 2;
  const wallIM = shadowy(new THREE.InstancedMesh(bay.marble, mats.marble, nBays));
  const goldIM = new THREE.InstancedMesh(bay.gold, mats.gold, nBays);
  const m4 = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  let n = 0;
  for (const sx of [-1, 1]) {
    q.setFromEuler(new THREE.Euler(0, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 0));
    for (let k = 0; k < LAYOUT.bays; k++) {
      m4.compose(new THREE.Vector3(sx * LAYOUT.wallX, 0, bayZ(k)), q, one);
      wallIM.setMatrixAt(n, m4); goldIM.setMatrixAt(n, m4); n++;
    }
  }
  scene.add(wallIM, goldIM);

  /* gateway */
  const gate = bayGeometry({ S: 11.2, WH: 12.4, D: 1.6, halfW: 2.8, spring: 5.9, rise: 3.3, lobes: 9, frame: 0.42, merlons: 13 });
  const gateGroup = new THREE.Group();
  gateGroup.add(shadowy(new THREE.Mesh(gate.marble, mats.marble)), new THREE.Mesh(gate.gold, mats.gold));
  const turretParts = [], turretGold = [];
  for (const sx of [-1, 1]) {
    const x = sx * 5.9;
    turretParts.push(place(new THREE.CylinderGeometry(0.5, 0.56, 13.2, 16), x, 6.6, 0));
    turretParts.push(place(new THREE.CylinderGeometry(0.66, 0.66, 0.24, 16), x, 13.3, 0));
    turretParts.push(place(chhatri(0.62, 1.9), x, 13.4, 0));
    turretGold.push(place(finial(0.9), x, 14.9, 0));
  }
  gateGroup.add(shadowy(new THREE.Mesh(merge(turretParts), mats.marble)), new THREE.Mesh(merge(turretGold), mats.gold));
  gateGroup.position.z = LAYOUT.gateZ;
  scene.add(gateGroup);

  /* pavilion with dome and minarets */
  const pav = new THREE.Group();
  const facade = bayGeometry({ S: 9, WH: 9, D: 1.4, halfW: 2.3, spring: 4.4, rise: 2.6, lobes: 9, frame: 0.34, merlons: 11 });
  pav.add(shadowy(new THREE.Mesh(facade.marble, mats.marble)), new THREE.Mesh(facade.gold, mats.gold));
  const pavMarble = [
    place(new THREE.BoxGeometry(9, 9, 8), 0, 4.5, -4.8),
    place(new THREE.BoxGeometry(13, 0.5, 13), 0, -0.2, -4.2),
    place(new THREE.CylinderGeometry(3.1, 3.2, 1.5, 32), 0, 10.1, -4.7),
    place(new THREE.CylinderGeometry(3.35, 3.35, 0.2, 32), 0, 10.9, -4.7),
    place(onionDome(3.05, 6.2, 40), 0, 11.0, -4.7),
  ];
  for (const sx of [-1, 1]) for (const sz of [0, -1]) {
    pavMarble.push(place(chhatri(0.9, 2.4), sx * 3.9, 9.35, -1.2 + sz * 6.9));
  }
  const pavGold = [place(finial(2.2), 0, 17.1, -4.7)];
  for (const sx of [-1, 1]) for (const sz of [0, -1]) pavGold.push(place(finial(0.7), sx * 3.9, 11.15, -1.2 + sz * 6.9));
  for (const sx of [-1, 1]) {
    const x = sx * 9.2, z = -3;
    pavMarble.push(place(new THREE.CylinderGeometry(0.85, 0.95, 2.2, 16), x, 1.1, z));
    pavMarble.push(place(new THREE.CylinderGeometry(0.46, 0.62, 15, 16), x, 9.6, z));
    for (const y of [8.2, 13.4]) {
      pavMarble.push(place(new THREE.CylinderGeometry(0.95, 0.75, 0.3, 16), x, y, z));
      pavGold.push(place(new THREE.TorusGeometry(0.92, 0.025, 6, 32), x, y + 0.18, z, Math.PI / 2));
    }
    pavMarble.push(place(chhatri(0.62, 2.0), x, 17.1, z));
    pavGold.push(place(finial(0.8), x, 18.6, z));
  }
  pav.add(shadowy(new THREE.Mesh(merge(pavMarble), mats.marble)), new THREE.Mesh(merge(pavGold), mats.gold));
  pav.position.z = LAYOUT.pavilionZ;
  scene.add(pav);

  // a far silhouette, washed by the haze
  const far = new THREE.Mesh(merge([
    place(new THREE.BoxGeometry(40, 10, 16), 0, 5, 0),
    place(new THREE.CylinderGeometry(7, 7, 4, 32), 0, 12, 0),
    place(onionDome(6.8, 13, 32), 0, 14, 0),
    place(new THREE.CylinderGeometry(0.9, 1.2, 34, 12), -24, 17, 0),
    place(new THREE.CylinderGeometry(0.9, 1.2, 34, 12), 24, 17, 0),
    place(onionDome(1.3, 3, 12), -24, 34, 0),
    place(onionDome(1.3, 3, 12), 24, 34, 0),
  ]), new THREE.MeshBasicMaterial({ color: '#F1DFC2', fog: true }));
  far.position.set(0, -1, -200);
  scene.add(far);

  /* cypress rows */
  const treePts = [];
  for (const sx of [-1, 1]) {
    for (let k = -1; k <= LAYOUT.bays; k++) {
      treePts.push([sx * 8.8, bayZ(k) - LAYOUT.module / 2, 1]);
      if (k % 2 === 0) treePts.push([sx * 12.5, bayZ(k), 1.15]);
    }
    for (const z of [2, 9]) treePts.push([sx * 7.5, z, 1.1]);
  }
  // three shapes of tree, each instanced, so the rows do not look stamped out
  const kinds = [1, 2, 3].map((seed) => cypressGeometry(seed, high ? 34 : 22, high ? 46 : 30));
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.6, 7);
  trunkGeo.translate(0, 0.3, 0);
  const byKind = kinds.map(() => []);
  treePts.forEach((p, i) => byKind[(i * 7 + (i >> 2)) % kinds.length].push(p));
  byKind.forEach((pts, k) => {
    const treeIM = shadowy(new THREE.InstancedMesh(kinds[k], mats.cypress, pts.length));
    pts.forEach(([x, z, s], i) => {
      const n = (i * 37 + k * 11) % 10;
      m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(UP, n * 0.63), new THREE.Vector3(s * (0.92 + n / 60), s * (0.88 + n / 35), s * (0.92 + n / 60)));
      treeIM.setMatrixAt(i, m4);
    });
    scene.add(treeIM);
  });
  const trunkIM = new THREE.InstancedMesh(trunkGeo, mats.trunk, treePts.length);
  treePts.forEach(([x, z, s], i) => { m4.compose(new THREE.Vector3(x, 0, z), q.identity(), new THREE.Vector3(s, s, s)); trunkIM.setMatrixAt(i, m4); });
  scene.add(trunkIM);

  /* lanterns */
  const lanternPos = [];
  for (const sx of [-1, 1]) for (let k = 0; k <= LAYOUT.bays; k++) {
    lanternPos.push(new THREE.Vector3(sx * 4.95, 5.35, bayZ(k) + LAYOUT.module / 2));
  }
  for (const sx of [-1, 1]) {
    lanternPos.push(new THREE.Vector3(sx * 2.05, 7.2, LAYOUT.gateZ + 0.2));
    lanternPos.push(new THREE.Vector3(sx * 1.55, 5.0, LAYOUT.pavilionZ + 0.4));
  }
  const lg = lanternGeometry(1.4);
  const glassIM = new THREE.InstancedMesh(lg.glass, mats.glass, lanternPos.length);
  const lgoldIM = new THREE.InstancedMesh(lg.gold, mats.gold, lanternPos.length);
  lanternPos.forEach((p, i) => {
    m4.compose(p, q.identity(), one);
    glassIM.setMatrixAt(i, m4); lgoldIM.setMatrixAt(i, m4);
  });
  scene.add(glassIM, lgoldIM);

  const glowMap = T.glowTexture();
  const glowGeo = new THREE.BufferGeometry().setFromPoints(lanternPos);
  const glowMat = new THREE.PointsMaterial({
    map: glowMap, size: 1.9, sizeAttenuation: true, transparent: true, opacity: 0.8,
    depthWrite: false, blending: THREE.AdditiveBlending, color: '#FFD08A',
  });
  const glows = new THREE.Points(glowGeo, glowMat);
  scene.add(glows);
  updaters.push((t) => { glowMat.opacity = 0.72 + Math.sin(t * 2.3) * 0.04 + Math.sin(t * 5.1) * 0.03; });

  /* the jali medallion behind the dua */
  const jali = new THREE.Mesh(
    new THREE.CircleGeometry(2.7, 96),
    new THREE.MeshStandardMaterial({ color: '#E2C17A', metalness: 0.95, roughness: 0.3, alphaMap: T.jaliTexture(), alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.1 }),
  );
  const jaliRing = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.05, 10, 96), mats.gold);
  const jaliGroup = new THREE.Group();
  jaliGroup.add(jali, jaliRing);
  scene.add(jaliGroup);

  /* drifting petals and gold dust around the camera */
  const petalCount = high ? 140 : 70;
  const petalGeo = new THREE.PlaneGeometry(0.11, 0.13);
  const petalMat = new THREE.MeshStandardMaterial({ map: T.petalTexture(), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.7, depthWrite: false });
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  petals.frustumCulled = false;
  const pState = [];
  const box = { x: 7, y: 6.5, z: 14 };
  const rand = T.rng(77);
  for (let i = 0; i < petalCount; i++) {
    pState.push({
      p: new THREE.Vector3((rand() - 0.5) * box.x * 2, rand() * box.y, -rand() * box.z * 2 + box.z * 0.4),
      v: new THREE.Vector3((rand() - 0.5) * 0.15, -0.18 - rand() * 0.2, (rand() - 0.5) * 0.1),
      r: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
      w: new THREE.Vector3(rand() * 1.5, rand() * 1.2, rand() * 1.8),
      ph: rand() * 6.28,
    });
    petals.setColorAt(i, new THREE.Color(['#FFFFFF', '#FCEDE6', '#F7E3D8', '#FFF6E4'][i % 4]));
  }
  scene.add(petals);

  const dustCount = high ? 520 : 260;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 16; dustPos[i * 3 + 1] = rand() * 7; dustPos[i * 3 + 2] = (rand() - 0.5) * 30;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: glowMap, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false,
    blending: THREE.AdditiveBlending, color: '#FFD98E',
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // bursts of gold sparks (seal breaking, date revealed)
  const sparkMax = 260;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(sparkMax * 3).fill(9999);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: glowMap, size: 0.12, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, color: '#FFD27A',
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const sparkState = Array.from({ length: sparkMax }, () => ({ life: 0, v: new THREE.Vector3(), p: new THREE.Vector3() }));
  let sparkCursor = 0;

  function burst(origin, { count = 120, speed = 1.6, spread = 1, up = 0.4 } = {}) {
    for (let i = 0; i < count; i++) {
      const s = sparkState[sparkCursor];
      sparkCursor = (sparkCursor + 1) % sparkMax;
      s.p.copy(origin);
      const a = rand() * Math.PI * 2, b = (rand() - 0.5) * Math.PI * spread;
      const sp = speed * (0.35 + rand() * 0.9);
      s.v.set(Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + up, Math.sin(a) * Math.cos(b) * sp * 0.6);
      s.life = 1.2 + rand() * 1.4;
    }
  }

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1);
  const fwd = new THREE.Vector3();
  updaters.push((t, dt, camera) => {
    camera.getWorldDirection(fwd);
    const cx = camera.position.x, cz = camera.position.z;
    const centreZ = cz + fwd.z * box.z * 0.6;
    for (let i = 0; i < petalCount; i++) {
      const s = pState[i];
      s.p.addScaledVector(s.v, dt);
      s.p.x += Math.sin(t * 0.8 + s.ph) * dt * 0.12;
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
      if (s.p.y < 0.05) { s.p.y = box.y; }
      if (s.p.x - cx > box.x) s.p.x -= box.x * 2; else if (s.p.x - cx < -box.x) s.p.x += box.x * 2;
      if (s.p.z - centreZ > box.z) s.p.z -= box.z * 2; else if (s.p.z - centreZ < -box.z) s.p.z += box.z * 2;
      tmpQ.setFromEuler(s.r);
      tmpM.compose(s.p, tmpQ, tmpS);
      petals.setMatrixAt(i, tmpM);
    }
    petals.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < dustCount; i++) {
      let x = dustPos[i * 3], y = dustPos[i * 3 + 1], z = dustPos[i * 3 + 2];
      y += dt * 0.06 * (0.5 + (i % 7) / 7);
      x += Math.sin(t * 0.3 + i) * dt * 0.03;
      if (y > 7) y = 0.2;
      if (x - cx > 8) x -= 16; else if (x - cx < -8) x += 16;
      if (z - centreZ > 15) z -= 30; else if (z - centreZ < -15) z += 30;
      dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    }
    dustGeo.attributes.position.needsUpdate = true;

    let live = false;
    for (let i = 0; i < sparkMax; i++) {
      const s = sparkState[i];
      if (s.life <= 0) { sparkPos[i * 3 + 1] = 9999; continue; }
      live = true;
      s.life -= dt;
      s.v.multiplyScalar(1 - dt * 0.9);
      s.v.y -= dt * 0.25;
      s.p.addScaledVector(s.v, dt);
      sparkPos[i * 3] = s.p.x; sparkPos[i * 3 + 1] = s.p.y; sparkPos[i * 3 + 2] = s.p.z;
    }
    if (live) sparkGeo.attributes.position.needsUpdate = true;

    // keep the sun's shadow frustum around the camera
    sun.target.position.set(cx + fwd.x * 10, 0, cz + fwd.z * 10);
    sun.position.copy(sun.target.position).add(sunOffset);
  });

  return {
    mats,
    burst,
    jali: jaliGroup,
    update(t, dt, camera) { for (const u of updaters) u(t, dt, camera); },
    setReflection(w, h) {
      const k = Math.min(window.devicePixelRatio, 2) * (high ? 0.6 : 0.4);
      water.getRenderTarget().setSize(Math.round(w * k), Math.round(h * k));
    },
  };
}
