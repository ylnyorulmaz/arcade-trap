/** Configuration & Constants for CLAY BREAKER 16 */
import * as THREE from 'three';

export const CFG = {
  HI_BIT_W: 480,
  HI_BIT_H: 270,
  FOV: 52,
  BASE_PITCH: 0.16, // ~9.2 deg upward
  MAX_YAW: THREE.MathUtils.degToRad(12),
  MAX_PITCH: THREE.MathUtils.degToRad(6),
  CAM_LERP_60HZ: 0.08,
  CAM_RECOIL_RAD: THREE.MathUtils.degToRad(1.2),
  GRAVITY: 10.2,
  APEX_VY_THRESHOLD: 1.8,
  APEX_HANG_DURATION: 0.22,
  APEX_GRAVITY_MULT: 0.65,
  CLAY_BASE_RADIUS: 0.32,
  MIN_VIRTUAL_PX: 9.0,
  HITBOX_GENEROSITY: 1.35,
  DUSTED_RATIO: 0.40,
  HITSTOP_SEC: 0.022,
  MUZZLE_FLASH_SEC: 0.040,
  MAX_SHELLS: 2,
  RELOAD_DURATION: 0.46,
  DRY_FIRE_COOLDOWN: 0.14,
  FEVER_STREAK_NEEDED: 5,
  FEVER_DURATION: 8.0,
  CLAYS_PER_ROUND: 10,
  TRAIL_SEGMENTS: 12,
  TRAP_POS: new THREE.Vector3(0, 1.15, -11.5),
  HIGH_SCORE_KEY: 'clay_breaker_16_high_score_v1',
  SETTINGS_KEY: 'clay_breaker_16_settings_v1'
};

export const CLAY_TYPES = {
  STANDARD: 'standard',
  GOLD: 'gold',
  WOBBLER: 'wobbler',
  NOBIRD: 'nobird'
};

export const PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0
];