/** Main Game Engine for CLAY BREAKER 16 (Arcade Trap) */
import * as THREE from 'three';
import { CFG, CLAY_TYPES } from './config.js';
import { SoundEngine } from './audio.js';
import { createToonGradient3Step } from './utils.js';
import { Environment } from './environment.js';
import { ShotgunController } from './shotgun.js';
import { PoolManager } from './pools.js';

export class ArcadeTrapGame {
  constructor() {
    this.stage = document.getElementById('stage');
    this.glCanvas = document.getElementById('gl-canvas');
    this.fxCanvas = document.getElementById('fx-canvas');
    this.fxCtx = this.fxCanvas.getContext('2d');
    this.elCalloutLayer = document.getElementById('callout-layer');

    // HUD elements
    this.elScore = document.getElementById('hud-score');
    this.elRound = document.getElementById('hud-round');
    this.elCombo = document.getElementById('hud-combo');
    this.elWind = document.getElementById('hud-wind');
    this.elWindVal = document.getElementById('hud-wind-val');
    this.elFeverLabel = document.getElementById('hud-fever-label');
    this.elFeverVal = document.getElementById('hud-fever-val');
    this.elFeverCells = Array.from(document.querySelectorAll('#fever-cells .fever-cell'));
    this.elFeverFill = document.getElementById('fever-timer-fill');
    this.elAmmoPanel = document.getElementById('hud-ammo-panel');
    this.elAmmoCount = document.getElementById('hud-ammo-count');
    this.elShells = [document.getElementById('shell-0'), document.getElementById('shell-1')];
    this.elQuota = document.getElementById('hud-quota');
    this.elDotsRow = document.getElementById('round-dots');
    this.elBanner = document.getElementById('center-banner');
    this.elBannerMain = document.getElementById('banner-main');
    this.elBannerSub = document.getElementById('banner-sub');
    this.elStartOverlay = document.getElementById('overlay-start');
    this.elPauseOverlay = document.getElementById('overlay-pause');
    this.elPauseSubtitle = document.getElementById('pause-subtitle');
    this.elEndOverlay = document.getElementById('overlay-end');
    this.btnPause = document.getElementById('btn-pause');
    this.btnTheme = document.getElementById('btn-theme');
    this.btnResume = document.getElementById('btn-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnMode = document.getElementById('btn-mode');
    this.btnMute = document.getElementById('btn-mute');

    // Build 10 round tracker dots
    this.dotEls = [];
    for (let i = 0; i < CFG.CLAYS_PER_ROUND; i++) {
      const d = document.createElement('div');
      d.className = 'round-dot';
      this.elDotsRow.appendChild(d);
      this.dotEls.push(d);
    }

    // Core systems & persisted user settings
    const savedSettings = this._loadSettings();
    this.sound = new SoundEngine();
    this.sound.setMuted(savedSettings.muted);
    this.hdMode = savedSettings.hdMode;
    this.theme = savedSettings.theme;
    this.stageW = CFG.HI_BIT_W;
    this.stageH = CFG.HI_BIT_H;

    this._initThree();
    this.env = new Environment(this.scene, this.toonGradient, this.theme, !this.hdMode);
    this.renderer.setClearColor(this.env.getClearColor(), 1);
    this.gun = new ShotgunController(this.camera, this.toonGradient);
    this.pools = new PoolManager(this.scene, this.toonGradient);
    this._initCalloutPool();
    this.smokeSprites = this._initSmokeSprites();

    // Scratch vectors (zero GC allocations in loop)
    this._projVec = new THREE.Vector3();
    this._muzzlePos = new THREE.Vector3();
    this._muzzleDir = new THREE.Vector3();
    this.barrelSmokeTimer = 0;
    this.barrelSmokeInterval = 0;
    this.barrelSmokeFever = false;

    // Crosshair & camera state
    this.crosshairX = CFG.HI_BIT_W / 2;
    this.crosshairY = CFG.HI_BIT_H / 2;
    this.nx = 0;
    this.ny = 0;
    this.camYaw = 0;
    this.camPitch = CFG.BASE_PITCH;
    this.camRecoilPitch = 0;
    this.camRecoilRoll = 0;
    this.camRecoilRollDir = 1;
    this.camFovKick = 0;
    this._lastCamFov = CFG.FOV;
    this.titleDriftTime = 0;
    this.introBlend = 0;
    this.crosshairRecoil = 0;
    this.reticleLockType = null; // null | 'target' | 'gold' | 'nobird'
    this.reticleLockLerp = 0;
    this.hitMarkerTimer = 0;
    this.hitMarkerColor = '#ece4d4';
    this.hitBloomTimer = 0;
    this.hitBloomMax = 0.14;
    this.hitBloomX = 0;
    this.hitBloomY = 0;
    this.hitBloomColor = '#f0a943';
    this._rafId = null;
    this._boundLoop = (t) => this._loop(t);
    this._stageRect = null;
    this._lastFeverTxt = null;
    this._lastFeverPct = -1;
    this._lastRenderedScore = -1;
    this._ammoJoltToggle = false;

    // Gameplay state
    this.state = 'TITLE'; // TITLE | ROUND_INTRO | PLAYING | ROUND_END | GAME_OVER
    this.paused = false;
    this.score = 0;
    this.displayScore = 0;
    this.scorePopTimer = 0;
    this.comboPopTimer = 0;
    this.highScore = this._loadHighScore();
    this.initialHighScore = this.highScore;
    this.newRecordCelebrated = false;
    this.round = 1;
    this.roundsCleared = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.oneShotStreak = 0;
    this.feverTimer = 0;
    this.feverSpawnCooldown = 0;
    this.feverEmberTimer = 0;
    this.hitstopTimer = 0;
    this.shellsLeft = CFG.MAX_SHELLS;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.dryFireCooldown = 0;
    this.ammoShakeTimer = 0;
    this.shotsFired = 0;
    this.totalHits = 0;
    this.totalDusted = 0;
    this.windX = 0;

    // Round wave scheduler
    this.roundSlots = new Array(CFG.CLAYS_PER_ROUND).fill('pending'); // pending | hit | gold | miss
    this.waveQueue = [];
    this.waveCooldown = 0;
    this.activeWaveKind = null;
    this.activeWaveCleanDoubleAwarded = false;
    this.activeWaveShotCount = 0;
    this.activeWaveHits = 0;
    this.activeWaveHadShot = false;
    this.bannerTimer = 0;

    this._bindEvents();
    this._applyTheme(true);
    this._resize();
    this._syncControlButtons();
    this._syncHUD();

    this.lastTime = performance.now();
    this._startLoop();
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(0x272440, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CFG.FOV, 16 / 9, 0.05, 240);
    this.camera.position.set(0, 1.75, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.x = CFG.BASE_PITCH;
    this.scene.add(this.camera);

    this.toonGradient = createToonGradient3Step();
    this._applyRenderResolution();
  }

  _applyRenderResolution() {
    const rect = this.stage.getBoundingClientRect();
    this.stageW = Math.max(1, Math.round(rect.width));
    this.stageH = Math.max(1, Math.round(rect.height));
    // Cache the stage rect: pointer handlers must not force layout via
    // getBoundingClientRect() on every pointermove event.
    this._stageRect = rect;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.hdMode) {
      // 2D FX overlay at crisp native resolution in HD mode
      this.fxCanvas.width = Math.round(this.stageW * dpr);
      this.fxCanvas.height = Math.round(this.stageH * dpr);
      this.fxScale = dpr;
    } else {
      // 16-BIT mode: render the 2D overlay at the same 640x360 hi-bit buffer as
      // WebGL and let CSS upscale it (pixelated). This cuts per-frame 2D canvas
      // fill cost by ~20-30x on hidpi screens while keeping the retro look.
      this.fxCanvas.width = CFG.HI_BIT_W;
      this.fxCanvas.height = CFG.HI_BIT_H;
      this.fxScale = CFG.HI_BIT_W / this.stageW;
    }
    this.fxCtx.setTransform(this.fxScale, 0, 0, this.fxScale, 0, 0);

    if (this.hdMode) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(this.stageW, this.stageH, false);
      this.stage.classList.add('hd-mode');
      this.btnMode.textContent = 'HD';
      this.btnMode.classList.remove('active-mode');
      this.btnMode.classList.add('hd-on');
    } else {
      // Strict 640x360 hi-bit internal resolution
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(CFG.HI_BIT_W, CFG.HI_BIT_H, false);
      this.stage.classList.remove('hd-mode');
      this.btnMode.textContent = '16-BIT';
      this.btnMode.classList.add('active-mode');
      this.btnMode.classList.remove('hd-on');
    }
    if (this.env) {
      this.env.setRetroMode(!this.hdMode);
    }
    this.camera.aspect = 16 / 9;
    this.camera.updateProjectionMatrix();
  }

  _resize() {
    this._applyRenderResolution();
    this.crosshairX = THREE.MathUtils.clamp(this.crosshairX, 0, this.stageW);
    this.crosshairY = THREE.MathUtils.clamp(this.crosshairY, 0, this.stageH);
    if (this.paused) {
      this._renderOnce();
    }
  }

