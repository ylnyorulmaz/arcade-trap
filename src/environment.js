/** Environment: sunset bands, pine silhouettes, trap house & mocking crow */
import * as THREE from 'three';
import { createMissSignTexture } from './utils.js';

export class Environment {
  constructor(scene, toonGradient) {
    this.scene = scene;
    this.toonGradient = toonGradient;
    this.skyBands = [];
    this.clouds = [];
    this.sunMesh = null;
    this.feverBlend = 0;

    this.normalSkyColors = [
      new THREE.Color('#272440'), // Zenith
      new THREE.Color('#473857'), // Upper
      new THREE.Color('#78525e'), // Mid
      new THREE.Color('#b57f69')  // Horizon
    ];
    this.feverSkyColors = [
      new THREE.Color('#1d0736'),
      new THREE.Color('#5a0f6b'),
      new THREE.Color('#ba167d'),
      new THREE.Color('#ff4988')
    ];
    this.normalSunColor = new THREE.Color('#d9a482');
    this.feverSunColor = new THREE.Color('#ff79d6');

    this._buildLighting();
    this._buildSky();
    this._buildGroundAndField();
    this._buildHillsAndPines();
    this._buildTrapHouse();
    this._buildMockingCrow();
  }

  _buildLighting() {
    const hemi = new THREE.HemisphereLight(0xd9b8b8, 0x26382b, 0.85);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffe6cc, 1.15);
    dir.position.set(18, 34, 22);
    this.scene.add(dir);
  }

  _buildSky() {
    // 4 crisp retro sunset color bands forming a curved backdrop cylinder
    const bandSpecs = [
      { yBot: 48, yTop: 115, colorIdx: 0 },
      { yBot: 24, yTop: 48,  colorIdx: 1 },
      { yBot: 9,  yTop: 24,  colorIdx: 2 },
      { yBot: -8, yTop: 9,   colorIdx: 3 }
    ];

    const radius = 150;
    bandSpecs.forEach((b) => {
      const h = b.yTop - b.yBot;
      const geo = new THREE.CylinderGeometry(radius, radius, h, 28, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: this.normalSkyColors[b.colorIdx].clone(),
        side: THREE.BackSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, (b.yBot + b.yTop) * 0.5, 0);
      this.scene.add(mesh);
      this.skyBands.push({ mat, idx: b.colorIdx });
    });

    // Cap overhead zenith so looking up never reveals empty void
    const capGeo = new THREE.CircleGeometry(radius + 2, 24);
    const capMat = new THREE.MeshBasicMaterial({
      color: this.normalSkyColors[0].clone(),
      side: THREE.BackSide,
      depthWrite: false
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.rotation.x = -Math.PI / 2;
    cap.position.y = 114;
    this.scene.add(cap);
    this.skyBands.push({ mat: capMat, idx: 0 });

    // Stylized low-saturation sun disc near horizon
    const sunGeo = new THREE.CircleGeometry(10.5, 16);
    const sunMat = new THREE.MeshBasicMaterial({ color: this.normalSunColor.clone(), depthWrite: false });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunMesh.position.set(-28, 11.5, -138);
    this.scene.add(this.sunMesh);

    // Flat retro blocky cloud strips
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0x99737b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.cloudMat = cloudMat;
    const cloudPositions = [
      { x: -62, y: 31, z: -128, w: 22, h: 2.2, speed: 0.45 },
      { x: -12, y: 38, z: -130, w: 28, h: 2.6, speed: 0.32 },
      { x: 42,  y: 27, z: -126, w: 20, h: 2.0, speed: 0.50 },
      { x: 84,  y: 35, z: -129, w: 26, h: 2.4, speed: 0.38 }
    ];
    cloudPositions.forEach((cp) => {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.PlaneGeometry(cp.w, cp.h), cloudMat);
      const b2 = new THREE.Mesh(new THREE.PlaneGeometry(cp.w * 0.58, cp.h * 0.85), cloudMat);
      b2.position.set(cp.w * 0.08, cp.h * 0.8, 0.1);
      g.add(b1, b2);
      g.position.set(cp.x, cp.y, cp.z);
      this.scene.add(g);
      this.clouds.push({ mesh: g, speed: cp.speed });
    });
  }

  _buildGroundAndField() {
    // Simple calm grass ground with subtle mowed bands
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 180),
      new THREE.MeshToonMaterial({ color: 0x26392b, gradientMap: this.toonGradient })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.set(0, 0, -68);
    this.scene.add(baseGround);

    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x2d4332 });
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(180, 9), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.02, -16 - i * 18);
      this.scene.add(stripe);
    }

    // Low-contrast shooting range chalk boundary lines radiating from trap house
    const chalkMat = new THREE.MeshBasicMaterial({ color: 0x4b6350 });
    for (const angle of [-0.55, 0.55]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 56), chalkMat);
      line.rotation.x = -Math.PI / 2;
      line.rotation.z = angle;
      line.position.set(Math.sin(-angle) * 26, 0.04, -12 - Math.cos(angle) * 26);
      this.scene.add(line);
    }

    // Simple low range fence along back berm
    const fenceMat = new THREE.MeshToonMaterial({ color: 0x3b332d, gradientMap: this.toonGradient });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(110, 0.18, 0.16), fenceMat);
    rail.position.set(0, 1.15, -56);
    this.scene.add(rail);
    const rail2 = new THREE.Mesh(new THREE.BoxGeometry(110, 0.16, 0.16), fenceMat);
    rail2.position.set(0, 0.62, -56);
    this.scene.add(rail2);
    for (let x = -52; x <= 52; x += 6.5) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.22), fenceMat);
      post.position.set(x, 0.72, -56);
      this.scene.add(post);
    }
  }

  _buildHillsAndPines() {
    // Distant desaturated rolling hills silhouette
    const hillMat = new THREE.MeshBasicMaterial({ color: 0x1d292d });
    const hillSpecs = [
      { x: -66, r: 34, h: 14, z: -102 },
      { x: -24, r: 30, h: 11, z: -105 },
      { x: 18,  r: 36, h: 13, z: -106 },
      { x: 64,  r: 32, h: 15, z: -101 }
    ];
    hillSpecs.forEach((hs) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(hs.r, hs.h, 7), hillMat);
      hill.position.set(hs.x, hs.h * 0.42, hs.z);
      this.scene.add(hill);
    });

    // Dark pine tree silhouettes along the horizon treeline
    const pineMats = [
      new THREE.MeshBasicMaterial({ color: 0x132022 }),
      new THREE.MeshBasicMaterial({ color: 0x19292b }),
      new THREE.MeshBasicMaterial({ color: 0x0f191c })
    ];
    const trunkMat = new THREE.MeshBasicMaterial({ color: 0x1a1516 });

    // Deterministic pseudo-random placement for balanced framing
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 42; i++) {
      const x = -76 + i * 3.7 + (rand() - 0.5) * 1.8;
      // Keep trees slightly lower near center so trap launches read super clearly
      const centerDip = Math.abs(x) < 12 ? 0.68 : 1.0;
      const z = -64 - rand() * 18;
      const scale = (0.85 + rand() * 0.65) * centerDip;
      const pMat = pineMats[i % pineMats.length];

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 1.8, 5), trunkMat);
      trunk.position.y = 0.9;
      tree.add(trunk);

      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.4, 5), pMat);
      c1.position.y = 3.2;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.85, 3.8, 5), pMat);
      c2.position.y = 5.4;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.1, 5), pMat);
      c3.position.y = 7.3;
      tree.add(c1, c2, c3);

      tree.position.set(x, 0, z);
      tree.scale.setScalar(scale);
      this.scene.add(tree);
    }
  }

  _buildTrapHouse() {
    const house = new THREE.Group();
    const concreteMat = new THREE.MeshToonMaterial({ color: 0x5c5c66, gradientMap: this.toonGradient });
    const roofMat = new THREE.MeshToonMaterial({ color: 0x3b3d47, gradientMap: this.toonGradient });
    const slotMat = new THREE.MeshBasicMaterial({ color: 0x100e17 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xc97b2c });

    // Main bunker body
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 2.4), concreteMat);
    body.position.y = 0.525;
    house.add(body);

    // Sloped roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.16, 2.65), roofMat);
    roof.position.set(0, 1.12, 0);
    roof.rotation.x = 0.08;
    house.add(roof);

    // Dark launch slot facing shooter / sky
    const slot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.4), slotMat);
    slot.position.set(0, 0.92, 1.08);
    house.add(slot);

    // Subtle safety stripe on front wall
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.12, 0.05), trimMat);
    stripe.position.set(0, 0.34, 1.21);
    house.add(stripe);

    // Little marker flag on left corner of trap house
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 5), roofMat);
    pole.position.set(-1.6, 1.4, 0.9);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.30),
      new THREE.MeshBasicMaterial({ color: 0xd44b3e, side: THREE.DoubleSide })
    );
    flag.position.set(-1.32, 1.92, 0.9);
    this.windFlag = flag;
    house.add(pole, flag);

    house.position.set(0, 0, -11.5);
    this.scene.add(house);
  }

  _buildMockingCrow() {
    // Low-poly mocking crow + "MISS!" sign popping up behind a small grass berm
    this.crowGroup = new THREE.Group();
    const featherMat = new THREE.MeshBasicMaterial({ color: 0x111018 });
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xf7f7ff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09080f });
    const beakMat = new THREE.MeshBasicMaterial({ color: 0xf5b82e });

    // Body & Head
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 0.85), featherMat);
    body.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.84), featherMat);
    head.position.set(0, 1.72, 0.06);

    // Expressive retro eyes
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), eyeWhite);
    eyeL.position.set(-0.22, 1.80, 0.48);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), eyeWhite);
    eyeR.position.set(0.22, 1.80, 0.48);
    const pupL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), pupilMat);
    pupL.position.set(-0.20, 1.79, 0.51);
    const pupR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), pupilMat);
    pupR.position.set(0.20, 1.79, 0.51);

    // Animated upper/lower beak for cawing
    this.crowBeakTop = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.55, 4), beakMat);
    this.crowBeakTop.rotation.x = Math.PI / 2;
    this.crowBeakTop.position.set(0, 1.62, 0.65);

    this.crowBeakBot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 4), beakMat);
    this.crowBeakBot.rotation.x = Math.PI / 2;
    this.crowBeakBot.position.set(0, 1.48, 0.60);

    // Stubby flapping wings
    this.crowWingL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.26, 0.45), featherMat);
    this.crowWingL.position.set(-0.85, 1.02, 0);
    this.crowWingR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.26, 0.45), featherMat);
    this.crowWingR.position.set(0.85, 1.02, 0);

    // Picket "MISS!" sign held next to the crow
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.12), new THREE.MeshBasicMaterial({ color: 0x5c3c24 }));
    stick.position.set(1.38, 0.9, 0.1);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.84),
      new THREE.MeshBasicMaterial({ map: createMissSignTexture(), side: THREE.DoubleSide })
    );
    signBoard.position.set(1.38, 1.98, 0.14);

    this.crowGroup.add(
      body, head, eyeL, eyeR, pupL, pupR,
      this.crowBeakTop, this.crowBeakBot,
      this.crowWingL, this.crowWingR,
      stick, signBoard
    );

    // Small grass bush concealing the crow when tucked below horizon
    this.crowBush = new THREE.Group();
    const bushMat = new THREE.MeshBasicMaterial({ color: 0x1a2d21 });
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.75, 5), bushMat);
      tuft.position.set(i * 0.95, 0.85, 0);
      this.crowBush.add(tuft);
    }
    this.crowBush.position.set(0, 0, -22.5);
    this.crowBush.visible = false;
    this.scene.add(this.crowBush);

    this.crowGroup.position.set(0, -3.2, -23.4);
    this.crowGroup.visible = false;
    this.scene.add(this.crowGroup);

    this.crowTimer = 0;
    this.crowDuration = 1.08;
  }

  triggerCrow(worldX) {
    const clampedX = THREE.MathUtils.clamp(worldX * 0.55, -8.5, 8.5);
    this.crowGroup.position.x = clampedX;
    this.crowBush.position.x = clampedX + 0.5;
    this.crowGroup.visible = true;
    this.crowBush.visible = true;
    this.crowTimer = this.crowDuration;
  }

  update(dt, isFever, windX) {
    // Sky transition for Fever mode
    const targetBlend = isFever ? 1 : 0;
    this.feverBlend += (targetBlend - this.feverBlend) * Math.min(1, dt * 6);

    for (let i = 0; i < this.skyBands.length; i++) {
      const b = this.skyBands[i];
      b.mat.color.copy(this.normalSkyColors[b.idx]).lerp(this.feverSkyColors[b.idx], this.feverBlend);
    }
    this.sunMesh.material.color.copy(this.normalSunColor).lerp(this.feverSunColor, this.feverBlend);
    this.cloudMat.color.setHex(this.feverBlend > 0.4 ? 0xd94cb8 : 0x99737b);

    // Slow cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.mesh.position.x += (c.speed + windX * 0.45) * dt;
      if (c.mesh.position.x > 110) c.mesh.position.x = -110;
      if (c.mesh.position.x < -110) c.mesh.position.x = 110;
    }

    // Subtle wind flag flutter
    if (this.windFlag) {
      const flutter = Math.sin(performance.now() * 0.008 * (1 + Math.abs(windX))) * 0.18;
      this.windFlag.rotation.y = (windX >= 0 ? 0 : Math.PI) + flutter;
    }

    // Update mocking crow pop-up
    if (this.crowTimer > 0) {
      this.crowTimer -= dt;
      const p = 1 - Math.max(0, this.crowTimer) / this.crowDuration;
      let y = -3.0;
      if (p < 0.16) {
        const k = p / 0.16;
        y = -3.0 + (1 - (1 - k) * (1 - k)) * 3.85;
      } else if (p < 0.82) {
        y = 0.85 + Math.sin(p * 32) * 0.14;
      } else {
        const k = (p - 0.82) / 0.18;
        y = 0.85 - k * k * 3.85;
      }
      this.crowGroup.position.y = y;
      const flap = Math.sin(p * 42);
      this.crowWingL.rotation.z = 0.35 + flap * 0.45;
      this.crowWingR.rotation.z = -0.35 - flap * 0.45;
      this.crowBeakBot.rotation.x = Math.PI / 2 + Math.abs(flap) * 0.25;
      if (this.crowTimer <= 0) {
        this.crowGroup.visible = false;
        this.crowBush.visible = false;
      }
    }
  }
}
