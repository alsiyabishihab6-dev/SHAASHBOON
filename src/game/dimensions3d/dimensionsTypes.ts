import { FpsDanceId } from '../types';

export type BackroomsLevelCategory =
  | 'numbered'
  | 'negative'
  | 'sublevel'
  | 'secret'
  | 'rare'
  | 'community'
  | 'level_fun';

export type BackroomsCanonOrigin =
  | 'Wikidot Canon'
  | 'Fandom Lore'
  | 'Kane Pixels Inspired'
  | 'Liminal Archives'
  | 'Backrooms Community';

export type BackroomsLevelId =
  | 'level_0'
  | 'level_1'
  | 'level_2'
  | 'level_3'
  | 'level_4'
  | 'level_5'
  | 'level_6'
  | 'level_7'
  | 'level_8'
  | 'level_9'
  | 'level_10'
  | 'level_11'
  | 'level_37'
  | 'level_94'
  | 'level_188'
  | 'level_neg_1'
  | 'level_neg_2'
  | 'level_0_2'
  | 'level_manila'
  | 'level_fun'
  | 'level_exclamation'
  | 'level_the_end'
  | 'level_998'
  | 'level_you_cheated';

export type DimensionId = BackroomsLevelId;

export type BackroomsEntityId =
  | 'bacteria_howler'
  | 'smiler'
  | 'partygoer'
  | 'skin_stealer'
  | 'hound'
  | 'faceling'
  | 'clump'
  | 'deathmoth'
  | 'wretch'
  | 'run_warden';

export type DimensionsMonsterId = BackroomsEntityId;

export type EntityAiArchetype =
  | 'twitch_stalker'
  | 'ambush_darkness'
  | 'deceptive_lure'
  | 'mimic_ambush'
  | 'stare_sensitive'
  | 'neutral_snap'
  | 'vent_ambusher'
  | 'light_seeker'
  | 'sound_frenzy'
  | 'relentless_horde';

export type DimensionsItemId =
  | 'almond_water'
  | 'medkit'
  | 'royal_ration'
  | 'battery_pack'
  | 'glowstick'
  | 'signal_flare'
  | 'decoy_duck'
  | 'keycard_level'
  | 'keycard_omega'
  | 'meg_radio'
  | 'liquid_pain_gag'
  | 'gravity_boots';

export type TransitionKind =
  | 'door'
  | 'elevator'
  | 'vent'
  | 'noclip_wall'
  | 'portal'
  | 'emergency_exit';

export type BackroomsChaosEventId =
  | 'power_blackout'
  | 'level_fun_confetti'
  | 'low_gravity_glitch'
  | 'comedy_morph_surge'
  | 'banana_peel_storm'
  | 'noclip_breach'
  | 'entity_brawl_and_dance'
  | 'emergency_siren_rush'
  | 'ghost_whisper_echo'
  | 'rubber_physics_bounce'
  | 'loudspeaker_comedy';

export type DimensionsEventId = BackroomsChaosEventId;

export type PlayerBodyMorphId =
  | 'normal'
  | 'giant'
  | 'tiny'
  | 'big_head'
  | 'tiny_head_huge_body'
  | 'long_arms'
  | 'short_legs'
  | 'rubber_noodle'
  | 'pancake_wide'
  | 'giraffe_stretch';

export type GhostFormId =
  | 'mini_ghost'
  | 'giant_ghost'
  | 'cursed_banana'
  | 'floating_duck'
  | 'creepy_eyeball'
  | 'haunted_toast';

export type GhostPrankId =
  | 'mimic_entity'
  | 'fake_footsteps'
  | 'boo_scare'
  | 'flicker_lights';

export type BackroomsPlayMode = 'solo' | 'multiplayer';

