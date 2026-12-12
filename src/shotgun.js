/**
 * Detailed break-action double-barrel shotgun built with InstancedMesh batching
 * (~4 draw calls at rest, 0 extra for hidden muzzle flash) & eye-friendly warm muzzle flash.
 */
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

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    const toonInstMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonGradient });
    const basicInstMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // 1. Static receiver & stock assembly (6 parts -> 1 draw call)
    const rootParts = [
      // Engraved gunmetal receiver block
      { x: 0, y: -0.01, z: 0.21, sx: 0.112, sy: 0.102, sz: 0.225, rx: 0, color: 0x2a2f3b },
      // Brushed silver-steel receiver side-plate accent
      { x: 0, y: -0.008, z: 0.20, sx: 0.118, sy: 0.052, sz: 0.145, rx: 0, color: 0x4c5466 },
      // Top-lever break-action latch on receiver tang
      { x: 0, y: 0.048, z: 0.24, sx: 0.022, sy: 0.016, sz: 0.082, rx: -0.08, color: 0x6c758a },
      // Rich walnut buttstock
      { x: 0, y: -0.052, z: 0.44, sx: 0.094, sy: 0.112, sz: 0.36, rx: -0.15, color: 0x6e3f24 },
      // Contoured walnut wrist grip
      { x: 0, y: -0.046, z: 0.31, sx: 0.078, sy: 0.084, sz: 0.13, rx: -0.36, color: 0x5c331c },
      // Dark recoil pad at butt end
      { x: 0, y: -0.078, z: 0.62, sx: 0.096, sy: 0.114, sz: 0.024, rx: -0.15, color: 0x1a1b22 }
    ];
    this.rootBoxInst = new THREE.InstancedMesh(boxGeo, toonInstMat, rootParts.length);
    for (let i = 0; i < rootParts.length; i++) {
      const p = rootParts[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, 0, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      this.rootBoxInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(p.color);
      this.rootBoxInst.setColorAt(i, tmpColor);
    }
    this.rootBoxInst.instanceMatrix.needsUpdate = true;
    if (this.rootBoxInst.instanceColor) this.rootBoxInst.instanceColor.needsUpdate = true;
    this.root.add(this.rootBoxInst);

    // 2. Twin blued-steel barrels (2 cylinders -> 1 draw call)
    const barrelGeo = new THREE.CylinderGeometry(0.0245, 0.028, 0.78, 8);
    barrelGeo.rotateX(Math.PI / 2);
    this.barrelInst = new THREE.InstancedMesh(barrelGeo, toonInstMat, 2);
    const barrelXs = [-0.027, 0.027];
    for (let i = 0; i < 2; i++) {
      dummy.position.set(barrelXs[i], 0.015, -0.38);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.barrelInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(0x3f4757);
      this.barrelInst.setColorAt(i, tmpColor);
    }
    this.barrelInst.instanceMatrix.needsUpdate = true;
    if (this.barrelInst.instanceColor) this.barrelInst.instanceColor.needsUpdate = true;
    this.hinge.add(this.barrelInst);

    // 3. Muzzle bores + brass breech shell heads visible during break-action reload (4 discs -> 1 draw call)
    const capGeo = new THREE.CircleGeometry(0.020, 8);
    this.capInst = new THREE.InstancedMesh(capGeo, basicInstMat, 4);
    const caps = [
      // Dark front muzzles
      { x: -0.027, y: 0.015, z: -0.772, ry: Math.PI, color: 0x0a090e },
      { x: 0.027,  y: 0.015, z: -0.772, ry: Math.PI, color: 0x0a090e },
      // Warm brass breech rims visible when barrels tip open on reload
      { x: -0.027, y: 0.015, z: 0.012, ry: 0, color: 0xd9b24c },
      { x: 0.027,  y: 0.015, z: 0.012, ry: 0, color: 0xd9b24c }
    ];
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.capInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(c.color);
      this.capInst.setColorAt(i, tmpColor);
    }
    this.capInst.instanceMatrix.needsUpdate = true;
    if (this.capInst.instanceColor) this.capInst.instanceColor.needsUpdate = true;
    this.hinge.add(this.capInst);

    // 4. Hinge furniture: ventilated rib, walnut fore-end, steel band, amber fiber bead (5 boxes -> 1 draw call)
    const hingeParts = [
      // Raised matte sighting rib
      { x: 0, y: 0.043, z: -0.38, sx: 0.016, sy: 0.013, sz: 0.74, color: 0x262a34 },
      // Mid-rib brass alignment bead
      { x: 0, y: 0.052, z: -0.36, sx: 0.010, sy: 0.010, sz: 0.012, color: 0xc29e44 },
      // Warm amber-gold fiber-optic front sight bead (high readability, zero harsh glare)
      { x: 0, y: 0.056, z: -0.74, sx: 0.016, sy: 0.017, sz: 0.022, color: 0xf0b23a },
      // Walnut fore-end handguard
      { x: 0, y: -0.026, z: -0.18, sx: 0.094, sy: 0.056, sz: 0.285, color: 0x6e3f24 },
      // Steel fore-end nose cap / barrel band
      { x: 0, y: -0.018, z: -0.325, sx: 0.098, sy: 0.044, sz: 0.026, color: 0x4c5466 }
    ];
    this.hingeBoxInst = new THREE.InstancedMesh(boxGeo, toonInstMat, hingeParts.length);
    for (let i = 0; i < hingeParts.length; i++) {
      const p = hingeParts[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      this.hingeBoxInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(p.color);
      this.hingeBoxInst.setColorAt(i, tmpColor);
    }
    this.hingeBoxInst.instanceMatrix.needsUpdate = true;
    if (this.hingeBoxInst.instanceColor) this.hingeBoxInst.instanceColor.needsUpdate = true;
    this.hinge.add(this.hingeBoxInst);

    // 5. Soft warm amber muzzle flashes (0 draw calls except during 35ms fire burst)
    this.flashes = [this._createFlashMesh(-0.027), this._createFlashMesh(0.027)];
    this.flashes.forEach((f) => this.hinge.add(f));

    this.yaw = 0.16; this.pitch = 0.06; this.recoilZ = 0; this.recoilZVel = 0;
    this.recoilPitch = 0; this.recoilPitchVel = 0; this.flashTimer = 0;
    this.barrelToggle = 0; this.reloadTimer = 0; this.reloadDuration = CFG.RELOAD_DURATION;
    this.swayTime = 0;
    this.prevNx = 0;
    this.cantRoll = 0;
    this.feverHeat = 0;
    this._lastHeatApplied = -1;
    this._barrelCoolColor = new THREE.Color(0x3f4757);
    this._barrelHotColor = new THREE.Color(0xc45e2b);
    this._tmpColor = new THREE.Color();
    this.breechWorldPos = new THREE.Vector3();
    this._tmpDirBase = new THREE.Vector3();
  }

  _createFlashMesh(xOffset) {
    const group = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xe89b32,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf7dfa1,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const star1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), outerMat);
    star1.scale.set(1.0, 1.0, 1.85);
    const star2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), innerMat);
    star2.scale.set(1.0, 1.0, 1.45);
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

  getMuzzleWorldPos(outVec) {
    this.hinge.updateWorldMatrix(true, false);
    const xOff = this.barrelToggle === 0 ? -0.027 : 0.027;
    outVec.set(xOff, 0.025, -0.82);
    this.hinge.localToWorld(outVec);
    return outVec;
  }

  getMuzzleWorldDir(outVec) {
    this.hinge.updateWorldMatrix(true, false);
    const xOff = this.barrelToggle === 0 ? -0.027 : 0.027;
    this._tmpDirBase.set(xOff, 0.025, -0.82);
    this.hinge.localToWorld(this._tmpDirBase);
    outVec.set(xOff, 0.025, -1.82);
    this.hinge.localToWorld(outVec);
    outVec.x -= this._tmpDirBase.x;
    outVec.y -= this._tmpDirBase.y;
    outVec.z -= this._tmpDirBase.z;
    return outVec.normalize();
  }

  reset() {
    this.recoilZ = 0; this.recoilZVel = 0; this.recoilPitch = 0; this.recoilPitchVel = 0;
    this.flashTimer = 0; this.reloadTimer = 0;
    this.swayTime = 0;
    this.prevNx = 0;
    this.cantRoll = 0;
    this.feverHeat = 0;
    this._applyBarrelHeat(0, true);
    this.flashes[0].visible = false; this.flashes[1].visible = false;
    this.hinge.rotation.x = 0;
  }

  _applyBarrelHeat(heat, force = false) {
    if (!force && Math.abs(heat - this._lastHeatApplied) < 0.015) return;
    this._lastHeatApplied = heat;
    this._tmpColor.copy(this._barrelCoolColor).lerp(this._barrelHotColor, heat);
    this.barrelInst.setColorAt(0, this._tmpColor);
    this.barrelInst.setColorAt(1, this._tmpColor);
    if (this.barrelInst.instanceColor) this.barrelInst.instanceColor.needsUpdate = true;
  }

  update(dt, nx, ny, isFever = false, introBlend = 1.0) {
    this.swayTime += dt;
    const ready = THREE.MathUtils.clamp(introBlend, 0, 1);

    // Smooth HOT BARREL ember tint during Fever (0 extra draw calls)
    const targetHeat = isFever ? 1 : 0;
    this.feverHeat += (targetHeat - this.feverHeat) * Math.min(1, dt * 4.5);
    this._applyBarrelHeat(this.feverHeat);

    const targetYaw = (-nx * 0.34 + 0.17) * ready + (1 - ready) * 0.28;
    const targetPitch = (ny * 0.24 + 0.05) * ready + (1 - ready) * -0.14;
    const a = 1 - Math.pow(1 - 0.22, dt * 60);
    this.yaw += (targetYaw - this.yaw) * a;
    this.pitch += (targetPitch - this.pitch) * a;

    // Natural horizontal aim cant/roll inertia (smooth, tactile weapon weight)
    const safeDt = Math.max(dt, 0.004);
    const nxVel = THREE.MathUtils.clamp((nx - this.prevNx) / safeDt, -4.0, 4.0);
    this.prevNx = nx;
    const targetCant = (-nxVel * 0.032 - nx * 0.035) * ready;
    const cantAlpha = 1 - Math.pow(1 - 0.16, dt * 60);
    this.cantRoll += (targetCant - this.cantRoll) * cantAlpha;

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

    // 2-stage break-action reload: crisp break open -> chamber seat -> tactile spring-settle shut
    let hingeOpen = 0;
    let reloadBodyDip = 0;
    let reloadRoll = 0;
    let closeSnapPitch = 0;
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      const p = 1 - this.reloadTimer / this.reloadDuration;
      if (p < 0.30) {
        // Stage 1: Break open & eject
        const k = p / 0.30;
        const ease = 1 - Math.pow(1 - k, 3);
        hingeOpen = ease;
        reloadBodyDip = ease;
        reloadRoll = ease * 0.14;
      } else if (p < 0.72) {
        // Stage 2: Load fresh shells with subtle chamber seating pulse
        const k = (p - 0.30) / 0.42;
        const seatPulse = Math.sin(k * Math.PI * 2) * 0.05;
        hingeOpen = 1.0 + seatPulse;
        reloadBodyDip = 1.0 + seatPulse * 0.5;
        reloadRoll = 0.14 - k * 0.04;
      } else {
        // Stage 3: Snap barrels shut + subtle upward spring settle overshoot
        const k = (p - 0.72) / 0.28;
        const shutEase = 1 - Math.pow(k, 2.2);
        hingeOpen = Math.max(0, shutEase);
        reloadBodyDip = Math.max(0, shutEase);
        reloadRoll = 0.10 * shutEase;
        closeSnapPitch = Math.sin(k * Math.PI) * 0.055 * (1 - k * 0.3);
      }
    }
    this.hinge.rotation.x = -hingeOpen * 0.62;

    // Subtle figure-8 idle breathing sway (dampened during reload)
    const swayMask = 1 - Math.min(1, reloadBodyDip) * 0.85;
    const swayX = Math.sin(this.swayTime * 1.75) * 0.0045 * swayMask;
    const swayY = Math.cos(this.swayTime * 3.5) * 0.0028 * swayMask;

    const restDropY = (1 - ready) * -0.14;
    const restPullZ = (1 - ready) * 0.07;

    this.root.position.set(
      0.35 + swayX + reloadRoll * 0.06,
      -0.31 + swayY + restDropY - reloadBodyDip * 0.048,
      -0.52 + restPullZ + this.recoilZ + reloadBodyDip * 0.025
    );
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = this.yaw;
    this.root.rotation.x = this.pitch + this.recoilPitch - reloadBodyDip * 0.15 + closeSnapPitch;
    this.root.rotation.z = this.cantRoll + reloadRoll;
  }
}
