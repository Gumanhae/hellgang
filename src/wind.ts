import * as THREE from 'three';

const COUNT = 40;
const FAR_Z = -45;
const NEAR_Z = 8;

/** Faint speed streaks along the screen edges once the bike goes faster than 50 km/h. */
export class Wind {
  private readonly group = new THREE.Group();
  private readonly material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  private readonly streaks: THREE.Mesh[] = [];
  private camX = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(0.025, 0.025, 1);
    for (let i = 0; i < COUNT; i++) {
      const m = new THREE.Mesh(geo, this.material);
      m.scale.z = 1.5 + Math.random() * 1.5;
      this.respawn(m, FAR_Z + Math.random() * (NEAR_Z - FAR_Z));
      this.streaks.push(m);
      this.group.add(m);
    }
    this.group.visible = false;
    this.group.renderOrder = 10;
    scene.add(this.group);
  }

  /** Puts a streak at depth `z`, off to one side of the camera so the middle of the road stays clear. */
  private respawn(m: THREE.Mesh, z: number) {
    const side = Math.random() < 0.5 ? -1 : 1;
    m.position.set(this.camX + side * (1.8 + Math.random() * 5.2), 0.4 + Math.random() * 4.6, z);
  }

  /** `kmh` is the HUD speed (0 outside play); streaks fade in from 50 to 80 km/h. */
  update(dt: number, speed: number, kmh: number, camX: number) {
    this.camX = camX;
    const k = Math.min(1, Math.max(0, (kmh - 50) / 30));
    this.material.opacity = 0.28 * k;
    this.group.visible = k > 0;
    if (!this.group.visible) return;
    const dz = speed * 1.8 * dt;
    for (const m of this.streaks) {
      m.position.z += dz;
      if (m.position.z > NEAR_Z) this.respawn(m, FAR_Z + Math.random() * 4);
    }
  }

  get opacity() {
    return this.group.visible ? this.material.opacity : 0;
  }
}
