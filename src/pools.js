import * as THREE from 'three';
import { CFG, CLAY_TYPES } from './config.js';

export class PoolManager {
  constructor(scene, toonGradient) {
    this.scene = scene;
    this.toonGradient = toonGradient;
    this.clays = []; this.dustParticles = []; this.shardParticles = [];
    this.trailParticles = []; this.shells = [];
    this.impactRings = []; this.floatingTexts = [];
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

      const segs = CFG.TRAIL_SEGMENTS;
      const positions = new Float32Array(segs * 3);
      const colors = new Float32Array(segs * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      trailLine.visible = false;
      this.scene.add(trailLine);

      this.clays.push({
        active: false, type: CLAY_TYPES.STANDARD, isFeverBonus: false, slotIndex: -1,
        mesh: group, dome, rim, bot, trailLine, trailPos: positions, trailCol: colors,
        trailSampleTimer: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0,
        hangRemaining: CFG.APEX_HANG_DURATION, wobblePhase: 0, wobbleBaseVx: 0,
        smokeTimer: 0, currentScale: 1.0, shotsTakenDuringWave: 0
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
        active: false, mesh, mat, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        life: 0, maxLife: 0.5, baseScale: 1
      });
    }
  }

  _initShardPool(count) {
    const shape = new THREE.BufferGeometry();
    const verts = new Float32Array([0, 0.14, 0, -0.14, -0.09, 0.03, 0.14, -0.09, -0.03]);
    shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    shape.computeVertexNormals();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5a00, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(shape, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shardParticles.push({
        active: false, mesh, mat, pos: new THREE.Vector3(),
        vel: new THREE.Vector3(), rotVel: new THREE.Vector3(),
        life: 0, maxLife: 0.9, baseScale: 1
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
        active: false, mesh, mat, pos: new THREE.Vector3(),
        vel: new THREE.Vector3(), life: 0, maxLife: 0.45, growRate: 0
      });
    }
  }

  _initShellPool(count) {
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
        active: false, mesh: g, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(), life: 0
      });
    }
  }

  _initOverlayPools() {
    for (let i = 0; i < 12; i++) {
      this.impactRings.push({
        active: false, x: 0, y: 0, life: 0, maxLife: 0.22, maxRadius: 48,
        color: '#ffffff', secondaryColor: '#ff6a00', isDouble: false, isError: false
      });
    }
    for (let i = 0; i < 18; i++) {
      this.floatingTexts.push({
        active: false, x: 0, y: 0, vy: -42, text: '', subtext: '', color: '#ffffff',
        life: 0, maxLife: 0.85, scale: 1
      });
    }
  }

  // ... (spawnClay, spawnDustedExplosion, etc methods would be continued)
}