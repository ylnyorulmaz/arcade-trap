/**
 * Environment: single-draw-call GLSL sky dome (DUSK / NIGHT + gentle Fever),
 * FogExp2 depth, InstancedMesh clouds/hills/pines/fence/trap-house & mocking crow.
 */
import * as THREE from 'three';
import { createGroundTexture, createMissSignTexture } from './utils.js';

const THEME_PALETTES = {
  dusk: {
    clearColor: 0x1e2238,
    fogColor: 0x69515a,
    fogFeverColor: 0x5c3c4b,
    fogDensity: 0.0062,
    hemiSky: 0xd8c2bc,
    hemiGround: 0x25382c,
    hemiIntensity: 0.88,
    dirColor: 0xffe4c4,
    dirIntensity: 1.12,
    skyZenith: 0x1a2038,
    skyUpper: 0x33314f,
    skyMid: 0x664959,
    skyHorizon: 0xa87660,
    feverZenith: 0x1d1633,
    feverUpper: 0x3f244d,
    feverMid: 0x7c3a52,
    feverHorizon: 0xc26e48,
    sunDir: new THREE.Vector3(-0.22, 0.13, -0.96).normalize(),
    sunColor: 0xe6b58c,
    sunFeverColor: 0xf2ba6b,
    haloColor: 0xc98263,
    sunRadius: 0.068,
    starIntensity: 0.22,
    cloudColor: 0x99797e,
    cloudFeverColor: 0xc27a66,
    cloudOpacity: 0.36,
    hillColor: 0x212d33,
    pineTones: [0x142426, 0x1a2e2f, 0x101c1f],
    trunkColor: 0x1e1819,
    fenceColor: 0x453b34,
    stakeColor: 0xb8ab98,
    bushColor: 0x1c3024,
    trapLampColor: 0xd48a3b
  },
  night: {
    clearColor: 0x0b1020,
    fogColor: 0x1c2a42,
    fogFeverColor: 0x2f2545,
    fogDensity: 0.0068,
    hemiSky: 0x7c98c4,
    hemiGround: 0x182624,
    hemiIntensity: 0.82,
    dirColor: 0xc4d8f5,
    dirIntensity: 0.96,
    skyZenith: 0x0b1021,
    skyUpper: 0x121c36,
    skyMid: 0x1b2b4a,
    skyHorizon: 0x2c4061,
    feverZenith: 0x141129,
    feverUpper: 0x2a1f47,
    feverMid: 0x523154,
    feverHorizon: 0x8c5646,
    sunDir: new THREE.Vector3(0.28, 0.24, -0.93).normalize(),
    sunColor: 0xdce4f0,
    sunFeverColor: 0xf0c98a,
    haloColor: 0x54739e,
    sunRadius: 0.052,
    starIntensity: 0.82,
    cloudColor: 0x2e415e,
    cloudFeverColor: 0x5c465e,
    cloudOpacity: 0.32,
    hillColor: 0x131d2b,
    pineTones: [0x0d1821, 0x12212b, 0x0a131a],
    trunkColor: 0x11131a,
    fenceColor: 0x2b303b,
    stakeColor: 0x8697ad,
    bushColor: 0x132220,
    trapLampColor: 0xf0ab48
  }
};

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  uniform vec3 uZenith;
  uniform vec3 uUpper;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uFeverZenith;
  uniform vec3 uFeverUpper;
  uniform vec3 uFeverMid;
  uniform vec3 uFeverHorizon;
  uniform float uFeverBlend;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSunFeverColor;
  uniform vec3 uHaloColor;
  uniform float uSunRadius;
  uniform float uStarIntensity;
  uniform float uNightFactor;
  uniform float uRetro;
  uniform float uTime;

  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Subtle 4x4 Bayer threshold for authentic 16-bit retro sky dithering (eye-friendly)
  float bayer4(vec2 pos) {
    int x = int(mod(floor(pos.x), 4.0));
    int y = int(mod(floor(pos.y), 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, 0.0, 1.0);

    vec3 cZenith = mix(uZenith, uFeverZenith, uFeverBlend);
    vec3 cUpper = mix(uUpper, uFeverUpper, uFeverBlend);
    vec3 cMid = mix(uMid, uFeverMid, uFeverBlend);
    vec3 cHorizon = mix(uHorizon, uFeverHorizon, uFeverBlend);

    vec3 col = mix(cHorizon, cMid, smoothstep(0.0, 0.14, h));
    col = mix(col, cUpper, smoothstep(0.12, 0.34, h));
    col = mix(col, cZenith, smoothstep(0.30, 0.72, h));

    // Soft celestial disc (warm sunset sun or calm silver moon) + low-glare atmospheric halo
    float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
    float sunAngle = acos(clamp(sunDot, -1.0, 1.0));
    float halo = exp(-sunAngle * 5.2) * 0.28 + exp(-sunAngle * 14.0) * 0.22;
    vec3 sunCol = mix(uSunColor, uSunFeverColor, uFeverBlend);
    col += uHaloColor * halo * (1.0 - smoothstep(0.45, 0.85, h) * 0.4);

    float disc = 1.0 - smoothstep(uSunRadius * 0.88, uSunRadius * 1.06, sunAngle);
    col = mix(col, sunCol, disc * 0.92);

    // Subtle horizon glow band + warm directional sunset scatter (DUSK)
    float horizGlow = exp(-abs(d.y - 0.03) * 12.0) * 0.10;
    col += mix(cHorizon, sunCol, 0.45) * horizGlow;

    float sunsetScatter = pow(sunDot, 3.0) * exp(-h * 6.5) * (1.0 - uNightFactor) * 0.24;
    col += mix(uHaloColor, sunCol, 0.5) * sunsetScatter;

    // Calm upper-sky atmospheric depth ribbon in NIGHT mode (zero strobe, eye-friendly)
    if (uNightFactor > 0.01 && h > 0.14) {
      float az = atan(d.x, -d.z);
      float ribbon = sin(az * 2.4 + uTime * 0.14) * 0.5 + 0.5;
      float ribbon2 = sin(az * 4.1 - uTime * 0.09 + 1.4) * 0.5 + 0.5;
      float band = exp(-pow((h - 0.36 - ribbon * 0.06) * 5.2, 2.0));
      vec3 nightDepthCol = mix(vec3(0.08, 0.24, 0.34), vec3(0.14, 0.28, 0.36), ribbon2);
      col += nightDepthCol * band * uNightFactor * 0.22;
    }

    // Gentle non-strobing stars in upper sky (prominent in NIGHT, subtle in DUSK)
    if (uStarIntensity > 0.01 && h > 0.09) {
      vec2 starUv = vec2(atan(d.x, -d.z) * 19.0, asin(clamp(d.y, -1.0, 1.0)) * 34.0);
      vec2 cell = floor(starUv);
      vec2 f = fract(starUv) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.935) {
        vec2 offset = (vec2(hash21(cell + 13.7), hash21(cell + 29.1)) - 0.5) * 0.55;
        float dist = length(f - offset);
        float star = smoothstep(0.16, 0.02, dist);
        float slowShimmer = 0.82 + 0.18 * sin(uTime * 1.35 + rnd * 40.0);
        float heightFade = smoothstep(0.09, 0.28, h);
        vec3 starTint = mix(vec3(0.84, 0.88, 0.96), vec3(0.95, 0.87, 0.74), fract(rnd * 17.0));
        col += starTint * star * uStarIntensity * heightFade * slowShimmer * 0.65;
      }
    }

    // Distant layered mountain / ridge silhouettes along horizon (0 extra draw calls)
    if (d.y > -0.02 && d.y < 0.16) {
      float az = atan(d.x, -d.z);
      float farRidge = 0.056 + sin(az * 3.2 + 0.6) * 0.024 + sin(az * 7.5 - 1.1) * 0.011 + cos(az * 13.0) * 0.004;
      float nearRidge = 0.036 + sin(az * 4.8 - 1.7) * 0.017 + cos(az * 10.2 + 0.4) * 0.007;
      float farMask = 1.0 - smoothstep(farRidge - 0.008, farRidge + 0.008, d.y);
      float nearMask = 1.0 - smoothstep(nearRidge - 0.006, nearRidge + 0.006, d.y);
      vec3 farCol = mix(cUpper * 0.72, cHorizon * 0.56, 0.45);
      vec3 nearCol = mix(cZenith * 0.68, cUpper * 0.55, 0.35);
      col = mix(col, farCol, farMask * 0.68);
      col = mix(col, nearCol, nearMask * 0.82);
    }

    // Optional gentle 16-bit Bayer quantization in retro mode (keeps gradients crisp & cool)
    if (uRetro > 0.5) {
      float b = bayer4(gl_FragCoord.xy) - 0.5;
      float steps = 26.0;
      col = floor(col * steps + b * 0.75 + 0.5) / steps;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Environment {
  constructor(scene, toonGradient, initialTheme = 'dusk', isRetro = true) {
    this.scene = scene;
    this.toonGradient = toonGradient;
    this.theme = initialTheme === 'night' ? 'night' : 'dusk';
    this.themeBlend = this.theme === 'night' ? 1 : 0;
    this.targetThemeBlend = this.themeBlend;
    this.themeTransitionDuration = 0.55;
    this._appliedGroundTheme = this.theme;
    this.isRetro = isRetro;
    this.feverBlend = 0;
    this.elapsedTime = 0;

    // Reusable scratch objects (zero per-frame allocations)
    this._dummyObj = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._tmpColor2 = new THREE.Color();
    this._clearColor = new THREE.Color(THEME_PALETTES[this.theme].clearColor);
    this._fogBase = new THREE.Color();
    this._fogFever = new THREE.Color();
    this._cloudBase = new THREE.Color();
    this._cloudFever = new THREE.Color();
    this._trapLampBase = new THREE.Color(0xd48a3b);
    this._trapLampBright = new THREE.Color(0xf7d87c);
    this._ambientDuskA = new THREE.Color(0xf0cfa0);
    this._ambientDuskB = new THREE.Color(0xe6ad6c);
    this._ambientNightA = new THREE.Color(0xdbe884);
    this._ambientNightB = new THREE.Color(0x88e6c6);
    this._trapLampIdx = -1;
    this._lastLampPulse = -1;

    this.clouds = [];
    this.ambientMotes = [];
    this.pineRecords = [];
    this.fenceRecords = [];
    this.trapBoxRecords = [];
    this.groundTextures = {};

    this._buildLightingAndFog();
    this._buildSkyDome();
    this._buildClouds();
    this._buildGroundAndField();
    this._buildHillsAndPines();
    this._buildTrapHouse();
    this._buildAmbientParticles();
    this._buildMockingCrow();

    this.setTheme(this.theme, true);
    this.setRetroMode(this.isRetro);
  }

  _buildLightingAndFog() {
    const pal = THEME_PALETTES[this.theme];
    this.hemiLight = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(pal.dirColor, pal.dirIntensity);
    this.dirLight.position.set(16, 32, 20);
    this.scene.add(this.dirLight);

    this.fog = new THREE.FogExp2(pal.fogColor, pal.fogDensity);
    this.scene.fog = this.fog;
  }

  _buildSkyDome() {
    const pal = THEME_PALETTES[this.theme];
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(pal.skyZenith) },
      uUpper: { value: new THREE.Color(pal.skyUpper) },
      uMid: { value: new THREE.Color(pal.skyMid) },
      uHorizon: { value: new THREE.Color(pal.skyHorizon) },
      uFeverZenith: { value: new THREE.Color(pal.feverZenith) },
      uFeverUpper: { value: new THREE.Color(pal.feverUpper) },
      uFeverMid: { value: new THREE.Color(pal.feverMid) },
      uFeverHorizon: { value: new THREE.Color(pal.feverHorizon) },
      uFeverBlend: { value: 0 },
      uSunDir: { value: pal.sunDir.clone() },
      uSunColor: { value: new THREE.Color(pal.sunColor) },
      uSunFeverColor: { value: new THREE.Color(pal.sunFeverColor) },
      uHaloColor: { value: new THREE.Color(pal.haloColor) },
      uSunRadius: { value: pal.sunRadius },
      uStarIntensity: { value: pal.starIntensity },
      uNightFactor: { value: this.theme === 'night' ? 1.0 : 0.0 },
      uRetro: { value: this.isRetro ? 1.0 : 0.0 },
      uTime: { value: 0.0 }
    };

    const skyGeo = new THREE.SphereGeometry(165, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);
  }

  _buildClouds() {
    // 4 retro blocky cloud pairs rendered in a single InstancedMesh (1 draw call)
    const cloudDefs = [
      { x: -64, y: 31, z: -128, w: 22, h: 2.2, speed: 0.42 },
      { x: -12, y: 39, z: -130, w: 28, h: 2.5, speed: 0.30 },
      { x: 42,  y: 28, z: -126, w: 20, h: 2.0, speed: 0.46 },
      { x: 86,  y: 36, z: -129, w: 26, h: 2.3, speed: 0.35 }
    ];

    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0x99797e,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      fog: false
    });

    const planeGeo = new THREE.PlaneGeometry(1, 1);
    this.cloudInst = new THREE.InstancedMesh(planeGeo, this.cloudMat, cloudDefs.length * 2);
    this.cloudInst.frustumCulled = false;

    cloudDefs.forEach((cp, idx) => {
      this.clouds.push({
        x: cp.x,
        y: cp.y,
        z: cp.z,
        w: cp.w,
        h: cp.h,
        speed: cp.speed,
        idxMain: idx * 2,
        idxTop: idx * 2 + 1
      });
    });

    this._syncCloudMatrices();
    this.scene.add(this.cloudInst);
  }

  _syncCloudMatrices() {
    const d = this._dummyObj;
    d.rotation.set(0, 0, 0);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      d.position.set(c.x, c.y, c.z);
      d.scale.set(c.w, c.h, 1);
      d.updateMatrix();
      this.cloudInst.setMatrixAt(c.idxMain, d.matrix);

      d.position.set(c.x + c.w * 0.08, c.y + c.h * 0.82, c.z + 0.1);
      d.scale.set(c.w * 0.58, c.h * 0.85, 1);
      d.updateMatrix();
      this.cloudInst.setMatrixAt(c.idxTop, d.matrix);
    }
    this.cloudInst.instanceMatrix.needsUpdate = true;
  }

  _buildGroundAndField() {
    this.groundTextures.dusk = createGroundTexture('dusk');
    this.groundTextures.night = createGroundTexture('night');

    // Single textured ground plane replaces 9 separate meshes (grass + 6 mowed bands + 2 chalk lines)
    this.groundMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: this.groundTextures[this.theme],
      gradientMap: this.toonGradient
    });
    const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(240, 180), this.groundMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.set(0, 0, -68);
    this.scene.add(baseGround);

    // Back range fence (2 rails + 17 posts) + 4 range boundary yardage stakes in 1 InstancedMesh
    const specs = [
      { kind: 'fence', x: 0, y: 1.15, z: -56, sx: 110, sy: 0.18, sz: 0.16 },
      { kind: 'fence', x: 0, y: 0.62, z: -56, sx: 110, sy: 0.16, sz: 0.16 }
    ];
    for (let x = -52; x <= 52; x += 6.5) {
      specs.push({ kind: 'fence', x, y: 0.72, z: -56, sx: 0.22, sy: 1.45, sz: 0.22 });
    }
    // Subtle low-profile yardage marker stakes along left & right range edges
    specs.push(
      { kind: 'stake', x: -13.5, y: 0.34, z: -27, sx: 0.14, sy: 0.68, sz: 0.14 },
      { kind: 'stake', x: 13.5,  y: 0.34, z: -27, sx: 0.14, sy: 0.68, sz: 0.14 },
      { kind: 'stake', x: -24.5, y: 0.42, z: -43, sx: 0.16, sy: 0.84, sz: 0.16 },
      { kind: 'stake', x: 24.5,  y: 0.42, z: -43, sx: 0.16, sy: 0.84, sz: 0.16 }
    );

    this.fenceRecords = specs;
    const fenceGeo = new THREE.BoxGeometry(1, 1, 1);
    const fenceMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: this.toonGradient });
    this.fenceInst = new THREE.InstancedMesh(fenceGeo, fenceMat, specs.length);

    const d = this._dummyObj;
    d.rotation.set(0, 0, 0);
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      d.position.set(s.x, s.y, s.z);
      d.scale.set(s.sx, s.sy, s.sz);
      d.updateMatrix();
      this.fenceInst.setMatrixAt(i, d.matrix);
    }
    this.fenceInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.fenceInst);
  }

  _buildHillsAndPines() {
    const d = this._dummyObj;
    d.rotation.set(0, 0, 0);

    // 4 distant rolling hills in 1 InstancedMesh
    const hillSpecs = [
      { x: -66, r: 35, h: 14.5, z: -102 },
      { x: -24, r: 31, h: 11.2, z: -105 },
      { x: 18,  r: 37, h: 13.5, z: -106 },
      { x: 64,  r: 33, h: 15.2, z: -101 }
    ];
    this.hillMat = new THREE.MeshBasicMaterial({ color: 0x212d33 });
    this.hillInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), this.hillMat, hillSpecs.length);
    for (let i = 0; i < hillSpecs.length; i++) {
      const hs = hillSpecs[i];
      d.position.set(hs.x, hs.h * 0.42, hs.z);
      d.scale.set(hs.r, hs.h, hs.r);
      d.updateMatrix();
      this.hillInst.setMatrixAt(i, d.matrix);
    }
    this.hillInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.hillInst);

    // 42 pine trees: 42 trunks in 1 InstancedMesh + 126 foliage cones in 1 InstancedMesh (2 draw calls total vs 168!)
    const treeCount = 42;
    this.trunkMat = new THREE.MeshBasicMaterial({ color: 0x1e1819 });
    this.trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.30, 1.8, 5), this.trunkMat, treeCount);

    // White base color so per-instance color tinting works cleanly across DUSK and NIGHT
    this.pineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.pineInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), this.pineMat, treeCount * 3);

    // Deterministic pseudo-random placement for balanced horizon framing
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const layers = [
      { y: 3.2, r: 2.30, h: 4.4 },
      { y: 5.4, r: 1.85, h: 3.8 },
      { y: 7.3, r: 1.25, h: 3.1 }
    ];

    let foliageIdx = 0;
    for (let i = 0; i < treeCount; i++) {
      const x = -76 + i * 3.7 + (rand() - 0.5) * 1.8;
      // Keep center treeline lower so trap launches read clearly against open sky
      const centerDip = Math.abs(x) < 12 ? 0.68 : 1.0;
      const z = -64 - rand() * 18;
      const scale = (0.85 + rand() * 0.65) * centerDip;
      const toneIndex = i % 3;

      d.position.set(x, 0.9 * scale, z);
      d.scale.setScalar(scale);
      d.rotation.set(0, rand() * Math.PI, 0);
      d.updateMatrix();
      this.trunkInst.setMatrixAt(i, d.matrix);

      for (let l = 0; l < layers.length; l++) {
        const ly = layers[l];
        d.position.set(x, ly.y * scale, z);
        d.scale.set(ly.r * scale, ly.h * scale, ly.r * scale);
        d.rotation.set(0, (i * 0.7 + l * 0.5), 0);
        d.updateMatrix();
        this.pineInst.setMatrixAt(foliageIdx, d.matrix);
        this.pineRecords.push({ idx: foliageIdx, toneIndex });
        foliageIdx++;
      }
    }
    this.trunkInst.instanceMatrix.needsUpdate = true;
    this.pineInst.instanceMatrix.needsUpdate = true;

    this.scene.add(this.trunkInst);
    this.scene.add(this.pineInst);
  }

  _buildTrapHouse() {
    const house = new THREE.Group();
    const d = this._dummyObj;

    // 7 box components merged into 1 InstancedMesh (1 draw call for entire bunker structure)
    const parts = [
      // Main concrete bunker body
      { x: 0, y: 0.525, z: 0, sx: 3.4, sy: 1.05, sz: 2.4, rx: 0, color: 0x5c5e69 },
      // Sloped steel roof
      { x: 0, y: 1.12, z: 0, sx: 3.68, sy: 0.16, sz: 2.68, rx: 0.08, color: 0x3b3f4a },
      // Dark clay launch slot
      { x: 0, y: 0.92, z: 1.08, sx: 1.54, sy: 0.24, sz: 0.42, rx: 0, color: 0x101018 },
      // Warm hazard/range stripe along front wall
      { x: 0, y: 0.34, z: 1.21, sx: 3.44, sy: 0.12, sz: 0.05, rx: 0, color: 0xc97b32 },
      // Left & right side rubber bumpers for crisp silhouette
      { x: -1.72, y: 0.48, z: 0.25, sx: 0.08, sy: 0.88, sz: 1.9, rx: 0, color: 0x2f323c },
      { x: 1.72,  y: 0.48, z: 0.25, sx: 0.08, sy: 0.88, sz: 1.9, rx: 0, color: 0x2f323c },
      // Subtle low-glare range status lamp bar beneath roof overhang
      { x: 0, y: 1.03, z: 1.23, sx: 1.25, sy: 0.05, sz: 0.06, rx: 0, color: 0xd48a3b, isLamp: true }
    ];

    this.trapBoxRecords = parts;
    const boxMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: this.toonGradient });
    this.trapBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), boxMat, parts.length);

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.isLamp) this._trapLampIdx = i;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rx, 0, 0);
      d.scale.set(p.sx, p.sy, p.sz);
      d.updateMatrix();
      this.trapBoxInst.setMatrixAt(i, d.matrix);
      this._tmpColor.setHex(p.color);
      this.trapBoxInst.setColorAt(i, this._tmpColor);
    }
    this.trapBoxInst.instanceMatrix.needsUpdate = true;
    if (this.trapBoxInst.instanceColor) this.trapBoxInst.instanceColor.needsUpdate = true;
    house.add(this.trapBoxInst);

    // Marker pole & fluttering wind flag on left corner
    const poleMat = new THREE.MeshToonMaterial({ color: 0x3f4350, gradientMap: this.toonGradient });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.45, 5), poleMat);
    pole.position.set(-1.62, 1.42, 0.92);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.30),
      new THREE.MeshBasicMaterial({ color: 0xcf4c42, side: THREE.DoubleSide })
    );
    flag.position.set(-1.34, 1.94, 0.92);
    this.windFlag = flag;
    house.add(pole, flag);

    house.position.set(0, 0, -11.5);
    this.scene.add(house);
  }

  _buildAmbientParticles() {
    // 24 subtle atmospheric motes: warm dusk pollen / calm night fireflies (1 InstancedMesh draw call)
    const count = 24;
    const geo = new THREE.OctahedronGeometry(0.065, 0);
    this.ambientMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
    this.ambientInst = new THREE.InstancedMesh(geo, this.ambientMat, count);
    this.ambientInst.frustumCulled = false;

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      this.ambientMotes.push({
        x: (rand() - 0.5) * 42,
        y: 1.0 + rand() * 8.5,
        z: -9 - rand() * 38,
        driftX: 0.35 + rand() * 0.55,
        bobAmp: 0.22 + rand() * 0.45,
        bobFreq: 0.7 + rand() * 0.9,
        pulseFreq: 1.1 + rand() * 1.1,
        phase: rand() * Math.PI * 2,
        baseScale: 0.65 + rand() * 0.7,
        altTone: i % 2 === 1
      });
    }
    this._updateAmbientParticles(0, 0);
    this.scene.add(this.ambientInst);
  }

  _updateAmbientParticles(dt, windX) {
    if (!this.ambientInst) return;
    const d = this._dummyObj;
    const nightT = this.themeBlend;
    const t = this.elapsedTime;
    const windSpeed = 0.6 + windX * 0.55;

    for (let i = 0; i < this.ambientMotes.length; i++) {
      const m = this.ambientMotes[i];
      // DUSK pollen drifts steadily with wind; NIGHT fireflies meander calmly
      const horizSpeed = (m.driftX + windSpeed) * (1 - nightT * 0.65)
        + Math.sin(t * 0.55 + m.phase) * 0.45 * nightT;
      m.x += horizSpeed * dt;
      if (m.x > 24) m.x = -24;
      if (m.x < -24) m.x = 24;

      const yOff = Math.sin(t * m.bobFreq + m.phase) * m.bobAmp;
      const fireflyGlow = 0.58 + 0.42 * Math.sin(t * m.pulseFreq + m.phase);
      const duskShimmer = 0.78 + 0.22 * Math.sin(t * 1.4 + m.phase);
      const sc = m.baseScale * ((1 - nightT) * duskShimmer + nightT * fireflyGlow * 1.15);

      d.position.set(m.x, Math.max(0.55, m.y + yOff), m.z);
      d.rotation.set(t * 0.4 + m.phase, t * 0.6, 0);
      d.scale.setScalar(sc);
      d.updateMatrix();
      this.ambientInst.setMatrixAt(i, d.matrix);

      this._tmpColor.copy(m.altTone ? this._ambientDuskB : this._ambientDuskA);
      this._tmpColor2.copy(m.altTone ? this._ambientNightB : this._ambientNightA);
      this._tmpColor.lerp(this._tmpColor2, nightT);
      this.ambientInst.setColorAt(i, this._tmpColor);
    }
    this.ambientInst.instanceMatrix.needsUpdate = true;
    if (this.ambientInst.instanceColor) this.ambientInst.instanceColor.needsUpdate = true;
  }

  _buildMockingCrow() {
    // Low-poly mocking crow + "MISS!" sign popping up behind grass berm (hidden during normal play = 0 draw calls)
    this.crowGroup = new THREE.Group();
    const featherMat = new THREE.MeshBasicMaterial({ color: 0x13131c });
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xebe8dc });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09080f });
    const beakMat = new THREE.MeshBasicMaterial({ color: 0xe6ae30 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 0.85), featherMat);
    body.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.84), featherMat);
    head.position.set(0, 1.72, 0.06);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), eyeWhite);
    eyeL.position.set(-0.22, 1.80, 0.48);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), eyeWhite);
    eyeR.position.set(0.22, 1.80, 0.48);
    const pupL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), pupilMat);
    pupL.position.set(-0.20, 1.79, 0.51);
    const pupR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), pupilMat);
    pupR.position.set(0.20, 1.79, 0.51);

    this.crowBeakTop = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.55, 4), beakMat);
    this.crowBeakTop.rotation.x = Math.PI / 2;
    this.crowBeakTop.position.set(0, 1.62, 0.65);

    this.crowBeakBot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 4), beakMat);
    this.crowBeakBot.rotation.x = Math.PI / 2;
    this.crowBeakBot.position.set(0, 1.48, 0.60);

    this.crowWingL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.26, 0.45), featherMat);
    this.crowWingL.position.set(-0.85, 1.02, 0);
    this.crowWingR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.26, 0.45), featherMat);
    this.crowWingR.position.set(0.85, 1.02, 0);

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

    // Concealing grass bush instanced into 1 draw call (only visible during crow pop-up)
    this.bushMat = new THREE.MeshBasicMaterial({ color: 0x1c3024 });
    this.crowBush = new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, 1.75, 5), this.bushMat, 5);
    const d = this._dummyObj;
    d.rotation.set(0, 0, 0);
    d.scale.setScalar(1);
    for (let i = 0; i < 5; i++) {
      d.position.set((i - 2) * 0.95, 0.85, 0);
      d.updateMatrix();
      this.crowBush.setMatrixAt(i, d.matrix);
    }
    this.crowBush.instanceMatrix.needsUpdate = true;
    this.crowBush.position.set(0, 0, -22.5);
    this.crowBush.visible = false;
    this.scene.add(this.crowBush);

    this.crowGroup.position.set(0, -3.2, -23.4);
    this.crowGroup.visible = false;
    this.scene.add(this.crowGroup);

    this.crowTimer = 0;
    this.crowDuration = 1.08;
  }

  setRetroMode(isRetro) {
    this.isRetro = Boolean(isRetro);
    if (this.skyUniforms) {
      this.skyUniforms.uRetro.value = this.isRetro ? 1.0 : 0.0;
    }
  }

  _lerpHex(targetColor, hexA, hexB, t) {
    targetColor.setHex(hexA);
    if (t <= 0) return targetColor;
    if (t >= 1) return targetColor.setHex(hexB);
    this._tmpColor2.setHex(hexB);
    return targetColor.lerp(this._tmpColor2, t);
  }

  _applyBlendedPalette(t) {
    const dusk = THEME_PALETTES.dusk;
    const night = THEME_PALETTES.night;
    const blend = THREE.MathUtils.clamp(t, 0, 1);

    // Clear color
    this._lerpHex(this._clearColor, dusk.clearColor, night.clearColor, blend);

    // Lighting & Fog
    this._lerpHex(this.hemiLight.color, dusk.hemiSky, night.hemiSky, blend);
    this._lerpHex(this.hemiLight.groundColor, dusk.hemiGround, night.hemiGround, blend);
    this.hemiLight.intensity = dusk.hemiIntensity + (night.hemiIntensity - dusk.hemiIntensity) * blend;
    this._lerpHex(this.dirLight.color, dusk.dirColor, night.dirColor, blend);
    this.dirLight.intensity = dusk.dirIntensity + (night.dirIntensity - dusk.dirIntensity) * blend;

    this._lerpHex(this._fogBase, dusk.fogColor, night.fogColor, blend);
    this._lerpHex(this._fogFever, dusk.fogFeverColor, night.fogFeverColor, blend);
    this.fog.color.copy(this._fogBase).lerp(this._fogFever, this.feverBlend);
    this.fog.density = dusk.fogDensity + (night.fogDensity - dusk.fogDensity) * blend;

    // Sky dome uniforms
    const u = this.skyUniforms;
    this._lerpHex(u.uZenith.value, dusk.skyZenith, night.skyZenith, blend);
    this._lerpHex(u.uUpper.value, dusk.skyUpper, night.skyUpper, blend);
    this._lerpHex(u.uMid.value, dusk.skyMid, night.skyMid, blend);
    this._lerpHex(u.uHorizon.value, dusk.skyHorizon, night.skyHorizon, blend);
    this._lerpHex(u.uFeverZenith.value, dusk.feverZenith, night.feverZenith, blend);
    this._lerpHex(u.uFeverUpper.value, dusk.feverUpper, night.feverUpper, blend);
    this._lerpHex(u.uFeverMid.value, dusk.feverMid, night.feverMid, blend);
    this._lerpHex(u.uFeverHorizon.value, dusk.feverHorizon, night.feverHorizon, blend);

    // Smooth celestial arc transition between sunset sun & night moon
    u.uSunDir.value.set(
      dusk.sunDir.x + (night.sunDir.x - dusk.sunDir.x) * blend,
      dusk.sunDir.y + (night.sunDir.y - dusk.sunDir.y) * blend,
      dusk.sunDir.z + (night.sunDir.z - dusk.sunDir.z) * blend
    ).normalize();
    this._lerpHex(u.uSunColor.value, dusk.sunColor, night.sunColor, blend);
    this._lerpHex(u.uSunFeverColor.value, dusk.sunFeverColor, night.sunFeverColor, blend);
    this._lerpHex(u.uHaloColor.value, dusk.haloColor, night.haloColor, blend);
    u.uSunRadius.value = dusk.sunRadius + (night.sunRadius - dusk.sunRadius) * blend;
    u.uStarIntensity.value = dusk.starIntensity + (night.starIntensity - dusk.starIntensity) * blend;
    u.uNightFactor.value = blend;

    // Clouds
    this._lerpHex(this._cloudBase, dusk.cloudColor, night.cloudColor, blend);
    this._lerpHex(this._cloudFever, dusk.cloudFeverColor, night.cloudFeverColor, blend);
    this.cloudMat.color.copy(this._cloudBase).lerp(this._cloudFever, this.feverBlend);
    this.cloudMat.opacity = dusk.cloudOpacity + (night.cloudOpacity - dusk.cloudOpacity) * blend;

    // Ground texture flips cleanly at midpoint of transition
    const groundKey = blend >= 0.5 ? 'night' : 'dusk';
    if (this._appliedGroundTheme !== groundKey) {
      this._appliedGroundTheme = groundKey;
      this.groundMat.map = this.groundTextures[groundKey];
      this.groundMat.needsUpdate = true;
    }

    // Hills, trees, trunks, bush
    this._lerpHex(this.hillMat.color, dusk.hillColor, night.hillColor, blend);
    this._lerpHex(this.trunkMat.color, dusk.trunkColor, night.trunkColor, blend);
    this._lerpHex(this.bushMat.color, dusk.bushColor, night.bushColor, blend);

    for (let i = 0; i < this.pineRecords.length; i++) {
      const rec = this.pineRecords[i];
      this._lerpHex(this._tmpColor, dusk.pineTones[rec.toneIndex], night.pineTones[rec.toneIndex], blend);
      this.pineInst.setColorAt(rec.idx, this._tmpColor);
    }
    if (this.pineInst.instanceColor) this.pineInst.instanceColor.needsUpdate = true;

    // Fence & yardage stakes
    for (let i = 0; i < this.fenceRecords.length; i++) {
      const rec = this.fenceRecords[i];
      const hexA = rec.kind === 'stake' ? dusk.stakeColor : dusk.fenceColor;
      const hexB = rec.kind === 'stake' ? night.stakeColor : night.fenceColor;
      this._lerpHex(this._tmpColor, hexA, hexB, blend);
      this.fenceInst.setColorAt(i, this._tmpColor);
    }
    if (this.fenceInst.instanceColor) this.fenceInst.instanceColor.needsUpdate = true;

    // Trap house lamp accent
    this._lerpHex(this._trapLampBase, dusk.trapLampColor, night.trapLampColor, blend);
    this._lastLampPulse = -1;
    if (this._trapLampIdx >= 0) {
      this._tmpColor.copy(this._trapLampBase);
      this.trapBoxInst.setColorAt(this._trapLampIdx, this._tmpColor);
      if (this.trapBoxInst.instanceColor) this.trapBoxInst.instanceColor.needsUpdate = true;
    }
  }

  setTheme(theme, immediate = false) {
    this.theme = theme === 'night' ? 'night' : 'dusk';
    this.targetThemeBlend = this.theme === 'night' ? 1 : 0;
    if (immediate) {
      this.themeBlend = this.targetThemeBlend;
      this._applyBlendedPalette(this.themeBlend);
    }
    return THEME_PALETTES[this.theme].clearColor;
  }

  getClearColor() {
    return THEME_PALETTES[this.theme].clearColor;
  }

  getCurrentClearColor() {
    return this._clearColor;
  }

  isThemeTransitioning() {
    return Math.abs(this.themeBlend - this.targetThemeBlend) > 0.0005;
  }

  triggerCrow(worldX) {
    const clampedX = THREE.MathUtils.clamp(worldX * 0.55, -8.5, 8.5);
    this.crowGroup.position.x = clampedX;
    this.crowBush.position.x = clampedX + 0.5;
    this.crowGroup.visible = true;
    this.crowBush.visible = true;
    this.crowTimer = this.crowDuration;
  }

  update(dt, isFever, windX, preLaunchCue = 0) {
    this.elapsedTime += dt;

    // Smooth ~0.55s DUSK <-> NIGHT palette crossfade (freezes cleanly while paused)
    if (this.themeBlend !== this.targetThemeBlend) {
      const step = dt / this.themeTransitionDuration;
      if (this.themeBlend < this.targetThemeBlend) {
        this.themeBlend = Math.min(this.targetThemeBlend, this.themeBlend + step);
      } else {
        this.themeBlend = Math.max(this.targetThemeBlend, this.themeBlend - step);
      }
      // Smoothstep curve for cinematic sky/light feel
      const eased = this.themeBlend * this.themeBlend * (3 - 2 * this.themeBlend);
      this._applyBlendedPalette(eased);
    }

    // Smooth, eye-friendly Fever twilight transition (no harsh strobe)
    const targetBlend = isFever ? 1 : 0;
    this.feverBlend += (targetBlend - this.feverBlend) * Math.min(1, dt * 4.5);

    this.skyUniforms.uFeverBlend.value = this.feverBlend;
    this.skyUniforms.uTime.value = this.elapsedTime;
    this.fog.color.copy(this._fogBase).lerp(this._fogFever, this.feverBlend);
    this.cloudMat.color.copy(this._cloudBase).lerp(this._cloudFever, this.feverBlend);

    // Subtle atmospheric particles (DUSK pollen / NIGHT fireflies)
    this._updateAmbientParticles(dt, windX);

    // Gentle pre-launch warning lamp pulse on trap house (0 extra draw calls)
    if (this._trapLampIdx >= 0 && this.trapBoxInst) {
      const cue = THREE.MathUtils.clamp(preLaunchCue, 0, 1);
      const pulse = cue > 0.01
        ? cue * (0.55 + 0.45 * Math.sin(this.elapsedTime * 16.0))
        : 0;
      if (Math.abs(pulse - this._lastLampPulse) > 0.025) {
        this._lastLampPulse = pulse;
        this._tmpColor.copy(this._trapLampBase).lerp(this._trapLampBright, pulse);
        this.trapBoxInst.setColorAt(this._trapLampIdx, this._tmpColor);
        if (this.trapBoxInst.instanceColor) this.trapBoxInst.instanceColor.needsUpdate = true;
      }
    }

    // Slow cloud drift via single InstancedMesh buffer update
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += (c.speed + windX * 0.42) * dt;
      if (c.x > 110) c.x = -110;
      if (c.x < -110) c.x = 110;
    }
    this._syncCloudMatrices();

    // Subtle wind flag flutter (delta-time driven so pause freezes it cleanly)
    if (this.windFlag) {
      const flutter = Math.sin(this.elapsedTime * 7.5 * (1 + Math.abs(windX) * 0.6)) * 0.18;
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
