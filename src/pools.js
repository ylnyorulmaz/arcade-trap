/**
 * Object pools: clays + soft trails, InstancedMesh dust/shards/trails/shells & 2D overlays.
 * Zero per-frame allocations; all 470+ particles batched into <= 5 WebGL draw calls (0 when idle).
 */
import * as THREE from 'three';
import { CFG, CLAY_TYPES } from './config.js';

export class PoolManager {
  constructor(scene, toonGradient) {
    this.scene = scene;
    this.toonGradient = toonGradient;

    this.clays = [];
    this.dustParticles = [];
    this.shardParticles = [];
    this.trailParticles = [];
    this.shells = [];

    // 2D overlay pooled effects
    this.impactRings = [];
    this.floatingTexts = [];
    this.pelletTracers = [];
    this.sparks2D = [];
    this.muzzleSmoke = [];

    // Scratch objects for zero-allocation physics & InstancedMesh matrix composition
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpBack = new THREE.Vector3();
    this._tmpSmokeDir = new THREE.Vector3();
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._fadeBase = new THREE.Color(0x282633);

    this._initClayPool(14);
    this._initClayShadowPool(14);
    this._initDustPool(180);
    this._initShardPool(160);
    this._initTrailParticlePool(130);
    this._initShellPool(8);
    this._initOverlayPools();
    this._initMuzzleSmokePool(40);
  }

  _initClayPool(count) {
    // Shared geometries for zero-allocation pooling
    const domeGeo = new THREE.CylinderGeometry(CFG.CLAY_BASE_RADIUS * 0.86, CFG.CLAY_BASE_RADIUS, 0.11, 12);
    const rimGeo = new THREE.TorusGeometry(CFG.CLAY_BASE_RADIUS * 0.92, 0.038, 5, 12);
    rimGeo.rotateX(Math.PI / 2);
    const baseGeo = new THREE.CylinderGeometry(CFG.CLAY_BASE_RADIUS * 0.78, CFG.CLAY_BASE_RADIUS * 0.78, 0.03, 12);

    // Eye-friendly yet high-readability palettes across both DUSK & NIGHT themes
    this.clayPalettes = {
      [CLAY_TYPES.STANDARD]: {
        top: new THREE.MeshBasicMaterial({ color: 0xf2691e }),
        rim: new THREE.MeshBasicMaterial({ color: 0xffc670 }),
        bot: new THREE.MeshBasicMaterial({ color: 0x5c1f08 }),
        trailColor: new THREE.Color(0.95, 0.84, 0.72)
      },
      [CLAY_TYPES.GOLD]: {
        top: new THREE.MeshBasicMaterial({ color: 0xf0c930 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xfff2b8 }),
        bot: new THREE.MeshBasicMaterial({ color: 0x8c640d }),
        trailColor: new THREE.Color(0.96, 0.86, 0.44)
      },
      [CLAY_TYPES.WOBBLER]: {
        top: new THREE.MeshBasicMaterial({ color: 0x26cfc8 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xb2f2ee }),
        bot: new THREE.MeshBasicMaterial({ color: 0x0b4f52 }),
        trailColor: new THREE.Color(0.55, 0.92, 0.90)
      },
      [CLAY_TYPES.NOBIRD]: {
        top: new THREE.MeshBasicMaterial({ color: 0x1a1822 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xcc2c47 }),
        bot: new THREE.MeshBasicMaterial({ color: 0x0c0b10 }),
        trailColor: new THREE.Color(0.38, 0.22, 0.28)
      }
    };

    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const dome = new THREE.Mesh(domeGeo, this.clayPalettes.standard.top);
      const rim = new THREE.Mesh(rimGeo, this.clayPalettes.standard.rim);
      rim.position.y = -0.025;
      const bot = new THREE.Mesh(baseGeo, this.clayPalettes.standard.bot);
      bot.position.y = -0.055;
      group.add(dome, rim, bot);
      group.visible = false;
      this.scene.add(group);

      // Pre-allocated 12-segment soft air trail (NormalBlending prevents harsh night-mode glare)
      const segs = CFG.TRAIL_SEGMENTS;
      const positions = new Float32Array(segs * 3);
      const colors = new Float32Array(segs * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
        depthWrite: false
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      trailLine.visible = false;
      this.scene.add(trailLine);

      this.clays.push({
        active: false,
        type: CLAY_TYPES.STANDARD,
        isFeverBonus: false,
        slotIndex: -1,
        mesh: group,
        dome,
        rim,
        bot,
        trailLine,
        trailPos: positions,
        trailCol: colors,
        trailSampleTimer: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        hangRemaining: CFG.APEX_HANG_DURATION,
        inApex: false,
        apexGlow: 0,
        screenX: 0,
        screenY: 0,
        screenHitRadius: 0,
        onScreen: false,
        wobblePhase: 0,
        wobbleBaseVx: 0,
        smokeTimer: 0,
        currentScale: 1.0,
        shotsTakenDuringWave: 0
      });
    }
  }

