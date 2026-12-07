import * as THREE from 'three';

const matCache = new Map<string, THREE.Material>();

/** Cached flat-shaded Lambert material. */
export function mat(color: number, opts: { emissive?: number; fog?: boolean } = {}): THREE.Material {
  const key = `${color}|${opts.emissive ?? ''}|${opts.fog ?? true}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({
      color,
      flatShading: true,
      emissive: opts.emissive ?? 0x000000,
      fog: opts.fog ?? true,
    });
    matCache.set(key, m);
  }
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function shadowed<T extends THREE.Mesh>(m: T, cast = true): T {
  m.castShadow = cast;
  m.receiveShadow = false;
  return m;
}

export function box(w: number, h: number, d: number, color: number, cast = true): THREE.Mesh {
  const g = cachedGeo(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
  return shadowed(new THREE.Mesh(g, mat(color)), cast);
}

export function ball(r: number, color: number, detail = 1, cast = true): THREE.Mesh {
  const g = cachedGeo(`ball${r}|${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
  return shadowed(new THREE.Mesh(g, mat(color)), cast);
}

export function cyl(rTop: number, rBottom: number, h: number, color: number, seg = 8, cast = true): THREE.Mesh {
  const g = cachedGeo(`cyl${rTop}|${rBottom}|${h}|${seg}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, seg));
  return shadowed(new THREE.Mesh(g, mat(color)), cast);
}

export function cone(r: number, h: number, color: number, seg = 7, cast = true): THREE.Mesh {
  const g = cachedGeo(`cone${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  return shadowed(new THREE.Mesh(g, mat(color)), cast);
}

const UP = new THREE.Vector3(0, 1, 0);

/** Thin cylinder stretched between two points (for bike frames, leashes...). */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = cyl(r, r, 1, color, 6);
  m.scale.y = len;
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export const PALETTE = {
  skin: [0xffd8b5, 0xf1c193, 0xe0a97e, 0xc68863],
  hair: [0x2b2118, 0x4a3426, 0x6b4a2b, 0x1d1d24, 0xc9a06b],
  shirt: [0xff6b6b, 0x4ecdc4, 0xffd166, 0x6c5ce7, 0x95e06c, 0xff9ff3, 0x54a0ff, 0xffffff, 0xff9f43],
  pants: [0x2f3542, 0x3b4b6b, 0x57606f, 0x6d4c41, 0x1e272e, 0x8395a7],
  bike: [0xff4757, 0x1e90ff, 0x2ed573, 0xffa502, 0xeccc68, 0x5352ed, 0xf8f8f8],
};
