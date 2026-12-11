/** Procedural texture helpers */
import * as THREE from 'three';

export function createToonGradient3Step() {
  const data = new Uint8Array([85, 85, 85, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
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
  ctx.fillStyle = '#f2e8cf';
  ctx.fillRect(0, 0, 64, 28);
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 60, 24);
  ctx.fillStyle = '#d92638';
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