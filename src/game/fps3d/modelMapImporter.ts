import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import {
  CustomMapDef,
  Imported3DMapPayload,
  ImportedColliderBox,
  ImportedMeshPart,
} from '../types';

export type Supported3DFormat = 'glb' | 'gltf' | 'obj' | 'fbx';

export interface Parsed3DMapAnalysis {
  format: Supported3DFormat;
  fileName: string;
  originalTriangles: number;
  optimizedTriangles: number;
  partCount: number;
  colliderCount: number;
  compatible: boolean;
  warnings: string[];
  payload: Imported3DMapPayload;
  previewGroup: THREE.Group;
}

export function detect3DFileFormat(fileName: string): Supported3DFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.fbx')) return 'fbx';
  return null;
}

function getMeshColorHex(mesh: THREE.Mesh, fallbackIndex: number): string {
  const palette = ['#64748b', '#475569', '#0ea5e9', '#d97706', '#334155', '#22c55e'];
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat && 'color' in mat && mat.color instanceof THREE.Color) {
    return `#${mat.color.getHexString()}`;
  }
  return palette[fallbackIndex % palette.length];
}

function decimateTriangles(
  posAttr: THREE.BufferAttribute,
  indexAttr: THREE.BufferAttribute | null,
  worldMatrix: THREE.Matrix4,
  maxTrisForPart: number
): { positions: number[]; indices?: number[]; keptTris: number; origTris: number } {
  const origTris = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (origTris <= 0) return { positions: [], keptTris: 0, origTris: 0 };

  const stride = origTris > maxTrisForPart ? Math.ceil(origTris / maxTrisForPart) : 1;
  const positions: number[] = [];
  const v = new THREE.Vector3();

  for (let tri = 0; tri < origTris; tri += stride) {
    const i0 = indexAttr ? indexAttr.getX(tri * 3) : tri * 3;
    const i1 = indexAttr ? indexAttr.getX(tri * 3 + 1) : tri * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(tri * 3 + 2) : tri * 3 + 2;
    for (const idx of [i0, i1, i2]) {
      v.fromBufferAttribute(posAttr, idx).applyMatrix4(worldMatrix);
      positions.push(
        Math.round(v.x * 100) / 100,
        Math.round(v.y * 100) / 100,
        Math.round(v.z * 100) / 100
      );
    }
  }

  return {
    positions,
    keptTris: Math.floor(positions.length / 9),
    origTris,
  };
}

