/** Unit tests for CLAY BREAKER 16 core mechanics (reload, dry-fire, pause, settings, audio compressor). */
import test from 'node:test';
import assert from 'node:assert/strict';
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
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  applyQuaternion() { return this; }
  project() { this.x = 0; this.y = 0; this.z = 0.5; return this; }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
}
export class Color { constructor(c) { this.c = c; this.r = 1; this.g = 0.5; this.b = 0; } clone() { return new Color(this.c); } copy() { return this; } lerp() { return this; } setHex() { return this; } }
export class Group {
  constructor() {
    this.position = new Vector3();
    this.rotation = { x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.quaternion = {};
    this.scale = { setScalar() {}, set() {} };
    this.visible = true;
    this.children = [];
  }
  add(...items) { this.children.push(...items); }
  updateWorldMatrix() {}
  localToWorld(v) { return v; }
}
export class Mesh extends Group { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
export class Object3D extends Group {}
export class Scene extends Group {}
export class PerspectiveCamera extends Group {
  constructor() { super(); this.aspect = 16 / 9; }
  updateProjectionMatrix() {}
  updateMatrixWorld() {}
}
export class WebGLRenderer {
  setClearColor() {}
  setPixelRatio() {}
  setSize() {}
  render() {}
}
export class DataTexture { constructor() {} }
export class CanvasTexture { constructor() {} }
export class MeshToonMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } }
export class MeshBasicMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } }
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
export class HemisphereLight extends Group {}
export class DirectionalLight extends Group {}
export const RGBAFormat = 1;
export const NearestFilter = 2;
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
});

test('ArcadeTrapGame: persisted settings, mid-wave empty dry-fire, post-wave reload refill, and pause', async () => {
  const { MockAudioContext } = createMockAudioContext();

  // Minimal DOM + localStorage mock
  const storage = new Map();
  storage.set('clay_breaker_16_settings_v1', JSON.stringify({ hdMode: true, muted: true }));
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
  const makeEl = (id) => ({
    id,
    textContent: '',
    style: {},
    className: '',
    offsetWidth: 100,
    classList: makeClassList(),
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
    getContext: () => ({
      setTransform() {}, clearRect() {}, save() {}, restore() {},
      beginPath() {}, arc() {}, stroke() {}, moveTo() {}, lineTo() {},
      fillRect() {}, strokeRect() {}, fillText() {},
    }),
    addEventListener(type, fn) {
      const key = `${id}:${type}`;
      listeners.set(key, [...(listeners.get(key) || []), fn]);
    },
    click() {
      const fns = listeners.get(`${id}:click`) || [];
      fns.forEach((fn) => fn({ stopPropagation() {} }));
    },
  });

  const ids = [
    'stage', 'gl-canvas', 'fx-canvas', 'hud-score', 'hud-round', 'hud-combo',
    'hud-wind', 'hud-wind-val', 'hud-fever-label', 'hud-fever-val', 'fever-timer-fill',
    'hud-ammo-panel', 'hud-ammo-count', 'shell-0', 'shell-1', 'hud-quota', 'round-dots',
    'center-banner', 'banner-main', 'banner-sub', 'overlay-start', 'overlay-pause',
    'pause-subtitle', 'overlay-end', 'btn-pause', 'btn-resume', 'btn-pause-restart',
    'btn-mode', 'btn-mute', 'btn-start', 'btn-again', 'end-title', 'end-subtitle',
    'end-score', 'end-high', 'end-rounds', 'end-hits', 'end-combo', 'end-acc',
  ];
  const elements = new Map(ids.map((id) => [id, makeEl(id)]));
  const feverCells = Array.from({ length: 5 }, (_, i) => makeEl(`fc-${i}`));

  const docListeners = new Map();
  const winListeners = new Map();
  let docHidden = false;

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
  globalThis.requestAnimationFrame = () => 1;
  globalThis.performance = { now: () => 1000 };

  await import('../src/main.js');
  const game = globalThis.window.__arcadeTrap;
  assert.ok(game, 'ArcadeTrapGame instance should boot');

  // 1. Settings loaded from localStorage
  assert.equal(game.hdMode, true, 'hdMode should load from localStorage');
  assert.equal(game.sound.muted, true, 'muted should load from localStorage');
  assert.equal(elements.get('btn-mode').textContent, 'HD');
  assert.equal(elements.get('btn-mute').textContent, 'MUTED');

  // Toggling mode & mute persists back to localStorage
  elements.get('btn-mode').click();
  elements.get('btn-mute').click();
  const persisted = JSON.parse(storage.get('clay_breaker_16_settings_v1'));
  assert.deepEqual(persisted, { hdMode: false, muted: false });

  // 2. Start game and spawn an active clay off-crosshair so 2 shots miss
  game.startNewGame();
  game.state = 'PLAYING';
  const activeClay = game.pools.spawnClay('standard', 0, 10, -15, 0, false);
  assert.ok(activeClay, 'clay should spawn');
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

  // 3. Dry-fire when empty
  const prevShots = game.shotsFired;
  game.fireShot();
  assert.equal(game.shotsFired, prevShots, 'dry-fire must not increment shotsFired');
  assert.ok(game.dryFireCooldown > 0, 'dry-fire sets cooldown');
  assert.ok(elements.get('hud-ammo-panel').classList.contains('ammo-shake'), 'HUD ammo panel should shake');

  // 4. Wave resolves (clay hits ground) -> reload triggers -> reload completes -> shells refill to 2/2!
  game._handleClayGroundMiss(activeClay);
  assert.equal(game.isReloading, true, 'reload should start once active wave resolves');
  assert.equal(elements.get('hud-ammo-count').textContent, 'RELOAD');

  // Advance loop past reload duration (0.46s)
  let t = 1000;
  for (let i = 0; i < 15; i++) {
    t += 40;
    game._loop(t);
  }
  assert.equal(game.isReloading, false, 'reload should finish after duration');
  assert.equal(game.shellsLeft, 2, 'shells MUST refill to 2 when reload finishes');
  assert.equal(elements.get('hud-ammo-count').textContent, '2/2');

  // 5. Pause via visibilitychange & Resume via keyboard P
  docHidden = true;
  (docListeners.get('visibilitychange') || []).forEach((fn) => fn());
  assert.equal(game.paused, true, 'visibilitychange hidden should auto-pause');
  assert.equal(elements.get('overlay-pause').classList.contains('hidden'), false);
  assert.equal(elements.get('pause-subtitle').textContent, 'AUTO-PAUSED — TAB SWITCHED');

  // While paused, fireShot is ignored and simulation timers freeze
  const cdBefore = game.waveCooldown;
  game._loop(t + 5000);
  assert.equal(game.waveCooldown, cdBefore, 'timers must stay frozen while paused');

  docHidden = false;
  (winListeners.get('keydown') || []).forEach((fn) =>
    fn({ code: 'KeyP', repeat: false, preventDefault() {} })
  );
  assert.equal(game.paused, false, 'P key should resume game');
  assert.equal(elements.get('overlay-pause').classList.contains('hidden'), true);
});
