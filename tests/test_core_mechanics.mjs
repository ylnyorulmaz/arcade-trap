/**
 * Unit & integration tests for CLAY BREAKER 16:
 * - Core mechanics (reload, dry-fire, pause, persisted settings + DUSK/NIGHT theme, audio compressor)
 * - Lightweight architecture (InstancedMesh environment/particles/shotgun, PAUSED 0-render idle, no backdrop-filter)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

// Register a minimal in-memory stub for the browser importmap specifier "three"
const threeStubSource = `
export const MathUtils = {
  degToRad: (d) => (d * Math.PI) / 180,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
};
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  normalize() {
    const len = Math.hypot(this.x, this.y, this.z) || 1;
    this.x /= len; this.y /= len; this.z /= len;
    return this;
  }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  applyQuaternion() { return this; }
  project() { this.x = 0; this.y = 0; this.z = 0.5; return this; }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
}
export class Color {
  constructor(c = 0xffffff) { this.c = c; this.r = 1; this.g = 0.5; this.b = 0; }
  clone() { return new Color(this.c); }
  copy(o) { this.c = o.c; this.r = o.r; this.g = o.g; this.b = o.b; return this; }
  lerp() { return this; }
  setHex(h) { this.c = h; return this; }
}
export class Group {
  constructor() {
    this.position = new Vector3();
    this.rotation = { x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.quaternion = {};
    this.scale = { setScalar() {}, set() {} };
    this.matrix = {};
    this.visible = true;
    this.children = [];
  }
  add(...items) { this.children.push(...items); }
  updateMatrix() {}
  updateWorldMatrix() {}
  translateY(v) { this.position.y += v; }
  localToWorld(v) { return v; }
}
export class Mesh extends Group { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
export class InstancedMesh extends Mesh {
  constructor(g, m, maxCount) {
    super(g, m);
    this.isInstancedMesh = true;
    this.count = maxCount;
    this.maxCount = maxCount;
    this.instanceMatrix = { needsUpdate: false };
    this.instanceColor = { needsUpdate: false };
    this._matrices = new Array(maxCount);
    this._colors = new Array(maxCount);
  }
  setMatrixAt(i, mat) { this._matrices[i] = mat; }
  setColorAt(i, col) { this._colors[i] = col ? col.clone() : null; }
}
export class Object3D extends Group {}
export class Scene extends Group {}
export class FogExp2 { constructor(color, density) { this.color = new Color(color); this.density = density; } }
export class PerspectiveCamera extends Group {
  constructor() { super(); this.aspect = 16 / 9; }
  updateProjectionMatrix() {}
  updateMatrixWorld() {}
}
export class WebGLRenderer {
  constructor() { this.renderCalls = 0; this.lastSize = null; this.lastPixelRatio = null; this.info = { render: { calls: 18 } }; }
  setClearColor(c) { this.clearColor = c; }
  setPixelRatio(r) { this.lastPixelRatio = r; }
  setSize(w, h) { this.lastSize = [w, h]; }
  render() { this.renderCalls++; }
}
export class DataTexture { constructor() {} }
export class CanvasTexture { constructor() {} }
export class MeshToonMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } }
export class MeshBasicMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } }
export class ShaderMaterial { constructor(o = {}) { Object.assign(this, o); } }
export class LineBasicMaterial { constructor(o) { Object.assign(this, o); } }
export class BoxGeometry { constructor() {} }
export class CylinderGeometry { constructor() {} rotateX() {} }
export class CircleGeometry { constructor() {} rotateX() {} }
export class OctahedronGeometry { constructor() {} }
export class ConeGeometry { constructor() {} }
export class PlaneGeometry { constructor() {} rotateX() {} }
export class SphereGeometry { constructor() {} }
export class TorusGeometry { constructor() {} rotateX() {} }
export class BufferGeometry {
  constructor() { this.attributes = {}; }
  setAttribute(k, v) { this.attributes[k] = v; }
  computeVertexNormals() {}
}
export class BufferAttribute { constructor(a, s) { this.array = a; this.itemSize = s; } }
export class Line extends Group { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
export class HemisphereLight extends Group {
  constructor(sky, ground, intensity) {
    super();
    this.color = new Color(sky);
    this.groundColor = new Color(ground);
    this.intensity = intensity;
  }
}
export class DirectionalLight extends Group {
  constructor(color, intensity) {
    super();
    this.color = new Color(color);
    this.intensity = intensity;
  }
}
export const RGBAFormat = 1;
export const NearestFilter = 2;
export const LinearFilter = 6;
export const DoubleSide = 3;
export const BackSide = 4;
export const AdditiveBlending = 5;
`;

const loaderSource = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { shortCircuit: true, url: 'data:text/javascript;base64,${Buffer.from(threeStubSource).toString('base64')}' };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderSource).toString('base64')}`, import.meta.url);

function createMockAudioContext() {
  const events = [];
  let state = 'running';

  function makeNode(type) {
    const node = {
      type,
      gain: {
        value: 1,
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
        setTargetAtTime: () => {},
      },
      frequency: {
        value: 440,
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      Q: { value: 1 },
      threshold: { setValueAtTime: (v) => { node._threshold = v; } },
      knee: { setValueAtTime: (v) => { node._knee = v; } },
      ratio: { setValueAtTime: (v) => { node._ratio = v; } },
      attack: { setValueAtTime: (v) => { node._attack = v; } },
      release: { setValueAtTime: (v) => { node._release = v; } },
      connections: [],
      connect(dest) {
        this.connections.push(dest);
        return dest;
      },
      start() { events.push({ op: 'start', type }); },
      stop() {
        events.push({ op: 'stop', type });
        if (typeof this.onended === 'function') this.onended();
      },
    };
    return node;
  }

  class MockAudioContext {
    constructor() {
      this.sampleRate = 44100;
      this.currentTime = 1.0;
      this.destination = makeNode('destination');
      this.nodes = [];
    }
    get state() { return state; }
    createGain() { const n = makeNode('gain'); this.nodes.push(n); return n; }
    createDynamicsCompressor() { const n = makeNode('compressor'); this.nodes.push(n); return n; }
    createOscillator() { const n = makeNode('oscillator'); this.nodes.push(n); return n; }
    createBiquadFilter() { const n = makeNode('filter'); this.nodes.push(n); return n; }
    createBufferSource() { const n = makeNode('bufferSource'); this.nodes.push(n); return n; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    async suspend() { state = 'suspended'; events.push({ op: 'suspend' }); }
    async resume() { state = 'running'; events.push({ op: 'resume' }); }
  }

  return { MockAudioContext, events };
}

test('SoundEngine wires master gain -> DynamicsCompressor -> destination and supports dry-fire & pause', async () => {
  const { MockAudioContext, events } = createMockAudioContext();
  globalThis.window = { AudioContext: MockAudioContext };

  const { SoundEngine } = await import('../src/audio.js');
  const sound = new SoundEngine();
  sound.unlock();

  assert.ok(sound.master, 'master gain should be created');
  assert.ok(sound.compressor, 'compressor should be created');
  assert.equal(sound.master.connections[0], sound.compressor, 'master should connect to compressor');
  assert.equal(sound.compressor.connections[0], sound.ctx.destination, 'compressor should connect to destination');
  assert.equal(sound.compressor._threshold, -14);
  assert.equal(sound.compressor._ratio, 6);

  // Dry fire plays and releases voices cleanly
  events.length = 0;
  sound.playDryFire();
  assert.ok(events.some((e) => e.op === 'start'), 'playDryFire should start audio voices');
  assert.equal(sound.activeVoices, 0, 'voices should release via onended');

  // Pause suspends AudioContext and blocks playback; unlock while paused stays paused
  sound.pause();
  assert.equal(sound.paused, true);
  events.length = 0;
  sound.playShot(false);
  assert.equal(events.length, 0, 'no sounds should fire while paused');

  sound.unlock();
  assert.equal(sound.paused, true, 'unlock while paused should not unpause');

  sound.resume();
  assert.equal(sound.paused, false);
  sound.ctx.currentTime += 1;
  sound.playShot(false);
  assert.ok(events.some((e) => e.op === 'start'), 'playShot should work after resume');

  // New dopamine SFX methods (DUSTED sub-bass, Clean Double, Streak, New Record, Perfect Round Clear)
  const checkSfx = (label, fn) => {
    sound.ctx.currentTime += 1;
    events.length = 0;
    fn();
    assert.ok(events.some((e) => e.op === 'start'), `${label} should trigger audio voices`);
    assert.equal(sound.activeVoices, 0, `${label} should release all voices cleanly`);
  };
  checkSfx('playHit(DUSTED)', () => sound.playHit(2, true, false));
  checkSfx('playHit(GOLD)', () => sound.playHit(4, true, true));
  checkSfx('playCleanDouble', () => sound.playCleanDouble());
  checkSfx('playStreakMilestone', () => sound.playStreakMilestone(2));
  checkSfx('playNewRecord', () => sound.playNewRecord());
  checkSfx('playRoundClear(perfect)', () => sound.playRoundClear(true));
});

test('ArcadeTrapGame: settings/theme persistence, InstancedMesh batching, reload/dry-fire, and PAUSED zero-render idle', async () => {
  const { MockAudioContext } = createMockAudioContext();

  // Minimal DOM + localStorage mock
  const storage = new Map();
  storage.set('clay_breaker_16_settings_v1', JSON.stringify({ hdMode: true, muted: true, theme: 'night' }));
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
  };

  const listeners = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) set.delete(c); else set.add(c);
        } else if (force) set.add(c); else set.delete(c);
      },
      contains: (c) => set.has(c),
    };
  };
  let fxDrawImageCalls = [];
  const makeEl = (id) => {
    const ctx2d = {
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      setTransform() {}, clearRect() {}, save() {}, restore() {},
      beginPath() {}, arc() {}, stroke() {}, fill() {}, moveTo() {}, lineTo() {},
      fillRect() {}, strokeRect() {}, fillText() {}, translate() {}, scale() {}, rotate() {},
      createRadialGradient() { return { addColorStop() {} }; },
      drawImage(img, x, y, w, h) {
        if (id === 'fx-canvas') fxDrawImageCalls.push({ img, x, y, w, h, alpha: this.globalAlpha });
      },
    };
    return {
      id,
      textContent: '',
      style: {},
      className: '',
      offsetWidth: 100,
      classList: makeClassList(),
      children: [],
      appendChild(child) { this.children.push(child); return child; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
      getContext: () => ctx2d,
      addEventListener(type, fn) {
        const key = `${id}:${type}`;
        listeners.set(key, [...(listeners.get(key) || []), fn]);
      },
      click() {
        const fns = listeners.get(`${id}:click`) || [];
        fns.forEach((fn) => fn({ stopPropagation() {} }));
      },
    };
  };

  const ids = [
    'stage', 'gl-canvas', 'fx-canvas', 'callout-layer', 'hud-score', 'hud-round', 'hud-combo',
    'hud-wind', 'hud-wind-val', 'hud-fever-label', 'hud-fever-val', 'fever-timer-fill',
    'hud-ammo-panel', 'hud-ammo-count', 'shell-0', 'shell-1', 'hud-quota', 'round-dots',
    'center-banner', 'banner-main', 'banner-sub', 'overlay-start', 'overlay-pause',
    'pause-subtitle', 'overlay-end', 'btn-pause', 'btn-theme', 'btn-resume', 'btn-pause-restart',
    'btn-mode', 'btn-mute', 'btn-start', 'btn-again', 'end-title', 'end-subtitle',
    'end-score', 'end-high', 'end-rounds', 'end-hits', 'end-combo', 'end-acc',
  ];
  const elements = new Map(ids.map((id) => [id, makeEl(id)]));
  const feverCells = Array.from({ length: 5 }, (_, i) => makeEl(`fc-${i}`));

  const docListeners = new Map();
  const winListeners = new Map();
  let docHidden = false;
  let rafSeq = 1;
  let cancelledIds = [];

  globalThis.document = {
    get hidden() { return docHidden; },
    getElementById: (id) => elements.get(id),
    querySelectorAll: () => feverCells,
    createElement: (tag) => makeEl(tag),
    addEventListener: (type, fn) => docListeners.set(type, [...(docListeners.get(type) || []), fn]),
  };
  globalThis.window = {
    AudioContext: MockAudioContext,
    devicePixelRatio: 1,
    addEventListener: (type, fn) => winListeners.set(type, [...(winListeners.get(type) || []), fn]),
  };
  globalThis.requestAnimationFrame = () => ++rafSeq;
  globalThis.cancelAnimationFrame = (id) => { cancelledIds.push(id); };
  globalThis.performance = { now: () => 1000 };

  await import('../src/main.js');
  const game = globalThis.window.__arcadeTrap;
  assert.ok(game, 'ArcadeTrapGame instance should boot');

  // 1. Settings & Theme loaded from localStorage
  assert.equal(game.hdMode, true, 'hdMode should load from localStorage');
  assert.equal(game.sound.muted, true, 'muted should load from localStorage');
  assert.equal(game.theme, 'night', 'theme should load from localStorage');
  assert.equal(elements.get('btn-mode').textContent, 'HD');
  assert.equal(elements.get('btn-mute').textContent, 'MUTED');
  assert.equal(elements.get('btn-theme').textContent, 'NIGHT');
  assert.equal(elements.get('stage').classList.contains('theme-night'), true);

  // Toggling mode, mute & theme persists back to localStorage
  elements.get('btn-mode').click();
  elements.get('btn-mute').click();
  elements.get('btn-theme').click();
  const persisted = JSON.parse(storage.get('clay_breaker_16_settings_v1'));
  assert.deepEqual(persisted, { hdMode: false, muted: false, theme: 'dusk' });
  assert.equal(elements.get('btn-theme').textContent, 'DUSK');
  assert.equal(game.env.skyUniforms.uRetro.value, 1.0, '16-BIT mode enables subtle retro sky dithering');
  assert.deepEqual(game.renderer.lastSize, [640, 360], '16-BIT mode renders WebGL at 640x360');
  assert.equal(game.renderer.lastPixelRatio, 1, '16-BIT mode uses pixelRatio 1');
  assert.equal(elements.get('fx-canvas').width, 640, '16-BIT mode renders 2D FX canvas at 640 width');
  assert.equal(elements.get('fx-canvas').height, 360, '16-BIT mode renders 2D FX canvas at 360 height');
  const { CFG } = await import('../src/config.js');
  assert.equal(CFG.HI_BIT_W, 640);
  assert.equal(CFG.HI_BIT_H, 360);
  assert.equal(CFG.MIN_VIRTUAL_PX, 12.0, 'MIN_VIRTUAL_PX scales proportionally with 360p height (3.33%)');

  // Keyboard T toggles theme to night and persists
  (winListeners.get('keydown') || []).forEach((fn) =>
    fn({ code: 'KeyT', repeat: false, preventDefault() {} })
  );
  assert.equal(game.theme, 'night');
  assert.equal(JSON.parse(storage.get('clay_breaker_16_settings_v1')).theme, 'night');

  // 2. Verify InstancedMesh batching for environment, shotgun & particles
  assert.equal(game.env.pineInst.isInstancedMesh, true, 'pine foliage must be InstancedMesh');
  assert.equal(game.env.trunkInst.isInstancedMesh, true, 'pine trunks must be InstancedMesh');
  assert.equal(game.env.cloudInst.isInstancedMesh, true, 'clouds must be InstancedMesh');
  assert.equal(game.env.hillInst.isInstancedMesh, true, 'hills must be InstancedMesh');
  assert.equal(game.env.fenceInst.isInstancedMesh, true, 'fence must be InstancedMesh');
  assert.equal(game.env.trapBoxInst.isInstancedMesh, true, 'trap house boxes must be InstancedMesh');
  assert.equal(game.env.ambientInst.isInstancedMesh, true, 'atmospheric motes must be InstancedMesh');
  assert.equal(game.gun.barrelInst.isInstancedMesh, true, 'shotgun barrels must be InstancedMesh');
  assert.equal(game.pools.clayShadowInst.isInstancedMesh, true, 'clay ground shadows must be InstancedMesh');
  assert.equal(game.pools.clayShadowInst.visible, false, 'idle clay shadows must be hidden (0 draw calls)');
  assert.equal(game.pools.dustInst.isInstancedMesh, true, 'dust pool must be InstancedMesh');
  assert.equal(game.pools.shardInst.isInstancedMesh, true, 'shard pool must be InstancedMesh');
  assert.equal(game.pools.trailInst.isInstancedMesh, true, 'trail pool must be InstancedMesh');
  assert.equal(game.pools.shellHullInst.isInstancedMesh, true, 'shells must be InstancedMesh');
  assert.equal(game.pools.dustInst.visible, false, 'idle dust InstancedMesh must be hidden (0 draw calls)');

  // 3. Start game and spawn an active clay off-crosshair so 2 shots miss
  game.startNewGame();
  game.state = 'PLAYING';
  const activeClay = game.pools.spawnClay('standard', 0, 10, -15, 0, false);
  assert.ok(activeClay, 'clay should spawn');
  game.pools.updateParticles(0.016);
  assert.ok(game.pools.trailInst.count > 0 && game.pools.trailInst.visible, 'launch puff populates trail InstancedMesh');

  game.crosshairX = 900; // far from projected center (480, 270)
  game.crosshairY = 500;

  // Shot 1 & Shot 2 miss while clay is still in the air
  game.fireShot();
  assert.equal(game.shellsLeft, 1);
  assert.equal(game.isReloading, false);
  assert.equal(elements.get('hud-ammo-count').textContent, '1/2');

  game.fireShot();
  assert.equal(game.shellsLeft, 0);
  assert.equal(game.isReloading, false, 'MUST NOT reload prematurely while clay is still active');
  assert.equal(elements.get('hud-ammo-count').textContent, '0/2');

  // 4. Dry-fire when empty
  const prevShots = game.shotsFired;
  game.fireShot();
  assert.equal(game.shotsFired, prevShots, 'dry-fire must not increment shotsFired');
  assert.ok(game.dryFireCooldown > 0, 'dry-fire sets cooldown');
  assert.ok(elements.get('hud-ammo-panel').classList.contains('ammo-shake'), 'HUD ammo panel should shake');

  // 5. Wave resolves (clay hits ground) -> reload triggers -> reload completes -> shells refill to 2/2!
  game._handleClayGroundMiss(activeClay);
  assert.equal(game.isReloading, true, 'reload should start once active wave resolves');
  assert.equal(elements.get('hud-ammo-count').textContent, 'RELOAD');

  let t = 1000;
  for (let i = 0; i < 15; i++) {
    t += 40;
    game._loop(t);
  }
  assert.equal(game.isReloading, false, 'reload should finish after duration');
  assert.equal(game.shellsLeft, 2, 'shells MUST refill to 2 when reload finishes');
  assert.equal(elements.get('hud-ammo-count').textContent, '2/2');

  // 6. Pause via visibilitychange -> stops rAF & performs ZERO WebGL renders while paused!
  cancelledIds = [];
  docHidden = true;
  (docListeners.get('visibilitychange') || []).forEach((fn) => fn());
  assert.equal(game.paused, true, 'visibilitychange hidden should auto-pause');
  assert.equal(game._rafId, null, 'rAF loop must be cancelled while paused');
  assert.ok(cancelledIds.length > 0, 'cancelAnimationFrame should be called on pause');
  assert.equal(elements.get('overlay-pause').classList.contains('hidden'), false);
  assert.equal(elements.get('pause-subtitle').textContent, 'AUTO-PAUSED — TAB SWITCHED');

  const rendersBeforePause = game.renderer.renderCalls;
  const cdBefore = game.waveCooldown;
  game._loop(t + 5000);
  game._loop(t + 6000);
  assert.equal(game.renderer.renderCalls, rendersBeforePause, 'ZERO WebGL renders while PAUSED');
  assert.equal(game.waveCooldown, cdBefore, 'timers must stay frozen while paused');

  // Resume via P key restarts rAF loop cleanly
  docHidden = false;
  (winListeners.get('keydown') || []).forEach((fn) =>
    fn({ code: 'KeyP', repeat: false, preventDefault() {} })
  );
  assert.equal(game.paused, false, 'P key should resume game');
  assert.ok(game._rafId !== null, 'rAF loop should restart on resume');
  assert.equal(elements.get('overlay-pause').classList.contains('hidden'), true);

  // 7. Visual Polish + Smoothness + Dopamine Mechanics verification
  // Prepare a saved high score so NEW RECORD! triggers exactly once when exceeded
  storage.set('clay_breaker_16_high_score_v1', '200');
  game.highScore = 200;
  game.startNewGame();
  game.state = 'PLAYING';
  assert.equal(game.initialHighScore, 200);
  assert.equal(game.newRecordCelebrated, false);

  // 7a. Target-Lock Reticle detects standard, gold, and nobird targets cleanly
  const stdClay = game.pools.spawnClay('standard', 0, 0.4, -15, 0, false);
  stdClay.pos.set(0, 2, -15);
  game.crosshairX = 480; // matches stub projected center (0,0) -> (stageW/2, stageH/2)
  game.crosshairY = 270;
  game._updateReticleLock(0.05);
  assert.equal(game.reticleLockType, 'target', 'reticle should lock onto standard clay');
  assert.ok(game.reticleLockLerp > 0, 'reticleLockLerp should ease up when locked');

  // Apex sweet-spot glow activates when |vy| < APEX_VY_THRESHOLD
  game._updateClays(0.02);
  assert.equal(stdClay.inApex, true, 'clay near apex should activate apex sweet-spot');
  assert.ok(stdClay.apexGlow > 0, 'apexGlow should ease up near apex');

  // Switch clay type to NO-BIRD -> reticle locks with nobird warning
  stdClay.type = 'nobird';
  game._updateReticleLock(0.05);
  assert.equal(game.reticleLockType, 'nobird', 'reticle should warn on NO-BIRD');
  stdClay.active = false;

  // 7b. Clean Double (+100 bonus), Pellet Tracers, 2D Sparks, Tiered Hitstop, Hit-Bloom, Rolling Score & NEW RECORD!
  game.pools.clearAllClays();
  game.shellsLeft = 2;
  game.isReloading = false;
  game.reloadLockTimer = 0;
  game.activeWaveKind = 'double';
  game.activeWaveCleanDoubleAwarded = false;
  game.activeWaveShotCount = 0;
  game.activeWaveHits = 0;
  const dbl1 = game.pools.spawnClay('standard', -2, 8, -15, 0, false);
  const dbl2 = game.pools.spawnClay('standard', 2, 8, -15, 1, false);
  dbl1.pos.set(0, 2, -15);
  dbl2.pos.set(0, 2, -15);

  game.fireShot(); // hits dbl1 (DUSTED! +150)
  assert.ok(game.pools.pelletTracers.some((tr) => tr.active), 'firing should spawn 2D pellet tracers');
  assert.ok(game.pools.sparks2D.some((sp) => sp.active), 'hit should spawn directional 2D pixel sparks');
  assert.ok(game.hitstopTimer >= 0.028, 'DUSTED hit should trigger 28ms tiered hitstop');
  assert.ok(game.hitBloomTimer > 0, 'DUSTED hit should trigger soft warm amber hit-bloom');
  assert.ok(Math.abs(game.camRecoilRoll) > 0, 'firing should apply camera micro-roll recoil');

  // Advance frames so rolling score catches up smoothly
  const scoreBeforeRoll = Number(elements.get('hud-score').textContent);
  assert.equal(scoreBeforeRoll, 0, 'rolling score starts smoothly from 0 before animation steps');
  t += 40;
  game._updateHudAnimations(0.04);
  const scoreMidRoll = Number(elements.get('hud-score').textContent);
  assert.ok(scoreMidRoll > 0 && scoreMidRoll <= game.score, 'rolling score should advance toward target score');

  // Second shot finishes Clean Double -> +100 bonus & beats 200 high score -> triggers NEW RECORD! once
  game.hitstopTimer = 0;
  game.fireShot(); // hits dbl2 + CLEAN DOUBLE! +100
  assert.equal(game.activeWaveCleanDoubleAwarded, true, '2-for-2 double wave should award CLEAN DOUBLE bonus');
  assert.ok(game.score >= 400, `expected >= 400 pts (2x DUSTED + 100 Clean Double), got ${game.score}`);
  assert.equal(game.newRecordCelebrated, true, 'exceeding initial high score should celebrate NEW RECORD once');
  assert.ok(
    game.pools.floatingTexts.some((ft) => ft.active && ft.text.includes('CLEAN DOUBLE!')),
    'CLEAN DOUBLE! floating text should spawn'
  );
  assert.ok(
    game.pools.floatingTexts.some((ft) => ft.active && ft.text === 'NEW RECORD!'),
    'NEW RECORD! floating text should spawn'
  );

  // 7c. Fever Mode Hot Barrel glow + rising embers & Round Clear celebration burst
  game._activateFeverMode();
  game.hitstopTimer = 0;
  game.feverEmberTimer = 0;
  t += 40;
  game._loop(t);
  assert.ok(game.gun.feverHeat > 0, 'Shotgun barrel should warm up with HOT BARREL tint during Fever');
  assert.ok(game.pools.trailParticles.some((tp) => tp.active), 'Fever should emit rising golden embers from trail pool');

  // Round Clear 10/10 Perfect triggers celebration burst
  game.feverTimer = 0;
  game.roundSlots.fill('hit');
  game._evaluateRoundEnd();
  assert.equal(game.state, 'ROUND_END');
  assert.ok(game.pools.trailParticles.some((tp) => tp.active), 'Round Clear should spawn sky celebration burst');

  // 8. High-Resolution DOM Callout Pool, Edge Clamping, Clay Ground Shadows & Smooth Theme Crossfade
  assert.equal(game.calloutNodes.length, 12, 'DOM callout pool must pre-allocate 12 reusable badges');
  assert.equal(elements.get('callout-layer').children.length, 12, '#callout-layer must hold 12 pooled nodes');

  // 8a. CLICK! EMPTY & RELOADING... render via high-contrast DOM badge at scale >= 1.0 above reticle & edge-clamped
  game.startNewGame();
  game.state = 'PLAYING';
  game.shellsLeft = 0;
  game.isReloading = false;
  game.dryFireCooldown = 0;
  game.crosshairX = 8; // extreme left edge to test edge clamping
  game.crosshairY = 260;
  game.fireShot(); // triggers dry-fire CLICK! EMPTY
  const emptyFt = game.pools.floatingTexts.find((ft) => ft.active && ft.text === 'CLICK! EMPTY');
  assert.ok(emptyFt, 'CLICK! EMPTY callout should spawn');
  assert.equal(emptyFt.variant, 'empty');
  assert.ok(emptyFt.scale >= 1.0, `CLICK! EMPTY scale must be >= 1.0, got ${emptyFt.scale}`);
  assert.ok(emptyFt.x >= 96, `edge-clamped callout x should stay inside stage, got ${emptyFt.x}`);
  assert.ok(emptyFt.y <= game.crosshairY - 30, 'CLICK! EMPTY should sit cleanly above reticle');
  const emptyDom = game.calloutNodes.find((n) => n.visible && n.main.textContent === 'CLICK! EMPTY');
  assert.ok(emptyDom, 'CLICK! EMPTY must render in high-res DOM callout layer');
  assert.equal(emptyDom.root.className, 'callout-badge callout-empty');

  // 8b. CHIP! callout renders with callout-chip high-contrast badge
  game._spawnCallout(480, 180, 'CHIP! +100', '#fff2d6', '', 1.02, 'chip');
  const chipDom = game.calloutNodes.find((n) => n.visible && n.main.textContent === 'CHIP! +100');
  assert.ok(chipDom, 'CHIP! +100 must render in high-res DOM callout layer');
  assert.equal(chipDom.root.className, 'callout-badge callout-chip');

  // 8c. Dynamic clay ground shadows activate when clay is airborne and hide when cleared
  const shadowClay = game.pools.spawnClay('standard', 0, 8, -18, 0, false);
  shadowClay.pos.set(2, 5, -20);
  game._updateClays(0.016);
  assert.equal(game.pools.clayShadowInst.visible, true, 'clay shadows should show when clay is active');
  assert.ok(game.pools.clayShadowInst.count >= 1, 'clay shadow count should match active clays');
  game.pools.clearAllClays();
  assert.equal(game.pools.clayShadowInst.visible, false, 'clay shadows should hide when clays clear');

  // 8d. Smooth DUSK <-> NIGHT theme crossfade & FOV kick + weapon cant roll
  const startTheme = game.theme;
  game.toggleTheme();
  assert.notEqual(game.theme, startTheme);
  assert.equal(game.env.isThemeTransitioning(), true, 'theme toggle during active play should start smooth crossfade');
  const blendBefore = game.env.themeBlend;
  game.env.update(0.20, false, 0, 0);
  assert.notEqual(game.env.themeBlend, blendBefore, 'themeBlend should advance smoothly over dt');
  assert.ok(game.env.themeBlend > 0 && game.env.themeBlend < 1, 'themeBlend should be mid-transition at 0.20s');
  game.env.update(0.50, false, 0, 0);
  assert.equal(game.env.isThemeTransitioning(), false, 'theme transition should settle cleanly after ~0.55s');

  // Firing triggers subtle FOV kick + muzzle smoke + weapon cant inertia responds to aim sweep
  game.shellsLeft = 2;
  game.isReloading = false;
  game.reloadLockTimer = 0;
  game.fireShot();
  assert.ok(game.camFovKick > 1.0, 'firing should apply subtle camera FOV kick');
  game.nx = 0.8;
  game.gun.update(0.016, 0.8, 0, false, 1.0);
  assert.ok(Math.abs(game.gun.cantRoll) > 0, 'horizontal aim sweep should induce smooth shotgun cant roll');

  // 9. Soft Muzzle Smoke VFX: 40-slot zero-GC pool, 0 BoxGeometry trail cubes, pre-baked sprites, drag & barrel curl
  assert.equal(game.pools.muzzleSmoke.length, 40, 'muzzleSmoke pool must pre-allocate 40 zero-GC slots');
  assert.equal(game.smokeSprites.dusk.length, 3, '3 pre-baked DUSK smoke sprites required');
  assert.equal(game.smokeSprites.night.length, 3, '3 pre-baked NIGHT smoke sprites required');
  assert.equal(game.smokeSprites.amber.length, 3, '3 pre-baked warm amber flash sprites required');
  assert.equal(game.smokeSprites.fever.length, 3, '3 pre-baked FEVER golden sprites required');

  // ShotgunController.getMuzzleWorldDir returns normalized 3D barrel direction
  const dirVec = game.gun.getMuzzleWorldDir(new (await import('three')).Vector3());
  const dirLen = Math.hypot(dirVec.x, dirVec.y, dirVec.z);
  assert.ok(Math.abs(dirLen - 1.0) < 1e-5, `getMuzzleWorldDir must be unit length, got ${dirLen}`);
  assert.ok(dirVec.z < -0.5, 'muzzle direction must point forward along barrel (-Z)');

  // Fresh start clears muzzle smoke & barrel curl timer
  game.startNewGame();
  game.state = 'PLAYING';
  assert.equal(game.pools.muzzleSmoke.some((p) => p.active), false, 'startNewGame must clear muzzleSmoke');
  assert.equal(game.barrelSmokeTimer, 0, 'startNewGame must reset barrelSmokeTimer');

  // Clear trailParticles so we can prove firing spawns ZERO BoxGeometry cubes into trailInst
  game.pools.trailParticles.forEach((tp) => { tp.active = false; });
  game.pools.updateParticles(0.016);
  assert.equal(game.pools.trailInst.count, 0, 'trailInst starts at 0');

  game.windX = 2.0;
  game.shellsLeft = 2;
  game.isReloading = false;
  game.reloadLockTimer = 0;
  game.fireShot();

  const activeBlast = game.pools.muzzleSmoke.filter((p) => p.active && !p.isWisp);
  assert.ok(activeBlast.length >= 5 && activeBlast.length <= 7, `muzzle blast must spawn 5-7 puffs, got ${activeBlast.length}`);
  assert.ok(activeBlast.every((p) => p.peakAlpha <= 0.34), 'smoke peakAlpha must stay <= 0.34 for sightline clarity');
  assert.equal(game.pools.trailParticles.some((tp) => tp.active), false, 'muzzle smoke MUST NOT use BoxGeometry trailParticles');
  assert.ok(game.barrelSmokeTimer >= 0.6, 'firing should arm ~0.65s post-shot barrel curl timer');

  // Exponential air drag slows velocity and wind drifts puffs in 3D world space
  const samplePuff = activeBlast[0];
  const speedBefore = Math.hypot(samplePuff.vel.x, samplePuff.vel.y, samplePuff.vel.z);
  const yBefore = samplePuff.pos.y;
  game.pools.updateOverlayEffects(0.05, game.windX);
  const speedAfter = Math.hypot(samplePuff.vel.x, samplePuff.vel.y, samplePuff.vel.z);
  assert.ok(speedAfter < speedBefore, 'exponential air drag must decelerate muzzle blast puff');
  assert.ok(samplePuff.pos.y > yBefore, 'buoyancy must lift smoke puff upward');

  // Render on fxCanvas uses pre-baked sprites (DUSK + NIGHT) with low opacity & warm initial scatter
  fxDrawImageCalls = [];
  game.theme = 'dusk';
  game._render2DOverlay();
  assert.ok(fxDrawImageCalls.length >= activeBlast.length, 'DUSK _render2DOverlay must draw pre-baked smoke sprites on fxCanvas');
  assert.ok(fxDrawImageCalls.some((c) => game.smokeSprites.dusk.includes(c.img)), 'DUSK mode must use dusk smoke sprites');
  assert.ok(fxDrawImageCalls.some((c) => game.smokeSprites.amber.includes(c.img)), 'first ~90ms must layer warm amber flash sprite');
  assert.ok(fxDrawImageCalls.every((c) => c.alpha <= 0.34), 'rendered smoke opacity must never obscure targets');

  fxDrawImageCalls = [];
  game.theme = 'night';
  game._render2DOverlay();
  assert.ok(fxDrawImageCalls.some((c) => game.smokeSprites.night.includes(c.img)), 'NIGHT mode must use moonlight silver-grey smoke sprites');

  // Advance ~0.65s through game loop -> Stage 2 barrel curl spawns 3-4 thin rising wisps
  let wispCountObserved = 0;
  const seenWisps = new Set();
  for (let step = 0; step < 22; step++) {
    t += 32;
    game._loop(t);
    for (const p of game.pools.muzzleSmoke) {
      if (p.active && p.isWisp && !seenWisps.has(p)) {
        seenWisps.add(p);
        wispCountObserved++;
      }
    }
  }
  assert.ok(wispCountObserved >= 3 && wispCountObserved <= 4, `expected 3-4 post-shot barrel curl wisps over ~0.65s, got ${wispCountObserved}`);

  // After sufficient time, all smoke puffs expire cleanly back to inactive
  for (let step = 0; step < 40; step++) {
    game.pools.updateOverlayEffects(0.05, game.windX);
  }
  assert.equal(game.pools.muzzleSmoke.some((p) => p.active), false, 'all muzzle smoke puffs must dissipate and deactivate cleanly');
});

test('CSS & HTML hygiene: zero backdrop-filter, zero strobe, zero forced offsetWidth reflow, tabular-nums & all DOM IDs present', () => {
  const cssRaw = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const cssNoComments = cssRaw.replace(/\/\*[\s\S]*?\*\//g, '');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainJs = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

  assert.equal(/backdrop-filter/i.test(cssNoComments), false, 'styles.css must contain zero backdrop-filter declarations');
  assert.equal(/reload-blink/i.test(cssNoComments), false, 'styles.css must contain zero strobe reload-blink animation');
  assert.equal(/tabular-nums/i.test(cssNoComments), true, 'styles.css must use tabular-nums on HUD counters');
  assert.equal(/\.offsetWidth|\.offsetHeight/i.test(mainJs), false, 'src/main.js must contain zero forced layout reflow reads (offsetWidth/offsetHeight)');
  assert.equal(html.includes('id="stage-vignette"'), true, 'index.html must include matte stage vignette element');
  assert.equal(html.includes('id="callout-layer"'), true, 'index.html must include high-res DOM callout-layer element');
  assert.equal(/\.fillText\s*\(/.test(mainJs), false, 'src/main.js must not draw low-res canvas fillText callouts');
  assert.equal(cssNoComments.includes('.callout-badge'), true, 'styles.css must define high-contrast .callout-badge styles');

  const idMatches = [...mainJs.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  assert.ok(idMatches.length >= 25, 'expected DOM ID lookups in main.js');
  for (const id of new Set(idMatches)) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing required DOM id="${id}"`);
  }
});
