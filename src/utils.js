/** Procedural texture helpers (zero external assets) */
import * as THREE from 'three';

export function createToonGradient3Step() {
  const data = new Uint8Array([88, 88, 88, 255, 178, 178, 178, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createMissSignTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 28;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ece3cc';
  ctx.fillRect(0, 0, 64, 28);
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 60, 24);
  ctx.fillStyle = '#cf3448';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MISS!', 32, 15);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural shooting range turf texture: mowed grass bands, chalk range lines,
 * subtle yardage arcs, and soft organic grain — rendered in a single draw call.
 */
export function createGroundTexture(theme = 'dusk') {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const isNight = theme === 'night';
  const baseA = isNight ? '#162422' : '#24372a';
  const baseB = isNight ? '#1c2d2a' : '#2b4132';
  const grainA = isNight ? 'rgba(130, 175, 170, 0.04)' : 'rgba(190, 215, 170, 0.045)';
  const grainB = isNight ? 'rgba(6, 12, 16, 0.14)' : 'rgba(12, 20, 14, 0.10)';
  const chalk = isNight ? 'rgba(128, 160, 178, 0.28)' : 'rgba(148, 178, 150, 0.34)';
  const padColor = isNight ? '#212936' : '#3d4147';

  // Mowed horizontal turf stripes
  const bandH = 22;
  for (let y = 0; y < h; y += bandH) {
    const idx = Math.floor(y / bandH);
    ctx.fillStyle = idx % 2 === 0 ? baseA : baseB;
    ctx.fillRect(0, y, w, bandH);
  }

  // Deterministic subtle pixel grass grain (no external texture fetch)
  let seed = isNight ? 9021 : 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const gx = Math.floor(rand() * w);
    const gy = Math.floor(rand() * h);
    ctx.fillStyle = i % 2 === 0 ? grainA : grainB;
    ctx.fillRect(gx, gy, 2, 1);
  }

  // Range chalk lines radiating forward from trap house position (plane: 240x180 centered at z=-68)
  // Trap house z=-11.5 maps to v ≈ (11.5 - (68 - 90)) / 180 -> y ≈ 208px from top
  const trapX = w * 0.5;
  const trapY = 208;

  ctx.save();
  ctx.strokeStyle = chalk;
  ctx.lineWidth = 1.5;

  // Radiating left & right range boundaries
  ctx.beginPath();
  ctx.moveTo(trapX - 6, trapY);
  ctx.lineTo(trapX - 72, 92);
  ctx.moveTo(trapX + 6, trapY);
  ctx.lineTo(trapX + 72, 92);
  ctx.stroke();

  // Subtle range distance arcs (20m & 40m feel)
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(trapX, trapY, 42, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(trapX, trapY, 84, -Math.PI * 0.76, -Math.PI * 0.24);
  ctx.stroke();

  // Subtle concrete pad shadow under trap house
  ctx.fillStyle = padColor;
  ctx.fillRect(trapX - 5, trapY - 4, 10, 7);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
