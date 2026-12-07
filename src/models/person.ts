import * as THREE from 'three';
import { ball, box, PALETTE, pick } from './common';

export interface PersonOpts {
  shirt?: number;
  pants?: number;
  skin?: number;
  hair?: number;
  shirtless?: boolean;
  cap?: number | null;
  shoes?: number;
}

/** A chunky low-poly person. Faces -z. Feet at y=0. Limbs pivot at hip/shoulder. */
export class Person {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group(); // everything above hips (for leaning)
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly head = new THREE.Group();
  readonly handR = new THREE.Group(); // attach point at the end of right arm
  readonly handL = new THREE.Group();

  constructor(o: PersonOpts = {}) {
    const skin = o.skin ?? pick(PALETTE.skin);
    const shirt = o.shirtless ? skin : (o.shirt ?? pick(PALETTE.shirt));
    const pants = o.pants ?? pick(PALETTE.pants);
    const hair = o.hair ?? pick(PALETTE.hair);
    const shoes = o.shoes ?? 0xf5f6fa;

    const HIP = 0.78;

    for (const [leg, x] of [
      [this.legL, -0.12],
      [this.legR, 0.12],
    ] as const) {
      leg.position.set(x, HIP, 0);
      const l = box(0.17, 0.7, 0.19, pants);
      l.position.y = -0.35;
      const shoe = box(0.19, 0.1, 0.28, shoes);
      shoe.position.set(0, -0.73, -0.04);
      leg.add(l, shoe);
      this.root.add(leg);
    }

    this.body.position.y = HIP;
    this.root.add(this.body);

    const torso = box(0.46, 0.58, 0.27, shirt);
    torso.position.y = 0.3;
    this.body.add(torso);
    if (o.shirtless) {
      // shorts waistband + nipples, for comedic effect
      const band = box(0.47, 0.08, 0.28, pants);
      band.position.y = 0.03;
      const n1 = box(0.05, 0.05, 0.02, 0xd68a7a, false);
      n1.position.set(-0.11, 0.45, -0.14);
      const n2 = n1.clone();
      n2.position.x = 0.11;
      this.body.add(band, n1, n2);
    }

    for (const [arm, hand, x] of [
      [this.armL, this.handL, -0.3],
      [this.armR, this.handR, 0.3],
    ] as const) {
      arm.position.set(x, 0.55, 0);
      const sleeve = box(0.13, 0.22, 0.14, shirt);
      sleeve.position.y = -0.1;
      const fore = box(0.11, 0.38, 0.12, skin);
      fore.position.y = -0.38;
      hand.position.y = -0.58;
      arm.add(sleeve, fore, hand);
      this.body.add(arm);
    }

    this.head.position.y = 0.86;
    const h = ball(0.25, skin, 1);
    const hairCap = ball(0.265, hair, 1);
    hairCap.scale.set(1, 0.6, 1);
    hairCap.position.set(0, 0.08, 0.03);
    // back of the head is hair too, so riders seen from behind don't look like faces
    const hairBack = ball(0.255, hair, 1);
    hairBack.scale.set(1, 0.85, 0.75);
    hairBack.position.set(0, 0.0, 0.07);
    this.head.add(hairBack);
    const eyeL = box(0.05, 0.07, 0.02, 0x222222, false);
    eyeL.position.set(-0.08, 0.02, -0.235);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    this.head.add(h, hairCap, eyeL, eyeR);
    if (o.cap != null) {
      const crown = ball(0.27, o.cap, 1);
      crown.scale.set(1, 0.55, 1);
      crown.position.y = 0.12;
      const brim = box(0.3, 0.04, 0.22, o.cap);
      brim.position.set(0, 0.1, -0.27);
      this.head.add(crown, brim);
    }
    this.body.add(this.head);
  }

  /** Walking / running cycle. */
  stride(phase: number, amount: number) {
    const s = Math.sin(phase) * amount;
    this.legL.rotation.x = s;
    this.legR.rotation.x = -s;
    this.armL.rotation.x = -s * 0.9;
    this.armR.rotation.x = s * 0.9;
    this.body.position.y = 0.78 + Math.abs(Math.cos(phase)) * amount * 0.08;
  }

  /** Seated pose for riding a bike. Hips at seat height. */
  sitOnBike(seatY: number) {
    this.root.position.y = seatY - 0.78;
    this.body.rotation.x = -0.45;
    this.armL.rotation.x = 1.05;
    this.armR.rotation.x = 1.05;
    this.head.rotation.x = 0.35;
  }

  pedal(phase: number) {
    this.legL.rotation.x = 0.85 + Math.sin(phase) * 0.45;
    this.legR.rotation.x = 0.85 - Math.sin(phase) * 0.45;
  }
}
