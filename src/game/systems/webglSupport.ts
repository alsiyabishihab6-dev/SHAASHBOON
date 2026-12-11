import * as THREE from 'three';

let cachedSoftwareWebGL: boolean | null = null;
let cachedLowEndGpu: boolean | null = null;

/**
 * Probes WebGL hardware capabilities ONCE and immediately releases the probe context
 * via WEBGL_lose_context so zero GPU contexts are ever leaked on Android WebView.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedSoftwareWebGL = true;
      cachedLowEndGpu = true;
      return true;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr
    );
    const maxFragmentUniforms = Number(
      gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) || 128
    );
    const maxTexUnits = Number(
      gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) || 8
    );
    cachedSoftwareWebGL = isSoftware;
    cachedLowEndGpu =
      isSoftware || maxFragmentUniforms <= 256 || maxTexUnits <= 16;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoftware;
  } catch {
    cachedSoftwareWebGL = true;
    cachedLowEndGpu = true;
    return true;
  }
}

export function isConstrainedMobileGpu(): boolean {
  if (cachedLowEndGpu === null) {
    detectSoftwareWebGL();
  }
  return Boolean(cachedLowEndGpu);
}

/**
 * Creates a Three.js WebGLRenderer with automatic fallback if antialias / high-performance
 * context creation fails on specific Android WebView GPUs.
 */
export function createSafeWebGLRenderer(opts: {
  antialias: boolean;
  alpha?: boolean;
}): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: opts.antialias,
      alpha: opts.alpha ?? false,
      powerPreference: 'high-performance',
    },
    {
      antialias: false,
      alpha: opts.alpha ?? false,
      powerPreference: 'default',
    },
    {
      antialias: false,
      alpha: opts.alpha ?? false,
      precision: 'mediump',
    },
  ];

  let lastErr: unknown = null;
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('تعذر تهيئة محرك الرسوميات ثلاثي الأبعاد WebGL.');
}

/**
 * Generates an environment map safely using PMREMGenerator and always disposes
 * temporary RoomEnvironment meshes, returning null gracefully if WebGL/shader fails.
 */
export function buildSafeRoomEnvironment(
  renderer: THREE.WebGLRenderer,
  roomScene: THREE.Scene & { dispose?: () => void },
  sigma = 0.04
): {
  pmrem: THREE.PMREMGenerator;
  envRT: THREE.WebGLRenderTarget;
} | null {
  let pmrem: THREE.PMREMGenerator | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(roomScene, sigma);
    return { pmrem, envRT };
  } catch {
    pmrem?.dispose();
    return null;
  } finally {
    try {
      roomScene.dispose?.();
    } catch {
      // ignore
    }
  }
}

/**
 * Safely computes non-zero viewport dimensions for an embedded or portrait-rotated mount element.
 */
export function getSafeMountSize(mountEl: HTMLElement): { width: number; height: number } {
  const rect = mountEl.getBoundingClientRect();
  const rawW = mountEl.clientWidth || Math.round(rect.width) || window.innerWidth || 640;
  const rawH = mountEl.clientHeight || Math.round(rect.height) || window.innerHeight || 360;
  return {
    width: Math.max(320, rawW),
    height: Math.max(240, rawH),
  };
}
