import * as THREE from 'three';

export const SKY = 0xbfe6ff;
const NIGHT_SKY = 0x0d1633;
const DAY_SUN = new THREE.Color(0xfff1d6);
const NIGHT_SUN = new THREE.Color(0x8fa8ff);

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly daySky = new THREE.Color(SKY);
  private readonly nightSky = new THREE.Color(NIGHT_SKY);
  private shake = 0;
  private camX = 0;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 45, 150);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8fbf6a, 1.6);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -22;
    s.right = 22;
    s.top = 22;
    s.bottom = -22;
    s.near = 1;
    s.far = 90;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Portrait screens get a wider FOV so the whole road stays visible.
    this.camera.fov = w / h < 0.8 ? 78 : w / h < 1.2 ? 68 : 58;
    this.camera.updateProjectionMatrix();
  }

  /** 0 = day … 1 = night: darker sky, closer fog, dim moonlight. */
  setNight(k: number) {
    const bg = this.scene.background as THREE.Color;
    bg.copy(this.daySky).lerp(this.nightSky, k);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(bg);
    fog.near = 45 - 17 * k;
    fog.far = 150 - 30 * k;
    this.hemi.intensity = 1.6 - 1.15 * k;
    this.sun.intensity = 2.2 - 1.95 * k;
    this.sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, k);
  }

  addShake(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  /** Third-person chase camera behind the player. */
  follow(playerX: number, dt: number, speedRatio: number) {
    this.camX += (playerX * 0.55 - this.camX) * Math.min(1, dt * 5);
    const back = 7.2 + speedRatio * 0.8;
    const up = 3.9;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    this.camera.position.set(this.camX + sx, up + sy, back);
    this.camera.lookAt(this.camX * 0.8, 1.1, -12);

    // keep the shadow frustum around the player
    this.sun.position.set(playerX + 8, 18, 6);
    this.sun.target.position.set(playerX, 0, -6);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
