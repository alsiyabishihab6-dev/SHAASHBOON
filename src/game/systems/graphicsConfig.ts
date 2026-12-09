import * as THREE from 'three';
import { GraphicsQuality } from '../types';

export type CanonicalGraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsPresetProfile {
  quality: CanonicalGraphicsQuality;
  labelAr: string;
  labelEn: string;
  dprCap: number;
  shadowEnabled: boolean;
  shadowMapSize: number;
  antialias: boolean;
  anisotropy: number;
  envIntensity: number;
  fogScale: number;
  particleMultiplier: number;
  fovDefault: number;
  pointLightBudget: number;
}

export function normalizeGraphicsQuality(quality?: GraphicsQuality | string | null): CanonicalGraphicsQuality {
  if (quality === 'low') return 'low';
  if (quality === 'medium') return 'medium';
  // Legacy 'ultra' maps cleanly to calibrated 'high'
  return 'high';
}

export function getGraphicsPreset(
  quality?: GraphicsQuality | string | null,
  isSoftwareGl = false
): GraphicsPresetProfile {
  const q = normalizeGraphicsQuality(quality);
  if (q === 'low') {
    return {
      quality: 'low',
      labelAr: 'منخفضة',
      labelEn: 'LOW',
      dprCap: isSoftwareGl ? 1.0 : 1.15,
      shadowEnabled: false,
      shadowMapSize: 512,
      antialias: false,
      anisotropy: 1,
      envIntensity: 0.72,
      fogScale: 0.85,
      particleMultiplier: 0.45,
      fovDefault: 70,
      pointLightBudget: 2,
    };
  }
  if (q === 'medium') {
    return {
      quality: 'medium',
      labelAr: 'متوسطة',
      labelEn: 'MEDIUM',
      dprCap: isSoftwareGl ? 1.15 : 1.5,
      shadowEnabled: true,
      shadowMapSize: 1024,
      antialias: true,
      anisotropy: 4,
      envIntensity: 0.92,
      fogScale: 1.0,
      particleMultiplier: 0.78,
      fovDefault: 74,
      pointLightBudget: 4,
    };
  }
  return {
    quality: 'high',
    labelAr: 'عالية',
    labelEn: 'HIGH',
    dprCap: isSoftwareGl ? 1.3 : 2.0,
    shadowEnabled: true,
    shadowMapSize: isSoftwareGl ? 1024 : 2048,
    antialias: true,
    anisotropy: 8,
    envIntensity: 1.1,
    fogScale: 1.12,
    particleMultiplier: 1.0,
    fovDefault: 76,
    pointLightBudget: 6,
  };
}

let cachedSurfaceBump: THREE.CanvasTexture | null = null;
let cachedSurfaceRoughness: THREE.CanvasTexture | null = null;

/**
 * Shared procedural micro-grain bump and roughness textures for richer PBR materials
 * across all 4 Three.js engines with negligible GPU memory overhead.
 */
export function getSharedProceduralPbrMaps(): {
  bumpMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') {
    return { bumpMap: null, roughnessMap: null };
  }
  if (!cachedSurfaceBump) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 4) {
        for (let x = 0; x < 128; x += 4) {
          const hash = ((x * 73856093) ^ (y * 19349663)) & 0xff;
          const v = 104 + (hash % 48);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 4, 4);
        }
      }
      ctx.strokeStyle = 'rgba(40,40,40,0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 128; i += 32) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(128, i);
        ctx.stroke();
      }
    }
    cachedSurfaceBump = new THREE.CanvasTexture(canvas);
    cachedSurfaceBump.wrapS = THREE.RepeatWrapping;
    cachedSurfaceBump.wrapT = THREE.RepeatWrapping;
    cachedSurfaceBump.repeat.set(3, 3);
    cachedSurfaceBump.needsUpdate = true;
  }

  if (!cachedSurfaceRoughness) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#b8b8b8';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) {
        for (let x = 0; x < 128; x += 8) {
          const hash = ((x * 2654435761) ^ (y * 2246822519)) & 0xff;
          const v = 150 + (hash % 75);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }
    cachedSurfaceRoughness = new THREE.CanvasTexture(canvas);
    cachedSurfaceRoughness.wrapS = THREE.RepeatWrapping;
    cachedSurfaceRoughness.wrapT = THREE.RepeatWrapping;
    cachedSurfaceRoughness.repeat.set(2, 2);
    cachedSurfaceRoughness.needsUpdate = true;
  }

  return {
    bumpMap: cachedSurfaceBump,
    roughnessMap: cachedSurfaceRoughness,
  };
}