export async function parseAndOptimize3DMapFile(
  file: File,
  options: { optimizeForMobile: boolean; targetSpan?: number }
): Promise<Parsed3DMapAnalysis> {
  const format = detect3DFileFormat(file.name);
  if (!format) {
    throw new Error('صيغة الملف غير مدعومة. الصيغ المدعومة: GLB, glTF, OBJ, FBX.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح (25 ميجابايت).');
  }

  const buffer = await file.arrayBuffer();
  let rootObject: THREE.Object3D;

  if (format === 'glb' || format === 'gltf') {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, '');
    rootObject = gltf.scene;
  } else if (format === 'obj') {
    const text = new TextDecoder().decode(buffer);
    const loader = new OBJLoader();
    rootObject = loader.parse(text);
  } else {
    const loader = new FBXLoader();
    rootObject = loader.parse(buffer, '');
  }

  rootObject.updateMatrixWorld(true);
  const rawBounds = new THREE.Box3().setFromObject(rootObject);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBounds.getSize(rawSize);
  rawBounds.getCenter(rawCenter);

  const horizSpan = Math.max(rawSize.x, rawSize.z, 0.001);
  const targetSpan = Math.max(70, Math.min(200, options.targetSpan ?? 126));
  const scaleFactor = Number((targetSpan / horizSpan).toFixed(4));

  // Normalize root transform so floor sits at y = 0 and arena centers around (0, 0)
  const normMatrix = new THREE.Matrix4()
    .makeScale(scaleFactor, scaleFactor, scaleFactor)
    .multiply(
      new THREE.Matrix4().makeTranslation(-rawCenter.x, -rawBounds.min.y, -rawCenter.z)
    );

  const meshes: THREE.Mesh[] = [];
  rootObject.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && obj.geometry.attributes?.position) {
      meshes.push(obj);
    }
  });

  if (meshes.length === 0) {
    throw new Error('الملف لا يحتوي على مجسمات ثلاثية الأبعاد صالحة للّعب.');
  }

  const maxTotalTris = options.optimizeForMobile ? 900 : 1800;
  const maxParts = 24;
  const selectedMeshes = meshes.slice(0, maxParts);
  const trisPerPart = Math.max(24, Math.floor(maxTotalTris / selectedMeshes.length));

  const parts: ImportedMeshPart[] = [];
  const colliders: ImportedColliderBox[] = [];
  let originalTriangles = 0;
  let optimizedTriangles = 0;

  selectedMeshes.forEach((mesh, idx) => {
    const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const indexAttr = mesh.geometry.index;
    const worldMat = new THREE.Matrix4().multiplyMatrices(normMatrix, mesh.matrixWorld);

    const dec = decimateTriangles(posAttr, indexAttr, worldMat, trisPerPart);
    originalTriangles += dec.origTris;
    optimizedTriangles += dec.keptTris;

    if (dec.positions.length >= 9) {
      parts.push({
        positions: dec.positions,
        colorHex: getMeshColorHex(mesh, idx),
      });
    }

    // Build obstacle collider box if part rises above floor & isn't entire ground slab
    const box = new THREE.Box3();
    const pt = new THREE.Vector3();
    for (let i = 0; i < dec.positions.length; i += 3) {
      pt.set(dec.positions[i], dec.positions[i + 1], dec.positions[i + 2]);
      box.expandByPoint(pt);
    }
    const bSize = new THREE.Vector3();
    box.getSize(bSize);
    if (
      bSize.y >= 1.1 &&
      bSize.x < targetSpan * 0.85 &&
      bSize.z < targetSpan * 0.85 &&
      box.max.y > 0.8 &&
      colliders.length < 48
    ) {
      colliders.push({
        minX: Number(box.min.x.toFixed(2)),
        maxX: Number(box.max.x.toFixed(2)),
        minY: Number(box.min.y.toFixed(2)),
        maxY: Number(box.max.y.toFixed(2)),
        minZ: Number(box.min.z.toFixed(2)),
        maxZ: Number(box.max.z.toFixed(2)),
      });
    }
  });

  // Dispose temporary parsed geometries to keep memory clean
  rootObject.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
    }
  });

  const warnings: string[] = [];
  if (meshes.length > maxParts) {
    warnings.push(`تم دمج وتحديد ${maxParts} قطعة رئيسية من أصل ${meshes.length} لضمان سرعة الأداء.`);
  }
  if (originalTriangles > maxTotalTris) {
    warnings.push(
      `تم تحسين المثلثات تلقائياً للهواتف (${originalTriangles.toLocaleString()} ← ${optimizedTriangles.toLocaleString()}).`
    );
  }

  const payload: Imported3DMapPayload = {
    sourceFormat: format,
    fileName: file.name,
    triangleCount: optimizedTriangles,
    optimizedForMobile: options.optimizeForMobile,
    scaleFactor,
    parts,
    colliders,
  };

  const previewGroup = buildImportedGroupFromPayload(payload);

  return {
    format,
    fileName: file.name,
    originalTriangles,
    optimizedTriangles,
    partCount: parts.length,
    colliderCount: colliders.length,
    compatible: parts.length > 0 && optimizedTriangles > 0,
    warnings,
    payload,
    previewGroup,
  };
}

export function buildImportedGroupFromPayload(payload: Imported3DMapPayload): THREE.Group {
  const group = new THREE.Group();
  for (const part of payload.parts) {
    if (!part.positions || part.positions.length < 9) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: part.colorHex || '#64748b',
      roughness: 0.72,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function createCustomMapFromImported3D(params: {
  name: string;
  ownerUid: string;
  ownerName: string;
  payload: Imported3DMapPayload;
  groundSize?: number;
}): CustomMapDef {
  const span = Math.max(110, Math.min(220, Math.round(params.groundSize ?? 150)));
  const half = Math.round(span * 0.36);
  return {
    id: `imp_${Date.now().toString(36)}`,
    name: params.name.trim().slice(0, 40) || params.payload.fileName.slice(0, 32),
    ownerUid: params.ownerUid,
    ownerName: params.ownerName,
    theme: 'city_day',
    groundSize: span,
    blueSpawn: { x: 0, z: half },
    redSpawn: { x: 0, z: -half },
    objects: [
      { id: 'imp_car_b', kind: 'car', x: 8, z: half - 8, rotY: 0, colorHex: '#3b82f6' },
      { id: 'imp_car_r', kind: 'car', x: -8, z: -half + 8, rotY: Math.PI, colorHex: '#ef4444' },
    ],
    importedModel: params.payload,
    updatedAtMs: Date.now(),
  };
}