  _initClayShadowPool(count) {
    // Ground-projected clay shadows in 1 InstancedMesh (0 draw calls when no clays in flight)
    const geo = new THREE.CircleGeometry(CFG.CLAY_BASE_RADIUS * 1.12, 10);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x090d14,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });
    this.clayShadowInst = new THREE.InstancedMesh(geo, mat, count);
    this.clayShadowInst.count = 0;
    this.clayShadowInst.visible = false;
    this.clayShadowInst.frustumCulled = false;
    this.scene.add(this.clayShadowInst);
  }

  _initDustPool(count) {
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    this.dustInst = new THREE.InstancedMesh(geo, mat, count);
    this.dustInst.count = 0;
    this.dustInst.visible = false;
    this.dustInst.frustumCulled = false;
    this.scene.add(this.dustInst);

    for (let i = 0; i < count; i++) {
      this.dustParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xf07427),
        life: 0,
        maxLife: 0.5,
        baseScale: 1
      });
    }
  }

  _initShardPool(count) {
    // Crisp triangular prism / shard geometry batched into 1 InstancedMesh
    const shape = new THREE.BufferGeometry();
    const verts = new Float32Array([
      0, 0.14, 0,
      -0.14, -0.09, 0.03,
      0.14, -0.09, -0.03
    ]);
    shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    shape.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.shardInst = new THREE.InstancedMesh(shape, mat, count);
    this.shardInst.count = 0;
    this.shardInst.visible = false;
    this.shardInst.frustumCulled = false;
    this.scene.add(this.shardInst);

    for (let i = 0; i < count; i++) {
      this.shardParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        color: new THREE.Color(0xf2691e),
        life: 0,
        maxLife: 0.9,
        baseScale: 1
      });
    }
  }

  _initTrailParticlePool(count) {
    const geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.trailInst = new THREE.InstancedMesh(geo, mat, count);
    this.trailInst.count = 0;
    this.trailInst.visible = false;
    this.trailInst.frustumCulled = false;
    this.scene.add(this.trailInst);

    for (let i = 0; i < count; i++) {
      this.trailParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        color: new THREE.Color(0xf0c930),
        life: 0,
        maxLife: 0.45,
        growRate: 0
      });
    }
  }

  _initShellPool(count) {
    // Ejected red/amber hull + brass base batched into 2 compact InstancedMeshes (0 draw calls when idle)
    const hullGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.085, 6);
    const brassGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.028, 6);
    const hullMat = new THREE.MeshBasicMaterial({ color: 0xd93c2b });
    const brassMat = new THREE.MeshBasicMaterial({ color: 0xe6c35c });

    this.shellHullInst = new THREE.InstancedMesh(hullGeo, hullMat, count);
    this.shellHullInst.count = 0;
    this.shellHullInst.visible = false;
    this.shellHullInst.frustumCulled = false;
    this.scene.add(this.shellHullInst);

    this.shellBrassInst = new THREE.InstancedMesh(brassGeo, brassMat, count);
    this.shellBrassInst.count = 0;
    this.shellBrassInst.visible = false;
    this.shellBrassInst.frustumCulled = false;
    this.scene.add(this.shellBrassInst);

    for (let i = 0; i < count; i++) {
      this.shells.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0
      });
    }
  }

  _initOverlayPools() {
    for (let i = 0; i < 12; i++) {
      this.impactRings.push({
        active: false,
        x: 0,
        y: 0,
        life: 0,
        maxLife: 0.22,
        maxRadius: 46,
        color: '#f2e8cf',
        secondaryColor: '#f07427',
        isDouble: false,
        isError: false
      });
    }
    for (let i = 0; i < 12; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -36,
        text: '',
        subtext: '',
        color: '#f0e8d8',
        variant: 'chip',
        life: 0,
        maxLife: 0.92,
        scale: 1
      });
    }
    for (let i = 0; i < 20; i++) {
      this.pelletTracers.push({
        active: false,
        x0: 0,
        y0: 0,
        x1: 0,
        y1: 0,
        life: 0,
        maxLife: 0.09,
        color: '#f0c478'
      });
    }
    for (let i = 0; i < 56; i++) {
      this.sparks2D.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        life: 0,
        maxLife: 0.28,
        color: '#f0b854'
      });
    }
  }

  _initMuzzleSmokePool(count) {
    for (let i = 0; i < count; i++) {
      this.muzzleSmoke.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxLife: 0.6,
        startRadius: 0.048,
        endRadius: 0.17,
        peakAlpha: 0.28,
        drag: 5.2,
        riseSpeed: 0.28,
        windFactor: 0.16,
        curlAmp: 0,
        curlFreq: 0,
        curlPhase: 0,
        rot: 0,
        rotVel: 0,
        spriteIdx: i % 3,
        warmDuration: 0.09,
        isFever: false,
        isWisp: false
      });
    }
  }

  _acquireMuzzleSmokeSlot() {
    let oldest = null;
    let oldestProgress = -1;
    for (let i = 0; i < this.muzzleSmoke.length; i++) {
      const p = this.muzzleSmoke[i];
      if (!p.active) return p;
      const progress = p.maxLife > 0 ? p.age / p.maxLife : 1;
      if (progress > oldestProgress) {
        oldestProgress = progress;
        oldest = p;
      }
    }
    return oldest;
  }

  _buildMuzzleBasis(muzzleDir) {
    const dir = this._tmpSmokeDir;
    if (muzzleDir) {
      dir.copy(muzzleDir).normalize();
    } else {
      dir.set(0, 0.08, -1).normalize();
    }
    // Cross(dir, worldUp(0,1,0)) = (-dir.z, 0, dir.x)
    const right = this._tmpRight;
    right.set(-dir.z, 0, dir.x);
    const rLen = Math.hypot(right.x, right.y, right.z);
    if (rLen < 1e-4) {
      right.set(1, 0, 0);
    } else {
      right.multiplyScalar(1 / rLen);
    }
    // Up = Cross(right, dir)
    const up = this._tmpUp;
    up.set(
      right.y * dir.z - right.z * dir.y,
      right.z * dir.x - right.x * dir.z,
      right.x * dir.y - right.y * dir.x
    ).normalize();
    return dir;
  }

  spawnClay(type, velX, velY, velZ, slotIndex, isFeverBonus) {
    for (let i = 0; i < this.clays.length; i++) {
      const c = this.clays[i];
      if (!c.active) {
        c.active = true;
        c.type = type;
        c.slotIndex = slotIndex;
        c.isFeverBonus = isFeverBonus;
        c.pos.copy(CFG.TRAP_POS);
        c.vel.set(velX, velY, velZ);
        c.age = 0;
        c.hangRemaining = CFG.APEX_HANG_DURATION;
        c.inApex = false;
        c.apexGlow = 0;
        c.onScreen = false;
        c.wobblePhase = Math.random() * Math.PI * 2;
        c.wobbleBaseVx = velX;
        c.smokeTimer = 0;
        c.trailSampleTimer = 0;
        c.currentScale = 1.0;

        const pal = this.clayPalettes[type];
        c.dome.material = pal.top;
        c.rim.material = pal.rim;
        c.bot.material = pal.bot;

        // Initialize trail buffer at launch point
        for (let s = 0; s < CFG.TRAIL_SEGMENTS; s++) {
          c.trailPos[s * 3] = c.pos.x;
          c.trailPos[s * 3 + 1] = c.pos.y;
          c.trailPos[s * 3 + 2] = c.pos.z;
          const fade = Math.pow(1 - s / (CFG.TRAIL_SEGMENTS - 1), 1.5);
          c.trailCol[s * 3] = pal.trailColor.r * fade;
          c.trailCol[s * 3 + 1] = pal.trailColor.g * fade;
          c.trailCol[s * 3 + 2] = pal.trailColor.b * fade;
        }
        c.trailLine.geometry.attributes.position.needsUpdate = true;
        c.trailLine.geometry.attributes.color.needsUpdate = true;
        c.trailLine.visible = type !== CLAY_TYPES.NOBIRD;

        c.mesh.position.copy(c.pos);
        c.mesh.scale.setScalar(1);
        c.mesh.visible = true;

        this.spawnLaunchPuff();
        return c;
      }
    }
    return null;
  }

  spawnLaunchPuff() {
    for (let k = 0; k < 5; k++) {
      this.spawnTrailParticle(
        CFG.TRAP_POS.x + (Math.random() - 0.5) * 0.5,
        CFG.TRAP_POS.y + 0.05,
        CFG.TRAP_POS.z + 0.35,
        (Math.random() - 0.5) * 1.4,
        0.8 + Math.random() * 1.2,
        -0.5 + Math.random() * 1.0,
        0xcfcac0,
        0.28,
        1.8
      );
    }
  }

  spawnDustedExplosion(pos, baseVel, type) {
    const colorMain = type === CLAY_TYPES.GOLD ? 0xf0c930 : (type === CLAY_TYPES.WOBBLER ? 0x26cfc8 : 0xf06d22);
    const colorHi = type === CLAY_TYPES.GOLD ? 0xfaecc0 : (type === CLAY_TYPES.WOBBLER ? 0xa3ebe6 : 0xf2b96d);
    let spawned = 0;
    const targetCount = 24;
    for (let i = 0; i < this.dustParticles.length && spawned < targetCount; i++) {
      const p = this.dustParticles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(pos);
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;
        const speed = 2.0 + Math.random() * 6.2;
        p.vel.set(
          baseVel.x * 0.25 + Math.cos(theta) * Math.cos(phi) * speed,
          baseVel.y * 0.25 + Math.sin(phi) * speed + 1.5,
          baseVel.z * 0.25 + Math.sin(theta) * Math.cos(phi) * speed
        );
        p.life = 0.40 + Math.random() * 0.24;
        p.maxLife = p.life;
        p.baseScale = 0.8 + Math.random() * 1.15;
        p.color.setHex(spawned % 3 === 0 ? colorHi : colorMain);
        spawned++;
      }
    }
  }

  spawnChipShards(pos, baseVel, type) {
    const colorHex = type === CLAY_TYPES.GOLD ? 0xf0c930
      : (type === CLAY_TYPES.WOBBLER ? 0x26cfc8
      : (type === CLAY_TYPES.NOBIRD ? 0x2b2636 : 0xf2691e));
    const targetCount = 12 + Math.floor(Math.random() * 3);
    let spawned = 0;
    for (let i = 0; i < this.shardParticles.length && spawned < targetCount; i++) {
      const s = this.shardParticles[i];
      if (!s.active) {
        s.active = true;
        s.pos.copy(pos);
        const ang = (spawned / targetCount) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 2.8 + Math.random() * 5.0;
        s.vel.set(
          baseVel.x * 0.45 + Math.cos(ang) * spd,
          baseVel.y * 0.35 + (Math.random() - 0.1) * 4.8 + 1.8,
          baseVel.z * 0.45 + Math.sin(ang) * spd
        );
        s.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        s.rotVel.set(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        );
        s.life = 0.68 + Math.random() * 0.30;
        s.maxLife = s.life;
        s.baseScale = 1.1 + Math.random() * 0.8;
        s.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  spawnGroundSmash(pos, type) {
    const colorHex = type === CLAY_TYPES.NOBIRD ? 0x2a2733 : 0xb84a1c;
    let spawned = 0;
    for (let i = 0; i < this.dustParticles.length && spawned < 8; i++) {
      const p = this.dustParticles[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(pos.x, 0.25, pos.z);
        p.vel.set((Math.random() - 0.5) * 4.2, 1.5 + Math.random() * 2.4, (Math.random() - 0.5) * 4.2);
        p.life = 0.34;
        p.maxLife = 0.34;
        p.baseScale = 0.82;
        p.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  spawnTrailParticle(x, y, z, vx, vy, vz, colorHex, life, growRate) {
    for (let i = 0; i < this.trailParticles.length; i++) {
      const tp = this.trailParticles[i];
      if (!tp.active) {
        tp.active = true;
        tp.pos.set(x, y, z);
        tp.vel.set(vx, vy, vz);
        tp.rot.set(Math.random() * 3, Math.random() * 3, 0);
        tp.life = life;
        tp.maxLife = life;
        tp.growRate = growRate;
        tp.color.setHex(colorHex);
        return;
      }
    }
  }

  ejectShells(originWorldPos, cameraQuat, count = 2) {
    const targetCount = Math.max(1, Math.min(2, count));
    const right = this._tmpRight.set(1, 0, 0).applyQuaternion(cameraQuat);
    const up = this._tmpUp.set(0, 1, 0).applyQuaternion(cameraQuat);
    const back = this._tmpBack.set(0, 0, 1).applyQuaternion(cameraQuat);

    let spawned = 0;
    for (let i = 0; i < this.shells.length && spawned < targetCount; i++) {
      const sh = this.shells[i];
      if (!sh.active) {
        sh.active = true;
        sh.pos.copy(originWorldPos)
          .addScaledVector(right, (spawned === 0 ? -0.02 : 0.03));
        sh.vel.set(0, 0, 0)
          .addScaledVector(right, 0.75 + spawned * 0.42 + Math.random() * 0.25)
          .addScaledVector(up, 1.55 + Math.random() * 0.35)
          .addScaledVector(back, 0.45 + Math.random() * 0.25);
        sh.rot.set(0, 0, 0);
        sh.rotVel.set(14 + Math.random() * 8, 8, -12 - Math.random() * 8);
        sh.life = 0.95;
        spawned++;
      }
    }
  }

  spawnImpactRing(x, y, isDusted, color, isError = false) {
    for (let i = 0; i < this.impactRings.length; i++) {
      const r = this.impactRings[i];
      if (!r.active) {
        r.active = true;
        r.x = x;
        r.y = y;
        r.life = isDusted ? 0.24 : 0.19;
        r.maxLife = r.life;
        r.maxRadius = isDusted ? 54 : 40;
        r.color = isError ? '#e04f5f' : '#f2e8cf';
        r.secondaryColor = color;
        r.isDouble = isDusted;
        r.isError = isError;
        return;
      }
    }
  }

  spawnMuzzleSmoke(worldPos, muzzleDir = null, windX = 0, isFever = false) {
    // Support legacy 3-arg signature (worldPos, windX, isFever) defensively
    if (typeof muzzleDir === 'number') {
      isFever = Boolean(windX);
      windX = muzzleDir;
      muzzleDir = null;
    }

    // Dedicated zero-GC 40-slot soft smoke pool (never touches trailInst BoxGeometry)
    const dir = this._buildMuzzleBasis(muzzleDir);
    const right = this._tmpRight;
    const up = this._tmpUp;

    // Stage 1: Muzzle Blast — 5 to 7 soft multi-lobe puffs with exponential air drag
    const count = isFever ? 7 : (Math.random() < 0.5 ? 5 : 6);
    const coreCount = 2;
    const ringCount = Math.max(1, count - coreCount);
    const ringBaseAng = Math.random() * Math.PI * 2;

    for (let k = 0; k < count; k++) {
      const p = this._acquireMuzzleSmokeSlot();
      if (!p) break;

      const isCore = k < coreCount;
      p.active = true;
      p.age = 0;
      p.isFever = isFever;
      p.isWisp = false;
      p.spriteIdx = (k + (isFever ? 1 : 0)) % 3;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() < 0.5 ? -1 : 1) * (0.38 + Math.random() * 0.62);
      p.curlPhase = Math.random() * Math.PI * 2;

      if (isCore) {
        const fwdOffset = 0.04 + k * 0.06 + Math.random() * 0.03;
        const jitterR = (Math.random() - 0.5) * 0.04;
        const jitterU = (Math.random() - 0.5) * 0.035;
        p.pos.copy(worldPos)
          .addScaledVector(dir, fwdOffset)
          .addScaledVector(right, jitterR)
          .addScaledVector(up, jitterU);

        const fwdSpd = 1.65 + Math.random() * 0.65 - k * 0.25;
        const latR = (Math.random() - 0.5) * 0.28;
        const latU = 0.06 + Math.random() * 0.20;
        p.vel.set(0, 0, 0)
          .addScaledVector(dir, fwdSpd)
          .addScaledVector(right, latR)
          .addScaledVector(up, latU);

        p.drag = 5.4 + Math.random() * 1.1;
        p.riseSpeed = 0.22 + Math.random() * 0.12;
        p.windFactor = 0.14;
        p.curlAmp = 0.05;
        p.curlFreq = 3.4 + Math.random() * 0.9;
        p.startRadius = 0.042 + Math.random() * 0.012;
        p.endRadius = 0.145 + Math.random() * 0.045;
        p.maxLife = 0.44 + Math.random() * 0.18;
        p.peakAlpha = isFever ? (0.29 + Math.random() * 0.04) : (0.26 + Math.random() * 0.04);
        p.warmDuration = isFever ? 0.115 : 0.095;
      } else {
        const ringIdx = k - coreCount;
        const ang = ringBaseAng + (ringIdx / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const fwdOffset = 0.02 + Math.random() * 0.06;
        const radOffset = 0.018 + Math.random() * 0.024;
        p.pos.copy(worldPos)
          .addScaledVector(dir, fwdOffset)
          .addScaledVector(right, cosA * radOffset)
          .addScaledVector(up, sinA * radOffset);

        const fwdSpd = 0.72 + Math.random() * 0.68;
        const radSpd = 0.36 + Math.random() * 0.30;
        p.vel.set(0, 0, 0)
          .addScaledVector(dir, fwdSpd)
          .addScaledVector(right, cosA * radSpd)
          .addScaledVector(up, sinA * radSpd + 0.08);
        p.vel.x += windX * 0.06;

        p.drag = 4.6 + Math.random() * 1.1;
        p.riseSpeed = 0.26 + Math.random() * 0.14;
        p.windFactor = 0.18;
        p.curlAmp = 0.085;
        p.curlFreq = 3.1 + Math.random() * 1.4;
        p.startRadius = 0.046 + Math.random() * 0.018;
        p.endRadius = 0.155 + Math.random() * 0.055;
        p.maxLife = 0.52 + Math.random() * 0.24;
        p.peakAlpha = isFever ? (0.27 + Math.random() * 0.05) : (0.24 + Math.random() * 0.05);
        p.warmDuration = isFever ? 0.105 : 0.085;
      }
    }
  }

  spawnBarrelSmokeWisp(worldPos, muzzleDir = null, windX = 0, isFever = false) {
    // Stage 2: Hot Barrel Curl — delicate post-shot wisp rising with wind & sinusoidal curl
    const p = this._acquireMuzzleSmokeSlot();
    if (!p) return null;

    const dir = this._buildMuzzleBasis(muzzleDir);
    const right = this._tmpRight;
    const up = this._tmpUp;

    p.active = true;
    p.age = 0;
    p.isFever = isFever;
    p.isWisp = true;
    p.spriteIdx = Math.floor(Math.random() * 3);
    p.rot = Math.random() * Math.PI * 2;
    p.rotVel = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.7);
    p.curlPhase = Math.random() * Math.PI * 2;

    p.pos.copy(worldPos)
      .addScaledVector(dir, 0.018)
      .addScaledVector(right, (Math.random() - 0.5) * 0.016)
      .addScaledVector(up, 0.008 + Math.random() * 0.012);

    p.vel.set(0, 0, 0)
      .addScaledVector(dir, 0.14 + Math.random() * 0.12)
      .addScaledVector(right, (Math.random() - 0.5) * 0.06);
    p.vel.x += windX * 0.08;
    p.vel.y += 0.24 + Math.random() * 0.14;

    p.drag = 2.4 + Math.random() * 0.6;
    p.riseSpeed = 0.40 + Math.random() * 0.16;
    p.windFactor = 0.22;
    p.curlAmp = 0.20 + Math.random() * 0.10;
    p.curlFreq = 5.0 + Math.random() * 1.8;
    p.startRadius = 0.022 + Math.random() * 0.008;
    p.endRadius = 0.092 + Math.random() * 0.035;
    p.maxLife = 0.62 + Math.random() * 0.24;
    p.peakAlpha = isFever ? (0.22 + Math.random() * 0.04) : (0.18 + Math.random() * 0.04);
    p.warmDuration = isFever ? 0.075 : 0;
    return p;
  }

  clearMuzzleSmoke() {
    for (let i = 0; i < this.muzzleSmoke.length; i++) {
      this.muzzleSmoke[i].active = false;
    }
  }

  spawnFloatingText(x, y, text, color, subtext = '', scale = 1, variant = 'chip', replaceSameVariant = false) {
    // Optionally refresh an existing active alert of the same variant (e.g. rapid CLICK! EMPTY taps)
    if (replaceSameVariant) {
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        if (ft.active && ft.variant === variant) {
          ft.x = x;
          ft.y = y;
          ft.vy = -26;
          ft.text = text;
          ft.subtext = subtext;
          ft.color = color;
          ft.life = 0.88;
          ft.maxLife = 0.88;
          ft.scale = scale;
          return ft;
        }
      }
    }

    let slot = null;
    let oldestLife = Infinity;
    let oldestSlot = null;
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        slot = ft;
        break;
      }
      if (ft.life < oldestLife) {
        oldestLife = ft.life;
        oldestSlot = ft;
      }
    }
    const target = slot || oldestSlot;
    if (!target) return null;

    target.active = true;
    target.x = x;
    target.y = y;
    target.vy = (variant === 'empty' || variant === 'reload') ? -26 : -38;
    target.text = text;
    target.subtext = subtext;
    target.color = color;
    target.variant = variant;
    target.life = (variant === 'empty' || variant === 'reload') ? 0.88 : 0.96;
    target.maxLife = target.life;
    target.scale = scale;
    return target;
  }

  spawnPelletTracers(originX, originY, targetX, targetY, isFever = false) {
    const count = isFever ? 5 : 4;
    let spawned = 0;
    for (let i = 0; i < this.pelletTracers.length && spawned < count; i++) {
      const tr = this.pelletTracers[i];
      if (!tr.active) {
        const ang = (spawned / count) * Math.PI * 2 + Math.random() * 0.9;
        const spread = 3 + Math.random() * 11;
        tr.active = true;
        tr.x0 = originX + (Math.random() - 0.5) * 8;
        tr.y0 = originY + (Math.random() - 0.5) * 6;
        tr.x1 = targetX + Math.cos(ang) * spread;
        tr.y1 = targetY + Math.sin(ang) * spread;
        tr.life = 0.085 + Math.random() * 0.015;
        tr.maxLife = tr.life;
        tr.color = isFever ? (spawned % 2 === 0 ? '#f5d259' : '#eb8d3b') : (spawned % 2 === 0 ? '#f0c97a' : '#e09648');
        spawned++;
      }
    }
  }

  spawnHitSparks2D(x, y, count = 10, primaryColor = '#f0a943', accentColor = '#f5e4b8') {
    let spawned = 0;
    for (let i = 0; i < this.sparks2D.length && spawned < count; i++) {
      const sp = this.sparks2D[i];
      if (!sp.active) {
        const ang = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const spd = 75 + Math.random() * 165;
        sp.active = true;
        sp.x = x;
        sp.y = y;
        sp.vx = Math.cos(ang) * spd;
        sp.vy = Math.sin(ang) * spd - 24;
        sp.size = spawned % 3 === 0 ? 3 : 2;
        sp.life = 0.22 + Math.random() * 0.14;
        sp.maxLife = sp.life;
        sp.color = spawned % 3 === 0 ? accentColor : primaryColor;
        spawned++;
      }
    }
  }

  spawnCelebrationBurst(isPerfect = false) {
    // Reuses existing dust & trail InstancedMesh pools (0 extra WebGL draw calls)
    const centers = isPerfect
      ? [
          { x: -6.5, y: 8.6, z: -26, colA: 0xf0c930, colB: 0xf07427 },
          { x: 0.0,  y: 10.2, z: -28, colA: 0xf5e08a, colB: 0x38cfc8 },
          { x: 6.5,  y: 8.6, z: -26, colA: 0xf0c930, colB: 0xf07427 }
        ]
      : [
          { x: -3.8, y: 8.4, z: -26, colA: 0xf0c930, colB: 0xf07427 },
          { x: 3.8,  y: 8.8, z: -26, colA: 0xf0b348, colB: 0x38cfc8 }
        ];

    const perCenter = isPerfect ? 14 : 10;
    for (let c = 0; c < centers.length; c++) {
      const ctr = centers[c];
      let spawned = 0;
      for (let i = 0; i < this.trailParticles.length && spawned < perCenter; i++) {
        const tp = this.trailParticles[i];
        if (!tp.active) {
          const theta = (spawned / perCenter) * Math.PI * 2 + Math.random() * 0.3;
          const phi = (Math.random() - 0.35) * Math.PI * 0.8;
          const spd = 2.4 + Math.random() * 4.2;
          tp.active = true;
          tp.pos.set(ctr.x, ctr.y, ctr.z);
          tp.vel.set(
            Math.cos(theta) * Math.cos(phi) * spd,
            Math.sin(phi) * spd + 1.4,
            Math.sin(theta) * Math.cos(phi) * spd * 0.5
          );
          tp.rot.set(Math.random() * 3, Math.random() * 3, 0);
          tp.life = 0.65 + Math.random() * 0.35;
          tp.maxLife = tp.life;
          tp.growRate = 0.5;
          tp.color.setHex(spawned % 2 === 0 ? ctr.colA : ctr.colB);
          spawned++;
        }
      }
    }
  }

  clearAllClays() {
    for (let i = 0; i < this.clays.length; i++) {
      this.clays[i].active = false;
      this.clays[i].mesh.visible = false;
      this.clays[i].trailLine.visible = false;
    }
    if (this.clayShadowInst) {
      this.clayShadowInst.count = 0;
      this.clayShadowInst.visible = false;
    }
  }

  updateClayShadows() {
    if (!this.clayShadowInst) return;
    const d = this._dummyObj;
    let count = 0;
    for (let i = 0; i < this.clays.length; i++) {
      const c = this.clays[i];
      if (!c.active) continue;
      // Ground shadow shrinks softly as altitude increases
      const alt = Math.max(0, c.pos.y);
      const altFactor = THREE.MathUtils.clamp(1.05 - alt * 0.045, 0.30, 1.05);
      const sx = c.currentScale * altFactor * 1.18;
      const sz = sx * 0.82;
      d.position.set(c.pos.x, 0.03, c.pos.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(sx, 1, sz);
      d.updateMatrix();
      this.clayShadowInst.setMatrixAt(count, d.matrix);
      count++;
    }
    this.clayShadowInst.count = count;
    this.clayShadowInst.visible = count > 0;
    if (count > 0) {
      this.clayShadowInst.instanceMatrix.needsUpdate = true;
    }
  }

  updateParticles(dt) {
    const d = this._dummyObj;

    // 1. Dust cloud puffs -> batched into 1 InstancedMesh
    let dustCount = 0;
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.8));
      p.vel.y -= 2.4 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const ratio = p.life / p.maxLife;
      // Gently swell then shrink away for smooth dissolve without per-particle materials
      const sc = p.baseScale * Math.sin(ratio * Math.PI * 0.85) * 1.15;
      d.position.copy(p.pos);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(Math.max(0.01, sc));
      d.updateMatrix();
      this.dustInst.setMatrixAt(dustCount, d.matrix);
      this._tmpColor.copy(this._fadeBase).lerp(p.color, ratio);
      this.dustInst.setColorAt(dustCount, this._tmpColor);
      dustCount++;
    }
    this.dustInst.count = dustCount;
    this.dustInst.visible = dustCount > 0;
    if (dustCount > 0) {
      this.dustInst.instanceMatrix.needsUpdate = true;
      if (this.dustInst.instanceColor) this.dustInst.instanceColor.needsUpdate = true;
    }

    // 2. Spinning triangular shards -> batched into 1 InstancedMesh
    let shardCount = 0;
    for (let i = 0; i < this.shardParticles.length; i++) {
      const s = this.shardParticles[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0 || s.pos.y < 0.05) {
        s.active = false;
        continue;
      }
      s.vel.y -= CFG.GRAVITY * 1.1 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;
      const fadeScale = Math.min(1, (s.life / s.maxLife) * 2.2);
      d.position.copy(s.pos);
      d.rotation.set(s.rot.x, s.rot.y, s.rot.z);
      d.scale.setScalar(Math.max(0.01, s.baseScale * fadeScale));
      d.updateMatrix();
      this.shardInst.setMatrixAt(shardCount, d.matrix);
      this.shardInst.setColorAt(shardCount, s.color);
      shardCount++;
    }
    this.shardInst.count = shardCount;
    this.shardInst.visible = shardCount > 0;
    if (shardCount > 0) {
      this.shardInst.instanceMatrix.needsUpdate = true;
      if (this.shardInst.instanceColor) this.shardInst.instanceColor.needsUpdate = true;
    }

    // 3. Sparkle / Smoke trail particles -> batched into 1 InstancedMesh
    let trailCount = 0;
    for (let i = 0; i < this.trailParticles.length; i++) {
      const tp = this.trailParticles[i];
      if (!tp.active) continue;
      tp.life -= dt;
      if (tp.life <= 0) {
        tp.active = false;
        continue;
      }
      tp.pos.addScaledVector(tp.vel, dt);
      const ratio = tp.life / tp.maxLife;
      const sc = Math.max(0.01, (1 + (1 - ratio) * tp.growRate) * Math.min(1, ratio * 2.4));
      d.position.copy(tp.pos);
      d.rotation.set(tp.rot.x, tp.rot.y, tp.rot.z);
      d.scale.setScalar(sc);
      d.updateMatrix();
      this.trailInst.setMatrixAt(trailCount, d.matrix);
      this._tmpColor.copy(this._fadeBase).lerp(tp.color, ratio);
      this.trailInst.setColorAt(trailCount, this._tmpColor);
      trailCount++;
    }
    this.trailInst.count = trailCount;
    this.trailInst.visible = trailCount > 0;
    if (trailCount > 0) {
      this.trailInst.instanceMatrix.needsUpdate = true;
      if (this.trailInst.instanceColor) this.trailInst.instanceColor.needsUpdate = true;
    }

    // 4. Ejected shotgun shells -> batched into 2 compact InstancedMeshes
    let shellCount = 0;
    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      if (!sh.active) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.active = false;
        continue;
      }
      sh.vel.y -= 7.8 * dt;
      sh.pos.addScaledVector(sh.vel, dt);
      sh.rot.x += sh.rotVel.x * dt;
      sh.rot.y += sh.rotVel.y * dt;
      sh.rot.z += sh.rotVel.z * dt;

      d.position.copy(sh.pos);
      d.rotation.set(sh.rot.x, sh.rot.y, sh.rot.z);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.shellHullInst.setMatrixAt(shellCount, d.matrix);

      // Offset brass base along shell's local -Y axis
      d.translateY(-0.04);
      d.updateMatrix();
      this.shellBrassInst.setMatrixAt(shellCount, d.matrix);
      shellCount++;
    }
    this.shellHullInst.count = shellCount;
    this.shellHullInst.visible = shellCount > 0;
    this.shellBrassInst.count = shellCount;
    this.shellBrassInst.visible = shellCount > 0;
    if (shellCount > 0) {
      this.shellHullInst.instanceMatrix.needsUpdate = true;
      this.shellBrassInst.instanceMatrix.needsUpdate = true;
    }
  }

  updateOverlayEffects(dt, windX = 0) {
    for (let i = 0; i < this.impactRings.length; i++) {
      const r = this.impactRings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - dt * 2.8);
      if (ft.life <= 0) ft.active = false;
    }
    for (let i = 0; i < this.pelletTracers.length; i++) {
      const tr = this.pelletTracers[i];
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) tr.active = false;
    }
    for (let i = 0; i < this.sparks2D.length; i++) {
      const sp = this.sparks2D[i];
      if (!sp.active) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.active = false;
        continue;
      }
      sp.vx *= Math.max(0, 1 - dt * 4.5);
      sp.vy = sp.vy * Math.max(0, 1 - dt * 4.5) + 190 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }
    for (let i = 0; i < this.muzzleSmoke.length; i++) {
      const p = this.muzzleSmoke[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxLife) {
        p.active = false;
        continue;
      }
      // Exponential air drag smoothly brakes initial muzzle blast velocity
      const dragFactor = Math.exp(-p.drag * dt);
      p.vel.multiplyScalar(dragFactor);
      const curlX = p.curlAmp > 0 ? Math.sin(p.age * p.curlFreq + p.curlPhase) * p.curlAmp : 0;
      p.pos.x += (p.vel.x + windX * p.windFactor + curlX) * dt;
      p.pos.y += (p.vel.y + p.riseSpeed) * dt;
      p.pos.z += p.vel.z * dt;
      p.rot += p.rotVel * dt;
    }
  }
}
