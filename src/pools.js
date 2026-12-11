/** Object pools: clays + trails, dust, triangle shards, smoke, shells & 2D overlays */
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

    // Scratch vectors for zero-allocation shell ejection
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpBack = new THREE.Vector3();

    this._initClayPool(14);
    this._initDustPool(180);
    this._initShardPool(160);
    this._initTrailParticlePool(130);
    this._initShellPool(8);
    this._initOverlayPools();
  }

  _initClayPool(count) {
    // Shared geometries for zero-allocation pooling
    const domeGeo = new THREE.CylinderGeometry(CFG.CLAY_BASE_RADIUS * 0.86, CFG.CLAY_BASE_RADIUS, 0.11, 12);
    const rimGeo = new THREE.TorusGeometry(CFG.CLAY_BASE_RADIUS * 0.92, 0.036, 5, 12);
    rimGeo.rotateX(Math.PI / 2);
    const baseGeo = new THREE.CylinderGeometry(CFG.CLAY_BASE_RADIUS * 0.78, CFG.CLAY_BASE_RADIUS * 0.78, 0.03, 12);

    this.clayPalettes = {
      [CLAY_TYPES.STANDARD]: {
        top: new THREE.MeshBasicMaterial({ color: 0xff5a00 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xffb340 }),
        bot: new THREE.MeshBasicMaterial({ color: 0x6b2100 }),
        trailColor: new THREE.Color(1.0, 0.98, 0.94)
      },
      [CLAY_TYPES.GOLD]: {
        top: new THREE.MeshBasicMaterial({ color: 0xffe600 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xfffbe0 }),
        bot: new THREE.MeshBasicMaterial({ color: 0xa67c00 }),
        trailColor: new THREE.Color(1.0, 0.92, 0.35)
      },
      [CLAY_TYPES.WOBBLER]: {
        top: new THREE.MeshBasicMaterial({ color: 0x00f5e9 }),
        rim: new THREE.MeshBasicMaterial({ color: 0xb8fffc }),
        bot: new THREE.MeshBasicMaterial({ color: 0x006666 }),
        trailColor: new THREE.Color(0.65, 1.0, 0.98)
      },
      [CLAY_TYPES.NOBIRD]: {
        top: new THREE.MeshBasicMaterial({ color: 0x18171f }),
        rim: new THREE.MeshBasicMaterial({ color: 0x5c1824 }),
        bot: new THREE.MeshBasicMaterial({ color: 0x0a090d }),
        trailColor: new THREE.Color(0.32, 0.28, 0.34)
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

      // Pre-allocated 12-segment fading air trail
      const segs = CFG.TRAIL_SEGMENTS;
      const positions = new Float32Array(segs * 3);
      const colors = new Float32Array(segs * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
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
        wobblePhase: 0,
        wobbleBaseVx: 0,
        smokeTimer: 0,
        currentScale: 1.0,
        shotsTakenDuringWave: 0
      });
    }
  }

  _initDustPool(count) {
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.dustParticles.push({
        active: false,
        mesh,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        baseScale: 1
      });
    }
  }

  _initShardPool(count) {
    // Crisp triangular prism / shard geometry
    const shape = new THREE.BufferGeometry();
    const verts = new Float32Array([
      0, 0.14, 0,
      -0.14, -0.09, 0.03,
      0.14, -0.09, -0.03
    ]);
    shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    shape.computeVertexNormals();

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5a00, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(shape, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shardParticles.push({
        active: false,
        mesh,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.9,
        baseScale: 1
      });
    }
  }

  _initTrailParticlePool(count) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailParticles.push({
        active: false,
        mesh,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
        growRate: 0
      });
    }
  }

  _initShellPool(count) {
    // Yellow/brass empty shotgun shell
    const hullGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.085, 6);
    const brassGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.028, 6);
    const hullMat = new THREE.MeshBasicMaterial({ color: 0xf7c928 });
    const brassMat = new THREE.MeshBasicMaterial({ color: 0xffe97d });

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      const brass = new THREE.Mesh(brassGeo, brassMat);
      brass.position.y = -0.04;
      g.add(hull, brass);
      g.visible = false;
      this.scene.add(g);
      this.shells.push({
        active: false,
        mesh: g,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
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
        maxRadius: 48,
        color: '#ffffff',
        secondaryColor: '#ff6a00',
        isDouble: false,
        isError: false
      });
    }
    for (let i = 0; i < 18; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -42,
        text: '',
        subtext: '',
        color: '#ffffff',
        life: 0,
        maxLife: 0.85,
        scale: 1
      });
    }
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
          const fade = Math.pow(1 - s / (CFG.TRAIL_SEGMENTS - 1), 1.45);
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

        // Launch puff at trap house slot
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
        0xe0ddd5,
        0.28,
        2.2
      );
    }
  }

  spawnDustedExplosion(pos, baseVel, type) {
    const colorMain = type === CLAY_TYPES.GOLD ? 0xffe600 : (type === CLAY_TYPES.WOBBLER ? 0x00f5e9 : 0xff6200);
    const colorHi = type === CLAY_TYPES.GOLD ? 0xfffbe0 : (type === CLAY_TYPES.WOBBLER ? 0xb8fffc : 0xffb84d);
    let spawned = 0;
    const targetCount = 26;
    for (let i = 0; i < this.dustParticles.length && spawned < targetCount; i++) {
      const p = this.dustParticles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(pos);
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;
        const speed = 2.0 + Math.random() * 6.5;
        p.vel.set(
          baseVel.x * 0.25 + Math.cos(theta) * Math.cos(phi) * speed,
          baseVel.y * 0.25 + Math.sin(phi) * speed + 1.5,
          baseVel.z * 0.25 + Math.sin(theta) * Math.cos(phi) * speed
        );
        p.life = 0.42 + Math.random() * 0.26;
        p.maxLife = p.life;
        p.baseScale = 0.85 + Math.random() * 1.25;
        p.mat.color.setHex(spawned % 3 === 0 ? colorHi : colorMain);
        p.mat.opacity = 1;
        p.mesh.position.copy(p.pos);
        p.mesh.scale.setScalar(p.baseScale);
        p.mesh.visible = true;
        spawned++;
      }
    }
  }

  spawnChipShards(pos, baseVel, type) {
    const colorHex = type === CLAY_TYPES.GOLD ? 0xffe600
      : (type === CLAY_TYPES.WOBBLER ? 0x00f5e9
      : (type === CLAY_TYPES.NOBIRD ? 0x22202b : 0xff5a00));
    const targetCount = 12 + Math.floor(Math.random() * 3); // 12-14 spinning triangular shards
    let spawned = 0;
    for (let i = 0; i < this.shardParticles.length && spawned < targetCount; i++) {
      const s = this.shardParticles[i];
      if (!s.active) {
        s.active = true;
        s.pos.copy(pos);
        const ang = (spawned / targetCount) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 2.8 + Math.random() * 5.2;
        s.vel.set(
          baseVel.x * 0.45 + Math.cos(ang) * spd,
          baseVel.y * 0.35 + (Math.random() - 0.1) * 5.0 + 1.8,
          baseVel.z * 0.45 + Math.sin(ang) * spd
        );
        s.rotVel.set(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18
        );
        s.life = 0.72 + Math.random() * 0.32;
        s.maxLife = s.life;
        s.baseScale = 1.15 + Math.random() * 0.85;
        s.mat.color.setHex(colorHex);
        s.mesh.position.copy(s.pos);
        s.mesh.scale.setScalar(s.baseScale);
        s.mesh.visible = true;
        spawned++;
      }
    }
  }

  spawnGroundSmash(pos, type) {
    const colorHex = type === CLAY_TYPES.NOBIRD ? 0x2b2933 : 0xc44914;
    let spawned = 0;
    for (let i = 0; i < this.dustParticles.length && spawned < 8; i++) {
      const p = this.dustParticles[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(pos.x, 0.25, pos.z);
        p.vel.set((Math.random() - 0.5) * 4.5, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 4.5);
        p.life = 0.35;
        p.maxLife = 0.35;
        p.baseScale = 0.85;
        p.mat.color.setHex(colorHex);
        p.mat.opacity = 0.85;
        p.mesh.position.copy(p.pos);
        p.mesh.visible = true;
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
        tp.life = life;
        tp.maxLife = life;
        tp.growRate = growRate;
        tp.mat.color.setHex(colorHex);
        tp.mat.opacity = 0.9;
        tp.mesh.position.copy(tp.pos);
        tp.mesh.scale.setScalar(1.0);
        tp.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        tp.mesh.visible = true;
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
        sh.rotVel.set(14 + Math.random() * 8, 8, -12 - Math.random() * 8);
        sh.life = 0.95;
        sh.mesh.position.copy(sh.pos);
        sh.mesh.visible = true;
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
        r.maxRadius = isDusted ? 58 : 42;
        r.color = isError ? '#ff2a4d' : '#ffffff';
        r.secondaryColor = color;
        r.isDouble = isDusted;
        r.isError = isError;
        return;
      }
    }
  }

  spawnFloatingText(x, y, text, color, subtext = '', scale = 1) {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -48;
        ft.text = text;
        ft.subtext = subtext;
        ft.color = color;
        ft.life = 0.92;
        ft.maxLife = 0.92;
        ft.scale = scale;
        return;
      }
    }
  }

  clearAllClays() {
    for (let i = 0; i < this.clays.length; i++) {
      this.clays[i].active = false;
      this.clays[i].mesh.visible = false;
      this.clays[i].trailLine.visible = false;
    }
  }

  updateParticles(dt) {
    // Dust cloud puffs
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.8));
      p.vel.y -= 2.4 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const ratio = p.life / p.maxLife;
      p.mesh.position.copy(p.pos);
      p.mesh.scale.setScalar(p.baseScale * (1.5 - ratio * 0.7));
      p.mat.opacity = ratio;
    }

    // Spinning triangular shards
    for (let i = 0; i < this.shardParticles.length; i++) {
      const s = this.shardParticles[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0 || s.pos.y < 0.05) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= CFG.GRAVITY * 1.1 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      const fadeScale = Math.min(1, (s.life / s.maxLife) * 2.2);
      s.mesh.scale.setScalar(s.baseScale * fadeScale);
    }

    // Sparkle / Smoke trail particles
    for (let i = 0; i < this.trailParticles.length; i++) {
      const tp = this.trailParticles[i];
      if (!tp.active) continue;
      tp.life -= dt;
      if (tp.life <= 0) {
        tp.active = false;
        tp.mesh.visible = false;
        continue;
      }
      tp.pos.addScaledVector(tp.vel, dt);
      tp.mesh.position.copy(tp.pos);
      const ratio = tp.life / tp.maxLife;
      const sc = 1 + (1 - ratio) * tp.growRate;
      tp.mesh.scale.setScalar(sc);
      tp.mat.opacity = ratio * 0.85;
    }

    // Ejected brass shells
    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      if (!sh.active) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }
      sh.vel.y -= 7.8 * dt;
      sh.pos.addScaledVector(sh.vel, dt);
      sh.mesh.position.copy(sh.pos);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
    }
  }

  updateOverlayEffects(dt) {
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
  }
}
