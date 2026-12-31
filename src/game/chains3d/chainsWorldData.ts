import { ChainsBiomeId } from '../types';

export interface ChainsBiomeDef {
  id: ChainsBiomeId;
  nameAr: string;
  minY: number;
  maxY: number;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  ambientHex: number;
  sunHex: number;
  accentHex: number;
}

export type ChainsPlatformMaterial =
  | 'grass'
  | 'wood'
  | 'rock'
  | 'crystal'
  | 'ice'
  | 'obsidian'
  | 'cloud'
  | 'castle'
  | 'bounce'
  | 'lava'
  | 'asphalt';

export interface ChainsPlatformDef {
  id: string;
  biome: ChainsBiomeId;
  x: number;
  y: number;
  z: number;
  w: number; // X width
  h: number; // Y thickness
  d: number; // Z depth
  material: ChainsPlatformMaterial;
  friction?: number; // 1.0 = normal, 0.1 = ice
  bounceVel?: number; // upward impulse on touch
  isHazard?: boolean; // lava / magma reset trigger
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  // Upgraded parkour mechanics
  rotSpeed?: number; // rad/s around Y axis (carries player angular velocity)
  collapseMode?: 'delayed_drop' | 'progressive_crumble';
  collapseDelaySec?: number;
  respawnDelaySec?: number;
  isBalanceBeam?: boolean;
  wallJumpable?: boolean;
  climbable?: boolean;
  ledgeGrabbable?: boolean; // default true for non-hazard platforms
}

export interface ChainsSwingAnchorDef {
  id: string;
  biome: ChainsBiomeId;
  kind: 'rope' | 'hanging_chain';
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  length: number;
  maxAngle: number;
  speed: number;
  phase: number;
  swingAxis: 'x' | 'z';
}

export interface ChainsRampDef {
  id: string;
  biome: ChainsBiomeId;
  x0: number;
  y0: number; // top surface Y at start
  z0: number;
  x1: number;
  y1: number; // top surface Y at end
  z1: number;
  width: number;
  thickness: number;
  material: ChainsPlatformMaterial;
  friction?: number;
  isSlideSlope?: boolean;
}

export type ChainsDestructibleMaterial =
  | 'wood_crate'
  | 'cracked_stone'
  | 'brittle_plank'
  | 'ruin_barrel';

export interface ChainsDestructibleDef {
  id: string;
  biome: ChainsBiomeId;
  x: number;
  y: number; // top surface Y
  z: number;
  w: number;
  h: number;
  d: number;
  material: ChainsDestructibleMaterial;
  mode: 'shatter_on_impact' | 'crumble_on_step';
  colorHex: number;
}

export interface ChainsWindZoneDef {
  id: string;
  biome: ChainsBiomeId;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  forceX: number;
  forceY: number;
  forceZ: number;
}

export interface ChainsSwingingObstacleDef {
  id: string;
  biome: ChainsBiomeId;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  armLength: number;
  radius: number;
  axis: 'x' | 'z';
  maxAngle: number;
  speed: number;
  phase: number;
}

export interface ChainsCheckpointDef {
  index: number;
  biome: ChainsBiomeId;
  labelAr: string;
  x: number;
  y: number; // floor surface Y where players spawn
  z: number;
  radius: number;
}

export type ChainsPropKind =
  | 'tree'
  | 'fallen_tree'
  | 'ruined_building'
  | 'broken_pillar'
  | 'collapsed_bridge_end'
  | 'rubble_pile'
  | 'crater_rim'
  | 'burning_wreck'
  | 'rock_spire'
  | 'crystal'
  | 'icicle'
  | 'lava_pillar'
  | 'island_cone'
  | 'castle_tower'
  | 'torch'
  | 'tunnel_arch'
  | 'suspension_bridge';

export interface ChainsPropDef {
  biome: ChainsBiomeId;
  kind: ChainsPropKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY?: number;
  tiltZ?: number;
  colorHex?: number;
}

export interface ChainsRelicDef {
  id: string;
  biome: ChainsBiomeId;
  nameAr: string;
  x: number;
  y: number;
  z: number;
  colorHex: number;
}

export interface ChainsWorldLayout {
  biomes: ChainsBiomeDef[];
  platforms: ChainsPlatformDef[];
  ramps: ChainsRampDef[];
  destructibles: ChainsDestructibleDef[];
  windZones: ChainsWindZoneDef[];
  obstacles: ChainsSwingingObstacleDef[];
  checkpoints: ChainsCheckpointDef[];
  swingAnchors: ChainsSwingAnchorDef[];
  props: ChainsPropDef[];
  relics: ChainsRelicDef[];
  summitY: number;
}

export const CHAINS_BIOMES: ChainsBiomeDef[] = [
  {
    id: 'forest',
    nameAr: 'الغابة المنكوبة والأنقاض',
    minY: -30,
    maxY: 36,
    skyHex: 0x6b7c6e,
    fogHex: 0x525e57,
    fogDensity: 0.0085,
    ambientHex: 0xb7c9a8,
    sunHex: 0xffe4b5,
    accentHex: 0x84cc16,
  },
  {
    id: 'mountains',
    nameAr: 'الجبال المنهارة والجسور المحطمة',
    minY: 36,
    maxY: 74,
    skyHex: 0x475569,
    fogHex: 0x64748b,
    fogDensity: 0.0076,
    ambientHex: 0xcbd5e1,
    sunHex: 0xfed7aa,
    accentHex: 0xf59e0b,
  },
  {
    id: 'caves',
    nameAr: 'الكهوف المتصدعة',
    minY: 74,
    maxY: 112,
    skyHex: 0x0f172a,
    fogHex: 0x1e1b4b,
    fogDensity: 0.0105,
    ambientHex: 0x67e8f9,
    sunHex: 0xbae6fd,
    accentHex: 0x38bdf8,
  },
  {
    id: 'ice',
    nameAr: 'الأنهار الجليدية المتشققة',
    minY: 112,
    maxY: 150,
    skyHex: 0x93c5fd,
    fogHex: 0xcbd5e1,
    fogDensity: 0.0078,
    ambientHex: 0xe0f2fe,
    sunHex: 0xf8fafc,
    accentHex: 0x7dd3fc,
  },
  {
    id: 'volcano',
    nameAr: 'فوهة البركان والدمار المنصهر',
    minY: 150,
    maxY: 190,
    skyHex: 0x260c08,
    fogHex: 0x431407,
    fogDensity: 0.0092,
    ambientHex: 0xfb923c,
    sunHex: 0xfde047,
    accentHex: 0xf97316,
  },
  {
    id: 'sky_islands',
    nameAr: 'الجزر السماوية المحطمة',
    minY: 190,
    maxY: 232,
    skyHex: 0x334155,
    fogHex: 0xd6bfa8,
    fogDensity: 0.0058,
    ambientHex: 0xfde68a,
    sunHex: 0xfffbeb,
    accentHex: 0xfbbf24,
  },
  {
    id: 'castle',
    nameAr: 'القلعة النهائية المدمرة',
    minY: 232,
    maxY: 340,
    skyHex: 0x18132b,
    fogHex: 0x2e1f47,
    fogDensity: 0.0062,
    ambientHex: 0xe9d5ff,
    sunHex: 0xfef08a,
    accentHex: 0xeab308,
  },
];

