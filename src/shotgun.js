import * as THREE from 'three';
import { CFG } from './config.js';

export class ShotgunController {
  constructor(camera, toonGradient) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.position.set(0.35, -0.31, -0.52);
    this.camera.add(this.root);
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, 0, 0.12);
    this.root.add(this.hinge);

    const steelMat = new THREE.MeshToonMaterial({ color: 0x3b404c, gradientMap: toonGradient });
    const darkSteelMat = new THREE.MeshToonMaterial({ color: 0x22252e, gradientMap: toonGradient });
    const woodMat = new THREE.MeshToonMaterial({ color: 0x734224, gradientMap: toonGradient });
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xffd026 });
    const boreMat = new THREE.MeshBasicMaterial({ color: 0x09080c });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.22), darkSteelMat);
    receiver.position.set(0, -0.01, 0.21);
    this.root.add(receiver);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.36), woodMat);
    stock.position.set(0, -0.05, 0.44);
    stock.rotation.x = -0.15;
    this.root.add(stock);

    const barrelGeo = new THREE.CylinderGeometry(0.025, 0.028, 0.78, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const leftBarrel = new THREE.Mesh(barrelGeo, steelMat);
    leftBarrel.position.set(-0.027, 0.015, -0.38);
    const rightBarrel = new THREE.Mesh(barrelGeo, steelMat);
    rightBarrel.position.set(0.027, 0.015, -0.38);
    this.hinge.add(leftBarrel, rightBarrel);

    const boreGeo = new THREE.CircleGeometry(0.020, 8);
    const boreL = new THREE.Mesh(boreGeo, boreMat);
    boreL.position.set(-0.027, 0.015, -0.772);
    boreL.rotation.y = Math.PI;
    const boreR = new THREE.Mesh(boreGeo, boreMat);
    boreR.position.set(0.027, 0.015, -0.772);
    boreR.rotation.y = Math.PI;
    this.hinge.add(boreL, boreR);

    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.74), darkSteelMat);
    rib.position.set(0, 0.042, -0.38);
    const bead = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.018), beadMat);
    bead.position.set(0, 0.056, -0.74);
    this.hinge.add(rib, bead);

    const foreEnd = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.055, 0.28), woodMat);
    foreEnd.position.set(0, -0.026, -0.18);
    this.hinge.add(foreEnd);

    this.flashes = [this._createFlashMesh(-0.027), this._createFlashMesh(0.027)];
    this.flashes.forEach((f) => this.hinge.add(f));

    this.yaw = 0.16; this.pitch = 0.06; this.recoilZ = 0; this.recoilZVel = 0;
    this.recoilPitch = 0; this.recoilPitchVel = 0; this.flashTimer = 0;
    this.barrelToggle = 0; this.reloadTimer = 0; this.reloadDuration = CFG.RELOAD_DURATION;
    this.breechWorldPos = new THREE.Vector3();
  }

  _createFlashMesh(xOffset) {
    const group = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({ color: 0xffd233, side: THREE.DoubleSide });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xfffce0, side: THREE.DoubleSide });
    const star1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), outerMat);
    star1.scale.set(1.0, 1.0, 1.9);
    const star2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), innerMat);
    star2.scale.set(1.0, 1.0, 1.5);
    group.add(star1, star2);
    group.position.set(xOffset, 0.015, -0.84);
    group.visible = false;
    return group;
  }

  triggerFire() {
    this.recoilZVel = 1.95; this.recoilPitchVel = 3.2;
    this.flashTimer = CFG.MUZZLE_FLASH_SEC;
    this.barrelToggle = 1 - this.barrelToggle;
    this.flashes[0].visible = this.barrelToggle === 0;
    this.flashes[1].visible = this.barrelToggle === 1;
    this.flashes[this.barrelToggle].rotation.z = Math.random() * Math.PI;
  }

  triggerDryFire() {
    this.recoilZVel = Math.max(this.recoilZVel, 0.28);
    this.recoilPitchVel = Math.max(this.recoilPitchVel, 0.52);
  }

  triggerReload(ejectCallback) {
    this.reloadTimer = this.reloadDuration;
    if (ejectCallback) {
      this.root.updateWorldMatrix(true, false);
      this.breechWorldPos.set(0, 0.04, 0.12);
      this.root.localToWorld(this.breechWorldPos);
      ejectCallback(this.breechWorldPos);
    }
  }

  reset() {
    this.recoilZ = 0; this.recoilZVel = 0; this.recoilPitch = 0; this.recoilPitchVel = 0;
    this.flashTimer = 0; this.reloadTimer = 0;
    this.flashes[0].visible = false; this.flashes[1].visible = false;
    this.hinge.rotation.x = 0;
  }

  update(dt, nx, ny) {
    const targetYaw = -nx * 0.34 + 0.17;
    const targetPitch = ny * 0.24 + 0.05;
    const a = 1 - Math.pow(1 - 0.22, dt * 60);
    this.yaw += (targetYaw - this.yaw) * a;
    this.pitch += (targetPitch - this.pitch) * a;

    const kZ = 190, dZ = 20;
    const accZ = -kZ * this.recoilZ - dZ * this.recoilZVel;
    this.recoilZVel += accZ * dt;
    this.recoilZ += this.recoilZVel * dt;

    const kP = 175, dP = 19;
    const accP = -kP * this.recoilPitch - dP * this.recoilPitchVel;
    this.recoilPitchVel += accP * dt;
    this.recoilPitch += this.recoilPitchVel * dt;

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashes[0].visible = false; this.flashes[1].visible = false;
      }
    }

    let reloadDip = 0;
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      const p = 1 - this.reloadTimer / this.reloadDuration;
      reloadDip = Math.sin(p * Math.PI);
    }
    this.hinge.rotation.x = -reloadDip * 0.56;

    this.root.position.set(0.35, -0.31 - reloadDip * 0.04, -0.52 + this.recoilZ);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = this.yaw;
    this.root.rotation.x = this.pitch + this.recoilPitch - reloadDip * 0.16;
  }
}