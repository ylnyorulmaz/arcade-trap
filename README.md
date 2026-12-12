# CLAY BREAKER 16 — Hi-Bit Arcade Trap

A zero-build, zero-external-asset 16-bit retro 3D clay-pigeon arcade shooter built with modular **Three.js** ES modules and the **Native Web Audio API**.

**Play Live:** https://ylnyorulmaz.com/arcade-trap/

## Features

- **Zero External Assets, Zero Build Step, Zero CDN:** Pure browser ES modules under `src/` with a vendored `vendor/three.module.js` — procedural 3D meshes, 3-step toon shading (`DataTexture`), pixel overlays, particle pools, and synthesized Web Audio SFX/ambience with no external textures, models, audio files, or network requests.
- **Smooth Rendering:** In 16-BIT mode the 2D FX overlay renders into the same 640x360 buffer as WebGL (CSS pixelated upscale), the stage rect is cached instead of queried per pointermove, and fever-timer HUD writes are change-detected — no per-frame layout or DOM thrash.
- **16-Bit Hi-Bit Render + Live Toggle:** Renders at a crisp `640x360` internal resolution with `image-rendering: pixelated`, plus an in-game `16-BIT / HD` toggle for instant native-resolution comparison.
- **5 Target Disc Types:** Standard, Double, Golden, Weaving, and Black (No-Bird) targets across escalating 10-disc rounds (pass quotas: `6/10`, `7/10`, `8/10`).
- **Arcade Ballistics & Game Feel:** Zero-latency 2D pixel crosshair with soft camera parallax, screen-projected hitboxes (`DUSTED! +150` inner 40%, `CHIP! +100` outer 60%), object-pooled shatter debris/smoke/shells, and **FEVER MODE** on 5 consecutive one-shot hits.
- **Desktop & Mobile Ready:** Single click or tap to shoot; `AudioContext` initializes cleanly on the first user gesture.

## Local Development

You can open `index.html` via any local static web server, or use the included zero-dependency Python server:

```bash
python3 server.py --host 127.0.0.1 --port 8607
```

Then open `http://127.0.0.1:8607/` in your browser (`GET /healthz` returns service health).

## Project Structure

- `index.html` — Entry HTML shell with HUD, overlays, and local Three.js ESM importmap.
- `vendor/three.module.js` — Pinned Three.js r170 served locally (no CDN dependency, no network load hitch).
- `src/styles.css` — Retro 16-bit HUD, scanlines, and overlay styling.
- `src/config.js` — Game configuration constants, clay types, and pentatonic frequencies.
- `src/utils.js` — Procedural toon gradient and pixel sign texture helpers.
- `src/audio.js` — Native Web Audio API procedural sound engine.
- `src/environment.js` — Sunset sky bands, terrain, pines, trap house, and mocking crow.
- `src/shotgun.js` — 3D break-action double-barrel shotgun controller and recoil/reload physics.
- `src/pools.js` — Zero-allocation object pools for clays, trails, particles, shells, and 2D FX.
- `src/main.js` — Main `ArcadeTrapGame` engine, round progression, hitbox projection, and loop.
- `server.py` — Lightweight Python `ThreadingHTTPServer` serving `/`, `/src/*` and `/vendor/*` with in-memory gzip + ETag caching and security headers.
- `tests/test_server.py` — Unit tests for HTTP endpoints, caching/gzip, and path traversal protection.