export function getBiomeForY(y: number): ChainsBiomeDef {
  for (let i = CHAINS_BIOMES.length - 1; i >= 0; i--) {
    if (y >= CHAINS_BIOMES[i].minY) return CHAINS_BIOMES[i];
  }
  return CHAINS_BIOMES[0];
}

export function buildChainsWorldLayout(): ChainsWorldLayout {
  const platforms: ChainsPlatformDef[] = [];
  const ramps: ChainsRampDef[] = [];
  const destructibles: ChainsDestructibleDef[] = [];
  const windZones: ChainsWindZoneDef[] = [];
  const obstacles: ChainsSwingingObstacleDef[] = [];
  const checkpoints: ChainsCheckpointDef[] = [];
  const props: ChainsPropDef[] = [];
  const relics: ChainsRelicDef[] = [];

  const addPlat = (
    id: string,
    biome: ChainsBiomeId,
    x: number,
    yTop: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: ChainsPlatformMaterial,
    extra: Partial<ChainsPlatformDef> = {}
  ) => {
    platforms.push({
      id,
      biome,
      x,
      y: yTop - h * 0.5,
      z,
      w,
      h,
      d,
      material,
      ...extra,
    });
  };

  const addRamp = (
    id: string,
    biome: ChainsBiomeId,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    width: number,
    material: ChainsPlatformMaterial,
    extra: Partial<ChainsRampDef> = {}
  ) => {
    ramps.push({
      id,
      biome,
      x0,
      y0,
      z0,
      x1,
      y1,
      z1,
      width,
      thickness: 0.95,
      material,
      ...extra,
    });
  };

  const addBreak = (
    id: string,
    biome: ChainsBiomeId,
    x: number,
    yTop: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: ChainsDestructibleDef['material'],
    mode: ChainsDestructibleDef['mode'] = 'shatter_on_impact'
  ) => {
    const colorMap: Record<ChainsDestructibleDef['material'], number> = {
      wood_crate: 0xa16207,
      cracked_stone: 0x64748b,
      brittle_plank: 0x78350f,
      ruin_barrel: 0x991b1b,
    };
    destructibles.push({
      id,
      biome,
      x,
      y: yTop,
      z,
      w,
      h,
      d,
      material,
      mode,
      colorHex: colorMap[material],
    });
  };

  // ============================================================================
  // BIOME 1: الغابة المنكوبة والأنقاض (FOREST RUINS) y: 0 -> 36
  // ============================================================================
  addPlat('f_start_plaza', 'forest', 0, 0, 0, 18, 2.4, 18, 'asphalt');
  checkpoints.push({
    index: 0,
    biome: 'forest',
    labelAr: 'بداية الكارثة — الطريق المحطم',
    x: 0,
    y: 0,
    z: 3.5,
    radius: 3.8,
  });

  // Destroyed perimeter buildings, craters, fallen charred trees & rubble around spawn
  props.push(
    { biome: 'forest', kind: 'ruined_building', x: -8.5, y: 0, z: -6.5, scale: 1.35, rotY: 0.2 },
    { biome: 'forest', kind: 'ruined_building', x: 8.6, y: 0, z: -4.2, scale: 1.25, rotY: -0.4 },
    { biome: 'forest', kind: 'fallen_tree', x: -6.2, y: 0.3, z: 4.5, scale: 1.25, rotY: 0.85 },
    { biome: 'forest', kind: 'burning_wreck', x: 6.4, y: 0, z: 4.8, scale: 1.1, rotY: 0.5 },
    { biome: 'forest', kind: 'crater_rim', x: -3.2, y: 0, z: -5.5, scale: 1.15 },
    { biome: 'forest', kind: 'rubble_pile', x: 4.8, y: 0, z: -7.5, scale: 1.1 },
    { biome: 'forest', kind: 'tree', x: -11.5, y: 0, z: 1.5, scale: 1.2 }
  );
  addBreak('f_brk_spawn_1', 'forest', -2.8, 1.35, -3.5, 1.35, 1.35, 1.35, 'wood_crate');
  addBreak('f_brk_spawn_2', 'forest', 3.1, 1.35, -3.8, 1.35, 1.35, 1.35, 'ruin_barrel');

  // Cracked broken highway segment leading outward
  addPlat('f_hwy_1', 'forest', 0, 0.8, -14.5, 8.2, 1.5, 9.0, 'asphalt');
  addPlat('f_hwy_2', 'forest', 1.8, 1.8, -24.5, 7.6, 1.5, 8.2, 'asphalt');
  props.push(
    { biome: 'forest', kind: 'collapsed_bridge_end', x: -3.8, y: 1.8, z: -24.5, scale: 1.15, rotY: 0.25 },
    { biome: 'forest', kind: 'rubble_pile', x: 4.2, y: 1.8, z: -26.5, scale: 1.0 }
  );
  addBreak('f_brk_hwy_1', 'forest', 1.8, 2.95, -24.0, 1.3, 1.15, 1.3, 'wood_crate');

  // Fallen giant tree bridge & wide rubble terrace
  addPlat('f_log_bridge', 'forest', 5.4, 3.0, -33.2, 4.2, 1.0, 8.0, 'wood');
  addPlat('f_terrace_ruin', 'forest', 10.6, 4.3, -40.2, 9.2, 1.5, 8.6, 'rock');
  props.push(
    { biome: 'forest', kind: 'ruined_building', x: 14.2, y: 4.3, z: -42.5, scale: 1.3, rotY: -0.6 },
    { biome: 'forest', kind: 'fallen_tree', x: 7.4, y: 4.5, z: -38.5, scale: 1.15, rotY: -0.45 },
    { biome: 'forest', kind: 'crater_rim', x: 10.2, y: 4.3, z: -40.0, scale: 1.0 }
  );

  // Smooth collapsed overpass RAMP climbing y=4.3 -> 11.4 (replaces old forest vine ladder!)
  addRamp('f_overpass_ramp_1', 'forest', 10.6, 4.3, -44.2, 10.6, 11.4, -58.8, 4.8, 'asphalt');
  addBreak('f_brk_ramp1', 'forest', 10.6, 8.9, -51.5, 1.4, 1.2, 1.4, 'wood_crate');

  addPlat('f_canopy_ruin_1', 'forest', 10.6, 11.4, -63.4, 8.2, 1.5, 8.0, 'rock');
  // Branching Alternate Path: Left = fragile plank shortcut, Right = solid moving girder
  addPlat('f_left_solid_1', 'forest', 2.4, 13.0, -64.0, 5.2, 1.1, 4.8, 'wood');
  addPlat('f_left_under_safety', 'forest', -3.6, 11.8, -64.0, 5.8, 1.1, 5.4, 'rock');
  addBreak('f_brk_plank_1', 'forest', -3.6, 14.2, -64.0, 4.2, 0.7, 3.4, 'brittle_plank', 'crumble_on_step');
  addPlat('f_right_girder_move', 'forest', 10.6, 13.4, -71.8, 4.8, 1.0, 5.2, 'asphalt', {
    moveAxis: 'x',
    moveAmp: 2.6,
    moveSpeed: 1.15,
    movePhase: 0,
  });
  addPlat('f_canopy_merge', 'forest', 3.2, 15.2, -77.6, 9.4, 1.5, 7.6, 'grass');
  addRamp('f_forest_hill_ramp', 'forest', 0.2, 15.2, -80.8, -6.4, 18.2, -91.4, 5.0, 'rock');
  addPlat('f_cp1_deck', 'forest', -8.4, 18.2, -96.5, 10.8, 1.8, 10.0, 'asphalt');
  props.push(
    { biome: 'forest', kind: 'ruined_building', x: -12.6, y: 18.2, z: -99.5, scale: 1.35, rotY: 0.4 },
    { biome: 'forest', kind: 'burning_wreck', x: -4.2, y: 18.2, z: -94.0, scale: 1.0, rotY: 1.2 },
    { biome: 'forest', kind: 'broken_pillar', x: -11.5, y: 18.2, z: -92.5, scale: 1.2 }
  );
  checkpoints.push({
    index: 1,
    biome: 'forest',
    labelAr: 'نقطة الحفظ 1 — جسر الغابة المنهار',
    x: -8.4,
    y: 18.2,
    z: -96.5,
    radius: 3.6,
  });

  // Forest Upper Shattered Sector y: 18.2 -> 34.4
  addPlat('f_step_crater1', 'forest', -8.4, 19.8, -105.0, 5.6, 1.2, 5.4, 'rock');
  addPlat('f_step_crater2', 'forest', -13.6, 21.4, -110.8, 5.6, 1.2, 5.4, 'wood');
  addPlat('f_bounce_ruin1', 'forest', -13.6, 22.8, -117.4, 4.6, 1.1, 4.6, 'bounce', { bounceVel: 15.2 });
  addPlat('f_upper_plaza', 'forest', -13.6, 27.0, -124.8, 8.6, 1.6, 8.2, 'asphalt');
  addBreak('f_brk_upper1', 'forest', -15.4, 28.2, -125.0, 1.4, 1.2, 1.4, 'ruin_barrel');
  addBreak('f_brk_upper2', 'forest', -11.8, 28.2, -125.0, 1.4, 1.2, 1.4, 'wood_crate');

  addRamp('f_forest_exit_ramp', 'forest', -13.6, 27.0, -128.4, -13.6, 34.4, -142.8, 5.2, 'rock');
  addPlat('f_cp2_deck', 'forest', -13.6, 34.4, -147.8, 10.6, 1.8, 9.6, 'rock');
  props.push(
    { biome: 'forest', kind: 'fallen_tree', x: -17.2, y: 34.6, z: -146.5, scale: 1.25, rotY: 1.0 },
    { biome: 'forest', kind: 'broken_pillar', x: -9.5, y: 34.4, z: -150.2, scale: 1.4 },
    { biome: 'forest', kind: 'rubble_pile', x: -16.5, y: 34.4, z: -151.0, scale: 1.3 }
  );
  checkpoints.push({
    index: 2,
    biome: 'forest',
    labelAr: 'نقطة الحفظ 2 — أطلال سفح الجبل',
    x: -13.6,
    y: 34.4,
    z: -147.8,
    radius: 3.6,
  });

  // ============================================================================
  // BIOME 2: الجبال المنهارة والجسور المحطمة (BROKEN MOUNTAINS) y: 36 -> 74
  // ============================================================================
  addPlat('m_ledge_1', 'mountains', -13.6, 36.0, -156.0, 6.4, 1.4, 5.8, 'rock');
  addPlat('m_broken_viaduct_a', 'mountains', -7.2, 37.6, -159.4, 7.6, 1.2, 4.4, 'asphalt');
  addPlat('m_broken_viaduct_b', 'mountains', 1.6, 39.2, -159.4, 7.8, 1.2, 3.8, 'asphalt');
  windZones.push({
    id: 'm_gust_1',
    biome: 'mountains',
    x: 1.6,
    y: 41.4,
    z: -159.4,
    w: 7.4,
    h: 5.0,
    d: 6.0,
    forceX: 0,
    forceY: 0,
    forceZ: -3.2,
  });
  props.push(
    { biome: 'mountains', kind: 'collapsed_bridge_end', x: -2.8, y: 39.2, z: -162.8, scale: 1.4, rotY: 0.1 },
    { biome: 'mountains', kind: 'rock_spire', x: 6.8, y: 39.2, z: -164.0, scale: 1.8 }
  );

  addPlat('m_cliff_hub1', 'mountains', 10.2, 40.8, -159.4, 8.8, 1.6, 8.4, 'rock');
  addBreak('m_brk_hub1', 'mountains', 10.2, 42.1, -159.4, 1.5, 1.3, 1.5, 'cracked_stone');

  // Mountain Ascent Ramp y=40.8 -> 49.4 (replaces old mountain ladder)
  addRamp('m_gorge_ramp_1', 'mountains', 10.2, 40.8, -163.2, 10.2, 49.4, -179.6, 5.0, 'rock');
  addPlat('m_ridge_plat1', 'mountains', 10.2, 49.4, -184.4, 8.4, 1.5, 8.0, 'rock');
  addPlat('m_cp3_deck', 'mountains', 3.4, 51.6, -189.2, 10.4, 1.8, 9.6, 'rock');
  props.push(
    { biome: 'mountains', kind: 'ruined_building', x: 7.2, y: 51.6, z: -192.6, scale: 1.3, rotY: -0.7 },
    { biome: 'mountains', kind: 'broken_pillar', x: -0.4, y: 51.6, z: -186.2, scale: 1.5 },
    { biome: 'mountains', kind: 'rubble_pile', x: 4.5, y: 51.6, z: -193.0, scale: 1.25 }
  );
  checkpoints.push({
    index: 3,
    biome: 'mountains',
    labelAr: 'نقطة الحفظ 3 — المعبر الجبلي المدمّر',
    x: 3.4,
    y: 51.6,
    z: -189.2,
    radius: 3.6,
  });

  // Upper Mountain Viaduct + Pendulums + Alternate Paths y: 51.6 -> 70.2
  addPlat('m_move_elev', 'mountains', -4.2, 53.4, -189.2, 5.2, 1.1, 4.8, 'rock', {
    moveAxis: 'y',
    moveAmp: 1.5,
    moveSpeed: 1.35,
    movePhase: 0.2,
  });
  addPlat('m_wreck_bridge', 'mountains', -11.4, 55.6, -189.2, 7.6, 1.1, 3.6, 'asphalt');
  obstacles.push({
    id: 'm_pend_1',
    biome: 'mountains',
    pivotX: -11.4,
    pivotY: 61.5,
    pivotZ: -189.2,
    armLength: 4.6,
    radius: 0.9,
    axis: 'z',
    maxAngle: 0.72,
    speed: 1.85,
    phase: 0,
  });
  addPlat('m_turn_landing', 'mountains', -19.2, 57.4, -189.2, 8.2, 1.5, 8.0, 'rock');
  addBreak('m_brk_slab_m1', 'mountains', -19.2, 58.6, -189.2, 1.6, 1.2, 1.6, 'cracked_stone');

  addRamp('m_summit_ramp_2', 'mountains', -19.2, 57.4, -185.6, -19.2, 65.4, -170.2, 5.2, 'asphalt');
  addPlat('m_upper_bridge_m', 'mountains', -19.2, 65.4, -165.4, 7.8, 1.4, 7.4, 'rock');
  addPlat('m_move_x_m', 'mountains', -19.2, 67.4, -157.4, 5.0, 1.0, 5.0, 'wood', {
    moveAxis: 'x',
    moveAmp: 2.3,
    moveSpeed: 1.3,
    movePhase: 1.0,
  });
  addPlat('m_cp4_deck', 'mountains', -19.2, 70.2, -148.8, 10.8, 1.8, 10.0, 'rock');
  props.push(
    { biome: 'mountains', kind: 'collapsed_bridge_end', x: -23.6, y: 70.2, z: -151.0, scale: 1.5, rotY: 1.1 },
    { biome: 'mountains', kind: 'burning_wreck', x: -15.4, y: 70.2, z: -146.0, scale: 1.15, rotY: -0.3 },
    { biome: 'mountains', kind: 'rock_spire', x: -22.5, y: 70.2, z: -144.8, scale: 1.7 }
  );
  checkpoints.push({
    index: 4,
    biome: 'mountains',
    labelAr: 'نقطة الحفظ 4 — حافة الفالق الجبلي',
    x: -19.2,
    y: 70.2,
    z: -148.8,
    radius: 3.6,
  });

  // ============================================================================
  // BIOME 3: الكهوف المتصدعة (SHATTERED CAVES) y: 74 -> 112
  // ============================================================================
  addPlat('c_mouth', 'caves', -13.2, 72.0, -143.4, 7.8, 1.5, 7.2, 'crystal');
  addPlat('c_pillar_a', 'caves', -6.8, 73.8, -138.8, 5.6, 1.4, 5.6, 'rock');
  addPlat('c_pillar_b', 'caves', -0.4, 75.6, -134.8, 5.6, 1.4, 5.6, 'crystal');
  addBreak('c_brk_1', 'caves', -0.4, 76.9, -134.8, 1.5, 1.3, 1.5, 'cracked_stone');

  addPlat('c_catwalk_1', 'caves', 6.8, 77.2, -134.8, 8.0, 1.0, 3.8, 'wood');
  addBreak('c_brk_plank_c', 'caves', 6.8, 78.2, -134.8, 2.8, 0.7, 3.4, 'brittle_plank', 'crumble_on_step');
  addPlat('c_catwalk_under', 'caves', 6.8, 75.8, -134.8, 8.0, 0.9, 5.6, 'rock'); // Safe collapse floor underneath!

  addPlat('c_hub_mid', 'caves', 14.4, 79.0, -134.8, 8.8, 1.6, 8.4, 'rock');
  addRamp('c_crystal_ramp_1', 'caves', 14.4, 79.0, -131.0, 14.4, 87.6, -114.6, 5.0, 'crystal');
  addPlat('c_cp5_deck', 'caves', 14.4, 89.6, -108.4, 10.6, 1.8, 9.8, 'crystal');
  props.push(
    { biome: 'caves', kind: 'crystal', x: 18.6, y: 89.6, z: -105.0, scale: 1.6, colorHex: 0x38bdf8 },
    { biome: 'caves', kind: 'crystal', x: 10.2, y: 89.6, z: -111.5, scale: 1.4, colorHex: 0xa855f7 },
    { biome: 'caves', kind: 'broken_pillar', x: 11.2, y: 89.6, z: -105.2, scale: 1.3 },
    { biome: 'caves', kind: 'torch', x: 17.5, y: 89.6, z: -111.5, scale: 1.1 }
  );
  checkpoints.push({
    index: 5,
    biome: 'caves',
    labelAr: 'نقطة الحفظ 5 — دهليز الكريستال المتصدع',
    x: 14.4,
    y: 89.6,
    z: -108.4,
    radius: 3.6,
  });

  // Lower-to-Upper Cave Chambers y: 89.6 -> 108.4
  addPlat('c_move_z', 'caves', 14.4, 91.4, -100.2, 5.4, 1.1, 5.4, 'crystal', {
    moveAxis: 'z',
    moveAmp: 2.0,
    moveSpeed: 1.35,
    movePhase: 0.5,
  });
  addPlat('c_step_chasm', 'caves', 14.4, 93.4, -92.0, 6.8, 1.3, 6.2, 'rock');
  addPlat('c_bounce_mushroom', 'caves', 19.6, 94.8, -87.0, 4.8, 1.0, 4.8, 'bounce', { bounceVel: 15.8 });
  addPlat('c_upper_ledge', 'caves', 19.6, 99.0, -79.4, 8.2, 1.6, 7.8, 'rock');
  addBreak('c_brk_crate_c', 'caves', 19.6, 100.3, -79.4, 1.5, 1.3, 1.5, 'wood_crate');

  addRamp('c_exit_ramp', 'caves', 17.2, 99.0, -75.8, 11.8, 106.4, -61.8, 5.2, 'crystal');
  addPlat('c_cp6_deck', 'caves', 9.6, 108.4, -55.8, 10.6, 1.8, 10.0, 'crystal');
  props.push(
    { biome: 'caves', kind: 'rubble_pile', x: 6.2, y: 108.4, z: -52.5, scale: 1.3 },
    { biome: 'caves', kind: 'crystal', x: 13.8, y: 108.4, z: -58.5, scale: 1.7, colorHex: 0x22d3ee },
    { biome: 'caves', kind: 'ruined_building', x: 5.5, y: 108.4, z: -59.2, scale: 1.15, rotY: 0.6 }
  );
  checkpoints.push({
    index: 6,
    biome: 'caves',
    labelAr: 'نقطة الحفظ 6 — مخرج الكهوف المنهار',
    x: 9.6,
    y: 108.4,
    z: -55.8,
    radius: 3.6,
  });

  // ============================================================================
  // BIOME 4: الأنهار الجليدية المتشققة (FRACTURED GLACIER) y: 112 -> 150
  // ============================================================================
  addPlat('i_floe_1', 'ice', 2.8, 110.2, -55.8, 6.8, 1.2, 5.6, 'ice', { friction: 0.16 });
  addPlat('i_floe_2', 'ice', -4.2, 112.0, -55.8, 6.8, 1.2, 5.0, 'ice', { friction: 0.14 });
  addPlat('i_rock_anchor1', 'ice', -11.2, 113.8, -55.8, 7.6, 1.5, 6.8, 'rock');
  addBreak('i_brk_ice1', 'ice', -11.2, 115.0, -55.8, 1.5, 1.2, 1.5, 'ruin_barrel');

  addPlat('i_bridge_blizz', 'ice', -11.2, 115.6, -47.8, 4.8, 1.1, 7.6, 'ice', { friction: 0.15 });
  windZones.push({
    id: 'i_blizz_1',
    biome: 'ice',
    x: -11.2,
    y: 118.0,
    z: -47.8,
    w: 5.6,
    h: 5.0,
    d: 7.2,
    forceX: 3.2,
    forceY: 0,
    forceZ: 0,
  });
  addPlat('i_tower_base', 'ice', -11.2, 117.4, -39.6, 8.6, 1.6, 8.2, 'ice', { friction: 0.42 });

  // Glacial Ramp y=117.4 -> 125.8 (replaces old ice ladder)
  addRamp('i_glacier_ramp_1', 'ice', -11.2, 117.4, -35.8, -11.2, 125.8, -19.2, 5.2, 'ice', {
    friction: 0.32,
  });
  addPlat('i_cp7_deck', 'ice', -11.2, 127.8, -12.8, 10.8, 1.8, 10.0, 'ice', { friction: 0.58 });
  props.push(
    { biome: 'ice', kind: 'icicle', x: -15.4, y: 127.8, z: -10.0, scale: 1.5 },
    { biome: 'ice', kind: 'ruined_building', x: -7.2, y: 127.8, z: -15.6, scale: 1.2, rotY: -0.5 },
    { biome: 'ice', kind: 'rubble_pile', x: -14.8, y: 127.8, z: -16.2, scale: 1.3 }
  );
  checkpoints.push({
    index: 7,
    biome: 'ice',
    labelAr: 'نقطة الحفظ 7 — الهضبة الجليدية المتصدعة',
    x: -11.2,
    y: 127.8,
    z: -12.8,
    radius: 3.6,
  });

  // Upper Glacier Ruins y: 127.8 -> 146.6
  addPlat('i_move_x_floe', 'ice', -11.2, 129.6, -4.6, 5.6, 1.1, 5.2, 'ice', {
    friction: 0.25,
    moveAxis: 'x',
    moveAmp: 2.5,
    moveSpeed: 1.35,
    movePhase: 0.3,
  });
  addPlat('i_island_mid', 'ice', -11.2, 131.6, 3.8, 7.6, 1.4, 6.8, 'rock');
  addPlat('i_bridge_cracked', 'ice', -5.2, 133.4, 9.2, 6.2, 1.1, 5.0, 'ice', { friction: 0.18 });
  addBreak('i_brk_ice_bridge', 'ice', -5.2, 134.5, 9.2, 2.2, 0.9, 2.2, 'cracked_stone');
  addPlat('i_plateau_b', 'ice', 1.6, 135.4, 13.6, 7.8, 1.5, 7.4, 'rock');
  addRamp('i_glacier_ramp_2', 'ice', 1.6, 135.4, 17.0, 1.6, 144.4, 34.0, 5.2, 'rock');
  addPlat('i_cp8_deck', 'ice', 1.6, 146.6, 40.6, 11.0, 1.8, 10.2, 'ice', { friction: 0.55 });
  props.push(
    { biome: 'ice', kind: 'collapsed_bridge_end', x: -3.2, y: 146.6, z: 43.2, scale: 1.4, rotY: 0.4 },
    { biome: 'ice', kind: 'icicle', x: 5.8, y: 146.6, z: 43.5, scale: 1.6 },
    { biome: 'ice', kind: 'broken_pillar', x: 5.2, y: 146.6, z: 37.5, scale: 1.4 }
  );
  checkpoints.push({
    index: 8,
    biome: 'ice',
    labelAr: 'نقطة الحفظ 8 — حافة النهر الجليدي',
    x: 1.6,
    y: 146.6,
    z: 40.6,
    radius: 3.6,
  });

  // ============================================================================
  // BIOME 5: فوهة البركان والدمار المنصهر (VOLCANO CALDERA) y: 150 -> 190
  // ============================================================================
  addPlat('v_step_1', 'volcano', 8.4, 148.4, 40.6, 6.4, 1.4, 5.8, 'obsidian');
  addPlat('v_lava_pool', 'volcano', 16.4, 149.2, 44.6, 13.0, 0.9, 12.0, 'lava', { isHazard: true });
  addPlat('v_basalt_1', 'volcano', 13.6, 150.4, 42.2, 4.6, 1.3, 4.6, 'obsidian');
  addPlat('v_basalt_2', 'volcano', 18.8, 152.0, 46.8, 4.6, 1.3, 4.6, 'obsidian');
  addPlat('v_geyser_1', 'volcano', 18.8, 153.6, 52.6, 4.6, 1.1, 4.6, 'bounce', { bounceVel: 16.4 });
  props.push(
    { biome: 'volcano', kind: 'lava_pillar', x: 11.4, y: 149.6, z: 49.4, scale: 1.5 },
    { biome: 'volcano', kind: 'lava_pillar', x: 22.0, y: 149.6, z: 40.2, scale: 1.6 }
  );

  addPlat('v_ledge_upper', 'volcano', 18.8, 158.6, 59.4, 8.8, 1.6, 8.0, 'obsidian');
  addBreak('v_brk_1', 'volcano', 18.8, 159.9, 59.4, 1.6, 1.3, 1.6, 'cracked_stone');
  addPlat('v_ferry_x', 'volcano', 11.2, 160.4, 59.4, 5.2, 1.1, 4.8, 'obsidian', {
    moveAxis: 'x',
    moveAmp: 2.4,
    moveSpeed: 1.5,
    movePhase: 0.7,
  });
  addPlat('v_pend_bridge', 'volcano', 3.4, 162.4, 59.4, 7.6, 1.1, 3.8, 'obsidian');
  obstacles.push({
    id: 'v_pend_fire',
    biome: 'volcano',
    pivotX: 3.4,
    pivotY: 168.0,
    pivotZ: 59.4,
    armLength: 4.5,
    radius: 0.92,
    axis: 'z',
    maxAngle: 0.75,
    speed: 2.1,
    phase: 0.4,
  });

  addPlat('v_crater_edge', 'volcano', -4.2, 164.4, 59.4, 8.4, 1.5, 8.0, 'obsidian');
  addPlat('v_cp9_deck', 'volcano', -4.2, 167.2, 50.8, 10.8, 1.8, 9.8, 'obsidian');
  props.push(
    { biome: 'volcano', kind: 'burning_wreck', x: -8.0, y: 167.2, z: 47.6, scale: 1.25, rotY: 0.8 },
    { biome: 'volcano', kind: 'crater_rim', x: -0.6, y: 167.2, z: 53.5, scale: 1.2 },
    { biome: 'volcano', kind: 'torch', x: -7.5, y: 167.2, z: 53.8, scale: 1.2 }
  );
  checkpoints.push({
    index: 9,
    biome: 'volcano',
    labelAr: 'نقطة الحفظ 9 — جسر الحمم المشتعل',
    x: -4.2,
    y: 167.2,
    z: 50.8,
    radius: 3.6,
  });

  // Upper Volcano Slope y: 167.2 -> 186.4
  addRamp('v_obsidian_ramp_1', 'volcano', -4.2, 167.2, 46.2, -4.2, 176.0, 29.8, 5.2, 'obsidian');
  addPlat('v_caldera_balcony', 'volcano', -4.2, 176.0, 23.8, 8.4, 1.5, 8.2, 'obsidian');
  addPlat('v_crumble_span_a', 'volcano', 2.4, 178.0, 20.6, 5.8, 1.0, 4.8, 'rock');
  addBreak('v_brk_span_1', 'volcano', 2.4, 179.1, 20.6, 2.0, 0.9, 2.0, 'ruin_barrel');
  addPlat('v_crumble_span_b', 'volcano', 9.0, 180.0, 17.6, 6.2, 1.2, 5.4, 'obsidian');
  addRamp('v_caldera_ramp_2', 'volcano', 9.0, 180.0, 15.0, 9.0, 185.6, 3.6, 5.2, 'obsidian');
  addPlat('v_cp10_deck', 'volcano', 9.0, 186.4, -3.2, 11.0, 1.8, 10.2, 'obsidian');
  props.push(
    { biome: 'volcano', kind: 'ruined_building', x: 13.0, y: 186.4, z: -6.5, scale: 1.3, rotY: -0.4 },
    { biome: 'volcano', kind: 'lava_pillar', x: 4.5, y: 186.4, z: -6.8, scale: 1.5 },
    { biome: 'volcano', kind: 'burning_wreck', x: 5.2, y: 186.4, z: 0.4, scale: 1.1, rotY: 1.3 }
  );
  checkpoints.push({
    index: 10,
    biome: 'volcano',
    labelAr: 'نقطة الحفظ 10 — قمة فوهة البركان',
    x: 9.0,
    y: 186.4,
    z: -3.2,
    radius: 3.6,
  });

  // ============================================================================
  // BIOME 6: الجزر السماوية المحطمة (SHATTERED SKY ISLANDS) y: 190 -> 232
  // ============================================================================
  addPlat('s_isle_1', 'sky_islands', 2.4, 188.4, -7.8, 7.2, 1.4, 6.8, 'grass');
  props.push(
    { biome: 'sky_islands', kind: 'island_cone', x: 2.4, y: 187.0, z: -7.8, scale: 1.6 },
    { biome: 'sky_islands', kind: 'fallen_tree', x: 0.6, y: 188.5, z: -8.2, scale: 1.0, rotY: 0.5 }
  );
  addPlat('s_cloud_elev1', 'sky_islands', -4.6, 190.4, -10.8, 5.2, 1.0, 5.0, 'cloud', {
    moveAxis: 'y',
    moveAmp: 1.5,
    moveSpeed: 1.4,
    movePhase: 0.2,
  });
  addPlat('s_isle_2', 'sky_islands', -11.4, 192.8, -13.8, 8.2, 1.5, 7.6, 'grass');
  props.push({ biome: 'sky_islands', kind: 'island_cone', x: -11.4, y: 191.3, z: -13.8, scale: 1.8 });
  addPlat('s_bounce_pad1', 'sky_islands', -11.4, 194.6, -20.2, 4.8, 1.0, 4.8, 'bounce', { bounceVel: 16.4 });
  addPlat('s_isle_3', 'sky_islands', -11.4, 199.6, -26.8, 8.2, 1.5, 7.8, 'grass');
  props.push(
    { biome: 'sky_islands', kind: 'island_cone', x: -11.4, y: 198.1, z: -26.8, scale: 1.8 },
    { biome: 'sky_islands', kind: 'broken_pillar', x: -14.2, y: 199.6, z: -29.2, scale: 1.3 }
  );

  addRamp('s_sky_ramp_1', 'sky_islands', -11.4, 199.6, -30.4, -11.4, 206.8, -44.6, 5.0, 'wood');
  addPlat('s_cp11_deck', 'sky_islands', -11.4, 208.4, -50.6, 10.6, 1.8, 9.6, 'grass');
  props.push(
    { biome: 'sky_islands', kind: 'island_cone', x: -11.4, y: 206.6, z: -50.6, scale: 2.2 },
    { biome: 'sky_islands', kind: 'ruined_building', x: -15.2, y: 208.4, z: -53.2, scale: 1.2, rotY: 0.5 },
    { biome: 'sky_islands', kind: 'rubble_pile', x: -7.5, y: 208.4, z: -48.0, scale: 1.2 }
  );
  checkpoints.push({
    index: 11,
    biome: 'sky_islands',
    labelAr: 'نقطة الحفظ 11 — الجزيرة السماوية المنهارة',
    x: -11.4,
    y: 208.4,
    z: -50.6,
    radius: 3.6,
  });

  // Sky Islands Upper Span y: 208.4 -> 228.4
  addPlat('s_beam_wind', 'sky_islands', -4.2, 210.4, -50.6, 7.8, 1.0, 3.4, 'wood');
  windZones.push({
    id: 's_wind_1',
    biome: 'sky_islands',
    x: -4.2,
    y: 212.6,
    z: -50.6,
    w: 7.0,
    h: 5.0,
    d: 6.0,
    forceX: 0,
    forceY: 0,
    forceZ: 3.0,
  });
  addPlat('s_cloud_ferry_2', 'sky_islands', 3.4, 212.4, -50.6, 5.4, 1.1, 5.2, 'cloud', {
    moveAxis: 'z',
    moveAmp: 2.3,
    moveSpeed: 1.4,
    movePhase: 0.9,
  });
  addPlat('s_isle_4', 'sky_islands', 10.8, 214.6, -50.6, 8.2, 1.5, 7.8, 'rock');
  addBreak('s_brk_1', 'sky_islands', 10.8, 215.9, -50.6, 1.6, 1.3, 1.6, 'wood_crate');

  addRamp('s_sky_ramp_2', 'sky_islands', 10.8, 214.6, -54.0, 10.8, 222.8, -69.6, 5.0, 'rock');
  addPlat('s_cloud_bridge', 'sky_islands', 5.2, 224.8, -74.6, 6.4, 1.1, 5.4, 'cloud');
  addPlat('s_cp12_deck', 'sky_islands', -2.0, 228.0, -80.4, 11.4, 1.8, 10.6, 'grass');
  props.push(
    { biome: 'sky_islands', kind: 'island_cone', x: -2.0, y: 226.2, z: -80.4, scale: 2.3 },
    { biome: 'sky_islands', kind: 'collapsed_bridge_end', x: 2.6, y: 228.0, z: -83.8, scale: 1.35, rotY: -0.4 },
    { biome: 'sky_islands', kind: 'burning_wreck', x: -5.8, y: 228.0, z: -77.6, scale: 1.05, rotY: 0.7 }
  );
  checkpoints.push({
    index: 12,
    biome: 'sky_islands',
    labelAr: 'نقطة الحفظ 12 — بوابة القلعة السماوية',
    x: -2.0,
    y: 228.0,
    z: -80.4,
    radius: 3.8,
  });

  // ============================================================================
  // BIOME 7: القلعة النهائية المدمرة (FINAL SHATTERED CITADEL) y: 232 -> 276
  // ============================================================================
  addPlat('k_drawbridge_1', 'castle', -2.0, 229.8, -88.8, 5.8, 1.1, 7.6, 'wood');
  addBreak('k_brk_barricade1', 'castle', -2.0, 231.0, -88.8, 1.6, 1.2, 1.6, 'wood_crate');
  addPlat('k_courtyard_main', 'castle', -2.0, 231.8, -98.4, 13.0, 1.8, 11.6, 'castle');
  props.push(
    { biome: 'castle', kind: 'castle_tower', x: -7.5, y: 231.8, z: -103.0, scale: 1.45 },
    { biome: 'castle', kind: 'castle_tower', x: 3.5, y: 231.8, z: -103.0, scale: 1.3 },
    { biome: 'castle', kind: 'ruined_building', x: -7.2, y: 231.8, z: -94.2, scale: 1.35, rotY: 0.4 },
    { biome: 'castle', kind: 'crater_rim', x: 1.5, y: 231.8, z: -96.5, scale: 1.25 },
    { biome: 'castle', kind: 'torch', x: -5.2, y: 231.8, z: -93.8, scale: 1.2 },
    { biome: 'castle', kind: 'torch', x: 1.2, y: 231.8, z: -93.8, scale: 1.2 }
  );

  // Citadel Ruined Battlement Ramp & Dual Pendulum Bridge
  addRamp('k_ramp_west', 'castle', 4.0, 231.8, -98.4, 11.4, 238.4, -98.4, 5.2, 'castle');
  addPlat('k_bastion_east', 'castle', 15.6, 238.4, -98.4, 8.2, 1.5, 8.2, 'castle');
  addPlat('k_wall_north', 'castle', 15.6, 240.4, -106.8, 6.2, 1.2, 7.6, 'castle');
  obstacles.push({
    id: 'k_pend_citadel1',
    biome: 'castle',
    pivotX: 15.6,
    pivotY: 246.2,
    pivotZ: -106.8,
    armLength: 4.6,
    radius: 0.92,
    axis: 'z',
    maxAngle: 0.74,
    speed: 2.05,
    phase: 0.2,
  });

  addPlat('k_corner_ne', 'castle', 15.6, 242.4, -115.6, 8.2, 1.5, 8.0, 'castle');
  addRamp('k_ramp_north', 'castle', 11.8, 242.4, -115.6, -2.0, 250.2, -115.6, 5.2, 'castle');
  addPlat('k_cp13_deck', 'castle', -7.2, 251.4, -115.6, 11.2, 1.8, 10.4, 'castle');
  props.push(
    { biome: 'castle', kind: 'broken_pillar', x: -11.5, y: 251.4, z: -119.5, scale: 1.6 },
    { biome: 'castle', kind: 'burning_wreck', x: -3.2, y: 251.4, z: -112.0, scale: 1.2, rotY: 1.1 },
    { biome: 'castle', kind: 'rubble_pile', x: -11.2, y: 251.4, z: -111.5, scale: 1.4 }
  );
  checkpoints.push({
    index: 13,
    biome: 'castle',
    labelAr: 'نقطة الحفظ 13 — أسوار القلعة المتهدمة',
    x: -7.2,
    y: 251.4,
    z: -115.6,
    radius: 3.6,
  });

  // Final Shattered Citadel Ascent -> Summit Crown (y: 251.4 -> 274.2)
  addPlat('k_final_step1', 'castle', -7.2, 253.4, -124.2, 6.4, 1.3, 6.2, 'castle');
  addPlat('k_final_bounce', 'castle', -7.2, 255.0, -131.0, 5.0, 1.1, 5.0, 'bounce', { bounceVel: 16.5 });
  addPlat('k_final_balcony', 'castle', -7.2, 260.4, -138.2, 9.2, 1.6, 8.6, 'castle');
  addBreak('k_brk_final_1', 'castle', -8.8, 261.7, -138.2, 1.6, 1.3, 1.6, 'cracked_stone');
  addBreak('k_brk_final_2', 'castle', -5.6, 261.7, -138.2, 1.6, 1.3, 1.6, 'ruin_barrel');

  addRamp('k_grand_final_ramp', 'castle', -4.2, 260.4, -141.6, 0, 272.2, -162.8, 6.0, 'castle');
  obstacles.push({
    id: 'k_pend_final_gate',
    biome: 'castle',
    pivotX: -2.0,
    pivotY: 273.0,
    pivotZ: -152.2,
    armLength: 4.7,
    radius: 0.95,
    axis: 'z',
    maxAngle: 0.72,
    speed: 2.15,
    phase: 1.1,
  });
  addPlat('k_summit_crown', 'castle', 0, 274.0, -171.6, 14.4, 2.2, 13.6, 'castle');
  props.push(
    { biome: 'castle', kind: 'castle_tower', x: -6.0, y: 274.0, z: -176.8, scale: 1.6 },
    { biome: 'castle', kind: 'castle_tower', x: 6.0, y: 274.0, z: -176.8, scale: 1.6 },
    { biome: 'castle', kind: 'broken_pillar', x: -5.4, y: 274.0, z: -166.5, scale: 1.4 },
    { biome: 'castle', kind: 'broken_pillar', x: 5.4, y: 274.0, z: -166.5, scale: 1.4 },
    { biome: 'castle', kind: 'torch', x: -3.6, y: 274.0, z: -166.0, scale: 1.3 },
    { biome: 'castle', kind: 'torch', x: 3.6, y: 274.0, z: -166.0, scale: 1.3 }
  );
  checkpoints.push({
    index: 14,
    biome: 'castle',
    labelAr: 'قمة النصر — عرش القلعة المدمرة!',
    x: 0,
    y: 274.0,
    z: -171.6,
    radius: 4.5,
  });

  // Extra tunnel arches, suspension bridge cables/posts, and 7 glowing collectible relics (one per biome)
  props.push(
    { biome: 'forest', kind: 'suspension_bridge', x: 5.4, y: 3.0, z: -33.2, scale: 1.0, rotY: 0 },
    { biome: 'forest', kind: 'tunnel_arch', x: 10.6, y: 7.8, z: -51.5, scale: 1.2, rotY: 0 },
    { biome: 'mountains', kind: 'suspension_bridge', x: -11.4, y: 55.6, z: -189.2, scale: 1.05, rotY: Math.PI * 0.5 },
    { biome: 'mountains', kind: 'tunnel_arch', x: -19.2, y: 65.4, z: -165.4, scale: 1.25, rotY: 0 },
    { biome: 'caves', kind: 'tunnel_arch', x: -13.2, y: 72.0, z: -143.4, scale: 1.3, rotY: 0.4 },
    { biome: 'caves', kind: 'tunnel_arch', x: 14.4, y: 83.3, z: -122.8, scale: 1.2, rotY: 0 },
    { biome: 'ice', kind: 'suspension_bridge', x: -11.2, y: 115.6, z: -47.8, scale: 1.0, rotY: 0 },
    { biome: 'ice', kind: 'tunnel_arch', x: 1.6, y: 139.9, z: 25.5, scale: 1.25, rotY: 0 },
    { biome: 'volcano', kind: 'suspension_bridge', x: 3.4, y: 162.4, z: 59.4, scale: 1.05, rotY: Math.PI * 0.5 },
    { biome: 'sky_islands', kind: 'suspension_bridge', x: -4.2, y: 210.4, z: -50.6, scale: 1.0, rotY: Math.PI * 0.5 },
    { biome: 'castle', kind: 'tunnel_arch', x: -2.0, y: 229.8, z: -88.8, scale: 1.3, rotY: 0 },
    { biome: 'castle', kind: 'tunnel_arch', x: 15.6, y: 240.4, z: -106.8, scale: 1.25, rotY: 0 }
  );

  relics.push(
    { id: 'relic_forest', biome: 'forest', nameAr: 'أثر الغابة المنسية', x: 12.8, y: 5.2, z: -37.2, colorHex: 0x84cc16 },
    { id: 'relic_mountains', biome: 'mountains', nameAr: 'جوهرة القمة المنهارة', x: -21.8, y: 58.3, z: -191.5, colorHex: 0xf59e0b },
    { id: 'relic_caves', biome: 'caves', nameAr: 'بلورة الكهف العميق', x: 17.2, y: 79.9, z: -137.2, colorHex: 0x38bdf8 },
    { id: 'relic_ice', biome: 'ice', nameAr: 'نصل الصقيع الأبدي', x: -13.6, y: 132.5, z: 5.8, colorHex: 0x7dd3fc },
    { id: 'relic_volcano', biome: 'volcano', nameAr: 'قلب الصهارة المشتعل', x: -7.2, y: 176.9, z: 21.2, colorHex: 0xf97316 },
    { id: 'relic_sky', biome: 'sky_islands', nameAr: 'ريشة السماء الذهبية', x: -8.5, y: 200.5, z: -24.2, colorHex: 0xfbbf24 },
    { id: 'relic_castle', biome: 'castle', nameAr: 'تاج القلعة المحطمة', x: -10.2, y: 261.3, z: -135.4, colorHex: 0xeab308 }
  );

  const swingAnchors: ChainsSwingAnchorDef[] = [
    // Forest swinging rope & hanging chain near start/mid ascent
    { id: 'sw_rope_forest_1', biome: 'forest', kind: 'rope', pivotX: 5.4, pivotY: 11.2, pivotZ: -33.2, length: 5.4, maxAngle: 0.42, speed: 1.75, phase: 0.0, swingAxis: 'z' },
    { id: 'sw_chain_forest_2', biome: 'forest', kind: 'hanging_chain', pivotX: 10.6, pivotY: 16.4, pivotZ: -45.5, length: 5.8, maxAngle: 0.48, speed: 1.55, phase: 1.2, swingAxis: 'x' },
    // Mountains hanging chain & rope
    { id: 'sw_chain_mtn_1', biome: 'mountains', kind: 'hanging_chain', pivotX: -11.4, pivotY: 64.5, pivotZ: -189.2, length: 6.0, maxAngle: 0.46, speed: 1.6, phase: 0.5, swingAxis: 'x' },
    { id: 'sw_rope_cave_1', biome: 'caves', kind: 'rope', pivotX: 14.4, pivotY: 91.2, pivotZ: -122.8, length: 5.5, maxAngle: 0.44, speed: 1.8, phase: 0.8, swingAxis: 'z' },
    // Ice / Volcano / Sky / Citadel
    { id: 'sw_chain_ice_1', biome: 'ice', kind: 'hanging_chain', pivotX: -11.2, pivotY: 124.2, pivotZ: -47.8, length: 5.8, maxAngle: 0.45, speed: 1.5, phase: 0.2, swingAxis: 'z' },
    { id: 'sw_rope_volc_1', biome: 'volcano', kind: 'rope', pivotX: 3.4, pivotY: 171.2, pivotZ: 59.4, length: 5.6, maxAngle: 0.5, speed: 1.9, phase: 1.6, swingAxis: 'x' },
    { id: 'sw_chain_sky_1', biome: 'sky_islands', kind: 'hanging_chain', pivotX: -4.2, pivotY: 219.2, pivotZ: -50.6, length: 5.8, maxAngle: 0.46, speed: 1.65, phase: 0.9, swingAxis: 'x' },
    { id: 'sw_chain_castle_1', biome: 'castle', kind: 'hanging_chain', pivotX: -2.0, pivotY: 238.8, pivotZ: -88.8, length: 5.6, maxAngle: 0.44, speed: 1.7, phase: 2.1, swingAxis: 'z' },
  ];

  // Tag selected existing platforms with collapsing, rotating, balance beam, climbable, and wall-jump traits
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.isHazard) continue;
    p.ledgeGrabbable = true;
    const minSpan = Math.min(p.w, p.d);
    if (minSpan <= 3.5 && Math.max(p.w, p.d) >= 6.0) {
      p.isBalanceBeam = true;
    }
    if (p.id.includes('crumble') || p.id.includes('cloud_bridge') || p.id.includes('step1')) {
      p.collapseMode = i % 2 === 0 ? 'delayed_drop' : 'progressive_crumble';
      p.collapseDelaySec = p.collapseMode === 'delayed_drop' ? 0.95 : 1.35;
      p.respawnDelaySec = 3.2;
    }
    if (p.id.includes('bastion') || p.id.includes('balcony') || p.id.includes('ferry') || p.id === 's_isle_2') {
      p.rotSpeed = i % 2 === 0 ? 0.55 : -0.5;
    }
    if (p.h >= 2.2) {
      p.wallJumpable = true;
      p.climbable = true;
    }
  }

  // Dedicated climbable wall & wall-jump chute near Forest Start (immediately discoverable & solo-safe)
  addPlat('f_climb_wall_1', 'forest', 6.8, 3.4, -14.0, 1.4, 6.8, 5.2, 'rock', {
    climbable: true,
    wallJumpable: true,
  });
  addPlat('f_walljump_chute_b', 'forest', 10.6, 4.4, -14.0, 1.4, 8.8, 5.2, 'castle', {
    wallJumpable: true,
    climbable: true,
  });
  addPlat('f_rot_turntable_1', 'forest', 6.8, 1.8, -22.5, 5.8, 0.9, 5.8, 'wood', {
    rotSpeed: 0.72,
  });
  addPlat('f_collapse_demo_1', 'forest', -6.2, 2.2, -16.5, 3.8, 0.8, 3.8, 'wood', {
    collapseMode: 'delayed_drop',
    collapseDelaySec: 0.85,
    respawnDelaySec: 2.8,
  });
  addPlat('f_collapse_demo_2', 'forest', -6.2, 3.2, -22.5, 3.8, 0.8, 3.8, 'rock', {
    collapseMode: 'progressive_crumble',
    collapseDelaySec: 1.25,
    respawnDelaySec: 2.8,
  });
  addPlat('f_balance_beam_1', 'forest', -6.2, 4.0, -30.5, 1.5, 0.7, 9.2, 'wood', {
    isBalanceBeam: true,
  });
  // Slide slope returning smoothly from high overlook back down to main path
  addRamp('f_slide_slope_1', 'forest', -6.2, 4.0, -35.1, -1.2, 1.4, -44.2, 3.6, 'ice', {
    thickness: 0.7,
    friction: 0.14,
    isSlideSlope: true,
  });

  // Mark steep descending ramps as slide slopes automatically
  for (const r of ramps) {
    if (r.y1 < r.y0 - 1.2) {
      r.isSlideSlope = true;
    }
  }

  // Extra intermediate rescue beacons for forgiving solo & co-op recovery
  const extraCheckpoints: ChainsCheckpointDef[] = [
    { index: checkpoints.length, biome: 'forest', labelAr: 'نقطة إنقاذ إضافية — ممر التسلق', x: 6.8, y: 2.25, z: -22.5, radius: 3.1 },
    { index: checkpoints.length + 1, biome: 'mountains', labelAr: 'نقطة إنقاذ إضافية — جسر التوازن', x: -11.4, y: 55.6, z: -189.2, radius: 3.1 },
    { index: checkpoints.length + 2, biome: 'ice', labelAr: 'نقطة إنقاذ إضافية — منزلق الصقيع', x: -11.2, y: 115.6, z: -47.8, radius: 3.1 },
    { index: checkpoints.length + 3, biome: 'sky_islands', labelAr: 'نقطة إنقاذ إضافية — دوار السحاب', x: -4.2, y: 210.4, z: -50.6, radius: 3.1 },
  ];
  // Insert rescue beacons sorted by height Y and re-index cleanly
  const allCps = [...checkpoints, ...extraCheckpoints].sort((a, b) => a.y - b.y);
  for (let i = 0; i < allCps.length; i++) {
    allCps[i].index = i;
  }

  return {
    biomes: CHAINS_BIOMES,
    platforms,
    ramps,
    destructibles,
    windZones,
    obstacles,
    checkpoints: allCps,
    swingAnchors,
    props,
    relics,
    summitY: 274.0,
  };
}