export type BackroomsArchitectureStyle =
  | 'mono_yellow_maze'
  | 'warehouse_concrete'
  | 'pipe_corridors'
  | 'electrical_cages'
  | 'abandoned_cubicles'
  | 'victorian_hotel'
  | 'pitch_black_void'
  | 'flooded_ocean_house'
  | 'limestone_caves'
  | 'dark_suburbs'
  | 'wheat_field'
  | 'endless_city'
  | 'poolrooms_tiles'
  | 'motion_castle'
  | 'courtyard_windows'
  | 'greyscale_loop'
  | 'party_confetti_rooms'
  | 'red_run_corridor'
  | 'end_library'
  | 'crimson_wasteland';

export interface BackroomsLevelSpec {
  id: BackroomsLevelId;
  levelCode: string;
  orderIndex: number;
  category: BackroomsLevelCategory;
  categoryAr: string;
  canonOrigin: BackroomsCanonOrigin;
  survivalClassAr: string;
  nameAr: string;
  subtitleAr: string;
  architecture: BackroomsArchitectureStyle;
  floorHex: string;
  wallHex: string;
  ceilingHex: string;
  accentHex: string;
  fogHex: string;
  fogDensity: number;
  ambientHex: string;
  ambientIntensity: number;
  hasWaterFloor?: boolean;
  isOutdoorVoid?: boolean;
  isDarkDefault?: boolean;
  isUltraDark?: boolean;
  isSafeSanctuary?: boolean;
  isRunCorridor?: boolean;
  nativeEntities: BackroomsEntityId[];
  entrancesAr: string[];
  exits: Array<{
    targetLevel: BackroomsLevelId;
    kind: TransitionKind;
    labelAr: string;
    requiresKey?: boolean;
  }>;
  hazardsAr: string[];
  loreNoteAr: string;
  shaashboonTwistAr: string;
}

export interface BackroomsEntityProfile {
  id: BackroomsEntityId;
  nameAr: string;
  originNameEn: string;
  dangerTierAr: string;
  archetype: EntityAiArchetype;
  heightMeters: number;
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  hearingRange: number;
  behaviorSummaryAr: string;
  weaknessAr: string;
  comedyTraitAr: string;
  primaryHex: string;
  secondaryHex: string;
  eyeHex: string;
  prefersDark?: boolean;
  sensitiveToMic?: boolean;
  fearsFlashlight?: boolean;
  slowedByStare?: boolean;
  hasCustomFbxSlot?: boolean;
}

export interface DimensionsItemDef {
  id: DimensionsItemId;
  nameAr: string;
  shortAr: string;
  descAr: string;
  consumable: boolean;
  throwable?: boolean;
  shareable: boolean;
  accentHex: string;
}

export interface BackroomsChaosEventDef {
  id: BackroomsChaosEventId;
  weight: number;
  titleAr: string;
  announcementAr: string;
  durationSec: number;
  isHorror?: boolean;
}

export interface EmoteCatalogDef {
  id: Exclude<FpsDanceId, 'none'>;
  nameAr: string;
  categoryAr: 'رقصة' | 'ترند' | 'إيموت كوميدي' | 'تعبيري';
  price: number;
  descAr: string;
}

export interface BodyMorphSpec {
  id: PlayerBodyMorphId;
  nameAr: string;
  descAr: string;
  bodyScale: [number, number, number];
  headScale: number;
  armLengthScale: number;
  legLengthScale: number;
  eyeHeightRatio: number;
  speedMult: number;
  wobbleIntensity: number;
}

export interface BodycamSettings {
  fov: number;
  mouseSensitivity: number;
  shakeEnabled: boolean;
  shakeIntensityScale: number;
  staticDistortion: boolean;
  subtitlesEnabled: boolean;
  graphicsQuality: 'low' | 'medium' | 'high';
  shadowsEnabled: boolean;
  particlesEnabled: boolean;
  debugLogsEnabled: boolean;
  voiceMode: 'ptt' | 'open';
  micSensitivity: number;
  micEnabled: boolean;
  micConsentGranted: boolean;
  speakerVolume: number;
}

