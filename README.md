# CLAY BREAKER 16 — Hi-Bit Arcade Trap

A single-file, zero-external-asset 16-bit retro 3D clay-pigeon arcade shooter built with **Three.js** and the **Native Web Audio API**.

**Play Live:** https://ylnyorulmaz.com/arcade-trap/

## Features

- **Single-File, Zero External Assets:** Everything lives in `index.html` — procedural 3D meshes, 3-step toon shading (`DataTexture`), pixel overlays, particle pools, and synthesized Web Audio SFX/ambience with no external textures, models, or audio files.
- **16-Bit Hi-Bit Render + Live Toggle:** Renders at a crisp `480x270` internal resolution with `image-rendering: pixelated`, plus an in-game `16-BIT / HD` toggle for instant native-resolution comparison.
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

- `index.html` — Complete standalone game (Three.js ESM via CDN importmap + Native Web Audio API).
- `server.py` — Lightweight Python `ThreadingHTTPServer` with in-memory gzip + ETag caching and security headers.