  _startLoop() {
    if (this._rafId !== null) return;
    this.lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._rafId);
      }
      this._rafId = null;
    }
  }

  _renderOnce() {
    this.renderer.render(this.scene, this.camera);
    this._render2DOverlay();
  }

  getRenderStats() {
    return this.renderer && this.renderer.info ? this.renderer.info.render : null;
  }

  _loadHighScore() {
    try {
      return parseInt(localStorage.getItem(CFG.HIGH_SCORE_KEY) || '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore(val) {
    try {
      localStorage.setItem(CFG.HIGH_SCORE_KEY, String(val));
    } catch {
      // ignore storage errors
    }
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem(CFG.SETTINGS_KEY);
      if (!raw) return { hdMode: false, muted: false, theme: 'dusk' };
      const parsed = JSON.parse(raw);
      return {
        hdMode: Boolean(parsed && parsed.hdMode),
        muted: Boolean(parsed && parsed.muted),
        theme: parsed && parsed.theme === 'night' ? 'night' : 'dusk'
      };
    } catch {
      return { hdMode: false, muted: false, theme: 'dusk' };
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(CFG.SETTINGS_KEY, JSON.stringify({
        hdMode: this.hdMode,
        muted: this.sound.muted,
        theme: this.theme
      }));
    } catch {
      // ignore storage errors
    }
  }

  _initCalloutPool() {
    this.calloutNodes = [];
    if (!this.elCalloutLayer) return;
    const count = this.pools.floatingTexts.length;
    for (let i = 0; i < count; i++) {
      const root = document.createElement('div');
      root.className = 'callout-badge';
      const main = document.createElement('span');
      main.className = 'callout-main';
      const sub = document.createElement('span');
      sub.className = 'callout-sub';
      sub.style.display = 'none';
      root.appendChild(main);
      root.appendChild(sub);
      this.elCalloutLayer.appendChild(root);
      this.calloutNodes.push({
        root,
        main,
        sub,
        visible: false,
        lastText: '',
        lastSub: '',
        lastVariant: ''
      });
    }
  }

  _clearCallouts() {
    for (let i = 0; i < this.pools.floatingTexts.length; i++) {
      this.pools.floatingTexts[i].active = false;
    }
    for (let i = 0; i < this.calloutNodes.length; i++) {
      const node = this.calloutNodes[i];
      if (node.visible) {
        node.visible = false;
        node.root.style.visibility = 'hidden';
        node.root.style.opacity = '0';
      }
    }
  }

  _spawnCallout(x, y, text, color, subtext = '', scale = 1, variant = 'chip', replaceSameVariant = false) {
    // Keep high-contrast badges safely inside stage bounds on edge shots
    const padX = Math.min(this.stageW * 0.42, 108);
    const padTop = 44;
    const padBot = 52;
    const clampedX = THREE.MathUtils.clamp(x, padX, Math.max(padX, this.stageW - padX));
    const clampedY = THREE.MathUtils.clamp(y, padTop, Math.max(padTop, this.stageH - padBot));
    const ft = this.pools.spawnFloatingText(clampedX, clampedY, text, color, subtext, scale, variant, replaceSameVariant);
    this._syncCalloutsDOM();
    return ft;
  }

  _syncCalloutsDOM() {
    if (!this.calloutNodes || this.calloutNodes.length === 0) return;
    const padX = Math.min(this.stageW * 0.42, 108);
    const maxX = Math.max(padX, this.stageW - padX);
    const minY = 34;

    for (let i = 0; i < this.calloutNodes.length; i++) {
      const ft = this.pools.floatingTexts[i];
      const node = this.calloutNodes[i];
      if (!ft || !ft.active) {
        if (node.visible) {
          node.visible = false;
          node.root.style.visibility = 'hidden';
          node.root.style.opacity = '0';
        }
        continue;
      }

      if (node.lastText !== ft.text) {
        node.lastText = ft.text;
        node.main.textContent = ft.text;
      }
      if (node.lastSub !== ft.subtext) {
        node.lastSub = ft.subtext;
        node.sub.textContent = ft.subtext;
        node.sub.style.display = ft.subtext ? 'block' : 'none';
      }
      const variant = ft.variant || 'chip';
      if (node.lastVariant !== variant) {
        node.lastVariant = variant;
        node.root.className = `callout-badge callout-${variant}`;
      }
      if (!node.visible) {
        node.visible = true;
        node.root.style.visibility = 'visible';
      }

      const ratio = THREE.MathUtils.clamp(ft.life / ft.maxLife, 0, 1);
      const age = ft.maxLife - ft.life;
      let popScale = 1.0;
      if (age < 0.13) {
        const tPop = age / 0.13;
        popScale = 0.78 + Math.sin(tPop * Math.PI * 0.72) * 0.36;
      }
      const finalScale = ft.scale * popScale;
      const alpha = ratio < 0.30 ? ratio / 0.30 : 1.0;
      const tx = Math.round(THREE.MathUtils.clamp(ft.x, padX, maxX));
      const ty = Math.round(Math.max(minY, ft.y));

      node.root.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%) scale(${finalScale.toFixed(3)})`;
      node.root.style.opacity = alpha.toFixed(3);
    }
  }

  _applyTheme(immediate = false) {
    const clearHex = this.env.setTheme(this.theme, immediate);
    if (immediate) {
      this.renderer.setClearColor(clearHex, 1);
    }
    const isNight = this.theme === 'night';
    this.stage.classList.toggle('theme-night', isNight);
    if (this.btnTheme) {
      this.btnTheme.textContent = isNight ? 'NIGHT' : 'DUSK';
      this.btnTheme.classList.toggle('theme-night', isNight);
      this.btnTheme.classList.toggle('theme-dusk', !isNight);
    }
    if (this.paused) {
      this._renderOnce();
    }
  }

  toggleTheme() {
    this.theme = this.theme === 'night' ? 'dusk' : 'night';
    this._applyTheme(this.paused);
    this._saveSettings();
  }

  _syncControlButtons() {
    this.btnMute.textContent = this.sound.muted ? 'MUTED' : 'SFX ON';
    this.btnMute.classList.toggle('muted', this.sound.muted);

    const canPause = this._isPauseableState();
    this.btnPause.classList.toggle('hidden', !canPause);
    this.btnPause.textContent = this.paused ? 'RESUME' : 'PAUSE';
    this.btnPause.classList.toggle('paused', this.paused);
  }

  _isPauseableState() {
    return this.state === 'PLAYING' || this.state === 'ROUND_INTRO' || this.state === 'ROUND_END';
  }

  pauseGame(reason = 'RANGE ON HOLD') {
    if (!this._isPauseableState() || this.paused) return;
    this.paused = true;
    this._stopLoop();
    this.elPauseSubtitle.textContent = reason;
    this.elPauseOverlay.classList.remove('hidden');
    this.stage.classList.add('ui-cursor');
    this.sound.pause();
    this._syncControlButtons();
    // Clear crosshair once on 2D overlay without running continuous WebGL renders
    this._render2DOverlay();
  }

  resumeGame() {
    if (!this.paused) return;
    this.paused = false;
    this.elPauseOverlay.classList.add('hidden');
    this.stage.classList.remove('ui-cursor');
    this.lastTime = performance.now();
    this.sound.resume();
    this._syncControlButtons();
    this._startLoop();
  }

  togglePause() {
    if (this.paused) {
      this.resumeGame();
    } else {
      this.pauseGame('RANGE ON HOLD');
    }
  }

  _bindEvents() {
    // Pause button & Pause overlay controls
    this.btnPause.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.togglePause();
    });
    this.btnResume.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.resumeGame();
    });
    this.btnPauseRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.startNewGame();
    });

    // Toggle DUSK / NIGHT theme (persisted)
    if (this.btnTheme) {
      this.btnTheme.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sound.unlock();
        this.toggleTheme();
      });
    }

    // Toggle 16-BIT / HD (persisted)
    this.btnMode.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.hdMode = !this.hdMode;
      this._applyRenderResolution();
      this._saveSettings();
      if (this.paused) {
        this._renderOnce();
      }
    });

    // Mute toggle (persisted)
    this.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      const next = !this.sound.muted;
      this.sound.setMuted(next);
      this._saveSettings();
      this._syncControlButtons();
    });

    // Start & Play Again buttons
    document.getElementById('btn-start').addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.startNewGame();
    });
    document.getElementById('btn-again').addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.startNewGame();
    });

    // Keyboard shortcuts (Pause, Manual Reload between waves, Start/Restart)
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (this._isPauseableState()) {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }

      if (e.code === 'KeyT' && !e.repeat) {
        this.toggleTheme();
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        if (!this.paused && (this.state === 'PLAYING' || this.state === 'ROUND_INTRO')) {
          if (this.feverTimer <= 0 && !this.isReloading && this.shellsLeft < CFG.MAX_SHELLS && this._countActiveClays() === 0) {
            this.sound.unlock();
            this._triggerReloadAnimation(CFG.MAX_SHELLS - this.shellsLeft);
          }
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        if (this.paused) {
          e.preventDefault();
          this.sound.unlock();
          this.resumeGame();
        } else if (this.state === 'TITLE' || this.state === 'GAME_OVER') {
          e.preventDefault();
          this.sound.unlock();
          this.startNewGame();
        }
      }
    });

    // Auto-pause & idle loop suspension when switching tabs or losing window focus
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this._isPauseableState() && !this.paused) {
          this.pauseGame('AUTO-PAUSED — TAB SWITCHED');
        } else {
          this._stopLoop();
        }
      } else if (!this.paused) {
        this._startLoop();
      }
    });
    window.addEventListener('blur', () => {
      if (this._isPauseableState() && !this.paused) {
        this.pauseGame('AUTO-PAUSED — WINDOW UNFOCUSED');
      }
    });

    // Zero-latency pointer tracking (mouse + touch) using the cached stage rect
    const updatePointer = (clientX, clientY) => {
      const rect = this._stageRect || this.stage.getBoundingClientRect();
      const x = THREE.MathUtils.clamp(clientX - rect.left, 0, rect.width);
      const y = THREE.MathUtils.clamp(clientY - rect.top, 0, rect.height);
      this.crosshairX = x;
      this.crosshairY = y;
      this.nx = (x / rect.width) * 2 - 1;
      this.ny = 1 - (y / rect.height) * 2;
    };

    this.stage.addEventListener('pointermove', (e) => {
      updatePointer(e.clientX, e.clientY);
    }, { passive: true });

    // Refresh the cached rect on resize/scroll so aim mapping never goes stale
    window.addEventListener('resize', () => this._resize(), { passive: true });
    window.addEventListener('scroll', () => {
      this._stageRect = this.stage.getBoundingClientRect();
    }, { passive: true });

    this.stage.addEventListener('pointerdown', (e) => {
      // Ignore HUD buttons & overlays
      if (e.target.closest('button') || e.target.closest('.overlay')) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (this.paused) return;
      e.preventDefault();
      this.sound.unlock();
      updatePointer(e.clientX, e.clientY);
      if (this.state === 'PLAYING' || this.state === 'ROUND_INTRO') {
        this.fireShot();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // GAME FLOW & ROUND BUILDER
  // ---------------------------------------------------------------------------
  getRoundQuota(roundNum) {
    if (roundNum === 1) return 6;
    if (roundNum === 2) return 7;
    return 8;
  }

  startNewGame() {
    this.paused = false;
    this.elStartOverlay.classList.add('hidden');
    this.elPauseOverlay.classList.add('hidden');
    this.elEndOverlay.classList.add('hidden');
    this.stage.classList.remove('ui-cursor');
    this.sound.resume();

    this.score = 0;
    this.displayScore = 0;
    this._lastRenderedScore = -1;
    this.scorePopTimer = 0;
    this.comboPopTimer = 0;
    this.initialHighScore = this.highScore;
    this.newRecordCelebrated = false;
    this.round = 1;
    this.roundsCleared = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.oneShotStreak = 0;
    this.feverTimer = 0;
    this.feverEmberTimer = 0;
    this.camRecoilRoll = 0;
    this.camFovKick = 0;
    this.introBlend = 0;
    this.reticleLockType = null;
    this.reticleLockLerp = 0;
    this.hitBloomTimer = 0;
    this.activeWaveKind = null;
    this.activeWaveCleanDoubleAwarded = false;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.dryFireCooldown = 0;
    this.ammoShakeTimer = 0;
    this.elAmmoPanel.classList.remove('ammo-shake', 'ammo-jolt-a', 'ammo-jolt-b', 'reloading');
    this.elScore.classList.remove('pop');
    this.elCombo.classList.remove('pop', 'streak-hot', 'streak-fire', 'streak-legend');
    this.shotsFired = 0;
    this.totalHits = 0;
    this.totalDusted = 0;
    this.pools.clearAllClays();
    this.pools.clearMuzzleSmoke();
    this.barrelSmokeTimer = 0;
    this.barrelSmokeInterval = 0;
    this.barrelSmokeFever = false;
    this._clearCallouts();
    this.gun.reset();
    this.stage.classList.remove('fever-active');
    this.lastTime = performance.now();

    this._beginRound(1);
    this._startLoop();
  }

  _beginRound(roundNum) {
    this.round = roundNum;
    this.roundSlots.fill('pending');
    this.shellsLeft = CFG.MAX_SHELLS;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.activeWaveShotCount = 0;
    this.activeWaveHits = 0;
    this.activeWaveHadShot = false;

    // Subtle wind from Round 2+
    if (roundNum === 1) {
      this.windX = 0;
    } else {
      const mag = Math.min(2.6, 0.8 + (roundNum - 1) * 0.45);
      this.windX = (Math.random() < 0.5 ? -1 : 1) * (mag * (0.7 + Math.random() * 0.3));
    }

    // Build 10-clay wave sequence for this round
    this.waveQueue = this._generateRoundWaves(roundNum);
    this.state = 'ROUND_INTRO';
    this.waveCooldown = 1.65;

    const quota = this.getRoundQuota(roundNum);
    let subtitle = `HIT ${quota} / 10 TO ADVANCE`;
    if (roundNum === 2) subtitle = `QUOTA ${quota}/10 • DOUBLES & WOBBLERS UNLOCKED!`;
    else if (roundNum === 3) subtitle = `QUOTA ${quota}/10 • WATCH OUT FOR BLACK NO-BIRDS!`;
    else if (roundNum > 3) subtitle = `QUOTA ${quota}/10 • FASTER TARGETS & CROSSWIND!`;

    this._showBanner(`ROUND ${roundNum}`, subtitle, 1.55);
    this._syncControlButtons();
    this._syncHUD();
  }

  _generateRoundWaves(roundNum) {
    // Every round produces exactly 10 scorable clay slots (0..9),
    // plus optional No-Bird decoy launches starting Round 3+.
    const waves = [];
    let slot = 0;

    while (slot < CFG.CLAYS_PER_ROUND) {
      const remaining = CFG.CLAYS_PER_ROUND - slot;

      // Inject occasional No-Bird distractor wave in Round 3+
      if (roundNum >= 3 && slot > 0 && Math.random() < 0.22) {
        waves.push({ kind: 'nobird_decoy' });
      }

      // Double wave (consumes 2 slots) from Round 2+
      if (roundNum >= 2 && remaining >= 2 && Math.random() < (roundNum === 2 ? 0.30 : 0.40)) {
        waves.push({ kind: 'double', slots: [slot, slot + 1] });
        slot += 2;
        continue;
      }

      // Single clay wave
      let clayType = CLAY_TYPES.STANDARD;
      const r = Math.random();
      if (slot >= 4 && r < 0.14) {
        clayType = CLAY_TYPES.GOLD;
      } else if (roundNum >= 2 && r < 0.42) {
        clayType = CLAY_TYPES.WOBBLER;
      }
      waves.push({ kind: 'single', type: clayType, slot });
      slot += 1;
    }
    return waves;
  }

  _launchNextWave() {
    if (this.waveQueue.length === 0) return;
    const wave = this.waveQueue.shift();

    // Ensure fresh 2-shell chamber when a new wave launches
    this.shellsLeft = CFG.MAX_SHELLS;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.activeWaveKind = wave.kind;
    this.activeWaveCleanDoubleAwarded = false;
    this.activeWaveShotCount = 0;
    this.activeWaveHits = 0;
    this.activeWaveHadShot = false;
    this._syncHUD();

    const speedScale = 1 + Math.min(0.28, (this.round - 1) * 0.055);

    if (wave.kind === 'double') {
      const leftVx = -(4.4 + Math.random() * 2.8) * speedScale;
      const rightVx = (4.4 + Math.random() * 2.8) * speedScale;
      const vyL = (11.5 + Math.random() * 1.6);
      const vyR = (11.5 + Math.random() * 1.6);
      const vz = -(14.2 + Math.random() * 2.0) * speedScale;
      this.pools.spawnClay(CLAY_TYPES.STANDARD, leftVx, vyL, vz, wave.slots[0], false);
      this.pools.spawnClay(CLAY_TYPES.STANDARD, rightVx, vyR, vz, wave.slots[1], false);
      this.sound.playLaunch(false, false);
      return;
    }

    if (wave.kind === 'nobird_decoy') {
      const vx = (Math.random() - 0.5) * 7.5;
      const vy = 8.4 + Math.random() * 1.2;
      const vz = -(6.8 + Math.random() * 1.8);
      this.pools.spawnClay(CLAY_TYPES.NOBIRD, vx, vy, vz, -1, false);
      this.sound.playLaunch(false, true);
      return;
    }

    // Single target launch
    const type = wave.type;
    if (type === CLAY_TYPES.GOLD) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const vx = dir * (6.2 + Math.random() * 3.0) * speedScale;
      const vy = 9.0 + Math.random() * 1.2; // lower arc
      const vz = -(18.4 + Math.random() * 2.2) * speedScale; // 30% faster
      this.pools.spawnClay(CLAY_TYPES.GOLD, vx, vy, vz, wave.slot, false);
      this.sound.playLaunch(true, false);
    } else if (type === CLAY_TYPES.WOBBLER) {
      const vx = (Math.random() - 0.5) * 9.5;
      const vy = 11.4 + Math.random() * 1.7;
      const vz = -(13.8 + Math.random() * 2.2) * speedScale;
      this.pools.spawnClay(CLAY_TYPES.WOBBLER, vx, vy, vz, wave.slot, false);
      this.sound.playLaunch(false, false);
    } else {
      const vx = (Math.random() - 0.5) * 13.0;
      const vy = 11.4 + Math.random() * 2.0;
      const vz = -(14.0 + Math.random() * 2.4) * speedScale;
      this.pools.spawnClay(CLAY_TYPES.STANDARD, vx, vy, vz, wave.slot, false);
      this.sound.playLaunch(false, false);
    }
  }

  _launchFeverClay() {
    const roll = Math.random();
    const type = roll < 0.16 ? CLAY_TYPES.GOLD : (roll < 0.38 ? CLAY_TYPES.WOBBLER : CLAY_TYPES.STANDARD);
    const vx = (Math.random() - 0.5) * 14.0;
    const vy = type === CLAY_TYPES.GOLD ? (9.2 + Math.random() * 1.2) : (11.2 + Math.random() * 2.2);
    const vz = type === CLAY_TYPES.GOLD ? -(17.5 + Math.random() * 2.0) : -(13.5 + Math.random() * 2.6);
    this.pools.spawnClay(type, vx, vy, vz, -1, true);
    this.sound.playLaunch(type === CLAY_TYPES.GOLD, false);
  }

  _countActiveClays() {
    let n = 0;
    for (let i = 0; i < this.pools.clays.length; i++) {
      if (this.pools.clays[i].active) n++;
    }
    return n;
  }

  _countHitsInRound() {
    let hits = 0;
    for (let i = 0; i < this.roundSlots.length; i++) {
      if (this.roundSlots[i] === 'hit' || this.roundSlots[i] === 'gold') hits++;
    }
    return hits;
  }

  _recoverOneMissedSlot() {
    for (let i = 0; i < this.roundSlots.length; i++) {
      if (this.roundSlots[i] === 'miss') {
        this.roundSlots[i] = 'gold';
        return true;
      }
    }
    return false;
  }

  _triggerReloadAnimation(spentCount = CFG.MAX_SHELLS - this.shellsLeft) {
    if (this.feverTimer > 0 || this.isReloading) return;
    const ejectCount = Math.max(1, Math.min(CFG.MAX_SHELLS, spentCount || CFG.MAX_SHELLS));
    this.isReloading = true;
    this.reloadLockTimer = CFG.RELOAD_DURATION;
    this.gun.triggerReload((breechPos) => {
      this.pools.ejectShells(breechPos, this.camera.quaternion, ejectCount);
    });
    this.sound.playReload(ejectCount);
    this._syncHUD();
  }

  _completeReload() {
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.shellsLeft = CFG.MAX_SHELLS;
    this._syncHUD();
  }

  _triggerDryFire(isReloading) {
    if (this.dryFireCooldown > 0) return;
    this.dryFireCooldown = CFG.DRY_FIRE_COOLDOWN;
    this.sound.playDryFire();
    this.gun.triggerDryFire();
    this.crosshairRecoil = Math.max(this.crosshairRecoil, 0.28);

    // Zero-reflow animation re-trigger: alternate two identical CSS keyframes
    this.ammoShakeTimer = 0.26;
    this._ammoJoltToggle = !this._ammoJoltToggle;
    this.elAmmoPanel.classList.add('ammo-shake');
    this.elAmmoPanel.classList.toggle('ammo-jolt-a', this._ammoJoltToggle);
    this.elAmmoPanel.classList.toggle('ammo-jolt-b', !this._ammoJoltToggle);

    const msg = isReloading ? 'RELOADING...' : 'CLICK! EMPTY';
    const col = isReloading ? '#ffe38a' : '#ff9aa6';
    const variant = isReloading ? 'reload' : 'empty';
    this._spawnCallout(
      this.crosshairX,
      Math.max(54, this.crosshairY - 34),
      msg,
      col,
      '',
      1.05,
      variant,
      true
    );
  }

  // ---------------------------------------------------------------------------
  // SHOOTING & 2D SCREEN-SPACE PROJECTED HITBOX
  // ---------------------------------------------------------------------------
  fireShot() {
    if (this.paused) return;
    const isFever = this.feverTimer > 0;
    if (!isFever && (this.shellsLeft <= 0 || this.isReloading || this.reloadLockTimer > 0)) {
      this._triggerDryFire(this.isReloading || this.reloadLockTimer > 0);
      return;
    }

    this.shotsFired++;
    this.activeWaveShotCount++;
    this.activeWaveHadShot = true;

    if (!isFever) {
      this.shellsLeft = Math.max(0, this.shellsLeft - 1);
    }

    // Audio + gun & camera recoil + crosshair bloom + 2D pellet tracers (0 extra WebGL draw calls)
    this.sound.playShot(isFever);
    this.gun.triggerFire();
    this.camRecoilPitch = CFG.CAM_RECOIL_RAD;
    this.camRecoilRollDir = -this.camRecoilRollDir;
    this.camRecoilRoll = CFG.CAM_RECOIL_ROLL_RAD * this.camRecoilRollDir;
    this.camFovKick = isFever ? 1.95 : 1.65;
    this.crosshairRecoil = 1.0;

    // Stage 1: Soft multi-lobe muzzle blast in 3D world space (0 extra WebGL draw calls)
    this.gun.getMuzzleWorldPos(this._muzzlePos);
    this.gun.getMuzzleWorldDir(this._muzzleDir);
    this.pools.spawnMuzzleSmoke(this._muzzlePos, this._muzzleDir, this.windX, isFever);

    // Stage 2: Schedule ~0.65s post-shot hot barrel smoke curl (3-4 delicate rising wisps)
    this.barrelSmokeTimer = 0.65;
    this.barrelSmokeInterval = 0.11;
    this.barrelSmokeFever = isFever;

    const muzzleX = this.stageW * (0.64 + (this.gun.barrelToggle === 0 ? -0.016 : 0.016) + this.nx * 0.045);
    const muzzleY = this.stageH * (0.93 - this.ny * 0.025);
    this.pools.spawnPelletTracers(muzzleX, muzzleY, this.crosshairX, this.crosshairY, isFever);

    // Project all active clays to 2D stage coordinates and test generous hitbox
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(CFG.FOV) * 0.5);
    let bestClay = null;
    let bestDist = Infinity;
    let bestHitRadius = 0;
    let bestScreenX = 0;
    let bestScreenY = 0;

    this.camera.updateMatrixWorld();

    for (let i = 0; i < this.pools.clays.length; i++) {
      const c = this.pools.clays[i];
      if (!c.active) continue;

      this._projVec.copy(c.pos).project(this.camera);
      if (this._projVec.z > 1.0 || this._projVec.z < -1.0) continue;

      const sx = (this._projVec.x * 0.5 + 0.5) * this.stageW;
      const sy = (-this._projVec.y * 0.5 + 0.5) * this.stageH;

      const distToCam = this.camera.position.distanceTo(c.pos);
      const worldR = CFG.CLAY_BASE_RADIUS * c.currentScale;
      const visualRadiusPx = (worldR / (distToCam * tanHalfFov)) * (this.stageH * 0.5);
      const hitRadiusPx = visualRadiusPx * CFG.HITBOX_GENEROSITY;

      const dx = this.crosshairX - sx;
      const dy = this.crosshairY - sy;
      const dPx = Math.hypot(dx, dy);

      if (dPx <= hitRadiusPx && dPx < bestDist) {
        bestDist = dPx;
        bestClay = c;
        bestHitRadius = hitRadiusPx;
        bestScreenX = sx;
        bestScreenY = sy;
      }
    }

    if (bestClay) {
      this._handleClayHit(bestClay, bestDist, bestHitRadius, bestScreenX, bestScreenY);
    } else {
      // Whiffed shot resets single-shot Fever streak (unless Fever is already active)
      if (!isFever) {
        this.oneShotStreak = 0;
      }
    }

    // Trigger break-action reload ONLY once no active clays remain in flight,
    // so an empty chamber mid-wave stays honestly empty until the wave resolves.
    if (this.feverTimer <= 0 && this._countActiveClays() === 0 && this.shellsLeft < CFG.MAX_SHELLS) {
      this._triggerReloadAnimation(CFG.MAX_SHELLS - this.shellsLeft);
    }

    this._syncHUD();
  }

  _checkHighScoreAndCelebrate(x, y) {
    if (this.score <= this.highScore) return;
    this.highScore = this.score;
    this._saveHighScore(this.highScore);

    if (this.initialHighScore > 0 && !this.newRecordCelebrated) {
      this.newRecordCelebrated = true;
      this.sound.playNewRecord();
      const fx = x !== undefined ? x : this.stageW * 0.5;
      const fy = y !== undefined ? Math.max(58, y - 34) : this.stageH * 0.30;
      this._spawnCallout(fx, fy, 'NEW RECORD!', '#ffe88a', `HIGH SCORE ${this.highScore}`, 1.14, 'bonus');
      if (this.bannerTimer <= 0) {
        this._showBanner('NEW RECORD!', `NEW BEST • ${this.highScore}`, 1.4);
      }
    }
  }

  _handleClayHit(clay, distPx, hitRadiusPx, sx, sy) {
    clay.active = false;
    clay.mesh.visible = false;
    clay.trailLine.visible = false;
    clay.onScreen = false;

    // No-Bird Penalty!
    if (clay.type === CLAY_TYPES.NOBIRD) {
      this.combo = 0;
      this.oneShotStreak = 0;
      this.score = Math.max(0, this.score - 100);
      this.hitstopTimer = CFG.HITSTOP_SEC;
      this.hitMarkerTimer = 0.22;
      this.hitMarkerColor = '#d94c5e';
      this.pools.spawnChipShards(clay.pos, clay.vel, clay.type);
      this.pools.spawnImpactRing(sx, sy, false, '#d94c5e', true);
      this.pools.spawnHitSparks2D(sx, sy, 8, '#d94c5e', '#f0a6b0');
      this._spawnCallout(sx, sy - 18, '-100 NO-BIRD!', '#ff94a0', 'COMBO LOST', 1.08, 'nobird');
      this.sound.playNoBirdError();
      return;
    }

    const isFever = this.feverTimer > 0;
    const isDusted = distPx <= hitRadiusPx * CFG.DUSTED_RATIO;
    const isGold = clay.type === CLAY_TYPES.GOLD;

    this.totalHits++;
    this.activeWaveHits++;
    if (isDusted) this.totalDusted++;
    this.combo++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    // Points calculation: DUSTED=150, CHIP=100; Gold 3x; Fever 2x; subtle combo bonus
    let basePts = isDusted ? 150 : 100;
    if (isGold) basePts *= 3;
    const comboMult = 1 + Math.min(2.0, Math.floor((this.combo - 1) / 3) * 0.25);
    let pts = Math.round(basePts * comboMult);
    if (isFever) pts *= 2;
    this.score += pts;

    // GPU pop feedback on score & combo badges
    this.scorePopTimer = 0.16;
    this.elScore.classList.add('pop');
    if (this.combo >= 2) {
      this.comboPopTimer = 0.16;
      this.elCombo.classList.add('pop');
    }

    // Update round tracker dot
    if (clay.slotIndex >= 0) {
      this.roundSlots[clay.slotIndex] = isGold ? 'gold' : 'hit';
    }

    // Gold clay recovers 1 missed slot!
    let savedMiss = false;
    if (isGold) {
      savedMiss = this._recoverOneMissedSlot();
    }

    // Track 5 consecutive single-shot hits for Fever Mode
    if (!isFever) {
      // Exact 1-shot accuracy check: 1st hit on shot 1, or 2nd hit of a double on shot 2
      const isOneShot = this.activeWaveShotCount === this.activeWaveHits;
      if (isOneShot) {
        this.oneShotStreak++;
        if (this.oneShotStreak >= CFG.FEVER_STREAK_NEEDED) {
          this._activateFeverMode();
        }
      } else {
        this.oneShotStreak = 0;
      }
    }

    // Clean Double bonus: hitting both clays in a double wave with 2 clean shots
    let cleanDoubleTriggered = false;
    if (
      this.activeWaveKind === 'double' &&
      this.activeWaveHits === 2 &&
      this.activeWaveShotCount === 2 &&
      !this.activeWaveCleanDoubleAwarded
    ) {
      this.activeWaveCleanDoubleAwarded = true;
      cleanDoubleTriggered = true;
      this.score += CFG.CLEAN_DOUBLE_BONUS;
      this._spawnCallout(
        this.stageW * 0.5,
        Math.max(76, sy - 46),
        `CLEAN DOUBLE! +${CFG.CLEAN_DOUBLE_BONUS}`,
        '#ffe88a',
        '2 FOR 2!',
        1.12,
        'bonus'
      );
      this.sound.playCleanDouble();
    }

    // Check high score & one-time NEW RECORD celebration
    this._checkHighScoreAndCelebrate(sx, sy);

    // Tiered Visual & Audio Juice (eye-friendly warm highlights, zero pure-white glare)
    this.hitstopTimer = isGold
      ? CFG.HITSTOP_GOLD_SEC
      : (isDusted ? CFG.HITSTOP_DUSTED_SEC : CFG.HITSTOP_CHIP_SEC);
    this.hitMarkerTimer = isDusted ? 0.19 : 0.15;
    this.hitMarkerColor = isGold ? '#f0c930' : (isDusted ? '#f0a943' : '#ece4d4');

    if (isDusted || isGold) {
      this.hitBloomTimer = this.hitBloomMax;
      this.hitBloomX = sx;
      this.hitBloomY = sy;
      this.hitBloomColor = isGold ? '#f5d259' : '#f0a242';
    }

    if (isDusted) {
      this.pools.spawnDustedExplosion(clay.pos, clay.vel, clay.type);
    } else {
      this.pools.spawnChipShards(clay.pos, clay.vel, clay.type);
    }

    const ringColor = isGold ? '#f0c930' : (clay.type === CLAY_TYPES.WOBBLER ? '#26cfc8' : '#f07427');
    this.pools.spawnImpactRing(sx, sy, isDusted || isGold, ringColor, false);

    const sparkCount = isGold ? 18 : (isDusted ? 14 : 7);
    const sparkAccent = isGold ? '#fff0b3' : '#f5dfb0';
    this.pools.spawnHitSparks2D(sx, sy, sparkCount, ringColor, sparkAccent);

    // Streak milestone audio & callout escalation (3x / 5x / 8x+)
    let streakSub = '';
    if (this.combo === 3) {
      streakSub = 'STREAK x3!';
      if (!cleanDoubleTriggered) this.sound.playStreakMilestone(1);
    } else if (this.combo === 5) {
      streakSub = 'ON FIRE x5!';
      if (!cleanDoubleTriggered) this.sound.playStreakMilestone(2);
    } else if (this.combo >= 8 && (this.combo === 8 || this.combo % 4 === 0)) {
      streakSub = `UNSTOPPABLE x${this.combo}!`;
      if (!cleanDoubleTriggered) this.sound.playStreakMilestone(3);
    }

    const label = isDusted ? `DUSTED! +${pts}` : `CHIP! +${pts}`;
    let sub = '';
    if (isGold && savedMiss) sub = 'GOLD 3x • +1 MISS SAVED!';
    else if (isGold) sub = 'GOLD BONUS 3x!';
    else if (isFever) sub = 'FEVER 2x!';
    else if (streakSub) sub = streakSub;
    else if (this.combo >= 3) sub = `x${this.combo} COMBO!`;

    const txtColor = isGold ? '#ffea8a' : (isDusted ? '#ffe79e' : '#fff2d6');
    const variant = isGold ? 'gold' : (isDusted ? 'dusted' : 'chip');
    this._spawnCallout(sx, sy - 18, label, txtColor, sub, isDusted ? 1.10 : 1.02, variant);
    this.sound.playHit(this.combo - 1, isDusted, isGold);
  }

  _activateFeverMode() {
    this.feverTimer = CFG.FEVER_DURATION;
    this.feverSpawnCooldown = 0.15;
    this.oneShotStreak = CFG.FEVER_STREAK_NEEDED;
    this.shellsLeft = CFG.MAX_SHELLS;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.stage.classList.add('fever-active');
    this._showBanner('FEVER MODE!', 'HOT BARREL • INFINITE SHELLS • 2x SCORE!', 1.5);
    this.sound.playFeverStart();
  }

  _endFeverMode() {
    this.feverTimer = 0;
    this.oneShotStreak = 0;
    this.shellsLeft = CFG.MAX_SHELLS;
    this.isReloading = false;
    this.reloadLockTimer = 0;
    this.stage.classList.remove('fever-active');
    this._showBanner('FEVER COMPLETE!', 'BACK TO REGULAR RANGE', 1.1);
    this._syncHUD();
  }

  _handleClayGroundMiss(clay) {
    clay.active = false;
    clay.mesh.visible = false;
    clay.trailLine.visible = false;

    // No-Bird safely ignored!
    if (clay.type === CLAY_TYPES.NOBIRD) {
      this.pools.spawnGroundSmash(clay.pos, clay.type);
      this._spawnCallout(this.stageW * 0.5, this.stageH * 0.62, 'GOOD HOLD!', '#8affbd', 'NO-BIRD IGNORED', 1.0, 'good');
      return;
    }

    // Fever bonus clays don't penalize round quota
    if (clay.isFeverBonus) {
      this.pools.spawnGroundSmash(clay.pos, clay.type);
      return;
    }

    // Regular target missed!
    if (clay.slotIndex >= 0) {
      this.roundSlots[clay.slotIndex] = 'miss';
    }
    this.combo = 0;
    this.oneShotStreak = 0;
    this.pools.spawnGroundSmash(clay.pos, clay.type);
    this.sound.playMiss();
    this.env.triggerCrow(clay.pos.x);

    // If wave finished & any shell was spent (1 or 2), reload now that clays cleared
    if (this.feverTimer <= 0 && this._countActiveClays() === 0 && this.shellsLeft < CFG.MAX_SHELLS) {
      this._triggerReloadAnimation(CFG.MAX_SHELLS - this.shellsLeft);
    }

    this._syncHUD();
  }

  _evaluateRoundEnd() {
    const hits = this._countHitsInRound();
    const quota = this.getRoundQuota(this.round);

    if (hits >= quota) {
      this.roundsCleared++;
      const isPerfect = hits === CFG.CLAYS_PER_ROUND;
      const bonus = isPerfect ? 500 : (hits - quota + 1) * 100;
      this.score += bonus;
      this.scorePopTimer = 0.2;
      this.elScore.classList.add('pop');
      this._checkHighScoreAndCelebrate(this.stageW * 0.5, this.stageH * 0.30);
      this.sound.playRoundClear(isPerfect);
      this.pools.spawnCelebrationBurst(isPerfect);
      const perfectTag = isPerfect ? 'PERFECT 10/10! ' : '';
      this._showBanner(`ROUND ${this.round} CLEAR!`, `${perfectTag}${hits}/10 HIT • +${bonus} BONUS`, 2.0);
      this.state = 'ROUND_END';
      this.waveCooldown = 2.25;
      this._syncControlButtons();
      this._syncHUD();
    } else {
      this.state = 'GAME_OVER';
      this.paused = false;
      this.isReloading = false;
      this.reloadLockTimer = 0;
      this.displayScore = this.score;
      this._syncScoreDisplay();
      this.sound.playGameOver();
      this.stage.classList.add('ui-cursor');
      this._syncControlButtons();
      this._showGameOver(hits, quota);
    }
  }

  _showGameOver(hits, quota) {
    document.getElementById('end-title').textContent = 'GAME OVER';
    document.getElementById('end-subtitle').textContent = `ROUND ${this.round}: ${hits}/10 HIT (NEEDED ${quota})`;
    document.getElementById('end-score').textContent = String(this.score);
    document.getElementById('end-high').textContent = String(this.highScore);
    document.getElementById('end-rounds').textContent = String(this.roundsCleared);
    document.getElementById('end-hits').textContent = `${this.totalHits} / ${this.totalDusted}`;
    document.getElementById('end-combo').textContent = `x${this.bestCombo}`;
    const acc = this.shotsFired > 0 ? Math.round((this.totalHits / this.shotsFired) * 100) : 0;
    document.getElementById('end-acc').textContent = `${acc}%`;
    this.elEndOverlay.classList.remove('hidden');
  }

  _showBanner(main, sub, duration) {
    this.elBannerMain.textContent = main;
    this.elBannerSub.textContent = sub;
    this.elBanner.classList.add('show');
    this.bannerTimer = duration;
  }

  _syncScoreDisplay() {
    const rounded = Math.round(this.displayScore);
    if (rounded !== this._lastRenderedScore) {
      this._lastRenderedScore = rounded;
      this.elScore.textContent = String(Math.max(0, rounded)).padStart(6, '0');
    }
  }

  _updateHudAnimations(dt) {
    // Smooth rolling score counter — only writes DOM when displayed integer changes
    if (this.displayScore !== this.score) {
      const diff = this.score - this.displayScore;
      const step = diff * Math.min(1, dt * 14);
      const minStep = Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.08);
      if (Math.abs(diff) <= 2) {
        this.displayScore = this.score;
      } else {
        const delta = Math.abs(step) > Math.abs(minStep) ? step : minStep;
        this.displayScore += delta;
        if ((diff > 0 && this.displayScore > this.score) || (diff < 0 && this.displayScore < this.score)) {
          this.displayScore = this.score;
        }
      }
      this._syncScoreDisplay();
    }

    if (this.scorePopTimer > 0) {
      this.scorePopTimer -= dt;
      if (this.scorePopTimer <= 0) {
        this.elScore.classList.remove('pop');
      }
    }
    if (this.comboPopTimer > 0) {
      this.comboPopTimer -= dt;
      if (this.comboPopTimer <= 0) {
        this.elCombo.classList.remove('pop');
      }
    }
  }

  _syncHUD() {
    this._syncScoreDisplay();
    this.elRound.textContent = `RND ${String(this.round).padStart(2, '0')}`;

    if (this.combo >= 2) {
      this.elCombo.textContent = `x${this.combo} COMBO`;
      this.elCombo.classList.add('visible');
    } else {
      this.elCombo.classList.remove('visible');
    }
    this.elCombo.classList.toggle('streak-hot', this.combo >= 3 && this.combo < 5);
    this.elCombo.classList.toggle('streak-fire', this.combo >= 5 && this.combo < 8);
    this.elCombo.classList.toggle('streak-legend', this.combo >= 8);

    if (Math.abs(this.windX) > 0.1) {
      this.elWind.classList.add('visible');
      const dir = this.windX > 0 ? '>>>' : '<<<';
      this.elWindVal.textContent = `${dir} ${Math.abs(this.windX).toFixed(1)}`;
    } else {
      this.elWind.classList.remove('visible');
    }

    // Fever HUD
    if (this.feverTimer > 0) {
      this.elFeverLabel.textContent = 'HOT BARREL 2x!';
      this._syncFeverTimerHUD();
    } else {
      this.elFeverLabel.textContent = 'FEVER (1-SHOT x5)';
      this.elFeverVal.textContent = `${this.oneShotStreak}/${CFG.FEVER_STREAK_NEEDED}`;
      for (let i = 0; i < this.elFeverCells.length; i++) {
        this.elFeverCells[i].classList.toggle('lit', i < this.oneShotStreak);
      }
    }

    // Ammo shells & numeric counter
    const isFever = this.feverTimer > 0;
    this.elShells[0].classList.toggle('spent', !isFever && this.shellsLeft < 1);
    this.elShells[1].classList.toggle('spent', !isFever && this.shellsLeft < 2);
    this.elAmmoPanel.classList.toggle('reloading', !isFever && this.isReloading);

    if (!isFever) {
      if (this.isReloading) {
        this.elAmmoCount.textContent = 'RELOAD';
        this.elAmmoCount.classList.remove('empty');
        this.elAmmoCount.classList.add('reloading');
      } else {
        this.elAmmoCount.textContent = `${this.shellsLeft}/${CFG.MAX_SHELLS}`;
        this.elAmmoCount.classList.toggle('empty', this.shellsLeft === 0);
        this.elAmmoCount.classList.remove('reloading');
      }
    }

    // Quota & 10 round tracker dots
    const hits = this._countHitsInRound();
    const quota = this.getRoundQuota(this.round);
    this.elQuota.textContent = `QUOTA ${hits}/${quota}`;

    for (let i = 0; i < this.dotEls.length; i++) {
      const st = this.roundSlots[i];
      const el = this.dotEls[i];
      el.className = 'round-dot' + (st !== 'pending' ? ` ${st}` : '');
    }
  }

  _syncFeverTimerHUD() {
    // Change-detected writes: this runs every frame during FEVER, so skip
    // DOM writes when the rounded values have not actually changed.
    const t = Math.max(0, this.feverTimer);
    const txt = `${t.toFixed(1)}s`;
    if (this._lastFeverTxt !== txt) {
      this._lastFeverTxt = txt;
      this.elFeverVal.textContent = txt;
    }
    const pct = Math.round(THREE.MathUtils.clamp(t / CFG.FEVER_DURATION, 0, 1) * 100);
    if (this._lastFeverPct !== pct) {
      this._lastFeverPct = pct;
      this.elFeverFill.style.transform = `scaleX(${pct / 100})`;
    }
  }

  // ---------------------------------------------------------------------------
  // SIMULATION UPDATE (100% DELTA-TIME BASED, CLAMPED TO 0.05s)
  // ---------------------------------------------------------------------------
  _updateClays(dt) {
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(CFG.FOV) * 0.5);
    const minPixelScaleFactor = (CFG.MIN_VIRTUAL_PX * tanHalfFov) / (CFG.HI_BIT_H * CFG.CLAY_BASE_RADIUS);

    for (let i = 0; i < this.pools.clays.length; i++) {
      const c = this.pools.clays[i];
      if (!c.active) continue;

      c.age += dt;

      // Apex Hang-Time: reduce gravity by 35% for ~220ms near apex + warm sweet-spot glow
      let g = CFG.GRAVITY;
      const inApexNow = Math.abs(c.vel.y) < CFG.APEX_VY_THRESHOLD && c.hangRemaining > 0;
      if (inApexNow) {
        g = CFG.GRAVITY * CFG.APEX_GRAVITY_MULT;
        c.hangRemaining -= dt;
      }
      c.inApex = inApexNow && c.type !== CLAY_TYPES.NOBIRD;
      const targetGlow = c.inApex ? 1 : 0;
      c.apexGlow += (targetGlow - c.apexGlow) * Math.min(1, dt * 16);

      // Parabolic flight + subtle wind
      c.vel.y -= g * dt;
      c.vel.x += this.windX * 0.55 * dt;

      // Wobbler sinusoidal dance
      if (c.type === CLAY_TYPES.WOBBLER) {
        const waveX = Math.cos(c.age * 7.8 + c.wobblePhase) * 4.4;
        const waveY = Math.sin(c.age * 6.2 + c.wobblePhase) * 1.4;
        c.pos.x += (c.vel.x + waveX) * dt;
        c.pos.y += (c.vel.y + waveY) * dt;
        c.pos.z += c.vel.z * dt;
      } else {
        c.pos.addScaledVector(c.vel, dt);
      }

      // Spin and tilt disc so bright top face stays clearly readable to the shooter
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.y += 12.5 * dt;
      c.mesh.rotation.x = 0.62 + Math.sin(c.age * 4.5) * 0.14;
      c.mesh.rotation.z = c.vel.x * -0.028;

      // Distance-compensated visual readability scale (never drops under ~12 virtual px at 640x360)
      const dist = this.camera.position.distanceTo(c.pos);
      c.currentScale = THREE.MathUtils.clamp(Math.max(1.0, dist * minPixelScaleFactor), 1.0, 2.75);
      c.mesh.scale.setScalar(c.currentScale * (1 + c.apexGlow * 0.07));

      // Update 12-segment fading air trail
      c.trailSampleTimer -= dt;
      if (c.trailSampleTimer <= 0) {
        c.trailSampleTimer = 0.022;
        const posArr = c.trailPos;
        for (let s = CFG.TRAIL_SEGMENTS - 1; s > 0; s--) {
          posArr[s * 3] = posArr[(s - 1) * 3];
          posArr[s * 3 + 1] = posArr[(s - 1) * 3 + 1];
          posArr[s * 3 + 2] = posArr[(s - 1) * 3 + 2];
        }
        posArr[0] = c.pos.x;
        posArr[1] = c.pos.y;
        posArr[2] = c.pos.z;
        c.trailLine.geometry.attributes.position.needsUpdate = true;
      }

      // Gold sparkles & No-Bird dark smoke puffs
      if (c.type === CLAY_TYPES.GOLD) {
        c.smokeTimer -= dt;
        if (c.smokeTimer <= 0) {
          c.smokeTimer = 0.045;
          this.pools.spawnTrailParticle(
            c.pos.x + (Math.random() - 0.5) * 0.2,
            c.pos.y + (Math.random() - 0.5) * 0.2,
            c.pos.z,
            (Math.random() - 0.5) * 0.9,
            0.5 + Math.random() * 0.6,
            0,
            Math.random() < 0.5 ? 0xf0c930 : 0xf2e6be,
            0.32,
            -0.6
          );
        }
      } else if (c.type === CLAY_TYPES.NOBIRD) {
        c.smokeTimer -= dt;
        if (c.smokeTimer <= 0) {
          c.smokeTimer = 0.055;
          this.pools.spawnTrailParticle(
            c.pos.x + (Math.random() - 0.5) * 0.25,
            c.pos.y + 0.05,
            c.pos.z,
            (Math.random() - 0.5) * 0.6,
            0.9 + Math.random() * 0.5,
            0,
            0x1b1924,
            0.48,
            2.0
          );
        }
      }

      // Ground impact or flew out of bounds
      if (c.pos.y <= 0.28 || c.pos.z < -74 || Math.abs(c.pos.x) > 48) {
        this._handleClayGroundMiss(c);
      }
    }
    this.pools.updateClayShadows();
  }

  _updateReticleLock(dt) {
    let lockedType = null;
    const canAim = !this.paused && (this.state === 'PLAYING' || this.state === 'ROUND_INTRO');
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(CFG.FOV) * 0.5);
    let bestDist = Infinity;

    this.camera.updateMatrixWorld();
    for (let i = 0; i < this.pools.clays.length; i++) {
      const c = this.pools.clays[i];
      if (!c.active) {
        c.onScreen = false;
        continue;
      }
      this._projVec.copy(c.pos).project(this.camera);
      if (this._projVec.z > 1.0 || this._projVec.z < -1.0) {
        c.onScreen = false;
        continue;
      }
      const sx = (this._projVec.x * 0.5 + 0.5) * this.stageW;
      const sy = (-this._projVec.y * 0.5 + 0.5) * this.stageH;
      const distToCam = this.camera.position.distanceTo(c.pos);
      const worldR = CFG.CLAY_BASE_RADIUS * c.currentScale;
      const visualRadiusPx = (worldR / (distToCam * tanHalfFov)) * (this.stageH * 0.5);
      const hitRadiusPx = visualRadiusPx * CFG.HITBOX_GENEROSITY;

      c.screenX = sx;
      c.screenY = sy;
      c.screenHitRadius = hitRadiusPx;
      c.onScreen = true;

      if (canAim) {
        const dPx = Math.hypot(this.crosshairX - sx, this.crosshairY - sy);
        if (dPx <= hitRadiusPx && dPx < bestDist) {
          bestDist = dPx;
          lockedType = c.type === CLAY_TYPES.NOBIRD
            ? 'nobird'
            : (c.type === CLAY_TYPES.GOLD ? 'gold' : 'target');
        }
      }
    }

    this.reticleLockType = lockedType;
    const targetLerp = lockedType ? 1 : 0;
    const rate = lockedType ? 18 : 13;
    this.reticleLockLerp += (targetLerp - this.reticleLockLerp) * Math.min(1, dt * rate);
    if (this.reticleLockLerp < 0.005 && !lockedType) this.reticleLockLerp = 0;
  }

  _updateCamera(dt) {
    // Cinematic slow range pan on TITLE screen, smoothly handing off into player aim on START
    if (this.state === 'TITLE') {
      this.titleDriftTime += dt;
      this.introBlend = Math.max(0, this.introBlend - dt * 2.5);
    } else if (this.introBlend < 1) {
      this.introBlend = Math.min(1, this.introBlend + dt / 0.55);
    }
    const ready = this.introBlend * this.introBlend * (3 - 2 * this.introBlend);

    const idleYaw = Math.sin(this.titleDriftTime * 0.36) * THREE.MathUtils.degToRad(3.6);
    const idlePitch = CFG.BASE_PITCH + 0.035 + Math.cos(this.titleDriftTime * 0.28) * THREE.MathUtils.degToRad(1.1);
    const aimYaw = -this.nx * CFG.MAX_YAW;
    const aimPitch = CFG.BASE_PITCH + this.ny * CFG.MAX_PITCH;

    const targetYaw = idleYaw * (1 - ready) + aimYaw * ready;
    const targetPitch = idlePitch * (1 - ready) + aimPitch * ready;
    const alpha = 1 - Math.pow(1 - CFG.CAM_LERP_60HZ, dt * 60);

    this.camYaw += (targetYaw - this.camYaw) * alpha;
    this.camPitch += (targetPitch - this.camPitch) * alpha;

    // Smooth camera pitch, micro-roll & subtle FOV kick recovery
    const damp = Math.max(0, 1 - dt * 14);
    this.camRecoilPitch *= damp;
    this.camRecoilRoll *= damp;
    this.camFovKick *= Math.max(0, 1 - dt * 13);
    if (this.camRecoilPitch < 0.0002) this.camRecoilPitch = 0;
    if (Math.abs(this.camRecoilRoll) < 0.0001) this.camRecoilRoll = 0;
    if (this.camFovKick < 0.01) this.camFovKick = 0;

    const desiredFov = CFG.FOV + this.camFovKick;
    if (Math.abs(desiredFov - this._lastCamFov) > 0.005) {
      this._lastCamFov = desiredFov;
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.rotation.y = this.camYaw;
    this.camera.rotation.x = this.camPitch + this.camRecoilPitch;
    this.camera.rotation.z = this.camRecoilRoll;
  }

  _initSmokeSprites() {
    // Pre-bake 3 distinct multi-lobe soft-edged radial cloud sprites per palette once at startup
    // (0 per-frame allocations, 0 per-frame gradients, 0 extra WebGL draw calls)
    const size = 96;
    const shapes = [
      // Shape 0: Billowy multi-lobe puff
      [
        { x: 48, y: 48, r: 30, a: 0.72 },
        { x: 35, y: 44, r: 24, a: 0.58 },
        { x: 61, y: 45, r: 23, a: 0.56 },
        { x: 47, y: 34, r: 22, a: 0.54 },
        { x: 40, y: 58, r: 21, a: 0.46 },
        { x: 57, y: 57, r: 20, a: 0.44 }
      ],
      // Shape 1: Asymmetric drifting cloud
      [
        { x: 46, y: 50, r: 29, a: 0.70 },
        { x: 33, y: 52, r: 22, a: 0.55 },
        { x: 58, y: 39, r: 24, a: 0.58 },
        { x: 42, y: 35, r: 21, a: 0.52 },
        { x: 62, y: 54, r: 20, a: 0.46 },
        { x: 48, y: 62, r: 19, a: 0.42 }
      ],
      // Shape 2: Feathered wisp cluster
      [
        { x: 48, y: 48, r: 26, a: 0.68 },
        { x: 36, y: 40, r: 21, a: 0.54 },
        { x: 60, y: 42, r: 20, a: 0.52 },
        { x: 44, y: 60, r: 20, a: 0.48 },
        { x: 56, y: 58, r: 18, a: 0.44 }
      ]
    ];

    const palettes = {
      dusk:  { inner: '242,234,222', mid: '210,200,190', outer: '170,162,158' },
      night: { inner: '220,230,242', mid: '176,190,210', outer: '128,144,168' },
      amber: { inner: '255,224,158', mid: '240,162,78',  outer: '198,108,52' },
      fever: { inner: '255,242,184', mid: '245,196,76',  outer: '214,132,46' }
    };

    const result = {};
    for (const [key, pal] of Object.entries(palettes)) {
      result[key] = shapes.map((lobes) => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext && c.getContext('2d');
        if (g && typeof g.createRadialGradient === 'function') {
          for (let i = 0; i < lobes.length; i++) {
            const lb = lobes[i];
            const grad = g.createRadialGradient(lb.x, lb.y, 0, lb.x, lb.y, lb.r);
            grad.addColorStop(0, `rgba(${pal.inner},${lb.a.toFixed(3)})`);
            grad.addColorStop(0.42, `rgba(${pal.mid},${(lb.a * 0.68).toFixed(3)})`);
            grad.addColorStop(0.74, `rgba(${pal.outer},${(lb.a * 0.26).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${pal.outer},0)`);
            g.fillStyle = grad;
            g.beginPath();
            g.arc(lb.x, lb.y, lb.r, 0, Math.PI * 2);
            g.fill();
          }
        }
        return c;
      });
    }
    return result;
  }

  _renderMuzzleSmoke(ctx) {
    if (!this.smokeSprites || typeof ctx.drawImage !== 'function') return;
    const smokePool = this.pools.muzzleSmoke;
    const baseSet = this.theme === 'night' ? this.smokeSprites.night : this.smokeSprites.dusk;
    const amberSet = this.smokeSprites.amber;
    const feverSet = this.smokeSprites.fever;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov || CFG.FOV) * 0.5);
    const halfH = this.stageH * 0.5;
    const maxScreenRad = this.stageH * 0.22;

    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.active) continue;

      const t = p.maxLife > 0 ? p.age / p.maxLife : 1;
      if (t >= 1) continue;

      // Smooth 0 -> peak -> 0 opacity envelope (zero pop-in, zero abrupt vanish)
      let env;
      if (t < 0.14) {
        const u = t / 0.14;
        env = u * u * (3 - 2 * u);
      } else {
        const u = (t - 0.14) / 0.86;
        env = Math.pow(Math.max(0, 1 - u), 1.75);
      }
      const alpha = env * p.peakAlpha;
      if (alpha <= 0.004) continue;

      this._projVec.copy(p.pos).project(this.camera);
      if (this._projVec.z < -1.0 || this._projVec.z > 1.0) continue;

      const distToCam = this.camera.position.distanceTo(p.pos);
      if (distToCam < 0.25) continue;

      const sx = (this._projVec.x * 0.5 + 0.5) * this.stageW;
      const sy = (-this._projVec.y * 0.5 + 0.5) * this.stageH;

      const expandEase = 1 - (1 - t) * (1 - t);
      const worldRad = p.startRadius + (p.endRadius - p.startRadius) * expandEase;
      const screenRad = THREE.MathUtils.clamp((worldRad / (distToCam * tanHalfFov)) * halfH, 4, maxScreenRad);

      if (sx + screenRad < 0 || sx - screenRad > this.stageW || sy + screenRad < 0 || sy - screenRad > this.stageH) {
        continue;
      }

      const spriteIdx = p.spriteIdx % 3;
      const drawSize = screenRad * 2;

      ctx.save();
      ctx.translate(sx, sy);
      if (typeof ctx.rotate === 'function') ctx.rotate(p.rot);
      if (p.isWisp) ctx.scale(0.76, 1.28);

      ctx.globalAlpha = alpha;
      ctx.drawImage(baseSet[spriteIdx], -screenRad, -screenRad, drawSize, drawSize);

      // Subtle warm amber / fever-gold muzzle-flash scatter during initial ~90ms
      if (p.warmDuration > 0 && p.age < p.warmDuration) {
        const warmRatio = Math.pow(1 - p.age / p.warmDuration, 1.45);
        const warmAlpha = alpha * warmRatio * (p.isFever ? 0.85 : 0.72);
        if (warmAlpha > 0.004) {
          ctx.globalAlpha = warmAlpha;
          const warmSprite = p.isFever ? feverSet[spriteIdx] : amberSet[spriteIdx];
          ctx.drawImage(warmSprite, -screenRad, -screenRad, drawSize, drawSize);
        }
      }
      ctx.restore();
    }
  }

  _render2DOverlay() {
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.stageW, this.stageH);

    // 0a. Soft low-opacity warm amber hit-bloom on DUSTED / GOLD (zero harsh white flash)
    if (this.hitBloomTimer > 0 && this.hitBloomMax > 0) {
      const ratio = this.hitBloomTimer / this.hitBloomMax;
      const rad = 26 + (1 - ratio) * 44;
      ctx.save();
      ctx.fillStyle = this.hitBloomColor;
      ctx.globalAlpha = ratio * 0.11;
      ctx.beginPath();
      ctx.arc(this.hitBloomX, this.hitBloomY, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = ratio * 0.07;
      ctx.beginPath();
      ctx.arc(this.hitBloomX, this.hitBloomY, rad * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 0b. Apex "Sweet-Spot" subtle warm glint ring on targets hovering near peak hang-time
    for (let i = 0; i < this.pools.clays.length; i++) {
      const c = this.pools.clays[i];
      if (!c.active || !c.onScreen || c.apexGlow <= 0.06) continue;
      const rad = Math.max(9, c.screenHitRadius * 0.78);
      ctx.save();
      ctx.globalAlpha = c.apexGlow * 0.34;
      ctx.strokeStyle = c.type === CLAY_TYPES.GOLD ? '#f7df7c' : '#f2c166';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c.screenX, c.screenY, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f7e5b0';
      ctx.fillRect(Math.round(c.screenX - 1), Math.round(c.screenY - rad - 3), 2, 3);
      ctx.fillRect(Math.round(c.screenX - 1), Math.round(c.screenY + rad), 2, 3);
      ctx.restore();
    }

    // 0b2. Soft 3D-projected shotgun muzzle smoke & post-shot barrel curl (0 extra WebGL draw calls)
    this._renderMuzzleSmoke(ctx);

    // 0c. ~90ms warm-amber shotgun pellet tracers (0 extra WebGL draw calls)
    for (let i = 0; i < this.pools.pelletTracers.length; i++) {
      const tr = this.pools.pelletTracers[i];
      if (!tr.active) continue;
      const ratio = tr.life / tr.maxLife;
      const tailP = Math.max(0, 1 - ratio * 1.45);
      const sx = tr.x0 + (tr.x1 - tr.x0) * tailP;
      const sy = tr.y0 + (tr.y1 - tr.y0) * tailP;
      ctx.save();
      ctx.globalAlpha = ratio * 0.58;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tr.x1, tr.y1);
      ctx.stroke();
      ctx.restore();
    }

    // 0d. Directional 2D pixel sparks on clay impacts
    for (let i = 0; i < this.pools.sparks2D.length; i++) {
      const sp = this.pools.sparks2D[i];
      if (!sp.active) continue;
      const ratio = sp.life / sp.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
      ctx.restore();
    }

    // 1. Expanding sharp impact rings
    for (let i = 0; i < this.pools.impactRings.length; i++) {
      const r = this.pools.impactRings[i];
      if (!r.active) continue;
      const p = 1 - r.life / r.maxLife;
      const rad = 6 + p * r.maxRadius;
      const alpha = Math.max(0, 1 - p);

      ctx.save();
      ctx.globalAlpha = alpha * 0.78;
      ctx.lineWidth = r.isDouble ? 3 : 2.2;
      ctx.strokeStyle = r.secondaryColor;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();

      if (r.isDouble) {
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (r.isError) {
        const s = 12 + p * 12;
        ctx.strokeStyle = '#d94c5e';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(r.x - s, r.y - s);
        ctx.lineTo(r.x + s, r.y + s);
        ctx.moveTo(r.x + s, r.y - s);
        ctx.lineTo(r.x - s, r.y + s);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Floating callouts are rendered via high-resolution GPU-composited DOM pool (#callout-layer)
    this._syncCalloutsDOM();

    // 3. Zero-latency Pixel-Art Crosshair (hidden on title/pause/game over screens)
    if (!this.paused && (this.state === 'PLAYING' || this.state === 'ROUND_INTRO' || this.state === 'ROUND_END')) {
      this._drawPixelCrosshair(ctx, Math.round(this.crosshairX), Math.round(this.crosshairY));
    }
  }

  _drawPixelCrosshair(ctx, cx, cy) {
    const lock = this.reticleLockLerp;
    const spread = Math.round(8 - lock * 2 + this.crosshairRecoil * 10);
    const tickLen = 7;
    const thick = 3;
    const isEmpty = this.feverTimer <= 0 && !this.isReloading && this.shellsLeft <= 0;

    let mainColor = this.feverTimer > 0
      ? '#e8b84b'
      : (this.isReloading ? '#e6c24a' : (isEmpty ? '#d94c5e' : '#ece4cf'));
    let dotColor = this.feverTimer > 0 ? '#e6c24a' : '#f07427';

    // Smart Target-Lock Reticle tint (zero flash/strobe)
    if (!isEmpty && !this.isReloading && lock > 0.25) {
      if (this.reticleLockType === 'nobird') {
        mainColor = '#d94c5e';
        dotColor = '#d94c5e';
      } else if (this.reticleLockType === 'gold') {
        mainColor = '#f5d45e';
        dotColor = '#fff0b3';
      } else if (this.reticleLockType === 'target') {
        mainColor = '#f0b342';
        dotColor = '#f5d45e';
      }
    }

    // Crisp dark outline + eye-friendly pixel bars
    const drawBar = (x, y, w, h, color) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Top, Bottom, Left, Right pixel ticks
    drawBar(cx - 1, cy - spread - tickLen, thick, tickLen, mainColor);
    drawBar(cx - 1, cy + spread, thick, tickLen, mainColor);
    drawBar(cx - spread - tickLen, cy - 1, tickLen, thick, mainColor);
    drawBar(cx + spread, cy - 1, tickLen, thick, mainColor);

    // Center pixel dot
    drawBar(cx - 1, cy - 1, 3, 3, dotColor);

    // Corner pixel brackets contract smoothly when locked onto a clay
    const b = Math.max(4, spread + 4 - Math.round(lock * 4));
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(cx - b - 1, cy - b - 1, 5, 5);
    ctx.fillRect(cx + b - 3, cy - b - 1, 5, 5);
    ctx.fillRect(cx - b - 1, cy + b - 3, 5, 5);
    ctx.fillRect(cx + b - 3, cy + b - 3, 5, 5);

    ctx.fillStyle = mainColor;
    ctx.fillRect(cx - b, cy - b, 3, 3);
    ctx.fillRect(cx + b - 2, cy - b, 3, 3);
    ctx.fillRect(cx - b, cy + b - 2, 3, 3);
    ctx.fillRect(cx + b - 2, cy + b - 2, 3, 3);

    // Subtle NO-BIRD caution corners (calm red brackets, no flashing)
    if (lock > 0.35 && this.reticleLockType === 'nobird') {
      ctx.save();
      ctx.strokeStyle = '#d94c5e';
      ctx.lineWidth = 2;
      const d1 = 4, d2 = 8;
      ctx.beginPath();
      ctx.moveTo(cx - d2, cy - d2); ctx.lineTo(cx - d1, cy - d1);
      ctx.moveTo(cx + d2, cy - d2); ctx.lineTo(cx + d1, cy - d1);
      ctx.moveTo(cx - d2, cy + d2); ctx.lineTo(cx - d1, cy + d1);
      ctx.moveTo(cx + d2, cy + d2); ctx.lineTo(cx + d1, cy + d1);
      ctx.stroke();
      ctx.restore();
    }

    // Reload progress ring around reticle
    if (this.isReloading && CFG.RELOAD_DURATION > 0) {
      const prog = THREE.MathUtils.clamp(1 - this.reloadLockTimer / CFG.RELOAD_DURATION, 0, 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, spread + 9, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#e6c24a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, spread + 9, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hit confirmation diagonal X ticks
    if (this.hitMarkerTimer > 0) {
      ctx.save();
      ctx.strokeStyle = this.hitMarkerColor;
      ctx.lineWidth = 2.5;
      const d1 = 4, d2 = 10;
      ctx.beginPath();
      ctx.moveTo(cx - d2, cy - d2); ctx.lineTo(cx - d1, cy - d1);
      ctx.moveTo(cx + d2, cy - d2); ctx.lineTo(cx + d1, cy - d1);
      ctx.moveTo(cx - d2, cy + d2); ctx.lineTo(cx - d1, cy + d1);
      ctx.moveTo(cx + d2, cy + d2); ctx.lineTo(cx + d1, cy + d1);
      ctx.stroke();
      ctx.restore();
    }
  }

  _loop(now) {
    this._rafId = null;
    if (this.paused) {
      this.lastTime = now;
      return;
    }
    this._rafId = requestAnimationFrame(this._boundLoop);

    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    // UI, rolling score & crosshair decay always run cleanly
    this.crosshairRecoil *= Math.max(0, 1 - rawDt * 13);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer -= rawDt;
    if (this.hitBloomTimer > 0) this.hitBloomTimer = Math.max(0, this.hitBloomTimer - rawDt);
    if (this.dryFireCooldown > 0) this.dryFireCooldown = Math.max(0, this.dryFireCooldown - rawDt);
    this._updateHudAnimations(rawDt);
    if (this.ammoShakeTimer > 0) {
      this.ammoShakeTimer = Math.max(0, this.ammoShakeTimer - rawDt);
      if (this.ammoShakeTimer <= 0) {
        this.elAmmoPanel.classList.remove('ammo-shake', 'ammo-jolt-a', 'ammo-jolt-b');
      }
    }
    if (this.reloadLockTimer > 0) {
      this.reloadLockTimer = Math.max(0, this.reloadLockTimer - rawDt);
      if (this.reloadLockTimer <= 0 && this.isReloading) {
        this._completeReload();
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) {
        this.elBanner.classList.remove('show');
      }
    }

    // Brief tiered hitstop freezes world physics on impact for crisp arcade punch
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      this._render2DOverlay();
      return;
    }

    const dt = rawDt;
    const isFever = this.feverTimer > 0;
    const activeClays = this._countActiveClays();

    // Trap house pre-launch warning lamp cue (0..1 during last 0.45s before wave launch)
    let preLaunchCue = 0;
    if (!isFever && !this.isReloading && activeClays === 0 && this.waveCooldown > 0 && this.waveCooldown <= 0.45) {
      if (this.state === 'ROUND_INTRO' || (this.state === 'PLAYING' && this.waveQueue.length > 0)) {
        preLaunchCue = THREE.MathUtils.clamp(1 - this.waveCooldown / 0.45, 0, 1);
      }
    }

    // Camera, shotgun & environment update
    this._updateCamera(dt);
    const gunIntroReady = this.introBlend * this.introBlend * (3 - 2 * this.introBlend);
    this.gun.update(dt, this.nx, this.ny, isFever, gunIntroReady);
    this.env.update(dt, isFever, this.windX, preLaunchCue);
    if (this.env.isThemeTransitioning()) {
      this.renderer.setClearColor(this.env.getCurrentClearColor(), 1);
    }

    // Stage 2: Post-shot hot barrel thin smoke wisps curling up from active muzzle
    if (this.barrelSmokeTimer > 0) {
      this.barrelSmokeTimer = Math.max(0, this.barrelSmokeTimer - dt);
      this.barrelSmokeInterval -= dt;
      if (this.barrelSmokeInterval <= 0 && this.barrelSmokeTimer > 0) {
        this.gun.getMuzzleWorldPos(this._muzzlePos);
        this.gun.getMuzzleWorldDir(this._muzzleDir);
        this.pools.spawnBarrelSmokeWisp(this._muzzlePos, this._muzzleDir, this.windX, this.barrelSmokeFever);
        this.barrelSmokeInterval = 0.16 + Math.random() * 0.035;
      }
    }

    // State machine
    if (this.state === 'ROUND_INTRO') {
      this.waveCooldown -= dt;
      if (this.waveCooldown <= 0 && !this.isReloading) {
        this.state = 'PLAYING';
        this._launchNextWave();
      }
    } else if (this.state === 'PLAYING') {
      if (this.feverTimer > 0) {
        this.feverTimer -= dt;
        this.feverSpawnCooldown -= dt;
        if (this.feverSpawnCooldown <= 0) {
          this._launchFeverClay();
          this.feverSpawnCooldown = 0.44 + Math.random() * 0.22;
        }
        // Soft rising golden embers from existing trailInst pool (0 extra draw calls)
        this.feverEmberTimer -= dt;
        if (this.feverEmberTimer <= 0) {
          this.feverEmberTimer = 0.085;
          this.pools.spawnTrailParticle(
            (Math.random() - 0.5) * 26,
            0.5 + Math.random() * 1.4,
            -12 - Math.random() * 24,
            (Math.random() - 0.5) * 0.9 + this.windX * 0.35,
            1.7 + Math.random() * 1.2,
            0,
            Math.random() < 0.6 ? 0xe6c24a : 0xd97838,
            1.15 + Math.random() * 0.55,
            -0.35
          );
        }
        this._syncFeverTimerHUD();
        if (this.feverTimer <= 0) {
          this._endFeverMode();
          this.waveCooldown = 0.75;
        }
      } else {
        // Regular round progression
        if (activeClays === 0) {
          if (this.waveQueue.length > 0) {
            this.waveCooldown -= dt;
            if (this.waveCooldown <= 0 && !this.isReloading) {
              this._launchNextWave();
              this.waveCooldown = 0.72;
            }
          } else {
            // All 10 clays resolved!
            this._evaluateRoundEnd();
          }
        } else {
          this.waveCooldown = 0.68;
        }
      }
    } else if (this.state === 'ROUND_END') {
      this.waveCooldown -= dt;
      if (this.waveCooldown <= 0) {
        this._beginRound(this.round + 1);
      }
    }

    this._updateClays(dt);
    this._updateReticleLock(dt);
    this.pools.updateParticles(dt);
    this.pools.updateOverlayEffects(dt, this.windX);

    this.renderer.render(this.scene, this.camera);
    this._render2DOverlay();
  }
}

// Boot Arcade Trap Prototype
window.__arcadeTrap = new ArcadeTrapGame();