export type MonsterAiState =
  | 'patrol'
  | 'investigate'
  | 'stalk'
  | 'lure'
  | 'chase'
  | 'windup'
  | 'cooldown'
  | 'stunned'
  | 'brawl'
  | 'dance'
  | 'tripped';

export interface DimensionsDebugEntry {
  ts: string;
  cat: 'cam' | 'ai' | 'combat' | 'world' | 'comedy' | 'ghost' | 'net' | 'error';
  msg: string;
}

export interface SecurityCameraFeed {
  id: string;
  labelAr: string;
  online: boolean;
  monsterNear: boolean;
  nearbyMonsterNameAr: string | null;
  anomalySignal: number;
}

export interface DimensionsInventorySlot {
  id: DimensionsItemId;
  count: number;
}

export interface BackroomsHudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  sanity: number;
  battery: number;
  flashlightOn: boolean;
  isCrouching: boolean;
  isHiding: boolean;
  isGhost: boolean;
  ghostForm: GhostFormId | null;
  ghostFormNameAr: string | null;
  ghostCooldowns: Record<GhostPrankId, number>;
  activeMorph: PlayerBodyMorphId;
  activeMorphNameAr: string;
  activeEmote: FpsDanceId;
  playMode: BackroomsPlayMode;
  dimensionId: BackroomsLevelId;
  levelCode: string;
  levelCategoryAr: string;
  dimensionNameAr: string;
  canonOrigin: BackroomsCanonOrigin;
  survivalClassAr: string;
  activeEvent: { id: BackroomsChaosEventId; titleAr: string; remainingSec: number } | null;
  inventory: DimensionsInventorySlot[];
  maxInventorySlots: number;
  selectedSlot: number;
  nearbyPromptAr: string | null;
  securityCamOpen: boolean;
  securityCams: SecurityCameraFeed[];
  selectedCamIndex: number;
  micLevel: number;
  micEnabled: boolean;
  micPermissionError: string | null;
  subtitleText: string | null;
  alertStateAr: 'آمن' | 'مراقَب' | 'خطر قريب' | 'مطاردة!';
  pointerLocked: boolean;
  elapsedSec: number;
  recTimestamp: string;
  teamCount: number;
  aliveCount: number;
  ghostCount: number;
  activeHumorToast: string | null;
  fps: number;
  hitFlash: number;
  invulnerableSec: number;
  surfaceKindAr: string;
  hasSelfBodyVisible: boolean;
  levelsVisitedRun: number;
  debugLogs: DimensionsDebugEntry[];
}

export interface BackroomsSaveData {
  version: number;
  selectedSkinId: string;
  preferredStartMorph: PlayerBodyMorphId;
  allowChaosMorphs: boolean;
  playMode: BackroomsPlayMode;
  currentDimension: BackroomsLevelId;
  discoveredDimensions: BackroomsLevelId[];
  encounteredMonsters: BackroomsEntityId[];
  unlockedEmotes: Array<Exclude<FpsDanceId, 'none'>>;
  equippedEmotes: Array<Exclude<FpsDanceId, 'none'>>;
  totalEscapes: number;
  totalNoclips: number;
  inventory: DimensionsInventorySlot[];
  bodycamSettings: BodycamSettings;
  lastSavedAt: string | null;
}

export type DimensionsSaveData = BackroomsSaveData;

export interface BackroomsCoopRoomMeta {
  hostUid: string;
  hostName: string;
  roomTitle: string;
  maxPlayers: number;
  isPrivate: boolean;
  dimensionId: BackroomsLevelId;
  started: boolean;
  allowLateRejoin: boolean;
  chaosLevel: 'normal' | 'high_comedy';
  savedAtMs: number;
  collectedNodeIds?: string[];
  unlockedDoorIds?: string[];
}

export type DimensionsCoopRoomMeta = BackroomsCoopRoomMeta;
