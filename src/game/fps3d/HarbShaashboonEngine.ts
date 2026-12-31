import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTERS, getCharacterById } from '../characters/characterRegistry';
import { soundEngine } from '../audio/soundEngine';
import { gamepadManager } from '../input/gamepadManager';
import {
  CharacterDef,
  CustomMapDef,
  CustomMapTheme,
  FpsBrDropPhase,
  FpsCharacterCosmetics,
  FpsDanceId,
  FpsGameMode,
  FpsMapId,
  FpsPerspective,
  FpsScopeType,
  FpsWeaponId,
  GameSettings,
} from '../types';
import {
  createAsphaltRoadTexture,
  createBasaltTexture,
  createBuildingWallTexture,
  createConcreteTexture,
  createContainerTexture,
  createCorrugatedMetalTexture,
  createCrateTexture,
  createDistanceSignTexture,
  createGrassFieldTexture,
  createHarborDeckTexture,
  createIndustrialFloorTexture,
  createLavaTexture,
  createMarbleTileTexture,
  createNeonGridTexture,
  createSandTexture,
  createSandstoneTexture,
  createSnowTexture,
  createTargetSilhouetteTexture,
} from './textures3d';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
  isSpinningDance,
  RobloxRig3D,
} from './robloxRig3d';
import {
  ARMS_RACE_LADDER,
  buildFpsViewmodels,
  buildHeldGunMesh3D,
  BuiltViewmodels,
  FPS_WEAPONS,
  getUpgradedWeaponSpec,
  SCOPE_SPECS,
  WeaponSpec3D,
} from './weapons3d';
import { buildImportedGroupFromPayload } from './modelMapImporter';

export interface FpsMapMeta {
  id: FpsMapId;
  nameAr: string;
  subtitleAr: string;
  accentHex: string;
}

export const FPS_MAPS: FpsMapMeta[] = [
  {
    id: 'desert_camp',
    nameAr: 'معسكر الصحراء العسكري',
    subtitleAr: 'حظائر طائرات وأبراج مراقبة وميدان رماية رملي',
    accentHex: '#f59e0b',
  },
  {
    id: 'cyber_city',
    nameAr: 'مدينة النيون السايبيرية',
    subtitleAr: 'ناطحات سحاب مضيئة وجسر علوي وأزقة تكتيكية',
    accentHex: '#38bdf8',
  },
  {
    id: 'cargo_factory',
    nameAr: 'ميناء الحاويات والمصنع',
    subtitleAr: 'حاويات شحن ملونة ورافعة عملاقة ومساحات التحام سريعة',
    accentHex: '#ef4444',
  },
  {
    id: 'volcanic_fortress',
    nameAr: 'القلعة البركانية المفقودة',
    subtitleAr: 'أسوار البازلت وبوابة المعبد وأنهار الحمم المتوهجة',
    accentHex: '#fb923c',
  },
  {
    id: 'snow_outpost',
    nameAr: 'القاعدة الثلجية المتجمدة',
    subtitleAr: 'ثكنات قطبية جليدية وخنادق ثلجية ومنحدرات قناصة',
    accentHex: '#bae6fd',
  },
  {
    id: 'ancient_ruins',
    nameAr: 'معبد الآثار الصحراوي',
    subtitleAr: 'أعمدة فرعونية ومسلات حجرية وساحات مواجهة عريقة',
    accentHex: '#eab308',
  },
  {
    id: 'neon_harbor',
    nameAr: 'ميناء النيون الليلي',
    subtitleAr: 'أرصفة بحرية مضيئة ومستودعات شحن وأبراج مراقبة',
    accentHex: '#22d3ee',
  },
  {
    id: 'sky_citadel',
    nameAr: 'قلعة السحاب المعلقة',
    subtitleAr: 'بلاط رخامي ذهبي وجسور سماوية مرتفعة بين الغيوم',
    accentHex: '#fde047',
  },
  {
    id: 'mega_city',
    nameAr: 'المدينة الكبرى والمركبات',
    subtitleAr: 'خريطة ضخمة جداً تضم مدارس ومستشفيات وعمارات وسيارات ودراجات قابلة للقيادة',
    accentHex: '#38bdf8',
  },
  {
    id: 'desert_arena',
    nameAr: 'ساحة الصحراء الكبرى',
    subtitleAr: 'كثبان ذهبية وحصون رملية وأبراج مراقبة للمناورات السريعة',
    accentHex: '#eab308',
  },
  {
    id: 'space_station',
    nameAr: 'محطة الفضاء المدارية',
    subtitleAr: 'مجمع مجري بأرضيات سايبيرية وجدران تيتانيوم ومفاعلات مضيئة',
    accentHex: '#a855f7',
  },
  {
    id: 'custom_map',
    nameAr: 'خريطتي المخصصة ثلاثية الأبعاد',
    subtitleAr: 'خريطة مصممة أو مستوردة 3D عبر معالج الخرائط ومخزنة في حسابك',
    accentHex: '#a855f7',
  },
];

export function getDefaultMapForMode(mode: FpsGameMode): FpsMapId {
  switch (mode) {
    case 'tdm':
    case 'domination':
      return 'cyber_city';
    case 'quad_team':
      return 'neon_harbor';
    case 'survival':
      return 'space_station';
    case 'arms_race':
    case 'search_destroy':
      return 'cargo_factory';
    case 'sniper_only':
      return 'snow_outpost';
    case 'ffa':
      return 'ancient_ruins';
    case 'battle_royale':
    case 'weapon_master':
      return 'volcanic_fortress';
    case 'range':
    default:
      return 'desert_camp';
  }
}

export interface FpsKillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
}

export interface FpsMatchPraise {
  headlineAr: string;
  skillTagAr: string;
  powerTagAr: string;
  luckTagAr: string;
}

export interface FpsMatchResult {
  won: boolean;
  mode: FpsGameMode;
  placement: number;
  kills: number;
  score: number;
  xpEarned: number;
  rpDelta: number;
  coinsEarned: number;
  summaryAr: string;
  praise?: FpsMatchPraise;
  headshots?: number;
  bestKillstreak?: number;
  survivalWave?: number;
  dominationCaptures?: number;
  damageDealt?: number;
  weaponUsed?: FpsWeaponId;
}

export interface FpsNearbyPickup {
  weaponId: FpsWeaponId;
  nameAr: string;
  categoryAr: string;
}

export interface FpsRadarSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  zoneX: number;
  zoneZ: number;
  zoneR: number;
  arenaHalf: number;
  planeX: number;
  planeZ: number;
}

export interface RemoteFpsPlayer {
  uid: string;
  username: string;
  characterId: string;
  team: 'blue' | 'red' | 'ffa';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch?: number;
  weaponId: FpsWeaponId;
  skinHex: string;
  dance: FpsDanceId;
  isSliding: boolean;
  isCrouching?: boolean;
  isReloading?: boolean;
  kills?: number;
  score?: number;
  hp: number;
  alive: boolean;
}

export interface FpsDominationPoint {
  id: 'A' | 'B' | 'C';
  owner: 'neutral' | 'blue' | 'red';
  progress: number;
}

export interface FpsHudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  weaponId: FpsWeaponId;
  weaponNameAr: string;
  scopeType: FpsScopeType;
  perspective: FpsPerspective;
  activeDance: FpsDanceId;
  ammoInMag: number;
  ammoReserve: number;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isSliding: boolean;
  isCrouching: boolean;
  shieldActive: boolean;
  evoRatio: number;
  secAbilityRatio: number;
  loadoutSlots: FpsWeaponId[];
  activeSlotIndex: number;
  domPoints: FpsDominationPoint[];
  sdStatusAr: string;
  kills: number;
  deaths: number;
  score: number;
  mode: FpsGameMode;
  mapId: FpsMapId;
  blueScore: number;
  redScore: number;
  targetScore: number;
  roundNumber: number;
  wmActiveWeaponAr: string;
  brAliveCount: number;
  brTotalCount: number;
  brZoneRadius: number;
  outsideZone: boolean;
  brDropPhase: FpsBrDropPhase;
  brAltitude: number;
  brPlaneProgress: number;
  nearbyPickup: FpsNearbyPickup | null;
  nearVehicleKind: 'car' | 'motorcycle' | null;
  drivingVehicleKind: 'car' | 'motorcycle' | null;
  vehicleSpeedKmh: number;
  localTeam: 'blue' | 'red';
  radar: FpsRadarSnapshot | null;
  realPlayersCount: number;
  squadMates?: Array<{ uid: string; username: string; hp: number; alive: boolean; kills: number }>;
  pointerLocked: boolean;
  hitmarkerKind: 'none' | 'body' | 'head';
  crosshairSpread: number;
  killFeed: FpsKillFeedItem[];
  matchEnded: FpsMatchResult | null;
  matchRemainingSec?: number;
  survivalWave?: number;
  killstreak?: number;
  // Upgraded BR loot crates, backpack & safe zone preview
  backpack?: {
    medkits: number;
    armorPlates: number;
    grenades: number;
    ammoPacks: number;
  };
  nearbyCrate?: {
    id: string;
    rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'supply_drop';
    rarityAr: string;
    opened: boolean;
    contents: string[];
    weaponId?: FpsWeaponId;
  } | null;
  stormTimerSec?: number;
}

interface DriveableVehicle3D {
  id: string;
  kind: 'car' | 'motorcycle';
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
}

interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

interface SupplyCrate3D {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
}

interface WeaponPickup3D {
  group: THREE.Group;
  weaponId: FpsWeaponId;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface HpBarAttachment {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  timer: number;
}

interface EnemyBot3D {
  id: string;
  name: string;
  team: 'blue' | 'red' | 'ffa';
  charDef: CharacterDef;
  rig: RobloxRig3D;
  weaponId: FpsWeaponId;
  skinHex: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  strafePhase: number;
  fireCooldown: number;
  homePos: THREE.Vector3;
  isDummyTarget: boolean;
  kills: number;
  dropHeight?: number;
  chuteMesh?: THREE.Mesh;
  hpBar: HpBarAttachment;
}

interface RemotePeerRuntime {
  data: RemoteFpsPlayer;
  rig: RobloxRig3D;
  targetPos: THREE.Vector3;
  prevPos: THREE.Vector3;
  lastWeapon: FpsWeaponId;
  lastSkin: string;
  lastHp: number;
  hpBar: HpBarAttachment;
}

interface TargetBoard3D {
  mesh: THREE.Mesh;
  hitTimer: number;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  life: number;
}

interface ProjectileOrb3D {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  isEnemy: boolean;
  attackerTeam: 'blue' | 'red' | 'ffa';
  attackerName: string;
  damage: number;
  aoeRadius: number;
  gravity?: boolean;
  isGrenade?: boolean;
}

// Zero-GC pre-allocated helpers
const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _tracerMid = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();

const BOT_NAMES = [
  'سلطان_[BOT]',
  'فهد_[BOT]',
  'نمر_[BOT]',
  'صقر_[BOT]',
  'رعد_[BOT]',
  'شبح_[BOT]',
  'جمر_[BOT]',
  'سيف_[BOT]',
  'برق_[BOT]',
  'حوت_[BOT]',
  'ذئب_[BOT]',
];

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_DEBUG_RENDERER_INFO');
    const str = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return /SwiftShader|llvmpipe|Software/i.test(str);
  } catch {
    return true;
  }
}

export class HarbShaashboonEngine {
  private mountEl: HTMLElement;
  private settings: GameSettings;
  private charDef: CharacterDef;
  private mode: FpsGameMode;
  private mapId: FpsMapId;
  private onHudUpdate: (hud: FpsHudSnapshot) => void;
  private onKillRewardCoins: (coins: number) => void;
  private onMatchFinish?: (res: FpsMatchResult) => void;
  private onToggleSettings?: () => void;
  private onEmitLocalState?: (st: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    weaponId: FpsWeaponId;
    skinHex: string;
    dance: FpsDanceId;
    isSliding: boolean;
    isCrouching: boolean;
    isReloading: boolean;
    kills: number;
    score: number;
    hp: number;
    alive: boolean;
  }) => void;
  private onHitRemotePlayer?: (
    targetUid: string,
    damage: number,
    headshot: boolean,
    weaponNameAr: string
  ) => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private viewmodels!: BuiltViewmodels;
  private playerRig!: RobloxRig3D;
  private zoneRingMesh!: THREE.Mesh;
  private shieldDomeMesh!: THREE.Mesh;
  private planeGroup: THREE.Group | null = null;
  private planeProps: THREE.Group[] = [];
  private parachuteGroup: THREE.Group | null = null;

  private texturesToDispose: THREE.Texture[] = [];
  private geometriesToDispose: THREE.BufferGeometry[] = [];
  private materialsToDispose: THREE.Material[] = [];

  private obstacles: BoxObstacle[] = [];
  private worldOccluders: THREE.Object3D[] = [];
  private vehicles: DriveableVehicle3D[] = [];
  private activeVehicle: DriveableVehicle3D | null = null;
  private nearbyVehicle: DriveableVehicle3D | null = null;
  private customMapData: CustomMapDef | null = null;
  private targetBoards: TargetBoard3D[] = [];
  private supplyCrates: SupplyCrate3D[] = [];
  private lootCrates: Array<{
    id: string;
    rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'supply_drop';
    x: number;
    y: number;
    z: number;
    mesh: THREE.Group;
    opened: boolean;
    weaponId: FpsWeaponId;
    medkits: number;
    armorPlates: number;
    grenades: number;
    ammoPacks: number;
  }> = [];
  private weaponPickups: WeaponPickup3D[] = [];
  private nearbyPickup: WeaponPickup3D | null = null;
  private backpackMedkits = 2;
  private backpackArmorPlates = 2;
  private backpackGrenades = 2;
  private backpackAmmoPacks = 1;
  private planeNavLights: THREE.Mesh[] = [];
  private cullObjects: THREE.Object3D[] = [];
  private cullTimer = 0;
  private tabHidden = false;
  private lastRenderMs = 0;
  private autoScale = 1.0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastAdaptMs = 0;
  private walkableFloors: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; y: number }> = [];
  private walkableStairs: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    yStart: number;
    yEnd: number;
    axis: 'x' | 'z';
  }> = [];
  private smoothCamPos = new THREE.Vector3();
  private smoothCamReady = false;
  private enemies: EnemyBot3D[] = [];
  private remotePeers = new Map<string, RemotePeerRuntime>();
  private tracers: BulletTracer[] = [];
  private orbs: ProjectileOrb3D[] = [];

  // Loadout & Customization
  private weaponId: FpsWeaponId;
  private initialSelectedWeaponId: FpsWeaponId;
  private loadoutSlots: FpsWeaponId[] = ['m416', 'm1911', 'knife'];
  private activeSlotIndex = 0;
  private skinHex: string;
  private scopeType: FpsScopeType;
  private perspective: FpsPerspective;
  private playerPickedWmWeapon: FpsWeaponId;
  private opponentPickedWmWeapon: FpsWeaponId;
  private activeDance: FpsDanceId = 'none';
  private preferredDance: FpsDanceId;
  private weaponUpgrades: Partial<Record<FpsWeaponId, number>> = {};
  private cosmetics?: FpsCharacterCosmetics;

  // Player Physics & Combat
  private arenaMinX = -35.8;
  private arenaMaxX = 35.8;
  private arenaMinZ = -56;
  private arenaMaxZ = 31;
  private playerPos = new THREE.Vector3(0, 0, 16);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private yaw = 0;
  private pitch = 0;
  private eyeHeight = 1.72;
  private grounded = true;
  private hp = 100;
  private readonly maxHp = 100;
  private armor = 50;

  // Battle Royale Open-World Plane / Freefall / Parachute State
  private brDropPhase: FpsBrDropPhase = 'ground';
  private brPlaneProgress = 0;
  private brPlanePos = new THREE.Vector3(-195, 118, 195);
  private brZoneCenter = new THREE.Vector2(0, 0);

  private isSliding = false;
  private isCrouching = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new THREE.Vector3(0, 0, -1);

  // Per-weapon ammo state
  private magAmmo: Record<FpsWeaponId, number>;
  private reserveAmmo: Record<FpsWeaponId, number>;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.6;
  private reloadStageInPlayed = false;
  private reloadStageRackPlayed = false;
  private fireCooldown = 0;
  private muzzleTimer = 0;
  private recoilOffset = 0;
  private knifeSwingTimer = 0;
  private adsHeld = false;
  private adsFactor = 0;

  // Evo Hero Power & Ability 2
  private evoCooldown = 0;
  private secAbilityCooldown = 0;
  private shieldTimer = 0;
  private speedBoostTimer = 0;

  // Match & Mode State
  private customDurationSec = 0;
  private matchRemainingSec = -1;
  private customNoBots = false;
  private preferredTeam: 'blue' | 'red' = 'blue';
  private kills = 0;
  private deaths = 0;
  private score = 0;
  private headshots = 0;
  private killstreak = 0;
  private bestKillstreak = 0;
  private damageDealt = 0;
  private dominationCaptures = 0;
  private survivalWave = 1;
  private blueScore = 0;
  private redScore = 0;
  private roundNumber = 1;
  private brZoneRadius = 230;
  private brDamageTick = 0;
  private outsideZone = false;
  private domAccumTimer = 0;
  private domPads: Array<{
    id: 'A' | 'B' | 'C';
    x: number;
    z: number;
    owner: 'neutral' | 'blue' | 'red';
    progress: number;
    ring: THREE.Mesh;
    beacon: THREE.Mesh;
  }> = [];
  private sdSiteMesh: THREE.Mesh | null = null;
  private sdRoundTimer = 45;
  private sdStatusAr = '';
  private matchEnded: FpsMatchResult | null = null;
  private nextKillId = 1;
  private killFeed: FpsKillFeedItem[] = [];
  private hitmarkerKind: 'none' | 'body' | 'head' = 'none';
  private hitmarkerTimer = 0;

  // Input State
  private keys = new Set<string>();
  private mouseFiring = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFiring = false;
  private pointerLocked = false;

  // Loop & Sync Control
  private disposed = false;
  private rafId = 0;
  private timeoutId = 0;
  private lastFrameMs = performance.now();
  private hudSyncTimer = 0;
  private netSyncTimer = 0;
  private spawnIndex = 0;

  constructor(opts: {
    mountEl: HTMLElement;
    characterId: string;
    mode: FpsGameMode;
    mapId?: FpsMapId;
    weaponId: FpsWeaponId;
    skinHex: string;
    scopeType: FpsScopeType;
    perspective: FpsPerspective;
    danceId: FpsDanceId;
    wmPlayerWeapon?: FpsWeaponId;
    wmOpponentWeapon?: FpsWeaponId;
    customDurationSec?: number;
    customNoBots?: boolean;
    preferredTeam?: 'blue' | 'red';
    customMapData?: CustomMapDef | null;
    weaponUpgrades?: Partial<Record<FpsWeaponId, number>>;
    cosmetics?: FpsCharacterCosmetics;
    settings: GameSettings;
    onHudUpdate: (hud: FpsHudSnapshot) => void;
    onKillRewardCoins: (coins: number) => void;
    onMatchFinish?: (res: FpsMatchResult) => void;
    onToggleSettings?: () => void;
    onEmitLocalState?: (st: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      weaponId: FpsWeaponId;
      skinHex: string;
      dance: FpsDanceId;
      isSliding: boolean;
      isCrouching: boolean;
      isReloading: boolean;
      kills: number;
      score: number;
      hp: number;
      alive: boolean;
    }) => void;
    onHitRemotePlayer?: (
      targetUid: string,
      damage: number,
      headshot: boolean,
      weaponNameAr: string
    ) => void;
  }) {
    this.mountEl = opts.mountEl;
    this.charDef = getCharacterById(opts.characterId);
    this.mode = opts.mode;
    this.mapId = opts.mapId ?? getDefaultMapForMode(opts.mode);
    this.weaponId = opts.weaponId;
    this.initialSelectedWeaponId = opts.weaponId;
    this.skinHex = opts.skinHex;
    this.scopeType = opts.scopeType;
    this.perspective = opts.perspective;
    this.preferredDance = opts.danceId === 'none' ? 'hero_salute' : opts.danceId;
    this.playerPickedWmWeapon = opts.wmPlayerWeapon ?? opts.weaponId;
    if (this.playerPickedWmWeapon === 'knife') this.playerPickedWmWeapon = 'm416';
    const oppDefault: FpsWeaponId =
      this.playerPickedWmWeapon === 'akm' ? 'awm' : 'akm';
    this.opponentPickedWmWeapon = opts.wmOpponentWeapon ?? oppDefault;
    this.customDurationSec = opts.customDurationSec ?? 0;
    this.customNoBots = Boolean(opts.customNoBots);
    this.preferredTeam = opts.preferredTeam ?? 'blue';
    this.customMapData = opts.customMapData ?? null;
    this.weaponUpgrades = opts.weaponUpgrades ?? {};
    this.cosmetics = opts.cosmetics;
    this.settings = opts.settings;
    this.onHudUpdate = opts.onHudUpdate;
    this.onKillRewardCoins = opts.onKillRewardCoins;
    this.onMatchFinish = opts.onMatchFinish;
    this.onToggleSettings = opts.onToggleSettings;
    this.onEmitLocalState = opts.onEmitLocalState;
    this.onHitRemotePlayer = opts.onHitRemotePlayer;
    this.isSoftwareGl = detectSoftwareWebGL();

    if (this.mode === 'battle_royale') {
      this.arenaMinX = -232;
      this.arenaMaxX = 232;
      this.arenaMinZ = -232;
      this.arenaMaxZ = 232;
    } else if (this.mapId === 'mega_city') {
      this.arenaMinX = -172;
      this.arenaMaxX = 172;
      this.arenaMinZ = -172;
      this.arenaMaxZ = 172;
    } else if (this.mapId === 'custom_map') {
      const half = Math.max(38, Math.min(176, (this.customMapData?.groundSize ?? 140) / 2 - 4));
      this.arenaMinX = -half;
      this.arenaMaxX = half;
      this.arenaMinZ = -half;
      this.arenaMaxZ = half;
    }

    this.magAmmo = Object.fromEntries(
      (Object.keys(FPS_WEAPONS) as FpsWeaponId[]).map((k) => [k, this.getWeaponSpec(k).magSize])
    ) as Record<FpsWeaponId, number>;
    this.reserveAmmo = Object.fromEntries(
      (Object.keys(FPS_WEAPONS) as FpsWeaponId[]).map((k) => [k, this.getWeaponSpec(k).reserveMax])
    ) as Record<FpsWeaponId, number>;

    this.initScene();
    this.buildEnvironment();
    this.buildPlayerVisuals();
    this.resetModeMatch(this.mode);
    this.bindEvents();
    this.pushHud(true);

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private getWeaponSpec(id: FpsWeaponId = this.weaponId): WeaponSpec3D {
    return getUpgradedWeaponSpec(id, this.weaponUpgrades[id] ?? 1);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometriesToDispose.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materialsToDispose.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.texturesToDispose.push(t);
    return t;
  }

  private initScene(): void {
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.applyRendererQuality();
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const mapAtmos: Record<
      FpsMapId,
      {
        bg: number;
        fog: number;
        fogDensity: number;
        hemiSky: number;
        hemiGround: number;
        hemiInt: number;
        sunCol: number;
        sunInt: number;
        envInt: number;
      }
    > = {
      desert_camp: {
        bg: 0x5293cc,
        fog: 0x88b9dc,
        fogDensity: 0.0085,
        hemiSky: 0xdbeafe,
        hemiGround: 0x9b7653,
        hemiInt: 0.95,
        sunCol: 0xfff4d6,
        sunInt: 1.85,
        envInt: 0.65,
      },
      cyber_city: {
        bg: 0x0b132b,
        fog: 0x1e1b4b,
        fogDensity: 0.009,
        hemiSky: 0x38bdf8,
        hemiGround: 0x312e81,
        hemiInt: 1.0,
        sunCol: 0xe0f2fe,
        sunInt: 1.45,
        envInt: 0.75,
      },
      cargo_factory: {
        bg: 0x64748b,
        fog: 0x94a3b8,
        fogDensity: 0.009,
        hemiSky: 0xe2e8f0,
        hemiGround: 0x475569,
        hemiInt: 0.95,
        sunCol: 0xfffbeb,
        sunInt: 1.72,
        envInt: 0.68,
      },
      volcanic_fortress: {
        bg: 0x2b120c,
        fog: 0x451a12,
        fogDensity: 0.0092,
        hemiSky: 0xfdba74,
        hemiGround: 0x431407,
        hemiInt: 0.9,
        sunCol: 0xffedd5,
        sunInt: 1.75,
        envInt: 0.65,
      },
      snow_outpost: {
        bg: 0xbfe3fa,
        fog: 0xdbeafe,
        fogDensity: 0.0095,
        hemiSky: 0xf0f9ff,
        hemiGround: 0x64748b,
        hemiInt: 1.05,
        sunCol: 0xffffff,
        sunInt: 1.8,
        envInt: 0.72,
      },
      ancient_ruins: {
        bg: 0xc28547,
        fog: 0xd9a86c,
        fogDensity: 0.0085,
        hemiSky: 0xfef3c7,
        hemiGround: 0x785532,
        hemiInt: 0.95,
        sunCol: 0xfff7d6,
        sunInt: 1.95,
        envInt: 0.68,
      },
      neon_harbor: {
        bg: 0x09152b,
        fog: 0x0f2544,
        fogDensity: 0.0085,
        hemiSky: 0x22d3ee,
        hemiGround: 0x0f172a,
        hemiInt: 0.92,
        sunCol: 0xbae6fd,
        sunInt: 1.48,
        envInt: 0.75,
      },
      sky_citadel: {
        bg: 0x60a5fa,
        fog: 0xcfe8ff,
        fogDensity: 0.0068,
        hemiSky: 0xffffff,
        hemiGround: 0x93c5fd,
        hemiInt: 1.12,
        sunCol: 0xfffbeb,
        sunInt: 1.95,
        envInt: 0.8,
      },
      mega_city: {
        bg: 0x5ca4e6,
        fog: 0x9bc7ee,
        fogDensity: 0.0021,
        hemiSky: 0xe0f2fe,
        hemiGround: 0x475569,
        hemiInt: 1.04,
        sunCol: 0xfff7e0,
        sunInt: 1.9,
        envInt: 0.72,
      },
      desert_arena: {
        bg: 0xd97706,
        fog: 0xeab308,
        fogDensity: 0.0058,
        hemiSky: 0xfef3c7,
        hemiGround: 0x78350f,
        hemiInt: 1.02,
        sunCol: 0xfffbeb,
        sunInt: 2.05,
        envInt: 0.7,
      },
      space_station: {
        bg: 0x050816,
        fog: 0x0f172a,
        fogDensity: 0.0072,
        hemiSky: 0x38bdf8,
        hemiGround: 0x3b0764,
        hemiInt: 0.96,
        sunCol: 0xe0f2fe,
        sunInt: 1.55,
        envInt: 0.78,
      },
      custom_map: {
        bg:
          this.customMapData?.theme === 'cyber_night'
            ? 0x0b132b
            : this.customMapData?.theme === 'desert'
            ? 0x85b6df
            : this.customMapData?.theme === 'snow'
            ? 0xcbe7fb
            : 0x5da9e9,
        fog:
          this.customMapData?.theme === 'cyber_night'
            ? 0x1e1b4b
            : this.customMapData?.theme === 'desert'
            ? 0xd9b382
            : this.customMapData?.theme === 'snow'
            ? 0xe0f2fe
            : 0x99caf0,
        fogDensity: 0.0026,
        hemiSky: this.customMapData?.theme === 'cyber_night' ? 0x38bdf8 : 0xe0f2fe,
        hemiGround: this.customMapData?.theme === 'desert' ? 0x9b7653 : 0x475569,
        hemiInt: 1.0,
        sunCol: 0xfff7e0,
        sunInt: this.customMapData?.theme === 'cyber_night' ? 1.45 : 1.88,
        envInt: 0.7,
      },
    };
    const isOpenBr = this.mode === 'battle_royale';
    const isLargeWorld = isOpenBr || this.mapId === 'mega_city' || this.mapId === 'custom_map';
    const atmos = isOpenBr
      ? {
          bg: 0x5da9e9,
          fog: 0x99caf0,
          fogDensity: 0.0021,
          hemiSky: 0xe0f2fe,
          hemiGround: 0x4d7c3a,
          hemiInt: 1.0,
          sunCol: 0xfff7de,
          sunInt: 1.9,
          envInt: 0.68,
        }
      : mapAtmos[this.mapId];
    this.scene.background = new THREE.Color(atmos.bg);
    this.scene.fog = new THREE.FogExp2(atmos.fog, atmos.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov ?? 74,
      w / h,
      0.08,
      isLargeWorld ? 900 : 260
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    if (!this.isSoftwareGl) {
      try {
        this.pmremGen = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.envRT = this.pmremGen.fromScene(roomEnv, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = atmos.envInt;
        roomEnv.dispose();
      } catch {
        // fallback lighting below
      }
    }

    const hemi = new THREE.HemisphereLight(atmos.hemiSky, atmos.hemiGround, atmos.hemiInt);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(atmos.sunCol, atmos.sunInt);
    sun.position.set(isLargeWorld ? -95 : -24, isLargeWorld ? 150 : 42, isLargeWorld ? 95 : 28);
    if (this.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = isLargeWorld ? 420 : 120;
      const d = isLargeWorld ? 180 : 48;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0004;
    }
    this.scene.add(sun);
  }

  private applyRendererQuality(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const baseCap =
      this.settings.graphicsQuality === 'high'
        ? 1.8
        : this.settings.graphicsQuality === 'low'
        ? 0.9
        : 1.3;
    const scale = THREE.MathUtils.clamp(this.settings.renderScale ?? 1, 0.6, 1.5);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, baseCap) * scale);
  }

  private addSolidBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    registerCollision = true,
    occludeBullets = registerCollision
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    if (occludeBullets) {
      this.worldOccluders.push(mesh);
    }

    if (registerCollision) {
      this.obstacles.push({
        minX: x - w / 2 - 0.35,
        maxX: x + w / 2 + 0.35,
        minZ: z - d / 2 - 0.35,
        maxZ: z + d / 2 + 0.35,
        height: y + h / 2,
      });
    }
    return mesh;
  }

  private buildEnvironment(): void {
    // Battle Royale Shrinking Storm Cylinder Wall (shared across all maps)
    const zoneGeo = this.trackGeo(new THREE.CylinderGeometry(1, 1, 80, 56, 1, true));
    const zoneMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.zoneRingMesh = new THREE.Mesh(zoneGeo, zoneMat);
    this.zoneRingMesh.position.set(0, 40, this.mode === 'battle_royale' ? 0 : -15);
    this.zoneRingMesh.visible = false;
    this.scene.add(this.zoneRingMesh);

    if (this.mode === 'battle_royale') {
      this.buildBattleRoyaleOpenWorld();
      return;
    }

    if (this.mapId === 'cyber_city') {
      this.buildCyberCityMap();
    } else if (this.mapId === 'cargo_factory') {
      this.buildCargoFactoryMap();
    } else if (this.mapId === 'volcanic_fortress') {
      this.buildVolcanicFortressMap();
    } else if (this.mapId === 'snow_outpost') {
      this.buildSnowOutpostMap();
    } else if (this.mapId === 'ancient_ruins') {
      this.buildAncientRuinsMap();
    } else if (this.mapId === 'neon_harbor') {
      this.buildNeonHarborMap();
    } else if (this.mapId === 'sky_citadel') {
      this.buildSkyCitadelMap();
    } else if (this.mapId === 'mega_city') {
      this.buildMegaCityMap();
    } else if (this.mapId === 'desert_arena') {
      this.buildDesertArenaMap();
    } else if (this.mapId === 'space_station') {
      this.buildSpaceStationMap();
    } else if (this.mapId === 'custom_map') {
      this.buildCustomUserMap(this.customMapData);
    } else {
      this.buildDesertCampMap();
    }

    if (this.mode === 'domination') {
      const domSpecs: Array<{ id: 'A' | 'B' | 'C'; x: number; z: number }> =
        this.mapId === 'mega_city'
          ? [
              { id: 'A', x: -65, z: 0 },
              { id: 'B', x: 0, z: 0 },
              { id: 'C', x: 65, z: 0 },
            ]
          : this.mapId === 'custom_map'
          ? [
              { id: 'A', x: -24, z: 0 },
              { id: 'B', x: 0, z: 0 },
              { id: 'C', x: 24, z: 0 },
            ]
          : [
              { id: 'A', x: -20, z: -14 },
              { id: 'B', x: 0, z: -14 },
              { id: 'C', x: 20, z: -14 },
            ];
      const padGeo = this.trackGeo(new THREE.RingGeometry(3.2, 4.1, 32));
      padGeo.rotateX(-Math.PI / 2);
      const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 5.2, 8));
      for (const spec of domSpecs) {
        const ringMat = this.trackMat(
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
        );
        const ring = new THREE.Mesh(padGeo, ringMat);
        ring.position.set(spec.x, 0.08, spec.z);
        this.scene.add(ring);

        const beaconMat = this.trackMat(
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 })
        );
        const beacon = new THREE.Mesh(poleGeo, beaconMat);
        beacon.position.set(spec.x, 2.6, spec.z);
        this.scene.add(beacon);

        this.domPads.push({
          id: spec.id,
          x: spec.x,
          z: spec.z,
          owner: 'neutral',
          progress: 0,
          ring,
          beacon,
        });
      }
    }

    if (this.mode === 'search_destroy') {
      const siteGeo = this.trackGeo(new THREE.RingGeometry(2.8, 3.6, 30));
      siteGeo.rotateX(-Math.PI / 2);
      const siteMat = this.trackMat(
        new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
      );
      this.sdSiteMesh = new THREE.Mesh(siteGeo, siteMat);
      this.sdSiteMesh.position.set(0, 0.08, -32);
      this.scene.add(this.sdSiteMesh);
    }

    if (this.mode === 'range' && this.targetBoards.length === 0) {
      this.spawnPracticeTargets();
    }
  }

  private buildBattleRoyaleOpenWorld(): void {
    const grassTex = this.trackTex(createGrassFieldTexture(48, 48));
    const sandTex = this.trackTex(createSandTexture(34, 34));
    const asphaltTexV = this.trackTex(createAsphaltRoadTexture(1, 36));
    const asphaltTexH = this.trackTex(createAsphaltRoadTexture(1, 36));
    asphaltTexH.rotation = Math.PI / 2;
    asphaltTexH.center.set(0.5, 0.5);

    const wallWarmTex = this.trackTex(createBuildingWallTexture('#e7dcc8', '#78716c'));
    const wallCoolTex = this.trackTex(createBuildingWallTexture('#cbd5e1', '#475569'));
    const crateTex = this.trackTex(createCrateTexture());

    // Huge Ocean surrounding the open-world island
    const oceanMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.22, metalness: 0.16 })
    );
    const ocean = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1100, 1100)), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.55;
    ocean.receiveShadow = true;
    this.scene.add(ocean);

    // Coastal Sandy Beach Ring (520x520)
    const beachMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: sandTex,
        roughness: 0.92,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: 2,
      })
    );
    const beach = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(520, 520)), beachMat);
    beach.rotation.x = -Math.PI / 2;
    beach.position.y = -0.18;
    beach.receiveShadow = true;
    this.scene.add(beach);

    // Expansive Lush Open-World Island Ground (480m x 480m)
    const grassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const island = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(480, 480)), grassMat);
    island.rotation.x = -Math.PI / 2;
    island.receiveShadow = true;
    this.scene.add(island);

    // Asphalt Highway Cross + Outer Loop + Sub-Loop Roads
    const roadMatV = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: asphaltTexV,
        roughness: 0.82,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const roadMatH = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: asphaltTexH,
        roughness: 0.82,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const addRoadStrip = (x: number, z: number, w: number, d: number, horiz: boolean) => {
      const m = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(w, d)),
        horiz ? roadMatH : roadMatV
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.026, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    addRoadStrip(0, 0, 12.5, 430, false);
    addRoadStrip(0, 0, 430, 12.5, true);
    addRoadStrip(-95, 0, 10, 340, false);
    addRoadStrip(95, 0, 10, 340, false);
    addRoadStrip(0, -95, 340, 10, true);
    addRoadStrip(0, 95, 340, 10, true);
    addRoadStrip(-165, 0, 9, 260, false);
    addRoadStrip(165, 0, 9, 260, false);
    addRoadStrip(0, -165, 260, 9, true);
    addRoadStrip(0, 165, 260, 9, true);

    // Central Town Plaza pad
    const plazaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const plaza = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(36, 36)), plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.03, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const wallWarmMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: wallWarmTex, roughness: 0.85, metalness: 0.04 })
    );
    const wallCoolMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: wallCoolTex, roughness: 0.82, metalness: 0.08 })
    );
    const roofTerracottaMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78, metalness: 0.08 })
    );
    const roofSlateMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 })
    );
    const windowGlassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.6 })
    );
    const floorIndoorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd6d3d1,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const crateMat = this.trackMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.8 }));

    // Enterable Small Buildings Helper (doorway opening so player & bots walk right inside!)
    const addSmallBuilding = (
      cx: number,
      cz: number,
      w: number,
      d: number,
      h: number,
      doorFace: 'S' | 'N' | 'E' | 'W',
      coolStyle: boolean
    ) => {
      const wMat = coolStyle ? wallCoolMat : wallWarmMat;
      const rMat = coolStyle ? roofSlateMat : roofTerracottaMat;
      const t = 0.45;
      const doorW = 2.7;

      // Clean tiled interior floor
      const fl = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(w - 0.3, d - 0.3)), floorIndoorMat);
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(cx, 0.04, cz);
      fl.receiveShadow = true;
      this.scene.add(fl);

      // Solid walls except the side with doorway
      if (doorFace !== 'N') {
        this.addSolidBox(cx, h / 2, cz - d / 2, w, h, t, wMat, true);
      } else {
        const seg = (w - doorW) / 2;
        this.addSolidBox(cx - (doorW + seg) / 2, h / 2, cz - d / 2, seg, h, t, wMat, true);
        this.addSolidBox(cx + (doorW + seg) / 2, h / 2, cz - d / 2, seg, h, t, wMat, true);
        this.addSolidBox(cx, h - 0.55, cz - d / 2, doorW + 0.2, 1.1, t, wMat, false);
      }
      if (doorFace !== 'S') {
        this.addSolidBox(cx, h / 2, cz + d / 2, w, h, t, wMat, true);
      } else {
        const seg = (w - doorW) / 2;
        this.addSolidBox(cx - (doorW + seg) / 2, h / 2, cz + d / 2, seg, h, t, wMat, true);
        this.addSolidBox(cx + (doorW + seg) / 2, h / 2, cz + d / 2, seg, h, t, wMat, true);
        this.addSolidBox(cx, h - 0.55, cz + d / 2, doorW + 0.2, 1.1, t, wMat, false);
      }
      if (doorFace !== 'W') {
        this.addSolidBox(cx - w / 2, h / 2, cz, t, h, d, wMat, true);
      } else {
        const seg = (d - doorW) / 2;
        this.addSolidBox(cx - w / 2, h / 2, cz - (doorW + seg) / 2, t, h, seg, wMat, true);
        this.addSolidBox(cx - w / 2, h / 2, cz + (doorW + seg) / 2, t, h, seg, wMat, true);
        this.addSolidBox(cx - w / 2, h - 0.55, cz, t, 1.1, doorW + 0.2, wMat, false);
      }
      if (doorFace !== 'E') {
        this.addSolidBox(cx + w / 2, h / 2, cz, t, h, d, wMat, true);
      } else {
        const seg = (d - doorW) / 2;
        this.addSolidBox(cx + w / 2, h / 2, cz - (doorW + seg) / 2, t, h, seg, wMat, true);
        this.addSolidBox(cx + w / 2, h / 2, cz + (doorW + seg) / 2, t, h, seg, wMat, true);
        this.addSolidBox(cx + w / 2, h - 0.55, cz, t, 1.1, doorW + 0.2, wMat, false);
      }

      // Roof + overhang + rooftop AC unit
      this.addSolidBox(cx, h + 0.22, cz, w + 0.9, 0.45, d + 0.9, rMat, false);
      this.addSolidBox(cx + w * 0.2, h + 0.72, cz - d * 0.15, 1.4, 0.65, 1.2, roofSlateMat, false);

      // Decorative window panes on side exterior walls
      this.addSolidBox(cx, h * 0.55, cz + (doorFace === 'S' ? -d / 2 - 0.24 : d / 2 + 0.24), 2.1, 1.1, 0.08, windowGlassMat, false);

      // Interior table/crate for visual detail (pushed to a corner so loot room stays clear)
      this.addSolidBox(cx - w * 0.28, 0.5, cz - d * 0.26, 1.1, 1.0, 1.1, crateMat, true);
    };

    // 16 Enterable Small Buildings across Central City, North Village, East Outpost, South Harbor, West Base
    const buildings: Array<[number, number, number, number, number, 'S' | 'N' | 'E' | 'W', boolean]> = [
      // Central City
      [-20, -20, 9.5, 8.5, 4.1, 'S', false],
      [20, -20, 9.5, 8.5, 4.1, 'S', true],
      [-20, 20, 9.5, 8.5, 4.1, 'N', true],
      [20, 20, 9.5, 8.5, 4.1, 'N', false],
      // North Village & Outer North
      [-115, -115, 10.5, 9.5, 4.2, 'E', false],
      [-74, -115, 9.5, 8.5, 4.0, 'S', false],
      [-115, -74, 9.5, 8.5, 4.0, 'N', true],
      [0, -145, 11.0, 9.0, 4.2, 'S', true],
      // East Outpost & Northeast Bay
      [115, -115, 10.5, 9.0, 4.2, 'W', true],
      [118, 72, 9.5, 9.0, 4.1, 'W', false],
      [72, 115, 9.5, 8.5, 4.0, 'N', true],
      [152, 0, 10.5, 9.5, 4.1, 'W', false],
      // West & South Districts
      [-152, 0, 10.5, 9.5, 4.1, 'E', true],
      [0, 145, 11.0, 9.0, 4.2, 'N', false],
      [-145, 145, 9.5, 8.5, 4.0, 'E', false],
      [145, 145, 9.5, 8.5, 4.0, 'W', true],
    ];
    for (const [bx, bz, bw, bd, bh, face, cool] of buildings) {
      addSmallBuilding(bx, bz, bw, bd, bh, face, cool);
    }

    // 14 Open-Ended Walk-In Shipping Containers
    const containerSpecs: Array<{
      x: number;
      z: number;
      rot90: boolean;
      base: string;
      dark: string;
    }> = [
      // Container Port (South-West)
      { x: -115, z: 74, rot90: false, base: '#dc2626', dark: '#991b1b' },
      { x: -74, z: 74, rot90: false, base: '#2563eb', dark: '#1e3a8a' },
      { x: -115, z: 112, rot90: true, base: '#eab308', dark: '#a16207' },
      { x: -72, z: 115, rot90: false, base: '#16a34a', dark: '#14532d' },
      // North-East Freight Yard
      { x: 72, z: -115, rot90: false, base: '#0284c7', dark: '#0c4a6e' },
      { x: 115, z: -72, rot90: true, base: '#ea580c', dark: '#9a3412' },
      { x: 72, z: -72, rot90: false, base: '#7c3aed', dark: '#4c1d95' },
      // Outer Highway Ports
      { x: -16, z: -64, rot90: true, base: '#2563eb', dark: '#1e3a8a' },
      { x: 16, z: 64, rot90: true, base: '#dc2626', dark: '#991b1b' },
      { x: 0, z: -115, rot90: false, base: '#eab308', dark: '#a16207' },
      { x: -158, z: -145, rot90: false, base: '#16a34a', dark: '#14532d' },
      { x: 158, z: -145, rot90: true, base: '#7c3aed', dark: '#4c1d95' },
      { x: -158, z: 45, rot90: true, base: '#ea580c', dark: '#9a3412' },
      { x: 158, z: 45, rot90: false, base: '#0284c7', dark: '#0c4a6e' },
    ];

    const addWalkInContainer = (cx: number, cz: number, rot90: boolean, base: string, dark: string) => {
      const tex = this.trackTex(createContainerTexture(base, dark));
      const cMat = this.trackMat(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.55 })
      );
      const cw = rot90 ? 6.8 : 3.4;
      const cd = rot90 ? 3.4 : 6.8;
      const ch = 3.1;
      const wt = 0.22;

      const floor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(cw, 0.08, cd)), cMat);
      floor.position.set(cx, 0.04, cz);
      floor.receiveShadow = true;
      this.scene.add(floor);

      this.addSolidBox(cx, ch, cz, cw, 0.22, cd, cMat, false);

      if (!rot90) {
        this.addSolidBox(cx - cw / 2 + wt / 2, ch / 2, cz, wt, ch, cd, cMat, true);
        this.addSolidBox(cx + cw / 2 - wt / 2, ch / 2, cz, wt, ch, cd, cMat, true);
        this.addSolidBox(cx, ch / 2, cz - cd / 2 + wt / 2, cw, ch, wt, cMat, true);
      } else {
        this.addSolidBox(cx, ch / 2, cz - cd / 2 + wt / 2, cw, ch, wt, cMat, true);
        this.addSolidBox(cx, ch / 2, cz + cd / 2 - wt / 2, cw, ch, wt, cMat, true);
        this.addSolidBox(cx - cw / 2 + wt / 2, ch / 2, cz, wt, ch, cd, cMat, true);
      }
    };

    for (const c of containerSpecs) {
      addWalkInContainer(c.x, c.z, c.rot90, c.base, c.dark);
    }

    const portTopTex = this.trackTex(createContainerTexture('#f97316', '#9a3412'));
    const portTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: portTopTex, roughness: 0.5, metalness: 0.5 })
    );
    this.addSolidBox(-115, 4.75, 74, 3.4, 3.0, 6.8, portTopMat, false);
    this.addSolidBox(72, 4.75, -115, 3.4, 3.0, 6.8, portTopMat, false);

    // Multi-Part Procedural Cars
    const addCar3D = (cx: number, cz: number, rotY: number, bodyHex: number) => {
      const car = new THREE.Group();
      car.position.set(cx, 0, cz);
      car.rotation.y = rotY;

      const bodyMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.32, metalness: 0.55 })
      );
      const cabinGlassMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.72 })
      );
      const bumperMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.35 })
      );
      const tireMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.08 })
      );
      const rimMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 })
      );
      const headlightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      const taillightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

      const chassis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.15, 0.72, 4.45)), bodyMat);
      chassis.position.y = 0.68;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      car.add(chassis);
      this.worldOccluders.push(chassis);

      const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.88, 0.66, 2.35)), bodyMat);
      cabin.position.set(0, 1.32, -0.15);
      cabin.castShadow = true;
      car.add(cabin);
      this.worldOccluders.push(cabin);

      const glassBand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.94, 0.44, 2.05)), cabinGlassMat);
      glassBand.position.set(0, 1.32, -0.15);
      car.add(glassBand);

      const fBump = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.24, 0.22)), bumperMat);
      fBump.position.set(0, 0.42, 2.26);
      const rBump = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.24, 0.22)), bumperMat);
      rBump.position.set(0, 0.42, -2.26);
      car.add(fBump, rBump);

      const hlL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.38, 0.18, 0.08)), headlightMat);
      hlL.position.set(-0.72, 0.76, 2.24);
      const hlR = hlL.clone();
      hlR.position.x = 0.72;
      const tlL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.18, 0.08)), taillightMat);
      tlL.position.set(-0.72, 0.76, -2.24);
      const tlR = tlL.clone();
      tlR.position.x = 0.72;
      car.add(hlL, hlR, tlL, tlR);

      const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14));
      wheelGeo.rotateZ(Math.PI / 2);
      const rimGeo = this.trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10));
      rimGeo.rotateZ(Math.PI / 2);
      const wheelPositions: Array<[number, number]> = [
        [-1.08, 1.38],
        [1.08, 1.38],
        [-1.08, -1.38],
        [1.08, -1.38],
      ];
      for (const [wx, wz] of wheelPositions) {
        const wMesh = new THREE.Mesh(wheelGeo, tireMat);
        wMesh.position.set(wx, 0.38, wz);
        wMesh.castShadow = true;
        const rMesh = new THREE.Mesh(rimGeo, rimMat);
        rMesh.position.set(wx, 0.38, wz);
        car.add(wMesh, rMesh);
      }

      this.scene.add(car);

      const isEW = Math.abs(Math.sin(rotY)) > 0.7;
      const colW = isEW ? 4.5 : 2.25;
      const colD = isEW ? 2.25 : 4.5;
      this.obstacles.push({
        minX: cx - colW / 2 - 0.3,
        maxX: cx + colW / 2 + 0.3,
        minZ: cz - colD / 2 - 0.3,
        maxZ: cz + colD / 2 + 0.3,
        height: 1.75,
      });
    };

    const carSpots: Array<[number, number, number, number]> = [
      [-3.5, -26, 0.08, 0xef4444],
      [3.5, 28, Math.PI, 0x3b82f6],
      [26, 3.2, Math.PI / 2, 0xf59e0b],
      [-28, -3.2, -Math.PI / 2, 0x10b981],
      [-91, -40, 0, 0xe11d48],
      [-91, 40, 0.12, 0x6366f1],
      [91, -40, Math.PI, 0xf97316],
      [91, 40, Math.PI - 0.1, 0x14b8a6],
      [-40, 91, Math.PI / 2, 0xeab308],
      [40, -91, -Math.PI / 2, 0xec4899],
      [-161, 80, 0.05, 0xef4444],
      [161, -80, Math.PI, 0x38bdf8],
      [80, 161, Math.PI / 2, 0xa855f7],
      [-80, -161, -Math.PI / 2, 0x22c55e],
      [-4.2, 130, 0, 0xfacc15],
      [4.2, -130, Math.PI, 0x64748b],
    ];
    for (const [cx, cz, ry, col] of carSpots) {
      addCar3D(cx, cz, ry, col);
    }

    // 140 InstancedMesh Trees across the 480x480 island
    const treePositions: Array<[number, number, number]> = [];
    for (let i = 0; i < 140; i++) {
      const ang = i * 2.39996;
      const rad = 32 + ((i * 29) % 192);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      if (Math.abs(tx) < 12 || Math.abs(tz) < 12) continue;
      if (Math.abs(Math.abs(tx) - 95) < 14 || Math.abs(Math.abs(tz) - 95) < 14) continue;
      if (Math.abs(Math.abs(tx) - 165) < 14 || Math.abs(Math.abs(tz) - 165) < 14) continue;
      if (Math.abs(tx) < 30 && Math.abs(tz) < 30) continue;
      treePositions.push([tx, tz, 0.9 + (i % 5) * 0.2]);
    }
    if (treePositions.length > 0) {
      const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 3.4, 7));
      trunkGeo.translate(0, 1.7, 0);
      const trunkMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 })
      );
      const leafGeo = this.trackGeo(new THREE.ConeGeometry(2.2, 4.9, 8));
      leafGeo.translate(0, 5.1, 0);
      const leafMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x2e6f31, roughness: 0.85 })
      );

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, treePositions.length);
      trunkInst.castShadow = true;
      leafInst.castShadow = true;
      const dummy = new THREE.Object3D();
      treePositions.forEach(([tx, tz, sc], idx) => {
        dummy.position.set(tx, 0, tz);
        dummy.rotation.set(0, idx * 0.7, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        leafInst.setMatrixAt(idx, dummy.matrix);
        this.obstacles.push({
          minX: tx - 0.55,
          maxX: tx + 0.55,
          minZ: tz - 0.55,
          maxZ: tz + 0.55,
          height: 3.6,
        });
      });
      trunkInst.computeBoundingSphere();
      leafInst.computeBoundingSphere();
      this.scene.add(trunkInst, leafInst);
    }

    // Coastal boulders along outer perimeter (radius 232m)
    const rockGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.6, 0));
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92, metalness: 0.05 })
    );
    const rockCount = 72;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const rDummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
      const ang = (i / rockCount) * Math.PI * 2;
      const rad = 232 + (i % 4) * 4;
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;
      const sc = 1.8 + (i % 3) * 0.9;
      rDummy.position.set(rx, sc * 0.35, rz);
      rDummy.rotation.set(i * 0.4, i * 0.8, 0);
      rDummy.scale.set(sc * 1.4, sc * 0.75, sc);
      rDummy.updateMatrix();
      rockInst.setMatrixAt(i, rDummy.matrix);
    }
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);

    this.addSupplyCrates(
      [
        [0, 0],
        [-20, -14],
        [20, -14],
        [-115, 80],
        [-74, 80],
        [72, -108],
        [115, -66],
        [-115, -108],
        [-74, -108],
        [118, 78],
        [72, 108],
        [0, -95],
        [0, 95],
        [-152, 6],
        [152, 6],
        [0, -145],
        [0, 145],
        [-145, 145],
        [145, 145],
      ],
      0x38bdf8,
      0x0284c7
    );

    // 4 Enterable Two-Story Tactical Buildings with Open Doorways, Windows, Walkable Stairs & Interior Lights
    const addTwoStoryBuilding = (cx: number, cz: number, cool: boolean) => {
      const w = 13.0;
      const d = 11.0;
      const floorH = 3.8;
      const t = 0.45;
      const wMat = cool ? wallCoolMat : wallWarmMat;
      const rMat = cool ? roofSlateMat : roofTerracottaMat;

      // Ground floor tile
      const gf = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(w - 0.3, d - 0.3)), floorIndoorMat);
      gf.rotation.x = -Math.PI / 2;
      gf.position.set(cx, 0.04, cz);
      gf.receiveShadow = true;
      this.scene.add(gf);

      // Front wall (South) with wide open doorway
      const doorW = 3.2;
      const fSeg = (w - doorW) / 2;
      this.addSolidBox(cx - (doorW + fSeg) / 2, floorH, cz + d / 2, fSeg, floorH * 2, t, wMat, true);
      this.addSolidBox(cx + (doorW + fSeg) / 2, floorH, cz + d / 2, fSeg, floorH * 2, t, wMat, true);
      this.addSolidBox(cx, floorH * 1.5, cz + d / 2, doorW, floorH, t, wMat, false);

      // Back / Left / Right outer walls
      this.addSolidBox(cx, floorH, cz - d / 2, w, floorH * 2, t, wMat, true);
      this.addSolidBox(cx - w / 2, floorH, cz, t, floorH * 2, d, wMat, true);
      this.addSolidBox(cx + w / 2, floorH, cz, t, floorH * 2, d, wMat, true);

      // Windows on upper floor (exterior visual detail)
      this.addSolidBox(cx - 3.6, floorH + 1.8, cz + d / 2 + 0.25, 2.2, 1.3, 0.08, windowGlassMat, false);
      this.addSolidBox(cx + 3.6, floorH + 1.8, cz + d / 2 + 0.25, 2.2, 1.3, 0.08, windowGlassMat, false);

      // Second floor slab (leaving stairwell opening on east side)
      const slabW = w - 3.8;
      this.addSolidBox(cx - 1.9, floorH, cz, slabW, 0.35, d - 0.5, floorIndoorMat, false);
      this.walkableFloors.push({
        minX: cx - w / 2 + 0.2,
        maxX: cx + w / 2 - 3.6,
        minZ: cz - d / 2 + 0.2,
        maxZ: cz + d / 2 - 0.2,
        y: floorH + 0.18,
      });

      // Walkable interior staircase ascending along Z on the east wing
      const sx = cx + w / 2 - 1.9;
      const stepCount = 9;
      for (let i = 0; i < stepCount; i++) {
        const frac = (i + 1) / stepCount;
        const stepY = frac * (floorH + 0.18);
        const stepZ = cz + 3.6 - i * 0.8;
        this.addSolidBox(sx, stepY - 0.15, stepZ, 2.8, 0.3, 0.85, roofSlateMat, false);
      }
      this.walkableStairs.push({
        minX: sx - 1.5,
        maxX: sx + 1.5,
        minZ: cz - 3.6,
        maxZ: cz + 4.1,
        yStart: 0.0,
        yEnd: floorH + 0.18,
        axis: 'z',
      });

      // Roof + low parapet
      this.addSolidBox(cx, floorH * 2 + 0.2, cz, w + 0.9, 0.42, d + 0.9, rMat, false);

      // Warm interior ceiling light strip
      const lampMat = this.trackMat(
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      const lamp = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.6, 0.12, 0.5)), lampMat);
      lamp.position.set(cx - 1.2, floorH - 0.22, cz);
      this.scene.add(lamp);
      this.cullObjects.push(lamp);
    };

    addTwoStoryBuilding(-44, -44, false);
    addTwoStoryBuilding(44, -44, true);
    addTwoStoryBuilding(-44, 44, true);
    addTwoStoryBuilding(44, 44, false);

    // Interactive Rarity Loot Crates inside buildings, towns & supply zones
    const rarityColors: Record<
      'common' | 'rare' | 'epic' | 'legendary' | 'supply_drop',
      { body: number; glow: number }
    > = {
      common: { body: 0x64748b, glow: 0xcbd5e1 },
      rare: { body: 0x0284c7, glow: 0x38bdf8 },
      epic: { body: 0x7c3aed, glow: 0xc084fc },
      legendary: { body: 0xd97706, glow: 0xfacc15 },
      supply_drop: { body: 0xb91c1c, glow: 0xfb7185 },
    };
    const crateConfigs: Array<[number, number, number, 'common' | 'rare' | 'epic' | 'legendary' | 'supply_drop', FpsWeaponId]> = [
      // Inside 2-story buildings (ground & 2nd floor!)
      [-45, 0.5, -45, 'rare', 'm416'],
      [-46, 4.45, -44, 'legendary', 'awm'],
      [45, 0.5, -45, 'epic', 'aug'],
      [42, 4.45, -44, 'legendary', 'death_machine'],
      [-45, 0.5, 45, 'common', 'mp5'],
      [-46, 4.45, 44, 'epic', 'p90'],
      [45, 0.5, 45, 'rare', 'akm'],
      [42, 4.45, 44, 'epic', 'spas12'],
      // Supply drops & outer biome caches
      [0, 0.5, -24, 'supply_drop', 'rpg7'],
      [0, 0.5, 24, 'supply_drop', 'l96a1'],
      [-115, 0.5, -115, 'rare', 'famas'],
      [115, 0.5, -115, 'epic', 'dragunov'],
      [-145, 0.5, 145, 'rare', 'vector'],
      [145, 0.5, 145, 'legendary', 'm240'],
    ];
    this.lootCrates = [];
    const crateBoxGeo = this.trackGeo(new THREE.BoxGeometry(1.15, 0.78, 0.85));
    const crateTrimGeo = this.trackGeo(new THREE.BoxGeometry(1.22, 0.12, 0.92));
    for (let i = 0; i < crateConfigs.length; i++) {
      const [lx, ly, lz, rarity, weaponId] = crateConfigs[i];
      const pal = rarityColors[rarity];
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        crateBoxGeo,
        this.trackMat(new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.45, metalness: 0.35 }))
      );
      const trim = new THREE.Mesh(
        crateTrimGeo,
        this.trackMat(new THREE.MeshStandardMaterial({ color: pal.glow, emissive: pal.glow, emissiveIntensity: 0.65 }))
      );
      trim.position.y = 0.36;
      grp.add(body, trim);
      grp.position.set(lx, ly, lz);
      this.scene.add(grp);
      this.cullObjects.push(grp);
      this.lootCrates.push({
        id: `crate_${i}`,
        rarity,
        x: lx,
        y: ly,
        z: lz,
        mesh: grp,
        opened: false,
        weaponId,
        medkits: rarity === 'supply_drop' ? 3 : rarity === 'legendary' || rarity === 'epic' ? 2 : 1,
        armorPlates: rarity === 'supply_drop' || rarity === 'legendary' ? 2 : 1,
        grenades: rarity === 'common' ? 0 : 1,
        ammoPacks: 2,
      });
    }

    this.spawnBrWeaponPickups();
    this.buildPlaneAndParachute();
  }

  private spawnBrWeaponPickups(): void {
    for (const wp of this.weaponPickups) {
      this.scene.remove(wp.group);
    }
    this.weaponPickups = [];

    const lootSpots: Array<[number, number, FpsWeaponId]> = [
      // Inside Walk-In Containers
      [-115, 74, 'm416'],
      [-74, 74, 'spas12'],
      [-115, 112, 'akm'],
      [-72, 115, 'p90'],
      [72, -115, 'aug'],
      [115, -72, 'awm'],
      [72, -72, 'mp5'],
      [-16, -64, 'death_machine'],
      [16, 64, 'rpg7'],
      [0, -115, 'l96a1'],
      [-158, -145, 'famas'],
      [158, -145, 'm60e4'],
      [-158, 45, 'vector'],
      [158, 45, 'dragunov'],
      // Beside Shipping Containers
      [-111, 76, 'famas'],
      [-70, 76, 'm1014'],
      [-111, 116, 'vector'],
      [-68, 117, 'm240'],
      [76, -115, 'g36c'],
      [115, -67, 'dragunov'],
      [76, -70, 'ak74u'],
      [-16, -59, 'deagle'],
      [16, 59, 'm67'],
      [4, -115, 'm60e4'],
      // Inside Enterable Small Buildings
      [-20, -20, 'm416'],
      [20, -20, 'awm'],
      [-20, 20, 'akm'],
      [20, 20, 'p90'],
      [-115, -115, 'galil'],
      [-74, -115, 'spas12'],
      [-115, -74, 'rpd'],
      [115, -115, 'commando'],
      [118, 72, 'wa2000'],
      [72, 115, 'm16a4'],
      [-152, 0, 'r700'],
      [152, 0, 'hk21'],
      [0, -145, 'm416'],
      [0, 145, 'akm'],
      [-145, 145, 'aug'],
      [145, 145, 'p90'],
      // Roadside & Plaza Weapon Spawns
      [-6, 6, 'mp5k'],
      [6, -6, 'm1014'],
      [-45, 0, 'fnfal'],
      [45, 0, 'stoner63'],
      [0, 45, 'hk21'],
      [0, -45, 'psg1'],
      [-95, 0, 'enfield'],
      [95, 0, 'rpk'],
    ];

    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.42, 0.62, 20));
    ringGeo.rotateX(-Math.PI / 2);

    for (const [wx, wz, weaponId] of lootSpots) {
      const spec = FPS_WEAPONS[weaponId];
      const isPower =
        spec.category === 'sniper' ||
        spec.category === 'lmg' ||
        spec.category === 'explosive';
      const ringColor = isPower ? 0xfacc15 : spec.category === 'assault' ? 0x38bdf8 : 0x34d399;

      const group = new THREE.Group();
      group.position.set(wx, 0.06, wz);

      const ringMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      group.add(ring);

      const gunMesh = buildHeldGunMesh3D(weaponId, isPower ? '#facc15' : '#38bdf8');
      gunMesh.position.set(0, 0.56, 0);
      gunMesh.scale.setScalar(1.35);
      gunMesh.rotation.z = 0.25;
      group.add(gunMesh);

      this.scene.add(group);
      this.weaponPickups.push({
        group,
        weaponId,
        x: wx,
        z: wz,
        active: true,
        respawnTimer: 0,
      });
    }
  }

  private buildPlaneAndParachute(): void {
    // Redesigned Futuristic Multi-Part Battle Royale Drop Aircraft
    const plane = new THREE.Group();
    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.78 })
    );
    const accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.5 })
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.08, metalness: 0.9 })
    );
    const glowMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );

    // Sleek stealth fuselage + dorsal spine + nose cone
    const fuselage = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.75, 2.1, 16, 12)), hullMat);
    fuselage.rotation.x = Math.PI / 2;
    plane.add(fuselage);

    const spine = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.2, 0.85, 11.5)), accentMat);
    spine.position.set(0, 1.55, -1.2);
    plane.add(spine);

    const nose = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(1.75, 5.2, 12)), hullMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 10.6;
    plane.add(nose);

    const cockpit = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.95, 3.0)), glassMat);
    cockpit.position.set(0, 1.25, 7.6);
    cockpit.rotation.x = 0.16;
    plane.add(cockpit);

    // Swept Delta Main Wings
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.5, 0.32, 4.2)), hullMat);
      wing.position.set(sx * 6.8, 0.65, -0.4);
      wing.rotation.y = sx * -0.32;
      plane.add(wing);

      const wingEdge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.5, 0.14, 0.35)), accentMat);
      wingEdge.position.set(sx * 6.8, 0.68, 1.55);
      wingEdge.rotation.y = sx * -0.32;
      plane.add(wingEdge);

      // Angled twin tail stabilizers
      const fin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 4.2, 2.8)), accentMat);
      fin.position.set(sx * 2.4, 2.6, -6.8);
      fin.rotation.z = sx * -0.32;
      plane.add(fin);
    }

    // Twin Glowing Turbine Nacelles + Plasma Exhaust Cones
    this.planeProps = [];
    this.planeNavLights = [];
    for (const sx of [-5.2, 5.2]) {
      const pod = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.85, 0.72, 4.2, 12)), hullMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 0.35, 0.8);
      plane.add(pod);

      const core = new THREE.Group();
      core.position.set(sx, 0.35, -1.6);
      const exhaust = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.65, 2.8, 10)), glowMat);
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.z = -1.2;
      core.add(exhaust);
      plane.add(core);
      this.planeProps.push(core);
    }

    // Navigation & Strobe Lights (port red, starboard green, dorsal strobe white)
    const navSpecs: Array<[number, number, number, number]> = [
      [-11.8, 0.65, -2.0, 0xef4444],
      [11.8, 0.65, -2.0, 0x22c55e],
      [0, 2.15, -2.8, 0xffffff],
    ];
    const navGeo = this.trackGeo(new THREE.SphereGeometry(0.32, 8, 8));
    for (const [nx, ny, nz, col] of navSpecs) {
      const lm = new THREE.Mesh(navGeo, this.trackMat(new THREE.MeshBasicMaterial({ color: col })));
      lm.position.set(nx, ny, nz);
      plane.add(lm);
      this.planeNavLights.push(lm);
    }

    plane.visible = false;
    this.scene.add(plane);
    this.planeGroup = plane;

    // Upgraded Multi-Panel Tactical Parachute Canopy + Suspension Harness Lines
    const chute = new THREE.Group();
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        roughness: 0.55,
        metalness: 0.08,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      })
    );
    const canopyStripeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.55,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      })
    );
    const cordMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));

    // Ribbed multi-panel wing canopy
    for (let i = -2; i <= 2; i++) {
      const panel = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(1.18, 0.24, 2.45)),
        Math.abs(i) === 1 ? canopyStripeMat : canopyMat
      );
      panel.position.set(i * 1.12, 4.45 - Math.abs(i) * 0.22, 0);
      panel.rotation.z = -i * 0.16;
      chute.add(panel);
    }

    const cordGeo = this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 3.65, 5));
    const cordOffsets: Array<[number, number, number, number]> = [
      [-2.1, -0.75, 0.42, -0.18],
      [2.1, -0.75, -0.42, -0.18],
      [-2.1, 0.75, 0.42, 0.18],
      [2.1, 0.75, -0.42, 0.18],
      [-0.9, -0.75, 0.2, -0.18],
      [0.9, 0.75, -0.2, 0.18],
    ];
    for (const [cx, cz, rz, rx] of cordOffsets) {
      const cord = new THREE.Mesh(cordGeo, cordMat);
      cord.position.set(cx * 0.55, 2.95, cz * 0.55);
      cord.rotation.z = rz;
      cord.rotation.x = rx;
      chute.add(cord);
    }

    chute.visible = false;
    this.scene.add(chute);
    this.parachuteGroup = chute;
  }

  private addSupplyCrates(spots: Array<[number, number]>, colorHex = 0x38bdf8, emissiveHex = 0x0284c7): void {
    const supplyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );
    for (const [sx, sz] of spots) {
      const m = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.85, 0.85, 0.85)), supplyMat);
      m.position.set(sx, 0.55, sz);
      this.scene.add(m);
      this.supplyCrates.push({ mesh: m, active: true, respawnTimer: 0 });
    }
  }

  private spawnPracticeTargets(): void {
    const targetTex = this.trackTex(createTargetSilhouetteTexture());
    const targetMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.7 })
    );
    const standMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 })
    );
    const targetSpots: Array<[number, number]> = [
      [-6.5, 2],
      [0, -4],
      [6.5, 2],
      [-4.5, -12],
      [4.5, -12],
      [-2.5, -24],
      [3.5, -26],
    ];
    for (const [tx, tz] of targetSpots) {
      const stand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 1.1, 0.16)), standMat);
      stand.position.set(tx, 0.55, tz);
      this.scene.add(stand);

      const board = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.05, 1.45, 0.1)), targetMat);
      board.position.set(tx, 1.45, tz);
      board.castShadow = true;
      this.scene.add(board);
      this.targetBoards.push({ mesh: board, hitTimer: 0 });
    }
  }

  private buildDesertCampMap(): void {
    const concreteTex = this.trackTex(createConcreteTexture(10, 4));
    const sandTex = this.trackTex(createSandTexture(12, 16));
    const metalTex = this.trackTex(createCorrugatedMetalTexture(6, 2));
    const crateTex = this.trackTex(createCrateTexture());

    const concreteMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.85, metalness: 0.05 })
    );
    const sandMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94, metalness: 0.02 })
    );
    const barrierMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9c968d, roughness: 0.88, metalness: 0.05 })
    );
    const hangarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.52, metalness: 0.45 })
    );
    const crateMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.72, metalness: 0.1 })
    );

    const bayFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 26)), concreteMat);
    bayFloor.rotation.x = -Math.PI / 2;
    bayFloor.position.set(0, 0, 20);
    bayFloor.receiveShadow = true;
    this.scene.add(bayFloor);

    const rangeFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 66)), sandMat);
    rangeFloor.rotation.x = -Math.PI / 2;
    rangeFloor.position.set(0, 0, -25);
    rangeFloor.receiveShadow = true;
    this.scene.add(rangeFloor);

    this.addSolidBox(-14, 0.51, 7.6, 20, 1.02, 0.75, barrierMat, true);
    this.addSolidBox(14, 0.51, 7.6, 20, 1.02, 0.75, barrierMat, true);

    // Perimeter Arena Walls
    this.addSolidBox(-37.5, 3.2, -12, 1.2, 6.4, 92, barrierMat, true);
    this.addSolidBox(37.5, 3.2, -12, 1.2, 6.4, 92, barrierMat, true);
    this.addSolidBox(0, 3.2, -57.5, 76, 6.4, 1.2, barrierMat, true);
    this.addSolidBox(0, 3.2, 32.5, 76, 6.4, 1.2, barrierMat, true);

    const hangarGeo = this.trackGeo(new THREE.CylinderGeometry(9, 9, 26, 14, 1, false, 0, Math.PI));
    const hangarL = new THREE.Mesh(hangarGeo, hangarMat);
    hangarL.rotation.z = Math.PI / 2;
    hangarL.rotation.y = Math.PI / 2;
    hangarL.position.set(-45, 0, 2);
    this.scene.add(hangarL);

    const hangarR = new THREE.Mesh(hangarGeo, hangarMat);
    hangarR.rotation.z = -Math.PI / 2;
    hangarR.rotation.y = Math.PI / 2;
    hangarR.position.set(45, 0, -2);
    this.scene.add(hangarR);

    for (const [tx, tz] of [
      [-24, -48],
      [24, -48],
    ]) {
      this.addSolidBox(tx, 6.5, tz, 2.4, 13, 2.4, barrierMat, false);
      this.addSolidBox(tx, 13.6, tz, 4.8, 1.8, 4.8, hangarMat, false);
    }

    const coverLayout: Array<[number, number, number, number, number]> = [
      [-10, -4, 2.6, 1.5, 1.6],
      [10, -6, 2.8, 1.8, 2.0],
      [0, -16, 3.6, 1.6, 2.0],
      [-16, -22, 3.0, 2.4, 2.4],
      [16, -24, 3.0, 2.4, 2.4],
      [-7, -34, 3.8, 1.8, 1.9],
      [8, -36, 3.0, 2.2, 2.2],
      [-24, -10, 2.6, 2.0, 2.6],
      [24, -12, 2.6, 2.0, 2.6],
      [0, -45, 4.2, 2.0, 2.2],
    ];
    for (const [cx, cz, cw, ch, cd] of coverLayout) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, crateMat, true);
    }

    this.addSupplyCrates([
      [-18, -8],
      [18, -8],
      [0, -24],
      [-12, -40],
      [12, -40],
    ]);

    const signCoords: Array<[string, number, number]> = [
      ['5m', -12, 2],
      ['15m', -12, -8],
      ['30m', -12, -23],
    ];
    for (const [label, sx, sz] of signCoords) {
      const signMat = this.trackMat(
        new THREE.MeshBasicMaterial({ map: this.trackTex(createDistanceSignTexture(label)) })
      );
      const sign = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.5, 0.75)), signMat);
      sign.position.set(sx, 2.6, sz);
      this.scene.add(sign);
    }

    this.spawnPracticeTargets();
  }

  private buildCyberCityMap(): void {
    const gridTex = this.trackTex(createNeonGridTexture(18, 22));
    const gridMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.45, metalness: 0.4 })
    );
    const roadMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.3 })
    );
    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55 })
    );
    const cyanNeon = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    const pinkNeon = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), gridMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Central boulevard strip
    const blvd = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(11, 88)), roadMat);
    blvd.rotation.x = -Math.PI / 2;
    blvd.position.set(0, 0.015, -12);
    blvd.receiveShadow = true;
    this.scene.add(blvd);

    // Neon Perimeter Walls
    this.addSolidBox(-37.5, 3.5, -12, 1.2, 7.0, 92, wallMat, true);
    this.addSolidBox(37.5, 3.5, -12, 1.2, 7.0, 92, wallMat, true);
    this.addSolidBox(0, 3.5, -57.5, 76, 7.0, 1.2, wallMat, true);
    this.addSolidBox(0, 3.5, 32.5, 76, 7.0, 1.2, wallMat, true);

    // Towering Neon Skyscrapers framing the city arena
    const towers: Array<[number, number, number, number, number, boolean]> = [
      [-47, -28, 12, 28, 12, true],
      [47, -28, 12, 32, 12, false],
      [-47, 8, 12, 24, 12, false],
      [47, 8, 12, 26, 12, true],
      [-26, -68, 14, 34, 10, true],
      [26, -68, 14, 30, 10, false],
    ];
    for (const [tx, tz, tw, th, td, useCyan] of towers) {
      this.addSolidBox(tx, th / 2, tz, tw, th, td, wallMat, false);
      this.addSolidBox(
        tx,
        th - 1.2,
        tz,
        tw + 0.4,
        0.55,
        td + 0.4,
        useCyan ? cyanNeon : pinkNeon,
        false
      );
    }

    // Elevated Neon Overpass Arch in center-midfield (pillars + overhead bridge)
    this.addSolidBox(-14, 3.2, -14, 2.2, 6.4, 2.2, wallMat, true);
    this.addSolidBox(14, 3.2, -14, 2.2, 6.4, 2.2, wallMat, true);
    this.addSolidBox(0, 6.3, -14, 30, 0.9, 3.4, wallMat, false);
    this.addSolidBox(0, 6.85, -14, 28, 0.25, 3.6, cyanNeon, false);

    // Tactical Cyber Server Blocks & Glowing Barriers
    const cyberCovers: Array<[number, number, number, number, number, boolean]> = [
      [-8, 6, 4.4, 1.35, 1.2, true],
      [8, 6, 4.4, 1.35, 1.2, false],
      [-20, -2, 3.4, 2.8, 3.4, false],
      [20, -2, 3.4, 2.8, 3.4, true],
      [-7, -24, 3.2, 2.2, 2.4, true],
      [7, -24, 3.2, 2.2, 2.4, false],
      [0, -35, 5.6, 1.6, 1.5, true],
      [-21, -38, 3.8, 3.0, 3.8, false],
      [21, -38, 3.8, 3.0, 3.8, true],
      [-10, -47, 4.2, 1.8, 1.8, false],
      [10, -47, 4.2, 1.8, 1.8, true],
    ];
    for (const [cx, cz, cw, ch, cd, useCyan] of cyberCovers) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, wallMat, true);
      this.addSolidBox(cx, ch + 0.1, cz, cw * 0.9, 0.16, cd * 0.9, useCyan ? cyanNeon : pinkNeon, false);
    }

    this.addSupplyCrates(
      [
        [0, -14],
        [-24, -18],
        [24, -18],
        [-14, -42],
        [14, -42],
      ],
      0x22d3ee,
      0x0891b2
    );
  }

  private buildCargoFactoryMap(): void {
    const floorTex = this.trackTex(createIndustrialFloorTexture(14, 16));
    const redContTex = this.trackTex(createContainerTexture('#b91c1c', '#7f1d1d'));
    const blueContTex = this.trackTex(createContainerTexture('#1d4ed8', '#1e3a8a'));
    const yellowContTex = this.trackTex(createContainerTexture('#ca8a04', '#854d0e'));
    const crateTex = this.trackTex(createCrateTexture());

    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.25 })
    );
    const steelMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 })
    );
    const redMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: redContTex, roughness: 0.65, metalness: 0.3 })
    );
    const blueMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: blueContTex, roughness: 0.65, metalness: 0.3 })
    );
    const yellowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: yellowContTex, roughness: 0.65, metalness: 0.3 })
    );
    const crateMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.75, metalness: 0.1 })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Warehouse perimeter walls
    this.addSolidBox(-37.5, 3.6, -12, 1.2, 7.2, 92, steelMat, true);
    this.addSolidBox(37.5, 3.6, -12, 1.2, 7.2, 92, steelMat, true);
    this.addSolidBox(0, 3.6, -57.5, 76, 7.2, 1.2, steelMat, true);
    this.addSolidBox(0, 3.6, 32.5, 76, 7.2, 1.2, steelMat, true);

    // Overhead Yellow Port Gantry Crane
    this.addSolidBox(-30, 6.5, -18, 2.0, 13, 2.0, yellowMat, true);
    this.addSolidBox(30, 6.5, -18, 2.0, 13, 2.0, yellowMat, true);
    this.addSolidBox(0, 12.6, -18, 64, 1.6, 2.6, yellowMat, false);

    // Shipping Containers (some double-stacked for verticality)
    const containers: Array<[number, number, number, number, number, number, THREE.Material]> = [
      [-15, 3, 2.9, 2.9, 7.2, 1.45, redMat],
      [15, 3, 2.9, 2.9, 7.2, 1.45, blueMat],
      [-22, -12, 7.2, 2.9, 2.9, 1.45, yellowMat],
      [-22, -12, 7.2, 2.9, 2.9, 4.35, redMat],
      [22, -12, 7.2, 2.9, 2.9, 1.45, blueMat],
      [22, -12, 7.2, 2.9, 2.9, 4.35, yellowMat],
      [0, -15, 7.4, 2.9, 2.9, 1.45, redMat],
      [-11, -29, 2.9, 2.9, 7.4, 1.45, blueMat],
      [11, -29, 2.9, 2.9, 7.4, 1.45, yellowMat],
      [-24, -40, 2.9, 2.9, 7.2, 1.45, redMat],
      [24, -40, 2.9, 2.9, 7.2, 1.45, blueMat],
      [0, -45, 7.2, 2.9, 2.9, 1.45, yellowMat],
    ];
    for (const [cx, cz, cw, ch, cd, cy, mat] of containers) {
      this.addSolidBox(cx, cy, cz, cw, ch, cd, mat, cy < 3);
    }

    // Wooden forklift crates for chest-high cover
    for (const [kx, kz] of [
      [-5, 6],
      [5, 6],
      [-8, -7],
      [8, -7],
      [0, -32],
    ]) {
      this.addSolidBox(kx, 0.85, kz, 2.2, 1.7, 2.2, crateMat, true);
    }

    this.addSupplyCrates(
      [
        [-14, -18],
        [14, -18],
        [0, -23],
        [-12, -45],
        [12, -45],
      ],
      0xfacc15,
      0xca8a04
    );
  }

  private buildVolcanicFortressMap(): void {
    const basaltTex = this.trackTex(createBasaltTexture(12, 15));
    const lavaTex = this.trackTex(createLavaTexture(3, 12));

    const basaltMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: basaltTex, roughness: 0.9, metalness: 0.1 })
    );
    const obsidianMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.65, metalness: 0.25 })
    );
    const lavaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: lavaTex,
        emissive: 0xea580c,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      })
    );
    const goldTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.7 })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), basaltMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Flanking Glowing Magma Channels along outer edges (with stone curbs)
    for (const sideX of [-30, 30]) {
      const lavaStrip = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(6.5, 86)), lavaMat);
      lavaStrip.rotation.x = -Math.PI / 2;
      lavaStrip.position.set(sideX, 0.02, -12);
      this.scene.add(lavaStrip);
    }

    // Fortress Stone Walls & Battlements
    this.addSolidBox(-37.5, 3.8, -12, 1.4, 7.6, 92, obsidianMat, true);
    this.addSolidBox(37.5, 3.8, -12, 1.4, 7.6, 92, obsidianMat, true);
    this.addSolidBox(0, 3.8, -57.5, 76, 7.6, 1.4, obsidianMat, true);
    this.addSolidBox(0, 3.8, 32.5, 76, 7.6, 1.4, obsidianMat, true);

    // Grand Volcanic Temple Gate at north end
    this.addSolidBox(-11, 5.5, -42, 3.2, 11, 3.2, obsidianMat, true);
    this.addSolidBox(11, 5.5, -42, 3.2, 11, 3.2, obsidianMat, true);
    this.addSolidBox(0, 10.6, -42, 26, 2.2, 3.6, obsidianMat, false);
    this.addSolidBox(0, 12.0, -42, 27, 0.55, 3.8, goldTrimMat, false);

    // Ancient Basalt Pillars & Obsidian Monoliths
    const fortressCover: Array<[number, number, number, number, number, boolean]> = [
      [-9, 5, 2.6, 2.0, 2.0, true],
      [9, 5, 2.6, 2.0, 2.0, true],
      [-17, -6, 3.0, 4.4, 3.0, false],
      [17, -6, 3.0, 4.4, 3.0, false],
      [0, -14, 4.4, 1.8, 2.4, true],
      [-12, -23, 3.4, 2.6, 2.6, false],
      [12, -23, 3.4, 2.6, 2.6, false],
      [0, -31, 3.8, 2.0, 2.2, true],
      [-21, -33, 3.2, 5.0, 3.2, false],
      [21, -33, 3.2, 5.0, 3.2, false],
    ];
    for (const [cx, cz, cw, ch, cd, hasLavaTrim] of fortressCover) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, obsidianMat, true);
      if (hasLavaTrim) {
        this.addSolidBox(cx, ch + 0.08, cz, cw * 0.78, 0.2, cd * 0.78, lavaMat, false);
      }
    }

    this.addSupplyCrates(
      [
        [-15, -15],
        [15, -15],
        [0, -21],
        [-8, -46],
        [8, -46],
      ],
      0xf97316,
      0xc2410c
    );
  }

  private buildSnowOutpostMap(): void {
    const snowTex = this.trackTex(createSnowTexture(12, 15));
    const iceMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.16, metalness: 0.25 })
    );
    const snowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.9, metalness: 0.02 })
    );
    const bunkerMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.22 })
    );
    const frostTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, metalness: 0.05 })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), snowMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Frozen Arctic perimeter & icebergs
    this.addSolidBox(-37.5, 3.6, -12, 1.4, 7.2, 92, bunkerMat, true);
    this.addSolidBox(37.5, 3.6, -12, 1.4, 7.2, 92, bunkerMat, true);
    this.addSolidBox(0, 3.6, -57.5, 76, 7.2, 1.4, bunkerMat, true);
    this.addSolidBox(0, 3.6, 32.5, 76, 7.2, 1.4, bunkerMat, true);

    // Polar Command Hangars & Watchtowers
    this.addSolidBox(-18, 2.2, -38, 10, 4.4, 6.2, bunkerMat, true);
    this.addSolidBox(-18, 4.55, -38, 10.6, 0.45, 6.8, frostTrimMat, false);
    this.addSolidBox(18, 2.2, -38, 10, 4.4, 6.2, bunkerMat, true);
    this.addSolidBox(18, 4.55, -38, 10.6, 0.45, 6.8, frostTrimMat, false);

    // Translucent Blue Ice Glaciers & Tactical Snow Bunkers
    const iceCovers: Array<[number, number, number, number, number, boolean]> = [
      [-10, 6, 4.4, 1.5, 1.5, false],
      [10, 6, 4.4, 1.5, 1.5, false],
      [0, -14, 5.5, 2.2, 2.2, true],
      [-15, -10, 3.2, 3.4, 3.2, true],
      [15, -10, 3.2, 3.4, 3.2, true],
      [-9, -24, 3.6, 1.8, 1.8, false],
      [9, -24, 3.6, 1.8, 1.8, false],
      [0, -45, 5.2, 2.4, 2.4, true],
      [-26, -24, 4.0, 5.4, 4.0, true],
      [26, -24, 4.0, 5.4, 4.0, true],
    ];
    for (const [cx, cz, cw, ch, cd, isIce] of iceCovers) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, isIce ? iceMat : bunkerMat, true);
      this.addSolidBox(cx, ch + 0.14, cz, cw * 0.94, 0.28, cd * 0.94, frostTrimMat, false);
    }

    this.addSupplyCrates(
      [
        [0, -8],
        [-18, -18],
        [18, -18],
        [-8, -42],
        [8, -42],
      ],
      0xbae6fd,
      0x0284c7
    );
  }

  private buildAncientRuinsMap(): void {
    const sandstoneTex = this.trackTex(createSandstoneTexture(12, 15));
    const sandTex = this.trackTex(createSandTexture(12, 16));
    const sandstoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.88, metalness: 0.05 })
    );
    const sandMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94, metalness: 0.02 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.78 })
    );
    const darkStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x57412b, roughness: 0.9, metalness: 0.04 })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), sandstoneMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const oasisSand = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(24, 84)), sandMat);
    oasisSand.rotation.x = -Math.PI / 2;
    oasisSand.position.set(0, 0.015, -12);
    oasisSand.receiveShadow = true;
    this.scene.add(oasisSand);

    // Temple sandstone perimeter walls
    this.addSolidBox(-37.5, 4.0, -12, 1.4, 8.0, 92, darkStoneMat, true);
    this.addSolidBox(37.5, 4.0, -12, 1.4, 8.0, 92, darkStoneMat, true);
    this.addSolidBox(0, 4.0, -57.5, 76, 8.0, 1.4, darkStoneMat, true);
    this.addSolidBox(0, 4.0, 32.5, 76, 8.0, 1.4, darkStoneMat, true);

    // Grand Colonnade Archways & Golden Obelisks
    for (const px of [-20, -10, 10, 20]) {
      this.addSolidBox(px, 4.0, -14, 2.0, 8.0, 2.0, sandstoneMat, true);
    }
    this.addSolidBox(0, 8.4, -14, 44, 1.2, 2.6, sandstoneMat, false);
    this.addSolidBox(0, 9.15, -14, 44.5, 0.35, 2.8, goldMat, false);

    // Obelisks & Low Stone Ruins Cover
    const ruinPillars: Array<[number, number, number, number, number, boolean]> = [
      [-12, 6, 3.6, 1.6, 1.6, false],
      [12, 6, 3.6, 1.6, 1.6, false],
      [0, -4, 3.2, 1.8, 2.0, true],
      [-22, -26, 2.6, 7.5, 2.6, true],
      [22, -26, 2.6, 7.5, 2.6, true],
      [-10, -34, 4.2, 1.8, 1.8, false],
      [10, -34, 4.2, 1.8, 1.8, false],
      [0, -44, 6.2, 3.2, 3.2, true],
    ];
    for (const [cx, cz, cw, ch, cd, goldCap] of ruinPillars) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, sandstoneMat, true);
      if (goldCap) {
        this.addSolidBox(cx, ch + 0.35, cz, cw * 0.72, 0.7, cd * 0.72, goldMat, false);
      }
    }

    this.addSupplyCrates(
      [
        [-16, -2],
        [16, -2],
        [0, -18],
        [-16, -42],
        [16, -42],
      ],
      0xfacc15,
      0xa16207
    );
  }

  private buildNeonHarborMap(): void {
    const deckTex = this.trackTex(createHarborDeckTexture(12, 15));
    const contCyanTex = this.trackTex(createContainerTexture('#0891b2', '#164e63'));
    const contMagentaTex = this.trackTex(createContainerTexture('#be185d', '#831843'));

    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.65, metalness: 0.25 })
    );
    const oceanMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.18, metalness: 0.35 })
    );
    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.45 })
    );
    const cyanContMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: contCyanTex, roughness: 0.55, metalness: 0.3 })
    );
    const magContMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: contMagentaTex, roughness: 0.55, metalness: 0.3 })
    );
    const neonEdgeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );

    const sea = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(340, 340)), oceanMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -0.45, -12);
    this.scene.add(sea);

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), deckMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.addSolidBox(-37.5, 3.2, -12, 1.2, 6.4, 92, wallMat, true);
    this.addSolidBox(37.5, 3.2, -12, 1.2, 6.4, 92, wallMat, true);
    this.addSolidBox(0, 3.2, -57.5, 76, 6.4, 1.2, wallMat, true);
    this.addSolidBox(0, 3.2, 32.5, 76, 6.4, 1.2, wallMat, true);

    // Harbor neon containers & glowing crane pillars
    const blocks: Array<[number, number, number, number, number, number, THREE.Material]> = [
      [-16, 4, 2.9, 2.9, 7.2, 1.45, cyanContMat],
      [16, 4, 2.9, 2.9, 7.2, 1.45, magContMat],
      [-21, -14, 7.4, 2.9, 2.9, 1.45, magContMat],
      [21, -14, 7.4, 2.9, 2.9, 1.45, cyanContMat],
      [0, -14, 3.6, 2.2, 3.6, 1.1, wallMat],
      [-11, -30, 2.9, 2.9, 7.4, 1.45, cyanContMat],
      [11, -30, 2.9, 2.9, 7.4, 1.45, magContMat],
      [0, -44, 8.0, 2.8, 2.8, 1.4, cyanContMat],
    ];
    for (const [cx, cz, cw, ch, cd, cy, mat] of blocks) {
      this.addSolidBox(cx, cy, cz, cw, ch, cd, mat, true);
      this.addSolidBox(cx, cy + ch / 2 + 0.08, cz, cw * 0.92, 0.14, cd * 0.92, neonEdgeMat, false);
    }

    // Lighthouses flanking dock
    for (const lx of [-28, 28]) {
      this.addSolidBox(lx, 6.5, -45, 2.4, 13, 2.4, wallMat, true);
      this.addSolidBox(lx, 13.4, -45, 3.2, 1.0, 3.2, neonEdgeMat, false);
    }

    this.addSupplyCrates(
      [
        [0, 2],
        [-22, -24],
        [22, -24],
        [-12, -46],
        [12, -46],
      ],
      0x22d3ee,
      0x0891b2
    );
  }

  private buildSkyCitadelMap(): void {
    const marbleTex = this.trackTex(createMarbleTileTexture(10, 12));
    const marbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.35, metalness: 0.12 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.8 })
    );
    const azureMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4, metalness: 0.25 })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(76, 92)), marbleMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Floating white-cloud discs below the sky citadel
    const cloudMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 })
    );
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 52 + (i % 3) * 14;
      const puff = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(8 + (i % 4) * 3, 12, 8)), cloudMat);
      puff.scale.set(1.8, 0.45, 1.4);
      puff.position.set(Math.cos(ang) * rad, -4 - (i % 3) * 2, -12 + Math.sin(ang) * rad);
      this.scene.add(puff);
    }

    // Golden-trimmed marble balustrades
    this.addSolidBox(-37.5, 2.4, -12, 1.2, 4.8, 92, marbleMat, true);
    this.addSolidBox(37.5, 2.4, -12, 1.2, 4.8, 92, marbleMat, true);
    this.addSolidBox(0, 2.4, -57.5, 76, 4.8, 1.2, marbleMat, true);
    this.addSolidBox(0, 2.4, 32.5, 76, 4.8, 1.2, marbleMat, true);

    // Celestial Temple Sanctuary & Marble Covers
    const citadelBlocks: Array<[number, number, number, number, number, boolean]> = [
      [-10, 6, 4.6, 1.4, 1.4, true],
      [10, 6, 4.6, 1.4, 1.4, true],
      [0, -12, 4.4, 2.2, 4.4, false],
      [-18, -12, 3.0, 5.2, 3.0, true],
      [18, -12, 3.0, 5.2, 3.0, true],
      [-12, -29, 4.4, 1.7, 1.7, false],
      [12, -29, 4.4, 1.7, 1.7, false],
      [0, -42, 6.4, 3.0, 2.6, true],
      [-23, -39, 3.2, 5.6, 3.2, true],
      [23, -39, 3.2, 5.6, 3.2, true],
    ];
    for (const [cx, cz, cw, ch, cd, goldTrim] of citadelBlocks) {
      this.addSolidBox(cx, ch / 2, cz, cw, ch, cd, marbleMat, true);
      this.addSolidBox(cx, ch + 0.12, cz, cw * 0.94, 0.24, cd * 0.94, goldTrim ? goldMat : azureMat, false);
    }

    this.addSupplyCrates(
      [
        [-14, -4],
        [14, -4],
        [0, -24],
        [-14, -44],
        [14, -44],
      ],
      0xfde047,
      0xca8a04
    );
  }

  private spawnVehicle3D(
    kind: 'car' | 'motorcycle',
    x: number,
    z: number,
    yaw = 0,
    bodyHex = 0x38bdf8
  ): DriveableVehicle3D {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);
    const wheels: THREE.Object3D[] = [];

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.28, metalness: 0.62 })
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.78 })
    );
    const darkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 })
    );
    const tireMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.1 })
    );
    const rimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 })
    );
    const hlMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const tlMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

    if (kind === 'car') {
      const chassis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.74, 4.5)), bodyMat);
      chassis.position.y = 0.68;
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      bodyGroup.add(chassis);
      this.worldOccluders.push(chassis);

      const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.68, 2.38)), bodyMat);
      cabin.position.set(0, 1.34, 0.15);
      cabin.castShadow = true;
      bodyGroup.add(cabin);
      this.worldOccluders.push(cabin);

      const glassBand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.96, 0.44, 2.08)), glassMat);
      glassBand.position.set(0, 1.34, 0.15);
      bodyGroup.add(glassBand);

      const fBump = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.24, 0.24, 0.22)), darkMetalMat);
      fBump.position.set(0, 0.42, -2.28);
      const rBump = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.24, 0.24, 0.22)), darkMetalMat);
      rBump.position.set(0, 0.42, 2.28);
      bodyGroup.add(fBump, rBump);

      // Front points toward local -Z (matching player forward yaw)
      const hlL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.4, 0.18, 0.08)), hlMat);
      hlL.position.set(-0.72, 0.76, -2.26);
      const hlR = hlL.clone();
      hlR.position.x = 0.72;
      const tlL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.18, 0.08)), tlMat);
      tlL.position.set(-0.72, 0.76, 2.26);
      const tlR = tlL.clone();
      tlR.position.x = 0.72;
      bodyGroup.add(hlL, hlR, tlL, tlR);

      const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.39, 0.39, 0.28, 14));
      wheelGeo.rotateZ(Math.PI / 2);
      const rimGeo = this.trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10));
      rimGeo.rotateZ(Math.PI / 2);
      const wheelCoords: Array<[number, number]> = [
        [-1.12, -1.42],
        [1.12, -1.42],
        [-1.12, 1.42],
        [1.12, 1.42],
      ];
      for (const [wx, wz] of wheelCoords) {
        const wPivot = new THREE.Group();
        wPivot.position.set(wx, 0.39, wz);
        const wMesh = new THREE.Mesh(wheelGeo, tireMat);
        wMesh.castShadow = true;
        const rMesh = new THREE.Mesh(rimGeo, rimMat);
        wPivot.add(wMesh, rMesh);
        group.add(wPivot);
        wheels.push(wPivot);
      }
    } else {
      // Sleek Sport Motorcycle
      const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.44, 0.48, 1.55)), bodyMat);
      frame.position.set(0, 0.62, 0);
      frame.castShadow = true;
      bodyGroup.add(frame);
      this.worldOccluders.push(frame);

      const tank = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.48, 0.34, 0.62)), bodyMat);
      tank.position.set(0, 0.92, -0.25);
      bodyGroup.add(tank);

      const seat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.74)), darkMetalMat);
      seat.position.set(0, 0.88, 0.36);
      bodyGroup.add(seat);

      const fairing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.4, 0.45)), glassMat);
      fairing.position.set(0, 1.0, -0.72);
      fairing.rotation.x = 0.35;
      bodyGroup.add(fairing);

      const handleBar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.88, 0.08, 0.1)), rimMat);
      handleBar.position.set(0, 1.08, -0.58);
      bodyGroup.add(handleBar);

      const hl = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.08)), hlMat);
      hl.position.set(0, 0.88, -0.94);
      const tl = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.12, 0.08)), tlMat);
      tl.position.set(0, 0.84, 0.86);
      bodyGroup.add(hl, tl);

      const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14));
      wheelGeo.rotateZ(Math.PI / 2);
      const rimGeo = this.trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 10));
      rimGeo.rotateZ(Math.PI / 2);
      for (const wz of [-0.78, 0.78]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(0, 0.35, wz);
        const wMesh = new THREE.Mesh(wheelGeo, tireMat);
        wMesh.castShadow = true;
        const rMesh = new THREE.Mesh(rimGeo, rimMat);
        wPivot.add(wMesh, rMesh);
        bodyGroup.add(wPivot);
        wheels.push(wPivot);
      }
    }

    this.scene.add(group);
    const vehicle: DriveableVehicle3D = {
      id: `veh_${this.vehicles.length}`,
      kind,
      group,
      bodyGroup,
      wheels,
      x,
      z,
      yaw,
      speed: 0,
      maxSpeed: kind === 'motorcycle' ? 30 : 24,
      accel: kind === 'motorcycle' ? 22 : 16,
      turnRate: kind === 'motorcycle' ? 2.5 : 1.9,
    };
    this.vehicles.push(vehicle);
    return vehicle;
  }

  private addSchoolStructure(cx: number, cz: number, rot90 = false): void {
    const wallTex = this.trackTex(createBuildingWallTexture('#fef3c7', '#0f766e'));
    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.82 }));
    const trimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.55 }));
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.16, metalness: 0.65 }));
    const flagMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    const w = rot90 ? 12 : 20;
    const d = rot90 ? 20 : 12;
    const h = 7.4;
    const t = 0.6;
    const doorW = 3.4;

    // Front + Back + Side walls with walkable classroom entrance
    const segW = (w - doorW) / 2;
    this.addSolidBox(cx - (doorW + segW) / 2, h / 2, cz + d / 2, segW, h, t, wallMat, true);
    this.addSolidBox(cx + (doorW + segW) / 2, h / 2, cz + d / 2, segW, h, t, wallMat, true);
    this.addSolidBox(cx, h - 1.1, cz + d / 2, doorW + 0.4, 2.2, t, trimMat, false, true);
    this.addSolidBox(cx - (doorW + segW) / 2, h / 2, cz - d / 2, segW, h, t, wallMat, true);
    this.addSolidBox(cx + (doorW + segW) / 2, h / 2, cz - d / 2, segW, h, t, wallMat, true);
    this.addSolidBox(cx, h - 1.1, cz - d / 2, doorW + 0.4, 2.2, t, trimMat, false, true);
    this.addSolidBox(cx - w / 2, h / 2, cz, t, h, d, wallMat, true);
    this.addSolidBox(cx + w / 2, h / 2, cz, t, h, d, wallMat, true);

    // Roof, upper trim, school sign & rooftop flag
    this.addSolidBox(cx, h + 0.3, cz, w + 1.0, 0.6, d + 1.0, trimMat, false, true);
    this.addSolidBox(cx, h * 0.68, cz + d / 2 + 0.34, w * 0.72, 1.3, 0.1, glassMat, false, false);
    this.addSolidBox(cx, h * 0.68, cz - d / 2 - 0.34, w * 0.72, 1.3, 0.1, glassMat, false, false);
    this.addSolidBox(cx, h + 2.4, cz, 0.18, 3.6, 0.18, trimMat, false, false);
    this.addSolidBox(cx + 0.85, h + 3.6, cz, 1.5, 0.9, 0.08, flagMat, false, false);
  }

  private addHospitalStructure(cx: number, cz: number, rot90 = false): void {
    const medWhiteMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
    const medCyanMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 }));
    const crossRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.45 })
    );
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, metalness: 0.65 }));
    const w = rot90 ? 14 : 22;
    const d = rot90 ? 22 : 14;
    const h = 9.4;
    const t = 0.65;
    const doorW = 3.8;
    const segW = (w - doorW) / 2;

    // Ground & Upper floor shell with wide ER double doorway
    this.addSolidBox(cx - (doorW + segW) / 2, h / 2, cz + d / 2, segW, h, t, medWhiteMat, true);
    this.addSolidBox(cx + (doorW + segW) / 2, h / 2, cz + d / 2, segW, h, t, medWhiteMat, true);
    this.addSolidBox(cx, h - 1.4, cz + d / 2, doorW + 0.4, 2.8, t, medCyanMat, false, true);
    this.addSolidBox(cx - (doorW + segW) / 2, h / 2, cz - d / 2, segW, h, t, medWhiteMat, true);
    this.addSolidBox(cx + (doorW + segW) / 2, h / 2, cz - d / 2, segW, h, t, medWhiteMat, true);
    this.addSolidBox(cx, h - 1.4, cz - d / 2, doorW + 0.4, 2.8, t, medCyanMat, false, true);
    this.addSolidBox(cx - w / 2, h / 2, cz, t, h, d, medWhiteMat, true);
    this.addSolidBox(cx + w / 2, h / 2, cz, t, h, d, medWhiteMat, true);

    // Roof + Red Cross Medical Sign on both facades & rooftop
    this.addSolidBox(cx, h + 0.35, cz, w + 1.0, 0.7, d + 1.0, medCyanMat, false, true);
    this.addSolidBox(cx, h * 0.45, cz + d / 2 + 0.38, w * 0.66, 1.1, 0.1, glassMat, false, false);
    this.addSolidBox(cx, h * 0.78, cz + d / 2 + 0.38, 0.85, 2.4, 0.14, crossRedMat, false, false);
    this.addSolidBox(cx, h * 0.78, cz + d / 2 + 0.38, 2.4, 0.85, 0.14, crossRedMat, false, false);
    this.addSolidBox(cx, h + 0.76, cz, 1.4, 0.14, 4.4, crossRedMat, false, false);
    this.addSolidBox(cx, h + 0.76, cz, 4.4, 0.14, 1.4, crossRedMat, false, false);
  }

  private addApartmentTower(cx: number, cz: number, w: number, d: number, h: number, hexWall = '#cbd5e1', hexTrim = '#334155'): void {
    const tex = this.trackTex(createBuildingWallTexture(hexWall, hexTrim));
    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.12 }));
    const trimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 }));
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.7 }));

    this.addSolidBox(cx, h / 2, cz, w, h, d, wallMat, true, true);
    this.addSolidBox(cx, h + 0.35, cz, w + 0.8, 0.7, d + 0.8, trimMat, false, true);
    for (let fy = 4; fy < h - 2; fy += 4.2) {
      this.addSolidBox(cx, fy, cz, w + 0.16, 1.05, d + 0.16, glassMat, false, false);
    }
    this.addSolidBox(cx + w * 0.2, h + 1.25, cz - d * 0.2, w * 0.28, 1.1, d * 0.28, trimMat, false, true);
  }

  private buildMegaCityMap(): void {
    const horizonTex = this.trackTex(createGrassFieldTexture(64, 64));
    const cityConcreteTex = this.trackTex(createConcreteTexture(36, 36));
    const asphaltTexV = this.trackTex(createAsphaltRoadTexture(1, 32));
    const asphaltTexH = this.trackTex(createAsphaltRoadTexture(1, 32));
    asphaltTexH.rotation = Math.PI / 2;
    asphaltTexH.center.set(0.5, 0.5);
    const crateTex = this.trackTex(createCrateTexture());

    // 760x760 Horizon Landscape Apron (eliminates void edges)
    const horizonMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: horizonTex, roughness: 0.94, metalness: 0.02 })
    );
    const horizonFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(760, 760)), horizonMat);
    horizonFloor.rotation.x = -Math.PI / 2;
    horizonFloor.position.y = -0.14;
    horizonFloor.receiveShadow = true;
    this.scene.add(horizonFloor);

    // 360x360 Paved Mega-City District
    const cityFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: cityConcreteTex, roughness: 0.84, metalness: 0.06 })
    );
    const cityFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(360, 360)), cityFloorMat);
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.receiveShadow = true;
    this.scene.add(cityFloor);

    // Asphalt Boulevards & Intersections
    const roadMatV = this.trackMat(
      new THREE.MeshStandardMaterial({ map: asphaltTexV, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    const roadMatH = this.trackMat(
      new THREE.MeshStandardMaterial({ map: asphaltTexH, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    const addStreet = (x: number, z: number, w: number, d: number, horiz: boolean) => {
      const m = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(w, d)), horiz ? roadMatH : roadMatV);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.03, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    addStreet(0, 0, 15, 344, false);
    addStreet(-85, 0, 12, 344, false);
    addStreet(85, 0, 12, 344, false);
    addStreet(0, 0, 344, 15, true);
    addStreet(0, -85, 344, 12, true);
    addStreet(0, 85, 344, 12, true);

    // Blue & Red Team Base Plazas (Far Separated at +125 and -125)
    const bluePadMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    const redPadMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    const bluePad = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(11, 28)), bluePadMat);
    bluePad.rotation.x = -Math.PI / 2;
    bluePad.position.set(0, 0.05, 125);
    const redPad = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(11, 28)), redPadMat);
    redPad.rotation.x = -Math.PI / 2;
    redPad.position.set(0, 0.05, -125);
    this.scene.add(bluePad, redPad);

    // City Highway Perimeter Walls
    const barrierMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }));
    this.addSolidBox(-176, 3.0, 0, 2.2, 6.0, 356, barrierMat, true);
    this.addSolidBox(176, 3.0, 0, 2.2, 6.0, 356, barrierMat, true);
    this.addSolidBox(0, 3.0, -176, 356, 6.0, 2.2, barrierMat, true);
    this.addSolidBox(0, 3.0, 176, 356, 6.0, 2.2, barrierMat, true);

    // Schools (مدارس)
    this.addSchoolStructure(-42, 42, false);
    this.addSchoolStructure(42, -42, false);
    this.addSchoolStructure(-125, -42, true);

    // Hospitals (مستشفيات)
    this.addHospitalStructure(42, 42, false);
    this.addHospitalStructure(-42, -42, false);

    // Tall Apartment Towers (عمارات شاهقة)
    const towers: Array<[number, number, number, number, number, string, string]> = [
      [-45, 122, 15, 14, 24, '#e2e8f0', '#334155'],
      [45, 122, 15, 14, 28, '#cbd5e1', '#1e293b'],
      [-45, -122, 15, 14, 26, '#e2e8f0', '#475569'],
      [45, -122, 15, 14, 30, '#f1f5f9', '#334155'],
      [-125, 42, 16, 15, 25, '#fde68a', '#78350f'],
      [125, 42, 16, 15, 29, '#bae6fd', '#0c4a6e'],
      [125, -42, 16, 15, 27, '#fecdd3', '#881337'],
      [-125, -122, 18, 16, 34, '#cbd5e1', '#0f172a'],
      [125, -122, 18, 16, 32, '#e2e8f0', '#1e293b'],
      [-125, 122, 18, 16, 30, '#cbd5e1', '#1e293b'],
      [125, 122, 18, 16, 26, '#e2e8f0', '#334155'],
    ];
    for (const [tx, tz, tw, td, th, wHex, tHex] of towers) {
      this.addApartmentTower(tx, tz, tw, td, th, wHex, tHex);
    }

    // Street Concrete Barricades & Tactical Crates
    const crateMat = this.trackMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.78 }));
    for (const [bx, bz] of [
      [-18, 22], [18, 22], [-18, -22], [18, -22],
      [-16, 102], [16, 102], [-16, -102], [16, -102],
      [-55, 0], [55, 0], [0, 55], [0, -55],
    ]) {
      this.addSolidBox(bx, 0.9, bz, 3.6, 1.8, 1.4, crateMat, true);
    }

    // Trees lining City Parks
    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.3, 0.45, 3.5, 7));
    const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
    const leafGeo = this.trackGeo(new THREE.ConeGeometry(2.3, 4.8, 8));
    const leafMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 }));
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      for (const sx of [-16, 16]) {
        const tz = i * 32;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(sx, 1.75, tz);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(sx, 5.1, tz);
        this.scene.add(trunk, leaf);
        this.obstacles.push({ minX: sx - 0.55, maxX: sx + 0.55, minZ: tz - 0.55, maxZ: tz + 0.55, height: 3.6 });
        this.worldOccluders.push(trunk);
      }
    }

    // Drivable Cars & Motorcycles parked across the Mega City + both team bases!
    const cityVehicles: Array<['car' | 'motorcycle', number, number, number, number]> = [
      ['car', -6, 114, 0, 0x3b82f6],
      ['car', 6, 114, 0, 0x0ea5e9],
      ['motorcycle', -11, 120, 0.25, 0x38bdf8],
      ['motorcycle', 11, 120, -0.25, 0x22c55e],
      ['car', -6, -114, Math.PI, 0xef4444],
      ['car', 6, -114, Math.PI, 0xf97316],
      ['motorcycle', -11, -120, Math.PI - 0.25, 0xf43f5e],
      ['motorcycle', 11, -120, Math.PI + 0.25, 0xfacc15],
      ['car', -81, 18, 0, 0x10b981],
      ['car', 81, -18, Math.PI, 0xa855f7],
      ['motorcycle', 18, 4, Math.PI / 2, 0xeab308],
      ['motorcycle', -18, -4, -Math.PI / 2, 0x06b6d4],
      ['car', -81, -70, 0, 0x64748b],
      ['car', 81, 70, Math.PI, 0xec4899],
    ];
    for (const [kind, vx, vz, vyaw, vcol] of cityVehicles) {
      this.spawnVehicle3D(kind, vx, vz, vyaw, vcol);
    }

    this.addSupplyCrates([
      [0, 0],
      [-42, 32],
      [42, -32],
      [42, 32],
      [-42, -32],
      [0, 85],
      [0, -85],
    ]);
  }

  private buildCustomUserMap(def: CustomMapDef | null): void {
    const theme: CustomMapTheme = def?.theme ?? 'city_day';
    const groundSize = Math.max(80, Math.min(360, def?.groundSize ?? 140));
    const half = groundSize / 2;

    const horizonTex = this.trackTex(
      theme === 'desert'
        ? createSandTexture(40, 40)
        : theme === 'snow'
        ? createSnowTexture(40, 40)
        : createGrassFieldTexture(48, 48)
    );
    const horizonMat = this.trackMat(new THREE.MeshStandardMaterial({ map: horizonTex, roughness: 0.92 }));
    const horizonPlane = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(760, 760)), horizonMat);
    horizonPlane.rotation.x = -Math.PI / 2;
    horizonPlane.position.y = -0.14;
    horizonPlane.receiveShadow = true;
    this.scene.add(horizonPlane);

    const floorTex = this.trackTex(
      theme === 'cyber_night'
        ? createNeonGridTexture(24, 24)
        : theme === 'desert'
        ? createSandstoneTexture(18, 18)
        : theme === 'snow'
        ? createSnowTexture(18, 18)
        : theme === 'island'
        ? createGrassFieldTexture(22, 22)
        : createConcreteTexture(20, 20)
    );
    const floorMat = this.trackMat(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78 }));
    const floorMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(groundSize, groundSize)), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: theme === 'cyber_night' ? 0x1e293b : theme === 'desert' ? 0xb45309 : theme === 'snow' ? 0x64748b : 0x475569,
        roughness: 0.75,
      })
    );
    // Perimeter Walls
    this.addSolidBox(-half, 3.2, 0, 1.4, 6.4, groundSize + 1.4, wallMat, true);
    this.addSolidBox(half, 3.2, 0, 1.4, 6.4, groundSize + 1.4, wallMat, true);
    this.addSolidBox(0, 3.2, -half, groundSize + 1.4, 6.4, 1.4, wallMat, true);
    this.addSolidBox(0, 3.2, half, groundSize + 1.4, 6.4, 1.4, wallMat, true);

    const blueSpawn = def?.blueSpawn ?? { x: 0, z: half * 0.68 };
    const redSpawn = def?.redSpawn ?? { x: 0, z: -half * 0.68 };
    const bMarker = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(2.2, 3.0, 24)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }))
    );
    bMarker.rotation.x = -Math.PI / 2;
    bMarker.position.set(blueSpawn.x, 0.06, blueSpawn.z);
    const rMarker = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(2.2, 3.0, 24)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide }))
    );
    rMarker.rotation.x = -Math.PI / 2;
    rMarker.position.set(redSpawn.x, 0.06, redSpawn.z);
    this.scene.add(bMarker, rMarker);

    const crateMat = this.trackMat(new THREE.MeshStandardMaterial({ map: this.trackTex(createCrateTexture()), roughness: 0.8 }));
    const blockTexMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.trackTex(createBuildingWallTexture('#e2e8f0', '#334155')), roughness: 0.78 })
    );
    const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
    const leafMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 }));

    const objs = def?.objects ?? [];
    for (const obj of objs) {
      const sc = obj.scale ?? 1;
      const rot = obj.rotY ?? 0;
      const colHex = obj.colorHex ? parseInt(obj.colorHex.replace('#', ''), 16) : 0x38bdf8;
      const rot90 = Math.abs(Math.sin(rot)) > 0.7;

      if (obj.kind === 'car' || obj.kind === 'motorcycle') {
        this.spawnVehicle3D(obj.kind, obj.x, obj.z, rot, Number.isFinite(colHex) ? colHex : 0x38bdf8);
      } else if (obj.kind === 'school') {
        this.addSchoolStructure(obj.x, obj.z, rot90);
      } else if (obj.kind === 'hospital') {
        this.addHospitalStructure(obj.x, obj.z, rot90);
      } else if (obj.kind === 'tower') {
        this.addApartmentTower(obj.x, obj.z, 12 * sc, 12 * sc, 24 * sc);
      } else if (obj.kind === 'building') {
        this.addApartmentTower(obj.x, obj.z, 9 * sc, 8 * sc, 7 * sc, '#e7dcc8', '#475569');
      } else if (obj.kind === 'wall') {
        const w = (rot90 ? 1.4 : 10.5) * sc;
        const d = (rot90 ? 10.5 : 1.4) * sc;
        this.addSolidBox(obj.x, 2.0 * sc, obj.z, w, 4.0 * sc, d, blockTexMat, true);
      } else if (obj.kind === 'ramp') {
        this.addSolidBox(obj.x, 0.7 * sc, obj.z, 5.0 * sc, 1.4 * sc, 7.0 * sc, wallMat, true);
      } else if (obj.kind === 'crate') {
        this.addSolidBox(obj.x, 0.95 * sc, obj.z, 2.0 * sc, 1.9 * sc, 2.0 * sc, crateMat, true);
      } else if (obj.kind === 'tree') {
        this.addSolidBox(obj.x, 1.8 * sc, obj.z, 0.8 * sc, 3.6 * sc, 0.8 * sc, trunkMat, true);
        const leaf = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(2.3 * sc, 4.8 * sc, 8)), leafMat);
        leaf.position.set(obj.x, 5.0 * sc, obj.z);
        this.scene.add(leaf);
      }
    }

    if (def?.importedModel && def.importedModel.parts.length > 0) {
      const importedGroup = buildImportedGroupFromPayload(def.importedModel);
      importedGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          this.geometriesToDispose.push(child.geometry);
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => this.materialsToDispose.push(m));
          } else {
            this.materialsToDispose.push(child.material);
          }
          this.worldOccluders.push(child);
        }
      });
      this.scene.add(importedGroup);

      for (const c of def.importedModel.colliders ?? []) {
        this.obstacles.push({
          minX: c.minX - 0.35,
          maxX: c.maxX + 0.35,
          minZ: c.minZ - 0.35,
          maxZ: c.maxZ + 0.35,
          height: c.maxY,
        });
      }
    } else if (objs.length === 0) {
      for (const [cx, cz] of [[-12, 0], [12, 0], [0, -14], [0, 14]]) {
        this.addSolidBox(cx, 1.2, cz, 4.5, 2.4, 2.2, crateMat, true);
      }
    }
    this.addSupplyCrates([[0, 0], [-14, 0], [14, 0]]);
  }

  private buildDesertArenaMap(): void {
    const sandTex = this.trackTex(createSandTexture(24, 24));
    const sandstoneTex = this.trackTex(createSandstoneTexture(12, 12));
    const crateTex = this.trackTex(createCrateTexture());

    const sandMat = this.trackMat(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.9 }));
    const fortMat = this.trackMat(new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.78 }));
    const crateMat = this.trackMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.8 }));
    const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.65 }));

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(80, 96)), sandMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.addSolidBox(-38, 3.2, -12, 1.4, 6.4, 96, fortMat, true);
    this.addSolidBox(38, 3.2, -12, 1.4, 6.4, 96, fortMat, true);
    this.addSolidBox(0, 3.2, -59, 80, 6.4, 1.4, fortMat, true);
    this.addSolidBox(0, 3.2, 34, 80, 6.4, 1.4, fortMat, true);

    // Central Fortress & Flanking Watchtowers
    this.addSolidBox(0, 2.2, -12, 7.5, 4.4, 4.5, fortMat, true);
    this.addSolidBox(0, 4.7, -12, 8.2, 0.5, 5.2, goldMat, false);
    for (const [tx, tz] of [[-22, 6], [22, 6], [-22, -32], [22, -32]]) {
      this.addSolidBox(tx, 3.6, tz, 4.2, 7.2, 4.2, fortMat, true);
      this.addSolidBox(tx, 7.5, tz, 4.8, 0.6, 4.8, goldMat, false);
    }
    for (const [bx, bz] of [[-12, 12], [12, 12], [-14, -14], [14, -14], [-12, -38], [12, -38]]) {
      this.addSolidBox(bx, 1.0, bz, 3.6, 2.0, 1.8, crateMat, true);
    }
    this.spawnVehicle3D('car', -24, 18, 0.2, 0xeab308);
    this.spawnVehicle3D('motorcycle', 24, -44, Math.PI, 0xf97316);
    this.addSupplyCrates([[0, -4], [-22, -12], [22, -12], [0, -42]], 0xfacc15, 0xb45309);
  }

  private buildSpaceStationMap(): void {
    const gridTex = this.trackTex(createNeonGridTexture(22, 24));
    const metalTex = this.trackTex(createIndustrialFloorTexture(14, 16));
    const floorMat = this.trackMat(new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.42, metalness: 0.45 }));
    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.35, metalness: 0.72 }));
    const reactorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x7e22ce,
        emissiveIntensity: 1.25,
        roughness: 0.2,
      })
    );
    const cyanTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
      })
    );

    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(80, 96)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -12);
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.addSolidBox(-38, 3.6, -12, 1.4, 7.2, 96, wallMat, true);
    this.addSolidBox(38, 3.6, -12, 1.4, 7.2, 96, wallMat, true);
    this.addSolidBox(0, 3.6, -59, 80, 7.2, 1.4, wallMat, true);
    this.addSolidBox(0, 3.6, 34, 80, 7.2, 1.4, wallMat, true);

    // Central Plasma Reactor Core & Symmetrical Bulkheads
    this.addSolidBox(0, 2.8, -12, 5.2, 5.6, 5.2, wallMat, true);
    this.addSolidBox(0, 6.2, -12, 3.2, 2.2, 3.2, reactorMat, false);
    for (const [cx, cz, cw, cd] of [
      [-18, 4, 7.5, 2.4], [18, 4, 7.5, 2.4],
      [-18, -28, 7.5, 2.4], [18, -28, 7.5, 2.4],
      [-11, -12, 2.4, 8.2], [11, -12, 2.4, 8.2],
      [0, -40, 10.5, 2.6], [0, 14, 10.5, 2.6],
    ]) {
      this.addSolidBox(cx, 1.8, cz, cw, 3.6, cd, wallMat, true);
      this.addSolidBox(cx, 3.7, cz, cw * 0.9, 0.2, cd * 0.9, cyanTrimMat, false);
    }

    // Overhead orbital star beacons
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.addSolidBox(Math.cos(a) * 28, 12, -12 + Math.sin(a) * 32, 1.6, 1.6, 1.6, reactorMat, false, false);
    }
    this.addSupplyCrates([[0, 4], [-18, -12], [18, -12], [0, -34]], 0xa855f7, 0x38bdf8);
  }

  private buildPlayerVisuals(): void {
    this.viewmodels = buildFpsViewmodels(this.charDef.accentColor, this.skinHex);
    this.viewmodels.setScopeType(this.scopeType);
    this.viewmodels.root.position.set(0.24, -0.22, -0.42);
    this.syncViewmodelWeaponVisibility();
    this.camera.add(this.viewmodels.root);

    this.playerRig = buildRobloxCharacterRig3D(this.charDef, false, this.weaponId, this.skinHex);
    this.playerRig.setCosmetics(this.cosmetics);
    this.playerRig.root.visible = this.perspective === 'tps';
    this.scene.add(this.playerRig.root);

    const domeGeo = this.trackGeo(new THREE.SphereGeometry(1.35, 16, 12));
    const domeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: this.charDef.accentColor,
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      })
    );
    this.shieldDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.shieldDomeMesh.visible = false;
    this.scene.add(this.shieldDomeMesh);
  }

  public setScopeType(scopeType: FpsScopeType): void {
    this.scopeType = scopeType;
    this.viewmodels?.setScopeType(scopeType);
    this.pushHud(true);
  }

  private syncViewmodelWeaponVisibility(): void {
    if (!this.viewmodels) return;
    (Object.keys(this.viewmodels.models) as FpsWeaponId[]).forEach((id) => {
      this.viewmodels.models[id].visible = id === this.weaponId;
    });
  }

  private getWeaponMasterWeaponForRound(round: number): FpsWeaponId {
    const cycle = Math.floor((round - 1) / 2) % 2;
    return cycle === 0 ? this.playerPickedWmWeapon : this.opponentPickedWmWeapon;
  }

  private getArmsRaceWeaponForKills(k: number): FpsWeaponId {
    if (k >= 19) return 'knife';
    const idx = Math.min(ARMS_RACE_LADDER.length - 2, Math.floor(k / 2));
    return ARMS_RACE_LADDER[idx] ?? 'knife';
  }

  public resetModeMatch(nextMode: FpsGameMode = this.mode): void {
    this.mode = nextMode;
    this.matchEnded = null;
    this.kills = 0;
    this.deaths = 0;
    this.score = 0;
    this.headshots = 0;
    this.killstreak = 0;
    this.bestKillstreak = 0;
    this.damageDealt = 0;
    this.dominationCaptures = 0;
    this.survivalWave = 1;
    this.blueScore = 0;
    this.redScore = 0;
    this.roundNumber = 1;
    this.brDamageTick = 0;
    this.outsideZone = false;
    this.nearbyPickup = null;
    this.activeDance = 'none';
    this.hp = this.maxHp;
    this.armor = nextMode === 'battle_royale' || nextMode === 'survival' ? 100 : 50;
    this.isReloading = false;
    this.isCrouching = false;
    this.isSliding = false;
    this.secAbilityCooldown = 0;
    this.adsHeld = false;
    this.adsFactor = 0;
    this.smoothCamReady = false;
    this.backpackMedkits = 2;
    this.backpackArmorPlates = 2;
    this.backpackGrenades = 2;
    this.backpackAmmoPacks = 1;
    for (const c of this.lootCrates) {
      c.opened = false;
      c.mesh.visible = true;
    }
    this.domAccumTimer = 0;
    this.sdRoundTimer = 45;
    this.sdStatusAr =
      nextMode === 'search_destroy' ? 'الجولة 1 — اقضِ على الفريق الأحمر أو دافع عن النقطة' : '';

    for (const pad of this.domPads) {
      pad.owner = 'neutral';
      pad.progress = 0;
      const ringMat = pad.ring.material as THREE.MeshBasicMaterial;
      const beaconMat = pad.beacon.material as THREE.MeshBasicMaterial;
      ringMat.color.setHex(0x94a3b8);
      beaconMat.color.setHex(0x94a3b8);
    }

    if (nextMode === 'weapon_master') {
      const wmW = this.getWeaponMasterWeaponForRound(1);
      this.loadoutSlots = [wmW];
      this.activeSlotIndex = 0;
      this.setActiveWeaponInternal(wmW);
    } else if (nextMode === 'arms_race') {
      const arW = this.getArmsRaceWeaponForKills(0);
      this.loadoutSlots = [arW];
      this.activeSlotIndex = 0;
      this.setActiveWeaponInternal(arW);
    } else if (nextMode === 'battle_royale') {
      this.loadoutSlots = ['m1911', 'knife'];
      this.activeSlotIndex = 0;
      this.setActiveWeaponInternal('m1911');
    } else if (nextMode === 'sniper_only') {
      const picked = FPS_WEAPONS[this.initialSelectedWeaponId]?.category === 'sniper'
        ? this.initialSelectedWeaponId
        : 'awm';
      const secSniper: FpsWeaponId = picked === 'm40a3' ? 'awm' : 'm40a3';
      this.loadoutSlots = [picked, secSniper, 'knife'];
      this.activeSlotIndex = 0;
      this.setActiveWeaponInternal(picked);
    } else {
      const primary: FpsWeaponId =
        this.initialSelectedWeaponId === 'knife' ? 'm416' : this.initialSelectedWeaponId;
      const secondary: FpsWeaponId = primary === 'm1911' ? 'deagle' : 'm1911';
      this.loadoutSlots = [primary, secondary, 'knife'];
      this.activeSlotIndex = 0;
      this.setActiveWeaponInternal(primary);
    }

    // Refill active mag with upgraded capacities
    for (const id of Object.keys(FPS_WEAPONS) as FpsWeaponId[]) {
      const upgSpec = this.getWeaponSpec(id);
      this.magAmmo[id] = upgSpec.magSize;
      this.reserveAmmo[id] = upgSpec.reserveMax;
    }

    for (const wp of this.weaponPickups) {
      wp.active = true;
      wp.respawnTimer = 0;
      wp.group.visible = true;
    }

    if (nextMode === 'battle_royale') {
      this.brZoneCenter.set((Math.random() - 0.5) * 32, (Math.random() - 0.5) * 32);
      this.brZoneRadius = 230;
      this.zoneRingMesh.position.set(this.brZoneCenter.x, 40, this.brZoneCenter.y);
      this.brDropPhase = 'plane';
      this.brPlaneProgress = 0;
      this.brPlanePos.set(-195, 118, 195);
      this.playerPos.set(-195, 116, 195);
      this.playerVel.set(0, 0, 0);
      this.grounded = false;
      this.yaw = -Math.PI * 0.75;
      this.pitch = -0.35;
      if (this.planeGroup) {
        this.planeGroup.visible = true;
        this.planeGroup.position.copy(this.brPlanePos);
        this.planeGroup.lookAt(195, 118, -195);
      }
      if (this.parachuteGroup) this.parachuteGroup.visible = false;
    } else {
      const spawnPt = this.getTeamSpawn(this.preferredTeam, 0);
      this.brZoneCenter.set(0, -15);
      this.brZoneRadius = 38;
      this.brDropPhase = 'ground';
      this.grounded = true;
      this.activeVehicle = null;
      this.playerPos.set(spawnPt.x, 0, spawnPt.z);
      this.playerVel.set(0, 0, 0);
      this.yaw = spawnPt.yaw;
      this.pitch = 0;
      if (this.planeGroup) this.planeGroup.visible = false;
      if (this.parachuteGroup) this.parachuteGroup.visible = false;
    }

    if (this.playerRig) {
      this.playerRig.headMesh.visible = true;
      this.playerRig.root.rotation.x = 0;
    }

    this.matchRemainingSec = this.customDurationSec > 0 ? this.customDurationSec : -1;
    this.zoneRingMesh.visible = nextMode === 'battle_royale';
    this.spawnEnemiesForMode();
    this.pushHud(true);
  }

  private getTeamSpawn(team: 'blue' | 'red' | 'ffa', index = 0): { x: number; z: number; yaw: number } {
    const yawFacing = (sx: number, sz: number, tx: number, tz: number) =>
      Math.atan2(-(tx - sx), -(tz - sz));
    const spread = index === 0 ? 0 : ((index % 5) - 2) * 4.5;

    if (this.mapId === 'custom_map' && this.customMapData) {
      const b = this.customMapData.blueSpawn;
      const r = this.customMapData.redSpawn;
      const sameSpot = Math.hypot(b.x - r.x, b.z - r.z) < 6;
      const half = Math.max(36, Math.min(170, (this.customMapData.groundSize ?? 140) / 2 - 8));
      const bx = sameSpot ? 0 : b.x;
      const bz = sameSpot ? half * 0.65 : b.z;
      const rx = sameSpot ? 0 : r.x;
      const rz = sameSpot ? -half * 0.65 : r.z;

      if (team === 'blue') {
        return {
          x: THREE.MathUtils.clamp(bx + spread, this.arenaMinX + 4, this.arenaMaxX - 4),
          z: THREE.MathUtils.clamp(bz, this.arenaMinZ + 4, this.arenaMaxZ - 4),
          yaw: yawFacing(bx, bz, rx, rz),
        };
      }
      if (team === 'red') {
        return {
          x: THREE.MathUtils.clamp(rx + spread, this.arenaMinX + 4, this.arenaMaxX - 4),
          z: THREE.MathUtils.clamp(rz, this.arenaMinZ + 4, this.arenaMaxZ - 4),
          yaw: yawFacing(rx, rz, bx, bz),
        };
      }
      const ang = (index / 8) * Math.PI * 2;
      const fx = Math.cos(ang) * (half * 0.55);
      const fz = Math.sin(ang) * (half * 0.55);
      return { x: fx, z: fz, yaw: yawFacing(fx, fz, 0, 0) };
    }

    if (this.mapId === 'mega_city') {
      if (team === 'blue') {
        return { x: spread, z: 125, yaw: 0 };
      }
      if (team === 'red') {
        return { x: spread, z: -125, yaw: Math.PI };
      }
      const ang = (index / 10) * Math.PI * 2;
      const fx = Math.cos(ang) * 72;
      const fz = Math.sin(ang) * 72;
      return { x: fx, z: fz, yaw: yawFacing(fx, fz, 0, 0) };
    }

    if (team === 'blue') {
      return { x: spread, z: 24, yaw: 0 };
    }
    if (team === 'red') {
      return { x: spread, z: -48, yaw: Math.PI };
    }
    const ang = (index / 10) * Math.PI * 2;
    const fx = Math.cos(ang) * 24;
    const fz = -14 + Math.sin(ang) * 22;
    return { x: fx, z: fz, yaw: yawFacing(fx, fz, 0, -14) };
  }

  private createHpBarAttachment(parent: THREE.Object3D): HpBarAttachment {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 28;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, 2.38, 0);
    sprite.scale.set(1.25, 0.22, 1);
    sprite.visible = false;
    parent.add(sprite);
    return { sprite, canvas, tex, timer: 0 };
  }

  private drawHpBarAttachment(bar: HpBarAttachment, label: string, hp: number, maxHp: number, isFriendly: boolean): void {
    const ctx = bar.canvas.getContext('2d');
    if (!ctx) return;
    const w = bar.canvas.width;
    const h = bar.canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 6);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.slice(0, 14), w / 2, 12);

    const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.fillStyle = '#334155';
    ctx.fillRect(10, 16, w - 20, 7);
    ctx.fillStyle = isFriendly ? '#38bdf8' : pct > 0.45 ? '#22c55e' : pct > 0.2 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(10, 16, Math.round((w - 20) * pct), 7);

    bar.tex.needsUpdate = true;
    bar.sprite.visible = hp > 0;
    bar.timer = 3.2;
  }

  private disposeHpBarAttachment(bar: HpBarAttachment): void {
    bar.tex.dispose();
    (bar.sprite.material as THREE.SpriteMaterial).dispose();
  }

  private isTeamMode(): boolean {
    return (
      this.mode === 'tdm' ||
      this.mode === 'quad_team' ||
      this.mode === 'domination' ||
      this.mode === 'sniper_only' ||
      this.mode === 'search_destroy'
    );
  }

  private spawnEnemiesForMode(): void {
    for (const e of this.enemies) {
      this.disposeHpBarAttachment(e.hpBar);
      this.scene.remove(e.rig.root);
      e.rig.dispose();
    }
    this.enemies = [];

    if (this.customNoBots) {
      return;
    }

    const pool = CHARACTERS.filter((c) => c.id !== this.charDef.id);
    const botCount =
      this.mode === 'range'
        ? 4
        : this.mode === 'battle_royale'
        ? 32
        : this.mode === 'survival'
        ? Math.min(14, 3 + this.survivalWave * 2)
        : this.isTeamMode()
        ? 7 // 3 Blue allies + 4 Red enemies (+ player = 4v4)
        : this.mode === 'weapon_master'
        ? 1
        : this.mode === 'ffa'
        ? 10
        : 6; // arms_race

    const brTownSpawns: Array<[number, number]> = [
      [-172, 165], [-135, 148], [-96, 174], [-58, 152],
      [42, 168], [88, 154], [134, 170], [176, 144],
      [-182, 86], [-132, 72], [-86, 94], [-42, 64],
      [38, 78], [92, 68], [142, 92], [182, 62],
      [-176, -42], [-128, -68], [-78, -48], [-34, -74],
      [34, -56], [82, -72], [132, -48], [178, -76],
      [-165, -158], [-112, -172], [-56, -148], [-12, -168],
      [44, -154], [98, -176], [146, -152], [180, -166],
    ];

    const sniperPool: FpsWeaponId[] = ['awm', 'psg1', 'm40a3', 'r700', 'dragunov', 'wa2000', 'l96a1'];

    for (let i = 0; i < botCount; i++) {
      const pick = pool[(i * 3 + 1) % Math.max(1, pool.length)] ?? CHARACTERS[0];
      let team: 'blue' | 'red' | 'ffa' = 'red';
      if (this.isTeamMode()) {
        team = i < 3 ? 'blue' : 'red';
      } else if (
        this.mode === 'battle_royale' ||
        this.mode === 'arms_race' ||
        this.mode === 'ffa'
      ) {
        team = 'ffa';
      } else if (this.mode === 'weapon_master') {
        team = 'red';
      }

      const botWeapon: FpsWeaponId =
        this.mode === 'weapon_master'
          ? this.getWeaponMasterWeaponForRound(this.roundNumber)
          : this.mode === 'sniper_only'
          ? sniperPool[i % sniperPool.length]
          : (['m416', 'akm', 'vector', 'spas12', 'aug', 'p90', 'awm'][i % 7] as FpsWeaponId);

      const isEnemyBot =
        this.isTeamMode() || this.mode === 'weapon_master'
          ? team !== this.preferredTeam
          : true;
      const rig = buildRobloxCharacterRig3D(
        pick,
        isEnemyBot,
        botWeapon,
        team === 'blue' ? '#2563eb' : '#dc2626'
      );
      let spawnX = ((i % 4) - 1.5) * 9;
      let spawnZ = -18 - Math.floor(i / 4) * 14;
      let dropHeight = 0;
      let chuteMesh: THREE.Mesh | undefined;

      if (this.mode === 'range') {
        spawnX = ((i % 4) - 1.5) * 6.5;
        spawnZ = -6 - i * 6.5;
      } else if (this.mode === 'battle_royale') {
        const pt = brTownSpawns[i % brTownSpawns.length];
        spawnX = pt[0] + (Math.random() - 0.5) * 8;
        spawnZ = pt[1] + (Math.random() - 0.5) * 8;
        dropHeight = 32 + (i % 6) * 10;
        const chuteGeo = this.trackGeo(
          new THREE.SphereGeometry(1.75, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)
        );
        const chuteMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0xef4444 : 0x38bdf8,
            roughness: 0.65,
            side: THREE.DoubleSide,
          })
        );
        chuteMesh = new THREE.Mesh(chuteGeo, chuteMat);
        chuteMesh.position.set(0, 3.6, 0);
        rig.root.add(chuteMesh);
      } else {
        const sp = this.getTeamSpawn(team, i + 1);
        spawnX = sp.x;
        spawnZ = sp.z;
      }

      rig.root.position.set(spawnX, dropHeight, spawnZ);
      this.scene.add(rig.root);

      const waveHp =
        this.mode === 'survival' ? 90 + this.survivalWave * 16 : 100;
      const hpBar = this.createHpBarAttachment(rig.root);
      this.enemies.push({
        id: `bot_${this.spawnIndex++}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        team,
        charDef: pick,
        rig,
        weaponId: botWeapon,
        skinHex: '#dc2626',
        hp: waveHp,
        maxHp: waveHp,
        alive: true,
        respawnTimer: 0,
        strafePhase: Math.random() * Math.PI * 2,
        fireCooldown: 1.1 + Math.random() * 1.4,
        homePos: new THREE.Vector3(spawnX, 0, spawnZ),
        isDummyTarget: this.mode === 'range',
        kills: 0,
        dropHeight,
        chuteMesh,
        hpBar,
      });
    }
  }

  private setActiveWeaponInternal(id: FpsWeaponId): void {
    this.weaponId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.reloadStageInPlayed = false;
    this.reloadStageRackPlayed = false;
    if (this.viewmodels) {
      for (const mg of Object.values(this.viewmodels.magGroups)) {
        if (mg) {
          mg.position.set(0, 0, 0);
          mg.rotation.set(0, 0, 0);
        }
      }
      for (const bg of Object.values(this.viewmodels.boltGroups)) {
        if (bg) {
          bg.position.set(0, 0, 0);
        }
      }
    }
    if (id === 'knife') this.adsHeld = false;
    this.syncViewmodelWeaponVisibility();
    this.playerRig?.setHeldWeapon(id, this.skinHex);
  }

  public setWeapon(id: FpsWeaponId): void {
    if (this.mode === 'arms_race' || this.mode === 'weapon_master') return;
    if (this.mode === 'sniper_only' && id !== 'knife' && FPS_WEAPONS[id].category !== 'sniper') {
      return;
    }
    const existingIdx = this.loadoutSlots.indexOf(id);
    if (existingIdx >= 0) {
      this.activeSlotIndex = existingIdx;
    } else if (id !== 'knife') {
      this.loadoutSlots[0] = id;
      this.activeSlotIndex = 0;
    }
    if (this.weaponId === id) {
      this.pushHud(true);
      return;
    }
    this.setActiveWeaponInternal(id);
    soundEngine.playUiClick();
    this.pushHud(true);
  }

  public switchWeaponSlot(slotIndex?: number): void {
    if (this.matchEnded || this.loadoutSlots.length <= 1) return;
    const nextIdx =
      typeof slotIndex === 'number'
        ? THREE.MathUtils.clamp(slotIndex, 0, this.loadoutSlots.length - 1)
        : (this.activeSlotIndex + 1) % this.loadoutSlots.length;
    if (nextIdx === this.activeSlotIndex && this.weaponId === this.loadoutSlots[nextIdx]) return;
    this.activeSlotIndex = nextIdx;
    const nextWeapon = this.loadoutSlots[this.activeSlotIndex];
    if (nextWeapon) {
      this.setActiveWeaponInternal(nextWeapon);
      soundEngine.playUiClick();
      this.pushHud(true);
    }
  }

  public setPerspective(p: FpsPerspective): void {
    this.perspective = p;
    if (this.playerRig) {
      this.playerRig.root.visible = p === 'tps' || this.activeDance !== 'none';
    }
    soundEngine.playUiClick();
    this.pushHud(true);
  }

  public togglePerspective(): void {
    this.setPerspective(this.perspective === 'fps' ? 'tps' : 'fps');
  }

  public stopDance(silent = false): void {
    if (this.activeDance === 'none') return;
    this.activeDance = 'none';
    soundEngine.stopDanceGroove(true);
    if (this.playerRig) {
      this.playerRig.root.visible = this.perspective === 'tps';
    }
    if (!silent) {
      this.pushHud(true);
    }
  }

  public triggerDance(danceId?: FpsDanceId): void {
    if (this.matchEnded) return;
    if (danceId === 'none') {
      this.stopDance(false);
      return;
    }
    const chosen = danceId ?? this.preferredDance;
    if (!danceId && this.activeDance === chosen) {
      this.stopDance(false);
      return;
    }
    this.activeDance = chosen;
    this.preferredDance = chosen;
    this.adsHeld = false;
    this.isSliding = false;
    if (this.playerRig) {
      this.playerRig.root.visible = true;
    }
    soundEngine.startDanceGroove(chosen);
    this.pushHud(true);
  }

  public applyRemotePlayers(list: RemoteFpsPlayer[]): void {
    const activeIds = new Set(list.map((p) => p.uid));
    for (const [uid, runtime] of this.remotePeers.entries()) {
      if (!activeIds.has(uid)) {
        this.disposeHpBarAttachment(runtime.hpBar);
        this.scene.remove(runtime.rig.root);
        runtime.rig.dispose();
        this.remotePeers.delete(uid);
      }
    }

    for (const rp of list) {
      let existing = this.remotePeers.get(rp.uid);
      if (!existing) {
        const ch = getCharacterById(rp.characterId);
        const isHostile = this.isTeamMode() ? rp.team !== this.preferredTeam : true;
        const rig = buildRobloxCharacterRig3D(ch, isHostile, rp.weaponId, rp.skinHex);
        rig.root.position.set(rp.x, rp.y, rp.z);
        this.scene.add(rig.root);
        const hpBar = this.createHpBarAttachment(rig.root);
        existing = {
          data: rp,
          rig,
          targetPos: new THREE.Vector3(rp.x, rp.y, rp.z),
          prevPos: new THREE.Vector3(rp.x, rp.y, rp.z),
          lastWeapon: rp.weaponId,
          lastSkin: rp.skinHex,
          lastHp: rp.hp,
          hpBar,
        };
        this.remotePeers.set(rp.uid, existing);
      } else {
        if (rp.hp < existing.lastHp && rp.hp > 0) {
          this.drawHpBarAttachment(existing.hpBar, rp.username, rp.hp, 100, rp.team === this.preferredTeam);
        }
        existing.lastHp = rp.hp;
        existing.data = rp;
        existing.targetPos.set(rp.x, rp.y, rp.z);
        if (rp.weaponId !== existing.lastWeapon || rp.skinHex !== existing.lastSkin) {
          existing.lastWeapon = rp.weaponId;
          existing.lastSkin = rp.skinHex;
          existing.rig.setHeldWeapon(rp.weaponId, rp.skinHex);
        }
      }
      existing.rig.root.visible = rp.alive;
      if (!rp.alive) existing.hpBar.sprite.visible = false;
    }
  }

  public applyIncomingHit(damage: number, attackerName: string, weaponNameAr: string): void {
    if (this.matchEnded || this.shieldTimer > 0) return;
    this.applyDamageToLocalPlayer(damage, attackerName, weaponNameAr);
  }

  public setHeroCharacter(characterId: string): void {
    this.charDef = getCharacterById(characterId);
    this.viewmodels?.setAccentHex(this.charDef.accentColor);
    const wasVisible = this.playerRig?.root.visible ?? false;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    this.playerRig = buildRobloxCharacterRig3D(this.charDef, false, this.weaponId, this.skinHex);
    this.playerRig.setCosmetics(this.cosmetics);
    this.playerRig.root.visible = wasVisible;
    this.scene.add(this.playerRig.root);
    this.pushHud(true);
  }

  public setCosmetics(cosmetics?: FpsCharacterCosmetics): void {
    this.cosmetics = cosmetics;
    this.playerRig?.setCosmetics(cosmetics);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.renderer) {
      this.applyRendererQuality();
    }
    if (this.camera && this.adsFactor < 0.1) {
      this.camera.fov = settings.fov ?? 74;
      this.camera.updateProjectionMatrix();
    }
  }

  public requestPointerLock(): void {
    if (typeof document === 'undefined' || this.matchEnded) return;
    if (document.pointerLockElement !== this.renderer.domElement) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addTouchLook(deltaX: number, deltaY: number): void {
    // Reject micro-jitter & sudden multi-touch jump spikes (prevents scope shake / left-drift)
    if (Math.abs(deltaX) > 120 || Math.abs(deltaY) > 120) return;
    if (this.adsFactor > 0.3 && Math.abs(deltaX) < 0.25 && Math.abs(deltaY) < 0.25) return;
    const sens = 0.004 * (this.settings.cameraSensitivity || 1);
    const adsDamp = this.adsFactor > 0.3 ? 0.42 : 1;
    this.yaw -= deltaX * sens * adsDamp;
    this.pitch = THREE.MathUtils.clamp(this.pitch - deltaY * sens * adsDamp, -1.35, 1.35);
  }

  public getFloorHeightAt(x: number, z: number, curY: number): number {
    let bestY = 0;
    for (let i = 0; i < this.walkableStairs.length; i++) {
      const st = this.walkableStairs[i];
      if (x >= st.minX && x <= st.maxX && z >= st.minZ && z <= st.maxZ) {
        const span = st.axis === 'z' ? st.maxZ - st.minZ : st.maxX - st.minX;
        const pos = st.axis === 'z' ? st.maxZ - z : st.maxX - x;
        const t = THREE.MathUtils.clamp(pos / Math.max(0.1, span), 0, 1);
        const stairY = st.yStart + (st.yEnd - st.yStart) * t;
        if (stairY <= curY + 1.1 && stairY > bestY) bestY = stairY;
      }
    }
    for (let i = 0; i < this.walkableFloors.length; i++) {
      const fl = this.walkableFloors[i];
      if (x >= fl.minX && x <= fl.maxX && z >= fl.minZ && z <= fl.maxZ) {
        if (fl.y <= curY + 0.85 && fl.y > bestY) bestY = fl.y;
      }
    }
    return bestY;
  }

  private getNearbyLootCrate() {
    let best = null;
    let bestD = 3.2;
    for (const c of this.lootCrates) {
      if (c.opened) continue;
      const d = Math.hypot(this.playerPos.x - c.x, this.playerPos.z - c.z);
      if (d < bestD && Math.abs(this.playerPos.y - (c.y - 0.5)) < 2.2) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  public openNearbyLootCrate(): boolean {
    const c = this.getNearbyLootCrate();
    if (!c) return false;
    c.opened = true;
    c.mesh.visible = false;
    this.backpackMedkits += c.medkits;
    this.backpackArmorPlates += c.armorPlates;
    this.backpackGrenades += c.grenades;
    this.backpackAmmoPacks += c.ammoPacks;
    if (c.weaponId && c.weaponId !== 'knife') {
      const slotIdx = this.activeSlotIndex < 2 ? this.activeSlotIndex : 0;
      this.loadoutSlots[slotIdx] = c.weaponId;
      this.weaponId = c.weaponId;
      const spec = this.getWeaponSpec(c.weaponId);
      this.magAmmo[c.weaponId] = spec.magSize;
      this.reserveAmmo[c.weaponId] = (this.reserveAmmo[c.weaponId] ?? 0) + Math.max(spec.magSize * 3, 45);
    }
    soundEngine.playPurchase();
    this.pushHud(true);
    return true;
  }

  public useBackpackMedkit(): boolean {
    if (this.backpackMedkits <= 0 || this.hp >= this.maxHp || this.matchEnded) return false;
    this.backpackMedkits -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    soundEngine.playPurchase();
    this.pushHud(true);
    return true;
  }

  public useBackpackArmor(): boolean {
    if (this.backpackArmorPlates <= 0 || this.armor >= 100 || this.matchEnded) return false;
    this.backpackArmorPlates -= 1;
    this.armor = Math.min(100, this.armor + 50);
    soundEngine.playPurchase();
    this.pushHud(true);
    return true;
  }

  public useBackpackAmmo(): boolean {
    if (this.backpackAmmoPacks <= 0 || this.weaponId === 'knife' || this.matchEnded) return false;
    this.backpackAmmoPacks -= 1;
    const spec = this.getWeaponSpec(this.weaponId);
    this.reserveAmmo[this.weaponId] = (this.reserveAmmo[this.weaponId] ?? 0) + Math.max(spec.magSize * 2, 30);
    soundEngine.playPurchase();
    this.pushHud(true);
    return true;
  }

  public dropBackpackItem(kind: 'medkit' | 'armor' | 'grenade' | 'ammo'): void {
    if (kind === 'medkit' && this.backpackMedkits > 0) this.backpackMedkits -= 1;
    else if (kind === 'armor' && this.backpackArmorPlates > 0) this.backpackArmorPlates -= 1;
    else if (kind === 'grenade' && this.backpackGrenades > 0) this.backpackGrenades -= 1;
    else if (kind === 'ammo' && this.backpackAmmoPacks > 0) this.backpackAmmoPacks -= 1;
    this.pushHud(true);
  }

  public setTouchFire(firing: boolean): void {
    this.touchFiring = firing;
  }

  public toggleAds(force?: boolean): void {
    if (this.weaponId === 'knife') {
      this.adsHeld = false;
      return;
    }
    this.stopDance(true);
    this.adsHeld = typeof force === 'boolean' ? force : !this.adsHeld;
  }

  public jumpFromPlane(): void {
    if (this.mode !== 'battle_royale' || this.brDropPhase !== 'plane' || this.matchEnded) return;
    this.brDropPhase = 'freefall';
    this.playerPos.set(this.brPlanePos.x, this.brPlanePos.y - 2.6, this.brPlanePos.z);
    this.playerVel.set(0, -6.5, 0);
    this.grounded = false;
    soundEngine.playJump(this.charDef.voiceProfile);
    this.pushHud(true);
  }

  public deployParachute(): void {
    if (this.mode !== 'battle_royale' || this.brDropPhase !== 'freefall' || this.matchEnded) return;
    if (this.playerPos.y <= 3.5) return;
    this.brDropPhase = 'parachute';
    this.playerVel.y = Math.max(-7.5, this.playerVel.y);
    if (this.parachuteGroup) {
      this.parachuteGroup.visible = true;
    }
    soundEngine.playSlide();
    this.pushHud(true);
  }

  public pickupNearbyWeapon(): void {
    if (!this.nearbyPickup || !this.nearbyPickup.active || this.matchEnded) return;
    const wp = this.nearbyPickup;
    wp.active = false;
    wp.group.visible = false;
    wp.respawnTimer = 45;
    if (wp.weaponId !== 'knife' && this.loadoutSlots.length > 0) {
      const idx = this.activeSlotIndex < this.loadoutSlots.length && this.loadoutSlots[this.activeSlotIndex] !== 'knife'
        ? this.activeSlotIndex
        : 0;
      this.loadoutSlots[idx] = wp.weaponId;
      this.activeSlotIndex = idx;
    }
    this.setActiveWeaponInternal(wp.weaponId);
    this.magAmmo[wp.weaponId] = FPS_WEAPONS[wp.weaponId].magSize;
    this.reserveAmmo[wp.weaponId] = FPS_WEAPONS[wp.weaponId].reserveMax;
    this.nearbyPickup = null;
    soundEngine.playPurchase();
    this.pushHud(true);
  }

  public toggleVehicleMount(): void {
    if (this.matchEnded || this.brDropPhase !== 'ground') return;
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.speed = 0;
      const sideX = Math.cos(v.yaw) * 2.3;
      const sideZ = -Math.sin(v.yaw) * 2.3;
      const exitX = THREE.MathUtils.clamp(v.x + sideX, this.arenaMinX + 1, this.arenaMaxX - 1);
      const exitZ = THREE.MathUtils.clamp(v.z + sideZ, this.arenaMinZ + 1, this.arenaMaxZ - 1);
      if (!this.collidesAt(exitX, exitZ, 0)) {
        this.playerPos.set(exitX, 0, exitZ);
      } else {
        this.playerPos.set(v.x, 0, v.z);
      }
      this.activeVehicle = null;
      this.grounded = true;
      this.playerVel.set(0, 0, 0);
      soundEngine.playUiClick();
      this.pushHud(true);
      return;
    }

    if (this.nearbyVehicle) {
      this.activeVehicle = this.nearbyVehicle;
      this.isSliding = false;
      this.isCrouching = false;
      this.adsHeld = false;
      this.stopDance(true);
      this.playerPos.set(
        this.activeVehicle.x,
        this.activeVehicle.kind === 'motorcycle' ? 0.55 : 0.72,
        this.activeVehicle.z
      );
      soundEngine.playUiClick();
      this.pushHud(true);
    }
  }

  public triggerInteractOrReload(): void {
    if (this.getNearbyLootCrate()) {
      this.openNearbyLootCrate();
    } else if (this.nearbyPickup && this.nearbyPickup.active) {
      this.pickupNearbyWeapon();
    } else if (this.activeVehicle || this.nearbyVehicle) {
      this.toggleVehicleMount();
    } else {
      this.triggerReload();
    }
  }

  public triggerJump(): void {
    if (this.matchEnded) return;
    if (this.activeVehicle) {
      this.toggleVehicleMount();
      return;
    }
    if (this.brDropPhase === 'plane') {
      this.jumpFromPlane();
      return;
    }
    if (this.brDropPhase === 'freefall') {
      this.deployParachute();
      return;
    }
    if (this.brDropPhase === 'parachute') return;
    if (!this.grounded && !this.isSliding) return;
    this.stopDance(true);
    this.isSliding = false;
    this.isCrouching = false;
    this.playerVel.y = 7.4 * this.charDef.jumpMultiplier;
    this.grounded = false;
    soundEngine.playJump(this.charDef.voiceProfile);
  }

  public triggerSlide(): void {
    if (!this.grounded || this.isSliding || this.slideCooldown > 0 || this.matchEnded || this.activeVehicle) return;
    this.stopDance(true);
    this.isCrouching = false;
    this.isSliding = true;
    this.slideTimer = 0.62;
    this.slideCooldown = 0.72;
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.slideDir.copy(_forward);
    soundEngine.playSlide();

    const dustGeo = this.trackGeo(new THREE.RingGeometry(0.35, 1.05, 18));
    const dustMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    const dust = new THREE.Mesh(dustGeo, dustMat);
    dust.rotation.x = -Math.PI / 2;
    dust.position.set(this.playerPos.x, this.playerPos.y + 0.08, this.playerPos.z);
    this.scene.add(dust);
    this.tracers.push({ mesh: dust, life: 0.28 });
  }

  public triggerCrouchOrSlide(forceCrouchOnly = false): void {
    if (!this.grounded || this.matchEnded || this.activeVehicle) return;
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (!forceCrouchOnly && horizSpeed > 5.0 && !this.isSliding && this.slideCooldown <= 0) {
      this.triggerSlide();
      return;
    }
    this.stopDance(true);
    this.isSliding = false;
    this.isCrouching = !this.isCrouching;
    this.pushHud(true);
  }

  public triggerSecondaryPower(): void {
    if (this.secAbilityCooldown > 0 || this.matchEnded) return;
    this.stopDance(true);
    this.secAbilityCooldown = 8.0;
    this.hp = Math.min(this.maxHp, this.hp + 22);
    this.armor = Math.min(100, this.armor + 25);
    const spec = this.getWeaponSpec();
    if (!spec.isMelee) {
      this.magAmmo[this.weaponId] = Math.min(spec.magSize, this.magAmmo[this.weaponId] + 12);
    }
    this.speedBoostTimer = Math.max(this.speedBoostTimer, 2.4);
    soundEngine.playPurchase();

    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.45, 1.35, 24));
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.playerPos.x, this.playerPos.y + 0.16, this.playerPos.z);
    this.scene.add(ring);
    this.tracers.push({ mesh: ring, life: 0.34 });
    this.pushHud(true);
  }

  public triggerReload(): void {
    const spec = this.getWeaponSpec();
    if (spec.isMelee || this.isReloading) return;
    if (this.magAmmo[this.weaponId] >= spec.magSize) return;
    if (this.reserveAmmo[this.weaponId] <= 0) return;

    this.stopDance(true);
    this.isReloading = true;
    this.reloadDuration = Math.max(0.5, spec.reloadSec);
    this.reloadTimer = this.reloadDuration;
    this.reloadStageInPlayed = false;
    this.reloadStageRackPlayed = false;
    this.adsHeld = false;
    soundEngine.playReloadMagOut();
    this.pushHud(true);
  }

  public triggerEvoPower(): void {
    if (this.evoCooldown > 0 || this.matchEnded) return;
    this.stopDance(true);
    this.evoCooldown = Math.max(2.3, this.charDef.cooldownSec * 1.4);
    soundEngine.playAbility(this.charDef.voiceProfile);

    const ability = this.charDef.ability;
    const spawnFloorRing = (col: number, radius = 0.85, life = 0.3) => {
      const ringGeo = this.trackGeo(new THREE.RingGeometry(0.4, radius, 28));
      const ringMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(this.playerPos.x, this.playerPos.y + 0.15, this.playerPos.z);
      this.scene.add(ring);
      this.tracers.push({ mesh: ring, life });
    };

    const launchOrb = (dirVec: THREE.Vector3, damage: number, aoeRadius: number, speed = 35, size = 0.26) => {
      const orbGeo = this.trackGeo(new THREE.SphereGeometry(size, 12, 10));
      const orbMat = this.trackMat(
        new THREE.MeshBasicMaterial({ color: this.charDef.accentColor })
      );
      const orbMesh = new THREE.Mesh(orbGeo, orbMat);
      orbMesh.position
        .set(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z)
        .addScaledVector(dirVec, 1.0);
      this.scene.add(orbMesh);
      this.orbs.push({
        mesh: orbMesh,
        vel: dirVec.clone().multiplyScalar(speed),
        life: 2.2,
        isEnemy: false,
        attackerTeam: this.preferredTeam,
        attackerName: this.charDef.nameAr,
        damage,
        aoeRadius,
      });
    };

    if (
      ability === 'crispy_salad_heal' ||
      ability === 'dazzling_smile_flash' ||
      ability === 'cursed_bandage_snare'
    ) {
      this.hp = Math.min(100, this.hp + 28);
      this.armor = Math.min(100, this.armor + 35);
      this.shieldTimer = 3.2;
      this.speedBoostTimer = 3.2;
      spawnFloorRing(this.charDef.accentColor, 1.4, 0.35);
    } else if (
      ability === 'orbital_thunder_strike' ||
      ability === 'armored_shell_spin' ||
      ability === 'pou_elastic_smash' ||
      ability === 'chubby_gravity_bounce' ||
      ability === 'neon_chain_lightning' ||
      ability === 'mango_slip_trap'
    ) {
      this.shieldTimer = 3.8;
      this.speedBoostTimer = 3.8;
      this.armor = Math.min(100, this.armor + 35);
      if (ability === 'pou_elastic_smash' || ability === 'chubby_gravity_bounce') {
        this.playerVel.y = 10.5 * this.charDef.jumpMultiplier;
        this.grounded = false;
      }
      spawnFloorRing(this.charDef.accentColor, 1.3, 0.3);
    } else if (
      ability === 'tpose_levitation_spin' ||
      ability === 'royal_frog_barrage' ||
      ability === 'dragon_shoryu_burst'
    ) {
      this.playerVel.y = 12.6 * this.charDef.jumpMultiplier;
      this.grounded = false;
      this.shieldTimer = 2.0;
      _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      launchOrb(_forward, 85, 4.2, 34, 0.24);
    } else if (
      ability === 'creeper_tnt_detonation' ||
      ability === 'hellfire_ember_eruption' ||
      ability === 'chaotic_hair_whirl' ||
      ability === 'elder_earthquake_clap' ||
      ability === 'giggle_sonic_ring' ||
      ability === 'rock_guitar_shockwave' ||
      ability === 'disco_spotlight_stun'
    ) {
      spawnFloorRing(this.charDef.accentColor, 2.2, 0.36);
      this.shieldTimer = 1.4;
      for (const bot of this.enemies) {
        if (!bot.alive || (this.isTeamMode() && bot.team === this.preferredTeam)) continue;
        if (bot.rig.root.position.distanceTo(this.playerPos) < 12.5) {
          this.damageEnemyBot(bot, 86, false, this.charDef.abilityNameAr, this.preferredTeam, this.charDef.nameAr);
        }
      }
    } else if (
      ability === 'royal_crown_nova' ||
      ability === 'phantom_katana_slash' ||
      ability === 'crimson_jet_overdrive' ||
      ability === 'chili_crunch_nova'
    ) {
      this.speedBoostTimer = 2.6;
      this.shieldTimer = 1.8;
      _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      for (const spread of [-0.14, 0, 0.14]) {
        const dir = _forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread).normalize();
        launchOrb(dir, 58, 3.2, 38, 0.22);
      }
    } else {
      // Sniper / Heavy Energy Beam abilities (jacko_sniper_volley, cryo_tsunami_burst, bubble_tidal_cannon, granny_turbo_slipper, skull_sonic_roar, etc.)
      _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const speed = ability === 'jacko_sniper_volley' ? 54 : 36;
      launchOrb(_forward, 105, 4.8, speed, 0.29);
    }
    this.pushHud(true);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onVisibilityChange = (): void => {
    this.tabHidden = typeof document !== 'undefined' && document.hidden;
    if (!this.tabHidden) {
      const now = performance.now();
      this.lastFrameMs = now;
      this.lastRenderMs = now;
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer?.domElement?.addEventListener('webglcontextlost', this.onContextLost);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer?.domElement?.removeEventListener('webglcontextlost', this.onContextLost);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud(true);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.pointerLocked) e.preventDefault();
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || this.matchEnded) return;
    const sens = 0.0022 * (this.settings.cameraSensitivity || 1);
    const adsDamp = this.adsFactor > 0.3 ? 0.48 : 1;
    this.yaw -= e.movementX * sens * adsDamp;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens * adsDamp, -1.35, 1.35);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.target !== this.renderer.domElement || this.matchEnded) return;
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseFiring = true;
    } else if (e.button === 2) {
      this.toggleAds(true);
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseFiring = false;
    } else if (e.button === 2) {
      this.toggleAds(false);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'KeyP') {
      this.onToggleSettings?.();
      return;
    }
    if (this.matchEnded) return;
    if (e.code === 'Space') this.triggerJump();
    else if (e.code === 'KeyF') this.triggerInteractOrReload();
    else if (e.code === 'KeyG') this.toggleVehicleMount();
    else if (e.code === 'Tab') {
      e.preventDefault();
      this.switchWeaponSlot();
    } else if (e.code === 'KeyQ') this.triggerSecondaryPower();
    else if (e.code === 'KeyC') this.triggerCrouchOrSlide(false);
    else if (e.code === 'ControlLeft') this.triggerCrouchOrSlide(true);
    else if (e.code === 'KeyR') this.triggerReload();
    else if (e.code === 'KeyE') this.triggerEvoPower();
    else if (e.code === 'KeyV') this.togglePerspective();
    else if (e.code === 'KeyB') this.triggerDance();
    else if (e.code === 'Digit1') this.switchWeaponSlot(0);
    else if (e.code === 'Digit2') this.switchWeaponSlot(1);
    else if (e.code === 'Digit3') this.switchWeaponSlot(2);
    else if (e.code === 'Digit4') this.setWeapon('mp5');
    else if (e.code === 'Digit5') this.setWeapon('p90');
    else if (e.code === 'Digit6') this.setWeapon('death_machine');
    else if (e.code === 'Digit7') this.setWeapon('awm');
    else if (e.code === 'Digit8') this.setWeapon('spas12');
    else if (e.code === 'Digit9') this.setWeapon('rpg7');
    else if (e.code === 'Digit0') this.setWeapon('knife');
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(fn: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
            gl.deleteSync(sync);
            this.timeoutId = window.setTimeout(fn, 16);
          } else {
            this.timeoutId = window.setTimeout(poll, 16);
          }
        };
        this.timeoutId = window.setTimeout(poll, 16);
        return;
      }
    }
    this.timeoutId = window.setTimeout(fn, 80);
  }

  private tick(): void {
    if (this.disposed) return;
    if (this.tabHidden) {
      this.timeoutId = window.setTimeout(() => this.scheduleNextFrame(), 250);
      return;
    }
    const now = performance.now();
    const cap = this.settings.fpsCap ?? 60;
    const minInterval = cap >= 120 ? 0 : Math.max(0, 1000 / cap - 1.2);
    if (!this.isSoftwareGl && minInterval > 0 && now - this.lastRenderMs < minInterval) {
      this.scheduleNextFrame();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.lastRenderMs = now;

    // Cooldown-safe adaptive DPR governor for weak browsers/tablets
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.8) {
      const fps = this.fpsFrames / this.fpsAccum;
      if (!this.isSoftwareGl && this.settings.autoQuality && now - this.lastAdaptMs > 3000) {
        if (fps < 26 && this.autoScale > 0.68) {
          this.autoScale = Math.max(0.68, this.autoScale - 0.14);
          const baseCap = this.settings.graphicsQuality === 'high' ? 1.6 : this.settings.graphicsQuality === 'low' ? 0.9 : 1.25;
          this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, baseCap) * this.autoScale);
          this.lastAdaptMs = now;
        }
      }
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Throttled spatial distance culling on large open worlds
    if (this.cullObjects.length > 0) {
      this.cullTimer += dt;
      if (this.cullTimer >= 0.2) {
        this.cullTimer = 0;
        const maxDistSq = (this.settings.graphicsQuality === 'low' ? 140 : 210) ** 2;
        const px = this.playerPos.x;
        const pz = this.playerPos.z;
        for (let i = 0; i < this.cullObjects.length; i++) {
          const obj = this.cullObjects[i];
          const dx = obj.position.x - px;
          const dz = obj.position.z - pz;
          obj.visible = dx * dx + dz * dz <= maxDistSq;
        }
      }
    }

    // Blink futuristic plane nav/strobe lights when flying
    if (this.planeGroup?.visible && this.planeNavLights.length > 0) {
      const blink = Math.floor(now / 380) % 2 === 0;
      for (let i = 0; i < this.planeNavLights.length; i++) {
        this.planeNavLights[i].visible = i === 2 ? blink : true;
      }
    }

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private update(dt: number): void {
    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.optionsJustPressed || pad.actions.pause.justPressed) {
      this.onToggleSettings?.();
    }

    if (this.matchEnded) {
      this.mouseFiring = false;
      this.touchFiring = false;
      return;
    }

    if (this.matchRemainingSec > 0) {
      this.matchRemainingSec = Math.max(0, this.matchRemainingSec - dt);
      if (this.matchRemainingSec <= 0) {
        const blueWon = this.blueScore >= this.redScore;
        this.finishMatch(
          this.preferredTeam === 'blue' ? blueWon : !blueWon,
          blueWon ? 1 : 2,
          'انتهى وقت الغرفة المخصصة!'
        );
        return;
      }
    }

    if (Math.abs(pad.lookX) > 0.01 || Math.abs(pad.lookY) > 0.01) {
      const sens = 2.6 * (this.settings.cameraSensitivity || 1);
      this.yaw -= pad.lookX * sens * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch - pad.lookY * sens * dt, -1.35, 1.35);
    }
    if (pad.actions.jump.justPressed || pad.crossJustPressed) this.triggerJump();
    if (pad.actions.crouch.justPressed || pad.circleJustPressed) this.triggerCrouchOrSlide(false);
    if (pad.actions.ability.justPressed || pad.r1JustPressed) this.triggerEvoPower();
    if (pad.l1JustPressed) this.triggerSecondaryPower();
    if (pad.actions.interact.justPressed) this.triggerInteractOrReload();
    else if (pad.actions.reload.justPressed) this.triggerReload();
    if (pad.actions.switch_weapon.justPressed || pad.triangleJustPressed) this.switchWeaponSlot();

    // Timers
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (this.evoCooldown > 0) this.evoCooldown = Math.max(0, this.evoCooldown - dt);
    if (this.secAbilityCooldown > 0) this.secAbilityCooldown = Math.max(0, this.secAbilityCooldown - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.knifeSwingTimer > 0) this.knifeSwingTimer = Math.max(0, this.knifeSwingTimer - dt);
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
      if (this.hitmarkerTimer <= 0) this.hitmarkerKind = 'none';
    }
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      if (this.muzzleTimer <= 0) {
        this.viewmodels.muzzleFlash.visible = false;
      }
    }

    let reloadProgress = 0;
    if (this.isReloading) {
      this.reloadTimer -= dt;
      reloadProgress = THREE.MathUtils.clamp(
        1 - this.reloadTimer / Math.max(0.1, this.reloadDuration),
        0,
        1
      );
      if (!this.reloadStageInPlayed && reloadProgress >= 0.45) {
        this.reloadStageInPlayed = true;
        soundEngine.playReloadMagIn();
      }
      if (!this.reloadStageRackPlayed && reloadProgress >= 0.8) {
        this.reloadStageRackPlayed = true;
        soundEngine.playReloadBoltRack();
      }
      if (this.reloadTimer <= 0) {
        const spec = this.getWeaponSpec();
        const needed = spec.magSize - this.magAmmo[this.weaponId];
        const loaded = Math.min(needed, this.reserveAmmo[this.weaponId]);
        this.magAmmo[this.weaponId] += loaded;
        this.reserveAmmo[this.weaponId] -= loaded;
        this.isReloading = false;
        reloadProgress = 0;
        const mg = this.viewmodels.magGroups[this.weaponId];
        const bg = this.viewmodels.boltGroups[this.weaponId];
        if (mg) {
          mg.position.set(0, 0, 0);
          mg.rotation.set(0, 0, 0);
        }
        if (bg) bg.position.set(0, 0, 0);
      }
    }

    // Horizontal Movement
    let inputX = this.touchMoveX;
    let inputZ = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
    if (Math.abs(pad.moveX) > 0.16) inputX = pad.moveX;
    if (Math.abs(pad.moveY) > 0.16) inputZ = pad.moveY;

    if (Math.abs(inputX) > 0.15 || Math.abs(inputZ) > 0.15) {
      this.stopDance(true);
    }

    const spec = FPS_WEAPONS[this.weaponId];
    const sprintHeld =
      !this.isCrouching && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || inputZ < -0.75);
    const speedMult =
      this.charDef.speedMultiplier *
      spec.speedBonus *
      (this.speedBoostTimer > 0 ? 1.35 : 1.0) *
      (this.isCrouching ? 0.62 : 1.0) *
      (this.adsFactor > 0.4 ? 0.68 : sprintHeld ? 1.24 : 1.0);
    const moveSpeed = 7.6 * speedMult;

    // Spin transport plane propellers when visible
    if (this.planeGroup && this.planeGroup.visible) {
      for (const prop of this.planeProps) {
        prop.rotation.z += dt * 36;
      }
      if (this.brDropPhase !== 'plane') {
        this.brPlaneProgress += dt / 28;
        const px = THREE.MathUtils.lerp(-195, 195, this.brPlaneProgress);
        const pz = THREE.MathUtils.lerp(195, -195, this.brPlaneProgress);
        this.brPlanePos.set(px, 118, pz);
        this.planeGroup.position.copy(this.brPlanePos);
        if (this.brPlaneProgress >= 1.25) {
          this.planeGroup.visible = false;
        }
      }
    }

    if (this.brDropPhase === 'plane') {
      this.brPlaneProgress = Math.min(1, this.brPlaneProgress + dt / 28);
      const px = THREE.MathUtils.lerp(-195, 195, this.brPlaneProgress);
      const pz = THREE.MathUtils.lerp(195, -195, this.brPlaneProgress);
      this.brPlanePos.set(px, 118, pz);
      if (this.planeGroup) {
        this.planeGroup.visible = true;
        this.planeGroup.position.copy(this.brPlanePos);
        this.planeGroup.lookAt(195, 118, -195);
      }
      this.playerPos.set(px, 116, pz);
      if (this.brPlaneProgress >= 1) {
        this.jumpFromPlane();
      }
    } else if (this.brDropPhase === 'freefall' || this.brDropPhase === 'parachute') {
      const airSpeed = this.brDropPhase === 'freefall' ? 24 : 19;
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _moveDir.set(0, 0, 0).addScaledVector(_right, inputX).addScaledVector(_forward, -inputZ);
      // Forward glide automatically if steering or leaning forward
      if (_moveDir.lengthSq() > 1) _moveDir.normalize();
      this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, _moveDir.x * airSpeed, 1 - Math.exp(-8 * dt));
      this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, _moveDir.z * airSpeed, 1 - Math.exp(-8 * dt));

      if (this.brDropPhase === 'freefall') {
        this.playerVel.y = Math.max(-24, this.playerVel.y - 12 * dt);
        if (this.playerPos.y <= 22) {
          this.deployParachute();
        }
      } else {
        this.playerVel.y = THREE.MathUtils.lerp(this.playerVel.y, -7.8, 1 - Math.exp(-6 * dt));
      }

      this.playerPos.x = THREE.MathUtils.clamp(
        this.playerPos.x + this.playerVel.x * dt,
        this.arenaMinX + 2,
        this.arenaMaxX - 2
      );
      this.playerPos.z = THREE.MathUtils.clamp(
        this.playerPos.z + this.playerVel.z * dt,
        this.arenaMinZ + 2,
        this.arenaMaxZ - 2
      );
      this.playerPos.y += this.playerVel.y * dt;

      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.grounded = true;
        this.brDropPhase = 'ground';
        if (this.parachuteGroup) this.parachuteGroup.visible = false;
        if (this.playerRig) {
          this.playerRig.headMesh.visible = true;
          this.playerRig.root.rotation.x = 0;
        }
        soundEngine.playSlide();
      }
    } else if (this.activeVehicle) {
      const v = this.activeVehicle;
      const throttle = -inputZ; // W gives inputZ = -1 -> throttle = +1
      if (Math.abs(throttle) > 0.08) {
        v.speed = THREE.MathUtils.clamp(
          v.speed + throttle * v.accel * dt,
          -v.maxSpeed * 0.45,
          v.maxSpeed
        );
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 3.2, dt);
      }
      if (Math.abs(v.speed) > 0.4 && Math.abs(inputX) > 0.08) {
        const steerSign = v.speed >= 0 ? -1 : 1;
        v.yaw += inputX * steerSign * v.turnRate * dt;
      }
      if (v.kind === 'motorcycle') {
        v.bodyGroup.rotation.z = THREE.MathUtils.damp(
          v.bodyGroup.rotation.z,
          -inputX * 0.34 * Math.min(1, Math.abs(v.speed) / 10),
          10,
          dt
        );
      }
      const vx = -Math.sin(v.yaw) * v.speed;
      const vz = -Math.cos(v.yaw) * v.speed;
      const nx = THREE.MathUtils.clamp(v.x + vx * dt, this.arenaMinX + 2.5, this.arenaMaxX - 2.5);
      const nz = THREE.MathUtils.clamp(v.z + vz * dt, this.arenaMinZ + 2.5, this.arenaMaxZ - 2.5);
      if (!this.collidesAt(nx, v.z, 0.2)) v.x = nx;
      else v.speed *= 0.25;
      if (!this.collidesAt(v.x, nz, 0.2)) v.z = nz;
      else v.speed *= 0.25;

      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
      const wheelSpin = (v.speed / 0.38) * dt;
      for (const wMesh of v.wheels) {
        wMesh.rotation.x -= wheelSpin;
      }
      this.playerPos.set(v.x, v.kind === 'motorcycle' ? 0.55 : 0.72, v.z);
      this.playerVel.set(vx, 0, vz);
      this.grounded = true;
    } else {
      if (this.isSliding) {
        this.slideTimer -= dt;
        const slideT = 1 - Math.max(0, Math.min(1, this.slideTimer / 0.62));
        const slideSpd = THREE.MathUtils.lerp(15.6, 8.8, slideT) * this.charDef.speedMultiplier;
        _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        this.playerVel.x = this.slideDir.x * slideSpd + _right.x * inputX * 2.2;
        this.playerVel.z = this.slideDir.z * slideSpd + _right.z * inputX * 2.2;
        if (this.slideTimer <= 0) this.isSliding = false;
      } else {
        _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        _moveDir.set(0, 0, 0).addScaledVector(_right, inputX).addScaledVector(_forward, -inputZ);
        if (_moveDir.lengthSq() > 1) _moveDir.normalize();
        this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, _moveDir.x * moveSpeed, 1 - Math.exp(-14 * dt));
        this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, _moveDir.z * moveSpeed, 1 - Math.exp(-14 * dt));
      }

      this.playerVel.y -= 21 * dt;
      const nextX = THREE.MathUtils.clamp(
        this.playerPos.x + this.playerVel.x * dt,
        this.arenaMinX,
        this.arenaMaxX
      );
      if (!this.collidesAt(nextX, this.playerPos.z, this.playerPos.y)) this.playerPos.x = nextX;
      const nextZ = THREE.MathUtils.clamp(
        this.playerPos.z + this.playerVel.z * dt,
        this.arenaMinZ,
        this.arenaMaxZ
      );
      if (!this.collidesAt(this.playerPos.x, nextZ, this.playerPos.y)) this.playerPos.z = nextZ;

      this.playerPos.y += this.playerVel.y * dt;
      const floorH = this.getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      if (this.playerPos.y <= floorH) {
        this.playerPos.y = floorH;
        this.playerVel.y = 0;
        this.grounded = true;
      }
    }

    // ADS Zoom & FOV
    this.adsFactor = THREE.MathUtils.damp(
      this.adsFactor,
      this.brDropPhase === 'ground' &&
        (this.adsHeld || pad.l2Down || pad.adsDown || pad.actions.aim.down) &&
        !this.isReloading &&
        !spec.isMelee &&
        this.activeDance === 'none'
        ? 1
        : 0,
      18,
      dt
    );
    const hasCustomOptic = Boolean(spec.supportsScope);
    const adsFov = hasCustomOptic ? SCOPE_SPECS[this.scopeType].fov : spec.defaultAdsFov;
    const groundFov = this.settings.fov ?? 74;
    const baseAirFov =
      this.brDropPhase === 'freefall'
        ? groundFov + 12
        : this.brDropPhase === 'parachute'
        ? groundFov + 4
        : this.isSliding
        ? groundFov + 7
        : this.activeVehicle
        ? groundFov + Math.min(10, Math.abs(this.activeVehicle.speed) * 0.32)
        : groundFov;
    const targetFov = THREE.MathUtils.lerp(baseAirFov, adsFov, this.adsFactor);
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Camera Placement: Plane Overview, Driving Chase Cam, Skydiving, Parachute, Ground FPS/TPS
    const targetEye = this.isSliding ? 0.94 : this.isCrouching ? 1.18 : 1.72;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, 1 - Math.exp(-16 * dt));
    const inAirDrop = this.brDropPhase === 'freefall' || this.brDropPhase === 'parachute';
    const useThirdPersonCam =
      this.brDropPhase === 'plane' ||
      Boolean(this.activeVehicle && this.adsFactor < 0.45) ||
      ((this.perspective === 'tps' || this.activeDance !== 'none') && this.adsFactor < 0.45);

    if (this.brDropPhase === 'plane') {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _camDesired
        .set(this.brPlanePos.x, this.brPlanePos.y + 5.2, this.brPlanePos.z)
        .addScaledVector(_forward, -15.5);
      this.camera.position.copy(_camDesired);
    } else if (this.activeVehicle && this.adsFactor < 0.45) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const vBack = this.activeVehicle.kind === 'motorcycle' ? 4.8 : 6.6;
      const vUp = this.activeVehicle.kind === 'motorcycle' ? 2.2 : 2.85;
      _camDesired
        .set(this.activeVehicle.x, vUp + Math.sin(this.pitch) * 1.4, this.activeVehicle.z)
        .addScaledVector(_forward, -vBack);
      _camDesired.y = Math.max(1.0, _camDesired.y);
      this.camera.position.copy(_camDesired);
    } else if (useThirdPersonCam) {
      _camOrigin.set(this.playerPos.x, this.playerPos.y + this.eyeHeight + 0.25, this.playerPos.z);
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const distBack = inAirDrop ? 6.2 : this.activeDance !== 'none' ? 3.5 : 3.15;
      const shoulder = inAirDrop || this.activeDance !== 'none' ? 0 : 0.68;
      _camDesired
        .copy(_camOrigin)
        .addScaledVector(_forward, -distBack)
        .addScaledVector(_right, shoulder);
      if (inAirDrop) {
        _camDesired.y += 1.15;
      }
      _camDesired.y = Math.max(0.7, _camDesired.y + Math.sin(this.pitch) * (inAirDrop ? 2.1 : 1.15));
      _camDesired.x = THREE.MathUtils.clamp(_camDesired.x, this.arenaMinX + 0.6, this.arenaMaxX - 0.6);
      _camDesired.z = THREE.MathUtils.clamp(_camDesired.z, this.arenaMinZ + 0.6, this.arenaMaxZ - 0.6);
    } else {
      _camDesired.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    }

    // Smooth camera position transition when toggling ADS/TPS (fixes violent sideways snap!)
    if (this.brDropPhase !== 'plane' && !this.activeVehicle) {
      if (!this.smoothCamReady) {
        this.smoothCamPos.copy(_camDesired);
        this.smoothCamReady = true;
      } else {
        const dampRate = this.adsFactor > 0.15 ? 24 : 20;
        this.smoothCamPos.x = THREE.MathUtils.damp(this.smoothCamPos.x, _camDesired.x, dampRate, dt);
        this.smoothCamPos.y = THREE.MathUtils.damp(this.smoothCamPos.y, _camDesired.y, dampRate, dt);
        this.smoothCamPos.z = THREE.MathUtils.damp(this.smoothCamPos.z, _camDesired.z, dampRate, dt);
      }
      this.camera.position.copy(this.smoothCamPos);
    }

    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilOffset * 0.55, -1.35, 1.35);
    this.camera.rotation.z = THREE.MathUtils.lerp(
      this.camera.rotation.z,
      this.isSliding ? 0.085 : 0,
      1 - Math.exp(-12 * dt)
    );
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, dt);

    // Toggle First-Person Viewmodel vs Third-Person / Skydiving Full-Body Visibility!
    // Keep 3D weapon + optic visible for red_dot & holo at full ADS; switch to magnified scope reticle for x4/x8
    const zoomedMagnifiedAds =
      this.adsFactor > 0.88 && (this.scopeType === 'x4' || this.scopeType === 'x8');
    this.viewmodels.root.visible =
      this.brDropPhase === 'ground' && !useThirdPersonCam && !zoomedMagnifiedAds;

    const showRigBody =
      (inAirDrop && this.brDropPhase !== 'plane') || (this.brDropPhase === 'ground' && useThirdPersonCam);
    this.playerRig.root.visible = showRigBody;

    if (showRigBody) {
      this.playerRig.headMesh.visible = useThirdPersonCam;
      if (!useThirdPersonCam && inAirDrop) {
        _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        this.playerRig.root.position.copy(this.playerPos).addScaledVector(_forward, 0.14);
      } else {
        this.playerRig.root.position.copy(this.playerPos);
        if (this.isCrouching) {
          this.playerRig.root.position.y -= 0.24;
        }
      }

      if (!isSpinningDance(this.activeDance)) {
        this.playerRig.root.rotation.y = (this.activeVehicle ? this.activeVehicle.yaw : this.yaw) + Math.PI;
      }
      this.playerRig.root.rotation.x =
        this.brDropPhase === 'freefall' ? -0.32 : 0;

      if (inAirDrop) {
        this.playerRig.leftArmPivot.rotation.z = -0.65;
        this.playerRig.rightArmPivot.rotation.z = 0.65;
        this.playerRig.leftArmPivot.rotation.x = this.brDropPhase === 'parachute' ? -2.2 : -0.8;
        this.playerRig.rightArmPivot.rotation.x = this.brDropPhase === 'parachute' ? -2.2 : -0.8;
        this.playerRig.leftLegPivot.rotation.x = Math.sin(performance.now() * 0.008) * 0.28;
        this.playerRig.rightLegPivot.rotation.x = -Math.sin(performance.now() * 0.008) * 0.28;
      } else {
        const horizSpeed = this.activeVehicle ? 0 : Math.hypot(this.playerVel.x, this.playerVel.z);
        animateRobloxRig3D(
          this.playerRig,
          dt,
          horizSpeed,
          !spec.isMelee && this.activeDance === 'none',
          this.activeDance,
          this.isSliding,
          reloadProgress,
          false
        );
      }
    }

    if (this.parachuteGroup) {
      this.parachuteGroup.visible = this.brDropPhase === 'parachute';
      if (this.parachuteGroup.visible) {
        this.parachuteGroup.position.copy(this.playerPos);
        this.parachuteGroup.rotation.y = this.yaw;
      }
    }

    if (!useThirdPersonCam && this.viewmodels.root.visible) {
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const bobTime = performance.now() * 0.008;
      const bobScale = (1 - this.adsFactor * 0.9) * Math.min(1, horizSpeed / 7);
      const hipX = spec.isMelee ? 0.0 : 0.24;
      const reloadTilt = this.isReloading ? Math.sin(reloadProgress * Math.PI) : 0;
      const hipY = -0.22 - reloadTilt * 0.08;
      const hipZ = -0.42 + reloadTilt * 0.03;
      const eyeOpticY = this.viewmodels.getOpticEyeOffsetY(this.weaponId, this.scopeType);
      const adsTargetY = -(eyeOpticY - 0.002);
      const adsTargetZ = spec.category === 'pistol' ? -0.26 : -0.22;

      this.viewmodels.root.position.set(
        THREE.MathUtils.lerp(hipX, 0, this.adsFactor) + Math.cos(bobTime) * 0.012 * bobScale,
        THREE.MathUtils.lerp(hipY, adsTargetY, this.adsFactor) + Math.abs(Math.sin(bobTime)) * 0.012 * bobScale,
        THREE.MathUtils.lerp(hipZ, adsTargetZ, this.adsFactor) + this.recoilOffset * 0.35
      );
      this.viewmodels.root.rotation.x = this.isReloading
        ? -0.22 * reloadTilt
        : this.knifeSwingTimer > 0
        ? -Math.sin((this.knifeSwingTimer / 0.24) * Math.PI) * 0.85
        : this.recoilOffset * 0.65;
      this.viewmodels.root.rotation.z = this.isReloading
        ? 0.22 * reloadTilt
        : this.isSliding
        ? 0.24 * (1 - this.adsFactor)
        : 0;

      // Animate detachable 3D magazine + bolt handle during reload
      const mg = this.viewmodels.magGroups[this.weaponId];
      if (mg) {
        if (this.isReloading) {
          if (reloadProgress < 0.35) {
            const p = reloadProgress / 0.35;
            mg.position.set(0, -p * 0.14, p * 0.03);
            mg.rotation.z = -p * 0.25;
          } else if (reloadProgress < 0.68) {
            const p = (reloadProgress - 0.35) / 0.33;
            mg.position.set(0, -(1 - p) * 0.14, (1 - p) * 0.03);
            mg.rotation.z = -(1 - p) * 0.25;
          } else {
            mg.position.set(0, 0, 0);
            mg.rotation.z = 0;
          }
        } else {
          mg.position.set(0, 0, 0);
          mg.rotation.z = 0;
        }
      }
      const bg = this.viewmodels.boltGroups[this.weaponId];
      if (bg) {
        if (this.isReloading && reloadProgress >= 0.7 && reloadProgress <= 0.96) {
          const pull = Math.sin(((reloadProgress - 0.7) / 0.26) * Math.PI);
          bg.position.z = pull * 0.055;
        } else {
          bg.position.z = THREE.MathUtils.damp(bg.position.z, 0, 18, dt);
        }
      }
    }

    // Nearby Drivable Vehicle detection
    let closestVeh: DriveableVehicle3D | null = null;
    let closestVehDist = 4.6;
    if (!this.activeVehicle && this.brDropPhase === 'ground') {
      for (const v of this.vehicles) {
        const d = Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z);
        if (d < closestVehDist) {
          closestVehDist = d;
          closestVeh = v;
        }
      }
    }
    this.nearbyVehicle = closestVeh;

    // Shield dome follow
    this.shieldDomeMesh.visible = this.shieldTimer > 0;
    if (this.shieldDomeMesh.visible) {
      this.shieldDomeMesh.position.set(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
      this.shieldDomeMesh.rotation.y += dt * 1.4;
    }

    // Supply Crates pickup + respawn
    for (const sc of this.supplyCrates) {
      if (sc.active) {
        sc.mesh.rotation.y += dt * 1.6;
        if (this.brDropPhase === 'ground' && sc.mesh.position.distanceTo(this.playerPos) < 1.8) {
          sc.active = false;
          sc.mesh.visible = false;
          sc.respawnTimer = 18;
          this.hp = Math.min(this.maxHp, this.hp + 35);
          this.armor = Math.min(100, this.armor + 35);
          soundEngine.playCoin(true);
        }
      } else {
        sc.respawnTimer -= dt;
        if (sc.respawnTimer <= 0) {
          sc.active = true;
          sc.mesh.visible = true;
        }
      }
    }

    // Ground Weapon Pickups
    let closestPickup: WeaponPickup3D | null = null;
    let closestPickupDist = 2.8;
    const bobNow = performance.now() * 0.003;
    for (const wp of this.weaponPickups) {
      if (!wp.active) {
        wp.respawnTimer -= dt;
        if (wp.respawnTimer <= 0) {
          wp.active = true;
          wp.group.visible = true;
        }
        continue;
      }
      const gunChild = wp.group.children[1];
      if (gunChild) {
        gunChild.rotation.y += dt * 1.75;
        gunChild.position.y = 0.54 + Math.sin(bobNow + wp.x) * 0.08;
      }
      if (this.brDropPhase === 'ground') {
        const d = Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z);
        if (d < closestPickupDist) {
          closestPickupDist = d;
          closestPickup = wp;
        }
      }
    }
    this.nearbyPickup = closestPickup;
    if (
      this.nearbyPickup &&
      closestPickupDist < 1.25 &&
      (this.weaponId === 'm1911' || this.weaponId === 'knife')
    ) {
      this.pickupNearbyWeapon();
    }

    // Domination Mode Control Pads & Scoring
    if (this.mode === 'domination') {
      this.domAccumTimer += dt;
      for (const padObj of this.domPads) {
        const playerNear = Math.hypot(this.playerPos.x - padObj.x, this.playerPos.z - padObj.z) < 4.6;
        let blueCount = playerNear && this.preferredTeam === 'blue' ? 1 : 0;
        let redCount = playerNear && this.preferredTeam === 'red' ? 1 : 0;
        for (const bot of this.enemies) {
          if (!bot.alive) continue;
          if (Math.hypot(bot.rig.root.position.x - padObj.x, bot.rig.root.position.z - padObj.z) < 4.6) {
            if (bot.team === 'blue') blueCount += 1;
            else redCount += 1;
          }
        }
        if (blueCount > redCount) {
          padObj.progress = Math.min(1, padObj.progress + dt * 0.34);
          if (padObj.progress >= 1 && padObj.owner !== 'blue') {
            padObj.owner = 'blue';
            if (this.preferredTeam === 'blue') this.dominationCaptures += 1;
          }
        } else if (redCount > blueCount) {
          padObj.progress = Math.max(-1, padObj.progress - dt * 0.34);
          if (padObj.progress <= -1 && padObj.owner !== 'red') {
            padObj.owner = 'red';
            if (this.preferredTeam === 'red') this.dominationCaptures += 1;
          }
        }
        const colHex = padObj.owner === 'blue' ? 0x38bdf8 : padObj.owner === 'red' ? 0xf43f5e : 0x94a3b8;
        (padObj.ring.material as THREE.MeshBasicMaterial).color.setHex(colHex);
        (padObj.beacon.material as THREE.MeshBasicMaterial).color.setHex(colHex);
      }
      if (this.domAccumTimer >= 1.15) {
        this.domAccumTimer = 0;
        for (const padObj of this.domPads) {
          if (padObj.owner === 'blue') this.blueScore += 1;
          else if (padObj.owner === 'red') this.redScore += 1;
        }
        if (this.blueScore >= 150) {
          this.finishMatch(this.preferredTeam === 'blue', this.preferredTeam === 'blue' ? 1 : 2, 'فاز الفريق الأزرق بالسيطرة (150/150)!');
          return;
        }
        if (this.redScore >= 150) {
          this.finishMatch(this.preferredTeam === 'red', this.preferredTeam === 'red' ? 1 : 2, 'فاز الفريق الأحمر بالسيطرة (150/150)!');
          return;
        }
      }
    }

    // Search & Destroy Mode Round Timer & Elimination Rounds
    if (this.mode === 'search_destroy') {
      this.sdRoundTimer = Math.max(0, this.sdRoundTimer - dt);
      const enemyTeam = this.preferredTeam === 'blue' ? 'red' : 'blue';
      const enemyAlive = this.enemies.filter((b) => b.alive && b.team === enemyTeam).length;
      if (enemyAlive === 0 && !this.customNoBots) {
        if (this.preferredTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const myScore = this.preferredTeam === 'blue' ? this.blueScore : this.redScore;
        if (myScore >= 4) {
          this.finishMatch(true, 1, 'انتصار في البحث والتدمير!');
          return;
        }
        this.advanceSearchDestroyRound(true);
      } else if (this.sdRoundTimer <= 0) {
        if (enemyTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const oppScore = enemyTeam === 'blue' ? this.blueScore : this.redScore;
        if (oppScore >= 4) {
          this.finishMatch(false, 2, 'حسم المنافس البحث والتدمير');
          return;
        }
        this.advanceSearchDestroyRound(false);
      } else {
        this.sdStatusAr = `الجولة ${this.roundNumber} — متبقي ${Math.ceil(this.sdRoundTimer)}ث | الأعداء: ${enemyAlive}`;
      }
    }

    // Battle Royale Shrinking Danger Storm Ring
    if (this.mode === 'battle_royale') {
      if (this.brDropPhase !== 'plane') {
        this.brZoneRadius = Math.max(6.5, this.brZoneRadius - dt * 0.92);
      }
      this.zoneRingMesh.scale.set(this.brZoneRadius, 1, this.brZoneRadius);
      const distToCenter = Math.hypot(
        this.playerPos.x - this.brZoneCenter.x,
        this.playerPos.z - this.brZoneCenter.y
      );
      this.outsideZone = this.brDropPhase === 'ground' && distToCenter > this.brZoneRadius;
      if (this.outsideZone) {
        this.brDamageTick += dt;
        if (this.brDamageTick >= 1.0) {
          this.brDamageTick = 0;
          this.applyDamageToLocalPlayer(7, 'منطقة الخطر', 'العاصفة');
        }
      } else {
        this.brDamageTick = 0;
      }

      const aliveBots = this.enemies.filter((b) => b.alive).length;
      const aliveRemote = Array.from(this.remotePeers.values()).filter((p) => p.data.alive).length;
      if (aliveBots + aliveRemote === 0) {
        this.finishMatch(true, 1, 'فوز ساحق');
        return;
      }
    }

    // Fire Input & Death Machine minigun barrel spin (only when on ground!)
    const wantFire =
      this.brDropPhase === 'ground' &&
      (this.mouseFiring || this.touchFiring || pad.r2Down || pad.shootDown || pad.actions.fire.down);
    if (this.weaponId === 'death_machine' && wantFire && !this.isReloading && this.viewmodels.minigunBarrels) {
      this.viewmodels.minigunBarrels.rotation.z += dt * 24;
    }
    if (wantFire && this.fireCooldown <= 0 && !this.isReloading) {
      this.stopDance(true);
      this.executeWeaponFire();
    }

    this.updateTargetsAndProjectiles(dt);
    this.updateEnemyBots(dt);
    this.updateRemotePeers(dt);

    // Emit local state to online server at ~18Hz
    if (this.onEmitLocalState) {
      this.netSyncTimer += dt;
      if (this.netSyncTimer >= 0.055) {
        this.netSyncTimer = 0;
        this.onEmitLocalState({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          weaponId: this.weaponId,
          skinHex: this.skinHex,
          dance: this.activeDance,
          isSliding: this.isSliding,
          isCrouching: this.isCrouching,
          isReloading: this.isReloading,
          kills: this.kills,
          score: this.score,
          hp: this.hp,
          alive: !this.matchEnded,
        });
      }
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.045) {
      this.hudSyncTimer = 0;
      this.pushHud(false);
    }
  }

  private collidesAt(x: number, z: number, y: number): boolean {
    for (const obs of this.obstacles) {
      if (y < obs.height - 0.35 && x > obs.minX && x < obs.maxX && z > obs.minZ && z < obs.maxZ) {
        return true;
      }
    }
    return false;
  }

  private hasLineOfSight(fromVec: THREE.Vector3, toVec: THREE.Vector3): boolean {
    if (this.worldOccluders.length === 0) return true;
    const dir = _forward.copy(toVec).sub(fromVec);
    const dist = dir.length();
    if (dist < 0.25) return true;
    dir.divideScalar(dist);
    _raycaster.set(fromVec, dir);
    _raycaster.near = 0.05;
    _raycaster.far = dist - 0.15;
    const wallHits = _raycaster.intersectObjects(this.worldOccluders, false);
    return wallHits.length === 0;
  }

  private executeWeaponFire(): void {
    const spec = this.getWeaponSpec();
    if (!spec.isMelee) {
      if (this.magAmmo[this.weaponId] <= 0) {
        this.triggerReload();
        return;
      }
      this.magAmmo[this.weaponId] -= 1;
      if (this.viewmodels.root.visible) {
        this.viewmodels.muzzleFlash.visible = true;
        this.muzzleTimer = 0.055;
      }
      soundEngine.playGunshot(
        spec.category === 'sniper' ||
          spec.category === 'shotgun' ||
          spec.id === 'deagle' ||
          Boolean(spec.isExplosive)
      );
    } else {
      this.knifeSwingTimer = 0.24;
      soundEngine.playKnifeSlash();
    }

    this.fireCooldown = spec.fireIntervalSec;
    this.recoilOffset = Math.min(0.22, this.recoilOffset + spec.recoilKick * (1 - this.adsFactor * 0.4));

    if (spec.isExplosive) {
      _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      if (spec.isGrenade) {
        const fragMesh = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.14, 10, 8)),
          this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.65 }))
        );
        fragMesh.position.copy(this.camera.position).addScaledVector(_forward, 0.85);
        this.scene.add(fragMesh);
        this.orbs.push({
          mesh: fragMesh,
          vel: _forward.clone().multiplyScalar(22).add(new THREE.Vector3(0, 5.5, 0)),
          life: 1.85,
          isEnemy: false,
          attackerTeam: this.preferredTeam,
          attackerName: this.charDef.nameAr,
          damage: spec.damage,
          aoeRadius: spec.aoeRadius ?? 6.8,
          gravity: true,
          isGrenade: true,
        });
      } else {
        const rocketMesh = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(0.11, 0.36, 8)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }))
        );
        rocketMesh.position.copy(this.camera.position).addScaledVector(_forward, 0.9);
        rocketMesh.lookAt(rocketMesh.position.clone().add(_forward));
        rocketMesh.rotateX(Math.PI / 2);
        this.scene.add(rocketMesh);
        this.orbs.push({
          mesh: rocketMesh,
          vel: _forward.clone().multiplyScalar(42),
          life: 3.0,
          isEnemy: false,
          attackerTeam: this.preferredTeam,
          attackerName: this.charDef.nameAr,
          damage: spec.damage,
          aoeRadius: spec.aoeRadius ?? 6.2,
        });
      }
      return;
    }

    const hitTargets: THREE.Object3D[] = [];
    for (const bot of this.enemies) {
      const botIsEnemy = !this.isTeamMode() && this.mode !== 'weapon_master' ? true : bot.team !== this.preferredTeam;
      if (bot.alive && botIsEnemy) hitTargets.push(...bot.rig.hitMeshes);
    }
    for (const peer of this.remotePeers.values()) {
      if (peer.data.alive && (!this.isTeamMode() || peer.data.team !== this.preferredTeam)) {
        hitTargets.push(...peer.rig.hitMeshes);
      }
    }
    for (const tb of this.targetBoards) {
      hitTargets.push(tb.mesh);
    }
    const rayTargets = [...hitTargets, ...this.worldOccluders];

    const pelletCount = spec.pellets ?? 1;
    const baseSpread = spec.isMelee
      ? 0
      : spec.spread ?? (1 - this.adsFactor) * 0.016;

    for (let p = 0; p < pelletCount; p++) {
      _centerNdc.set((Math.random() - 0.5) * baseSpread, (Math.random() - 0.5) * baseSpread);
      _raycaster.setFromCamera(_centerNdc, this.camera);
      _raycaster.near = 0.08;
      _raycaster.far = spec.range;

      const hits = _raycaster.intersectObjects(rayTargets, false);
      const endPoint =
        hits.length > 0
          ? hits[0].point
          : _raycaster.ray.origin.clone().addScaledVector(_raycaster.ray.direction, Math.min(55, spec.range));

      if (!spec.isMelee && p % 2 === 0) {
        const startPt = this.camera.position
          .clone()
          .add(new THREE.Vector3(0.18 * (1 - this.adsFactor), -0.14, -0.5).applyQuaternion(this.camera.quaternion));
        this.spawnTracer(startPt, endPoint, this.charDef.accentColor);
      }

      if (hits.length === 0) continue;
      const hitMesh = hits[0].object as THREE.Mesh;

      // Bullet blocked by solid wall / building / vehicle occluder!
      if (!hitTargets.includes(hitMesh)) {
        const spark = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.08, 6, 6)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }))
        );
        spark.position.copy(hits[0].point);
        this.scene.add(spark);
        this.tracers.push({ mesh: spark, life: 0.11 });
        continue;
      }

      const board = this.targetBoards.find((t) => t.mesh === hitMesh);
      if (board) {
        board.hitTimer = 0.45;
        this.hitmarkerKind = 'body';
        this.hitmarkerTimer = 0.16;
        this.score += 15;
        soundEngine.playHitmarker(false);
        continue;
      }

      let matchedBot = false;
      for (const bot of this.enemies) {
        const botIsEnemy = !this.isTeamMode() && this.mode !== 'weapon_master' ? true : bot.team !== this.preferredTeam;
        if (!bot.alive || !botIsEnemy) continue;
        if (bot.rig.hitMeshes.includes(hitMesh)) {
          const isHead = bot.rig.headHitMeshes.includes(hitMesh);
          const dmg = isHead ? spec.headshotDamage : spec.damage;
          this.damageEnemyBot(bot, dmg, isHead, spec.nameAr, this.preferredTeam, this.charDef.nameAr);
          matchedBot = true;
          break;
        }
      }
      if (matchedBot) continue;

      for (const peer of this.remotePeers.values()) {
        if (!peer.data.alive) continue;
        if (peer.rig.hitMeshes.includes(hitMesh)) {
          const isHead = peer.rig.headHitMeshes.includes(hitMesh);
          const dmg = isHead ? spec.headshotDamage : spec.damage;
          this.hitmarkerKind = isHead ? 'head' : 'body';
          this.hitmarkerTimer = 0.18;
          soundEngine.playHitmarker(isHead);
          const estHp = Math.max(0, peer.data.hp - dmg);
          this.drawHpBarAttachment(peer.hpBar, peer.data.username, estHp, 100, peer.data.team === this.preferredTeam);
          this.onHitRemotePlayer?.(peer.data.uid, dmg, isHead, spec.nameAr);
          break;
        }
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const geo = this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, dist, 5));
    geo.rotateX(Math.PI / 2);
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 })
    );
    const mesh = new THREE.Mesh(geo, mat);
    _tracerMid.copy(start).add(end).multiplyScalar(0.5);
    mesh.position.copy(_tracerMid);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.075 });
  }

  private damageEnemyBot(
    bot: EnemyBot3D,
    damage: number,
    headshot: boolean,
    weaponLabel: string,
    attackerTeam: 'blue' | 'red' | 'ffa',
    attackerName: string
  ): void {
    if (!bot.alive) return;
    bot.hp -= damage;
    bot.rig.flashTimer = 0.14;
    if (bot.hp > 0) {
      this.drawHpBarAttachment(bot.hpBar, bot.name, bot.hp, bot.maxHp, bot.team === this.preferredTeam);
    } else {
      bot.hpBar.sprite.visible = false;
      bot.hpBar.timer = 0;
    }

    if (attackerTeam === this.preferredTeam) {
      this.damageDealt += Math.round(damage);
      this.hitmarkerKind = headshot ? 'head' : 'body';
      this.hitmarkerTimer = 0.18;
      soundEngine.playHitmarker(headshot);
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.respawnTimer =
        this.mode === 'battle_royale' || this.mode === 'search_destroy' || this.mode === 'survival'
          ? 99999
          : this.mode === 'range'
          ? 2.2
          : 2.8;
      bot.rig.root.rotation.x = -Math.PI / 2;
      bot.rig.root.position.y = 0.25;
      soundEngine.playEnemyStomp();

      this.killFeed = [
        {
          id: this.nextKillId++,
          killer: attackerName,
          victim: bot.name,
          weapon: weaponLabel,
          headshot,
        },
        ...this.killFeed.slice(0, 3),
      ];

      if (attackerTeam === this.preferredTeam) {
        this.kills += 1;
        this.killstreak += 1;
        if (this.killstreak > this.bestKillstreak) {
          this.bestKillstreak = this.killstreak;
        }
        if (headshot) {
          this.headshots += 1;
        }
        this.score += headshot ? 150 : 100;
        this.onKillRewardCoins(headshot ? 10 : 6);

        if (this.mode === 'tdm' || this.mode === 'sniper_only') {
          if (this.preferredTeam === 'blue') this.blueScore += 1;
          else this.redScore += 1;
          const myScore = this.preferredTeam === 'blue' ? this.blueScore : this.redScore;
          if (myScore >= 25) {
            this.finishMatch(true, 1, 'فاز فريقك (25/25)!');
          }
        } else if (this.mode === 'quad_team') {
          if (this.preferredTeam === 'blue') this.blueScore += 1;
          else this.redScore += 1;
          const myScore = this.preferredTeam === 'blue' ? this.blueScore : this.redScore;
          if (myScore >= 35) {
            this.finishMatch(true, 1, 'فاز فريقك الرباعي (35/35)!');
          }
        } else if (this.mode === 'ffa') {
          if (this.kills >= 20) {
            this.finishMatch(true, 1, 'فزت بساحة كل ضد كل (20/20)!');
          }
        } else if (this.mode === 'weapon_master') {
          if (this.preferredTeam === 'blue') this.blueScore += 1;
          else this.redScore += 1;
          const myScore = this.preferredTeam === 'blue' ? this.blueScore : this.redScore;
          if (myScore >= 5) {
            this.finishMatch(true, 1, 'انتصار في سيد السلاح (5 جولات)!');
          } else {
            this.advanceWeaponMasterRound();
          }
        } else if (this.mode === 'arms_race') {
          if (this.kills >= 20) {
            this.finishMatch(true, 1, 'فوز سباق التسلح — قتلة الخنجر الحاسمة (20/20)!');
          } else {
            const nextW = this.getArmsRaceWeaponForKills(this.kills);
            if (nextW !== this.weaponId) {
              this.loadoutSlots = [nextW];
              this.activeSlotIndex = 0;
              this.setActiveWeaponInternal(nextW);
              this.magAmmo[nextW] = FPS_WEAPONS[nextW].magSize;
              soundEngine.playPurchase();
            }
          }
        }
      }
    }
  }

  private advanceWeaponMasterRound(): void {
    this.roundNumber += 1;
    const roundW = this.getWeaponMasterWeaponForRound(this.roundNumber);
    this.loadoutSlots = [roundW];
    this.activeSlotIndex = 0;
    this.setActiveWeaponInternal(roundW);
    this.magAmmo[roundW] = FPS_WEAPONS[roundW].magSize;
    this.reserveAmmo[roundW] = FPS_WEAPONS[roundW].reserveMax;
    this.hp = this.maxHp;
    this.armor = 50;
    this.activeVehicle = null;
    const sp = this.getTeamSpawn(this.preferredTeam, 0);
    this.playerPos.set(sp.x, 0, sp.z);
    this.yaw = sp.yaw;

    for (const bot of this.enemies) {
      bot.alive = true;
      bot.hp = bot.maxHp;
      bot.weaponId = roundW;
      bot.rig.setHeldWeapon(roundW, bot.skinHex);
      bot.rig.root.rotation.x = 0;
      bot.rig.root.position.copy(bot.homePos);
    }
    soundEngine.playCheckpoint();
  }

  private advanceSearchDestroyRound(playerWonRound: boolean): void {
    this.roundNumber += 1;
    this.sdRoundTimer = 45;
    this.sdStatusAr = playerWonRound
      ? `فزت بالجولة — تبدأ الجولة ${this.roundNumber}!`
      : `خسرت الجولة — تبدأ الجولة ${this.roundNumber}!`;
    this.hp = this.maxHp;
    this.armor = 50;
    this.activeVehicle = null;
    const sp = this.getTeamSpawn(this.preferredTeam, 0);
    this.playerPos.set(sp.x, 0, sp.z);
    this.yaw = sp.yaw;
    for (const bot of this.enemies) {
      bot.alive = true;
      bot.hp = bot.maxHp;
      bot.rig.root.rotation.x = 0;
      bot.rig.root.position.copy(bot.homePos);
    }
    soundEngine.playCheckpoint();
  }

  private applyDamageToLocalPlayer(
    dmg: number,
    attackerName: string,
    weaponLabel: string
  ): void {
    if (this.shieldTimer > 0 || this.matchEnded) return;
    const actual = this.isSliding ? Math.round(dmg * 0.65) : dmg;
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, actual * 0.6);
      this.armor -= absorb;
      this.hp = Math.max(0, this.hp - (actual - absorb));
    } else {
      this.hp = Math.max(0, this.hp - actual);
    }
    soundEngine.playHurt(this.charDef.voiceProfile);

    if (this.hp <= 0) {
      soundEngine.playDeath(this.charDef.voiceProfile);
      this.stopDance(true);
      this.deaths += 1;
      this.killstreak = 0;
      this.activeVehicle = null;
      this.killFeed = [
        {
          id: this.nextKillId++,
          killer: attackerName,
          victim: this.charDef.nameAr,
          weapon: weaponLabel,
          headshot: false,
        },
        ...this.killFeed.slice(0, 3),
      ];

      if (this.mode === 'survival') {
        this.finishMatch(
          this.survivalWave >= 5,
          1,
          `انتهى طور البقاء عند الموجة ${this.survivalWave}! (${this.kills} قتلة)`
        );
        return;
      }

      if (this.mode === 'battle_royale') {
        const remaining = 1 + this.enemies.filter((b) => b.alive).length;
        this.finishMatch(false, remaining, `تم القضاء عليك — المرتبة #${remaining}`);
        return;
      }

      const enemyTeam: 'blue' | 'red' = this.preferredTeam === 'blue' ? 'red' : 'blue';
      if (this.mode === 'tdm' || this.mode === 'sniper_only') {
        if (enemyTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const oppScore = enemyTeam === 'blue' ? this.blueScore : this.redScore;
        if (oppScore >= 25) {
          this.finishMatch(false, 2, 'فاز الفريق المنافس (25 قتلة)');
          return;
        }
      } else if (this.mode === 'quad_team') {
        if (enemyTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const oppScore = enemyTeam === 'blue' ? this.blueScore : this.redScore;
        if (oppScore >= 35) {
          this.finishMatch(false, 2, 'فاز الفريق المنافس (35 قتلة)');
          return;
        }
      } else if (this.mode === 'search_destroy') {
        if (enemyTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const oppScore = enemyTeam === 'blue' ? this.blueScore : this.redScore;
        if (oppScore >= 4) {
          this.finishMatch(false, 2, 'حسم الفريق المنافس البحث والتدمير');
          return;
        }
        this.advanceSearchDestroyRound(false);
        return;
      } else if (this.mode === 'weapon_master') {
        if (enemyTeam === 'blue') this.blueScore += 1;
        else this.redScore += 1;
        const oppScore = enemyTeam === 'blue' ? this.blueScore : this.redScore;
        if (oppScore >= 5) {
          this.finishMatch(false, 2, 'حسم المنافس بطولة سيد السلاح (5/5)');
          return;
        }
        this.advanceWeaponMasterRound();
        return;
      }

      // Respawn cleanly at team's own base
      this.hp = this.maxHp;
      this.armor = 50;
      const sp = this.getTeamSpawn(this.preferredTeam, 0);
      this.playerPos.set(sp.x + (Math.random() - 0.5) * 4, 0, sp.z);
      this.yaw = sp.yaw;
    }
  }

  private buildDynamicPraise(won: boolean): FpsMatchPraise {
    if (!won) {
      return {
        headlineAr: 'حظ أوفر في الجولة القادمة!',
        skillTagAr: this.kills >= 4 ? 'أداء قوي' : 'مقاتل شجاع',
        powerTagAr: 'محاولة مشرفة',
        luckTagAr: 'حظك القادم أحلى',
      };
    }

    if (this.kills >= 6) {
      const titles = [
        'فوز ساحق — خبير قوي جداً!',
        'ما شاء الله على القوة! نصر كاسح!',
        'الله عليك! سيطرة تامة وفوز ساحق!',
      ];
      return {
        headlineAr: titles[Math.floor(Math.random() * titles.length)],
        skillTagAr: 'خبير قوي جداً',
        powerTagAr: 'ما شاء الله على القوة',
        luckTagAr: 'دقة واحتراف عالي',
      };
    }
    if (this.kills >= 3) {
      const titles = [
        'فوز ساحق — بطل المعركة، الله عليك!',
        'انتصار عظيم — قوة ومهارة عالية!',
        'ما شاء الله على القوة — آخر صامد!',
      ];
      return {
        headlineAr: titles[Math.floor(Math.random() * titles.length)],
        skillTagAr: 'مقاتل خبير',
        powerTagAr: 'ما شاء الله على القوة',
        luckTagAr: 'حظ ممتاز وتكتيك ذكي',
      };
    }
    const lowKillTitles = [
      'فوز تكتيكي — حظ أسطوري وصمود للنهاية!',
      'فوز ساحق — ذكاء حربي وحظ الأبطال!',
      'الله عليك! نجاة مثالية حتى اللحظة الأخيرة!',
    ];
    return {
      headlineAr: lowKillTitles[Math.floor(Math.random() * lowKillTitles.length)],
      skillTagAr: 'صامد تكتيكي',
      powerTagAr: 'نجاة ذكية',
      luckTagAr: 'حظ أسطوري',
    };
  }

  private finishMatch(won: boolean, placement: number, summaryAr: string): void {
    if (this.matchEnded) return;
    this.stopDance(true);
    if (typeof document !== 'undefined' && document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    const praise = this.buildDynamicPraise(won);
    const displaySummary = won && this.mode === 'battle_royale' ? praise.headlineAr : summaryAr;
    const xpEarned = Math.max(25, this.kills * 18 + (won ? 120 : 35));
    const rpDelta =
      this.mode === 'battle_royale' || this.mode === 'weapon_master'
        ? won
          ? 38
          : Math.max(-15, this.kills * 3 - placement * 2)
        : won
        ? 22
        : 6;
    const coinsEarned = Math.max(15, this.kills * 8 + (won ? 80 : 20));
    const res: FpsMatchResult = {
      won,
      mode: this.mode,
      placement,
      kills: this.kills,
      score: this.score,
      xpEarned,
      rpDelta,
      coinsEarned,
      summaryAr: displaySummary,
      praise,
      headshots: this.headshots,
      bestKillstreak: this.bestKillstreak,
      survivalWave: this.mode === 'survival' ? this.survivalWave : undefined,
      dominationCaptures: this.mode === 'domination' ? this.dominationCaptures : undefined,
      damageDealt: this.damageDealt,
      weaponUsed: this.weaponId,
    };
    this.matchEnded = res;
    if (won) soundEngine.playVictory();
    this.onMatchFinish?.(res);
    this.pushHud(true);
  }

  private updateTargetsAndProjectiles(dt: number): void {
    for (const tb of this.targetBoards) {
      if (tb.hitTimer > 0) {
        tb.hitTimer = Math.max(0, tb.hitTimer - dt);
        tb.mesh.rotation.x = Math.sin(tb.hitTimer * 18) * 0.45;
      } else {
        tb.mesh.rotation.x = THREE.MathUtils.lerp(tb.mesh.rotation.x, 0, dt * 10);
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life -= dt;
      if (orb.gravity) {
        orb.vel.y -= 15.5 * dt;
      }
      orb.mesh.position.addScaledVector(orb.vel, dt);

      if (orb.isGrenade && orb.mesh.position.y < 0.16) {
        orb.mesh.position.y = 0.16;
        orb.vel.y = Math.abs(orb.vel.y) * 0.42;
        orb.vel.x *= 0.72;
        orb.vel.z *= 0.72;
      }

      const hitWall = this.collidesAt(orb.mesh.position.x, orb.mesh.position.z, orb.mesh.position.y);
      if (hitWall && orb.isGrenade) {
        orb.vel.x *= -0.45;
        orb.vel.z *= -0.45;
      }

      let expired = orb.life <= 0 || (!orb.isGrenade && (orb.mesh.position.y < 0.05 || hitWall));
      let aoeTriggered = false;
      if (!expired) {
        if (orb.isEnemy) {
          if (
            Math.hypot(
              orb.mesh.position.x - this.playerPos.x,
              orb.mesh.position.z - this.playerPos.z
            ) < 0.85 &&
            orb.mesh.position.y < 2.2
          ) {
            expired = true;
            this.applyDamageToLocalPlayer(orb.damage, orb.attackerName, 'نيران العدو');
          }
        } else {
          for (const bot of this.enemies) {
            if (!bot.alive || (this.isTeamMode() && bot.team === orb.attackerTeam)) continue;
            if (
              Math.hypot(
                orb.mesh.position.x - bot.rig.root.position.x,
                orb.mesh.position.z - bot.rig.root.position.z
              ) < 1.15
            ) {
              expired = true;
              aoeTriggered = true;
              for (const other of this.enemies) {
                if (
                  other.alive &&
                  (!this.isTeamMode() || other.team !== orb.attackerTeam) &&
                  other.rig.root.position.distanceTo(orb.mesh.position) <= orb.aoeRadius
                ) {
                  const chest = new THREE.Vector3(other.rig.root.position.x, 1.2, other.rig.root.position.z);
                  if (!this.hasLineOfSight(orb.mesh.position, chest)) continue;
                  this.damageEnemyBot(
                    other,
                    orb.damage,
                    false,
                    orb.isGrenade ? 'قنبلة M67' : this.charDef.abilityNameAr,
                    orb.attackerTeam,
                    orb.attackerName
                  );
                }
              }
              break;
            }
          }
        }
      }

      if (expired) {
        if (!orb.isEnemy && orb.aoeRadius > 0 && !aoeTriggered) {
          for (const other of this.enemies) {
            if (
              other.alive &&
              (!this.isTeamMode() || other.team !== orb.attackerTeam) &&
              other.rig.root.position.distanceTo(orb.mesh.position) <= orb.aoeRadius
            ) {
              const chest = new THREE.Vector3(other.rig.root.position.x, 1.2, other.rig.root.position.z);
              if (!this.hasLineOfSight(orb.mesh.position, chest)) continue;
              this.damageEnemyBot(
                other,
                orb.damage,
                false,
                orb.isGrenade ? 'قنبلة M67' : 'انفجار RPG-7',
                orb.attackerTeam,
                orb.attackerName
              );
            }
          }
        }
        if (!orb.isEnemy && orb.aoeRadius > 0) {
          const flash = new THREE.Mesh(
            this.trackGeo(new THREE.SphereGeometry(Math.min(2.6, orb.aoeRadius * 0.45), 10, 8)),
            this.trackMat(
              new THREE.MeshBasicMaterial({
                color: 0xf97316,
                transparent: true,
                opacity: 0.72,
              })
            )
          );
          flash.position.copy(orb.mesh.position);
          this.scene.add(flash);
          this.tracers.push({ mesh: flash, life: 0.18 });
        }
        this.scene.remove(orb.mesh);
        this.orbs.splice(i, 1);
      }
    }
  }

  private updateEnemyBots(dt: number): void {
    for (const bot of this.enemies) {
      if (bot.hpBar.timer > 0) {
        bot.hpBar.timer = Math.max(0, bot.hpBar.timer - dt);
        if (bot.hpBar.timer <= 0) bot.hpBar.sprite.visible = false;
      }
      if (!bot.alive) {
        if (this.mode !== 'battle_royale' && this.mode !== 'search_destroy' && this.mode !== 'survival') {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            bot.alive = true;
            bot.hp = bot.maxHp;
            bot.hpBar.sprite.visible = false;
            bot.rig.root.rotation.x = 0;
            bot.rig.root.position.copy(bot.homePos);
          }
        }
        continue;
      }

      // Parachute drop descent for Battle Royale enemy bots
      if (bot.dropHeight && bot.dropHeight > 0) {
        bot.dropHeight = Math.max(0, bot.dropHeight - dt * 8.2);
        bot.rig.root.position.y = bot.dropHeight;
        if (bot.dropHeight <= 0 && bot.chuteMesh) {
          bot.chuteMesh.visible = false;
        }
        animateRobloxRig3D(bot.rig, dt, 1.8, false, 'none', false);
        continue;
      }

      bot.strafePhase += dt * (this.mode === 'range' ? 1.4 : 2.35);
      let moveSpeed = 0;

      if (bot.isDummyTarget) {
        const targetX = bot.homePos.x + Math.sin(bot.strafePhase) * 3.8;
        const dx = targetX - bot.rig.root.position.x;
        bot.rig.root.position.x = targetX;
        moveSpeed = Math.abs(dx / Math.max(0.01, dt));
        bot.rig.root.lookAt(this.playerPos.x, 0, this.playerPos.z);
      } else {
        // Pick nearest hostile target (player when on ground, or rival team bot)
        let targetX = this.playerPos.x;
        let targetZ = this.playerPos.z;
        let targetIsPlayer =
          (this.isTeamMode() || this.mode === 'weapon_master' ? bot.team !== this.preferredTeam : true) &&
          this.brDropPhase === 'ground';
        let bestDist = targetIsPlayer
          ? Math.hypot(targetX - bot.rig.root.position.x, targetZ - bot.rig.root.position.z)
          : 9999;
        let targetBot: EnemyBot3D | null = null;

        for (const other of this.enemies) {
          if (!other.alive || other === bot || (other.dropHeight && other.dropHeight > 0)) continue;
          if ((this.isTeamMode() || this.mode === 'survival') && other.team === bot.team) continue;
          const d = other.rig.root.position.distanceTo(bot.rig.root.position);
          if (d < bestDist) {
            bestDist = d;
            targetX = other.rig.root.position.x;
            targetZ = other.rig.root.position.z;
            targetIsPlayer = false;
            targetBot = other;
          }
        }

        // BR bots flee back inside zone if outside storm
        if (this.mode === 'battle_royale') {
          const zDist = Math.hypot(
            bot.rig.root.position.x - this.brZoneCenter.x,
            bot.rig.root.position.z - this.brZoneCenter.y
          );
          if (zDist > this.brZoneRadius - 4) {
            targetX = this.brZoneCenter.x;
            targetZ = this.brZoneCenter.y;
          }
        }

        const dx = targetX - bot.rig.root.position.x;
        const dz = targetZ - bot.rig.root.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        const desiredSpeed =
          this.mode === 'battle_royale'
            ? 4.4
            : this.mode === 'survival'
            ? 3.8 + Math.min(1.6, this.survivalWave * 0.2)
            : 3.6;

        let vx = 0;
        let vz = 0;
        if (dist > 14) {
          vx += (dx / dist) * desiredSpeed;
          vz += (dz / dist) * desiredSpeed;
        } else if (dist < 6) {
          vx -= (dx / dist) * desiredSpeed * 0.65;
          vz -= (dz / dist) * desiredSpeed * 0.65;
        }
        vx += (-dz / dist) * Math.sin(bot.strafePhase) * desiredSpeed * 0.78;
        vz += (dx / dist) * Math.sin(bot.strafePhase) * desiredSpeed * 0.78;

        const nx = THREE.MathUtils.clamp(
          bot.rig.root.position.x + vx * dt,
          this.arenaMinX + 2,
          this.arenaMaxX - 2
        );
        const nz = THREE.MathUtils.clamp(
          bot.rig.root.position.z + vz * dt,
          this.arenaMinZ + 2,
          this.arenaMaxZ - 2
        );
        if (!this.collidesAt(nx, bot.rig.root.position.z, 0)) bot.rig.root.position.x = nx;
        if (!this.collidesAt(bot.rig.root.position.x, nz, 0)) bot.rig.root.position.z = nz;
        moveSpeed = Math.hypot(vx, vz);

        bot.rig.root.lookAt(targetX, 0, targetZ);

        bot.fireCooldown -= dt;
        const engageRange = this.mode === 'battle_royale' ? 42 : 36;
        if (bot.fireCooldown <= 0 && dist < engageRange) {
          bot.fireCooldown =
            this.mode === 'survival'
              ? Math.max(0.75, 1.35 - this.survivalWave * 0.06) + Math.random() * 0.55
              : 1.1 + Math.random() * 0.75;
          const botMuzzle = new THREE.Vector3(bot.rig.root.position.x, 1.48, bot.rig.root.position.z);
          if (targetBot && !targetIsPlayer) {
            const targetChest = new THREE.Vector3(targetBot.rig.root.position.x, 1.4, targetBot.rig.root.position.z);
            if (this.hasLineOfSight(botMuzzle, targetChest) && Math.random() < 0.55) {
              this.damageEnemyBot(
                targetBot,
                26,
                false,
                FPS_WEAPONS[bot.weaponId].nameAr,
                bot.team,
                bot.name
              );
              const scoreGoal = this.mode === 'quad_team' ? 35 : 25;
              if (!targetBot.alive && (this.mode === 'tdm' || this.mode === 'sniper_only' || this.mode === 'quad_team')) {
                if (bot.team === 'blue') {
                  this.blueScore += 1;
                  if (this.blueScore >= scoreGoal) this.finishMatch(this.preferredTeam === 'blue', this.preferredTeam === 'blue' ? 1 : 2, `فاز الفريق الأزرق (${scoreGoal}/${scoreGoal})!`);
                } else if (bot.team === 'red') {
                  this.redScore += 1;
                  if (this.redScore >= scoreGoal) this.finishMatch(this.preferredTeam === 'red', this.preferredTeam === 'red' ? 1 : 2, `فاز الفريق الأحمر (${scoreGoal}/${scoreGoal})!`);
                }
              }
            }
          } else if (targetIsPlayer) {
            const aimTarget = new THREE.Vector3(
              this.playerPos.x + (Math.random() - 0.5) * 0.95,
              this.playerPos.y + 1.45 + (Math.random() - 0.5) * 0.4,
              this.playerPos.z + (Math.random() - 0.5) * 0.95
            );
            if (this.hasLineOfSight(botMuzzle, aimTarget)) {
              const dir = aimTarget.sub(botMuzzle).normalize();
              const orbMesh = new THREE.Mesh(
                this.trackGeo(new THREE.SphereGeometry(0.11, 8, 6)),
                this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e }))
              );
              orbMesh.position.copy(botMuzzle);
              this.scene.add(orbMesh);
              this.orbs.push({
                mesh: orbMesh,
                vel: dir.multiplyScalar(28),
                life: 2.0,
                isEnemy: true,
                attackerTeam: bot.team,
                attackerName: bot.name,
                damage: this.mode === 'weapon_master' ? 16 : this.mode === 'survival' ? 12 + Math.min(8, this.survivalWave) : 11,
                aoeRadius: 0,
              });
            }
          }
        }
      }

      animateRobloxRig3D(bot.rig, dt, moveSpeed, !bot.isDummyTarget, 'none', false);
    }

    // Survival Wave Progression when all wave enemies are cleared
    if (this.mode === 'survival' && !this.matchEnded && !this.customNoBots) {
      const anyAlive = this.enemies.some((b) => b.alive);
      if (!anyAlive && this.enemies.length > 0) {
        this.survivalWave += 1;
        this.hp = Math.min(this.maxHp, this.hp + 35);
        this.armor = Math.min(100, this.armor + 30);
        const curSpec = this.getWeaponSpec();
        this.reserveAmmo[this.weaponId] = curSpec.reserveMax;
        this.onKillRewardCoins(25);
        soundEngine.playCheckpoint();
        this.spawnEnemiesForMode();
      }
    }
  }

  private updateRemotePeers(dt: number): void {
    const t = performance.now() * 0.004;
    const nowEpochMs = Date.now();
    for (const peer of this.remotePeers.values()) {
      if (peer.hpBar.timer > 0) {
        peer.hpBar.timer = Math.max(0, peer.hpBar.timer - dt);
        if (peer.hpBar.timer <= 0) peer.hpBar.sprite.visible = false;
      }
      if (!peer.data.alive) continue;
      peer.prevPos.copy(peer.rig.root.position);
      peer.rig.root.position.lerp(peer.targetPos, 1 - Math.exp(-16 * dt));
      if (!isSpinningDance(peer.data.dance)) {
        peer.rig.root.rotation.y = peer.data.yaw + Math.PI;
      }
      if (peer.data.isCrouching) {
        peer.rig.root.position.y -= 0.22;
      }
      const dist = peer.rig.root.position.distanceTo(peer.prevPos);
      const spd = dist / Math.max(0.005, dt);
      const reloadFrac = peer.data.isReloading ? (t % 1) : 0;
      animateRobloxRig3D(
        peer.rig,
        dt,
        spd,
        peer.data.dance === 'none',
        peer.data.dance,
        peer.data.isSliding,
        reloadFrac,
        false
      );
    }
  }

  private pushHud(_force: boolean): void {
    const spec = FPS_WEAPONS[this.weaponId];
    const maxEvo = Math.max(2.4, this.charDef.cooldownSec * 1.45);
    const brAlive =
      (this.matchEnded ? 0 : 1) +
      this.enemies.filter((b) => b.alive).length +
      Array.from(this.remotePeers.values()).filter((p) => p.data.alive).length;
    const brTotal = 1 + this.enemies.length + this.remotePeers.size;
    const wmW = this.getWeaponMasterWeaponForRound(this.roundNumber);
    const reloadProgress = this.isReloading
      ? THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.1, this.reloadDuration), 0, 1)
      : 0;
    const squadMates = Array.from(this.remotePeers.values())
      .filter((p) => p.data.team === this.preferredTeam)
      .map((p) => ({
        uid: p.data.uid,
        username: p.data.username,
        hp: Math.round(p.data.hp),
        alive: p.data.alive,
        kills: p.data.kills ?? 0,
      }));

    this.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      armor: Math.round(this.armor),
      weaponId: this.weaponId,
      weaponNameAr: spec.nameAr,
      scopeType: this.scopeType,
      perspective: this.perspective,
      activeDance: this.activeDance,
      ammoInMag: this.magAmmo[this.weaponId],
      ammoReserve: this.reserveAmmo[this.weaponId],
      isReloading: this.isReloading,
      reloadProgress,
      isAds: this.adsFactor > 0.55,
      isSliding: this.isSliding,
      isCrouching: this.isCrouching,
      shieldActive: this.shieldTimer > 0,
      evoRatio: THREE.MathUtils.clamp(this.evoCooldown / maxEvo, 0, 1),
      secAbilityRatio: THREE.MathUtils.clamp(this.secAbilityCooldown / 8.0, 0, 1),
      loadoutSlots: [...this.loadoutSlots],
      activeSlotIndex: this.activeSlotIndex,
      domPoints: this.domPads.map((p) => ({
        id: p.id,
        owner: p.owner,
        progress: p.progress,
      })),
      sdStatusAr: this.sdStatusAr,
      kills: this.kills,
      deaths: this.deaths,
      score: this.score,
      mode: this.mode,
      mapId: this.mapId,
      blueScore: this.blueScore,
      redScore: this.redScore,
      targetScore:
        this.mode === 'tdm' || this.mode === 'sniper_only'
          ? 25
          : this.mode === 'quad_team'
          ? 35
          : this.mode === 'domination'
          ? 150
          : this.mode === 'search_destroy'
          ? 4
          : this.mode === 'weapon_master'
          ? 5
          : this.mode === 'arms_race' || this.mode === 'ffa'
          ? 20
          : 0,
      roundNumber: this.roundNumber,
      wmActiveWeaponAr: FPS_WEAPONS[wmW].nameAr,
      brAliveCount: brAlive,
      brTotalCount: brTotal,
      brZoneRadius: Math.round(this.brZoneRadius),
      outsideZone: this.outsideZone,
      brDropPhase: this.brDropPhase,
      brAltitude: Math.max(0, Math.round(this.playerPos.y)),
      brPlaneProgress: this.brPlaneProgress,
      nearbyPickup:
        this.nearbyPickup && this.nearbyPickup.active
          ? {
              weaponId: this.nearbyPickup.weaponId,
              nameAr: FPS_WEAPONS[this.nearbyPickup.weaponId].nameAr,
              categoryAr: FPS_WEAPONS[this.nearbyPickup.weaponId].categoryAr,
            }
          : null,
      nearVehicleKind: this.nearbyVehicle ? this.nearbyVehicle.kind : null,
      drivingVehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      vehicleSpeedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 4.2) : 0,
      localTeam: this.preferredTeam,
      radar:
        this.mode === 'battle_royale'
          ? {
              playerX: this.playerPos.x,
              playerZ: this.playerPos.z,
              playerYaw: this.yaw,
              zoneX: this.brZoneCenter.x,
              zoneZ: this.brZoneCenter.y,
              zoneR: this.brZoneRadius,
              arenaHalf: 236,
              planeX: this.brPlanePos.x,
              planeZ: this.brPlanePos.z,
            }
          : null,
      realPlayersCount: 1 + this.remotePeers.size,
      squadMates,
      pointerLocked: this.pointerLocked,
      hitmarkerKind: this.hitmarkerKind,
      crosshairSpread:
        (this.isSliding ? 18 : 8) * (1 - this.adsFactor) + this.recoilOffset * 40,
      killFeed: this.killFeed,
      matchEnded: this.matchEnded,
      matchRemainingSec: this.matchRemainingSec >= 0 ? Math.ceil(this.matchRemainingSec) : undefined,
      survivalWave: this.mode === 'survival' ? this.survivalWave : undefined,
      killstreak: this.killstreak > 1 ? this.killstreak : undefined,
      backpack: {
        medkits: this.backpackMedkits,
        armorPlates: this.backpackArmorPlates,
        grenades: this.backpackGrenades,
        ammoPacks: this.backpackAmmoPacks,
      },
      nearbyCrate: (() => {
        const nc = this.getNearbyLootCrate();
        if (!nc) return null;
        const rarMap = {
          common: 'عادي',
          rare: 'نادر',
          epic: 'ملحمي',
          legendary: 'أسطوري',
          supply_drop: 'إمداد جوي',
        } as const;
        return {
          id: nc.id,
          rarity: nc.rarity,
          rarityAr: rarMap[nc.rarity],
          opened: nc.opened,
          weaponId: nc.weaponId,
          contents: [
            FPS_WEAPONS[nc.weaponId]?.nameAr || nc.weaponId,
            nc.medkits > 0 ? `${nc.medkits} إسعاف` : '',
            nc.armorPlates > 0 ? `${nc.armorPlates} درع` : '',
            nc.grenades > 0 ? `${nc.grenades} قنبلة` : '',
          ].filter(Boolean),
        };
      })(),
      stormTimerSec: this.mode === 'battle_royale' ? Math.max(0, Math.round(this.brZoneRadius * 0.45)) : undefined,
    });
  }

  public dispose(): void {
    this.disposed = true;
    soundEngine.stopDanceGroove(false);
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    this.unbindEvents();
    if (typeof document !== 'undefined' && document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.playerRig?.dispose();
    for (const bot of this.enemies) {
      this.disposeHpBarAttachment(bot.hpBar);
      bot.rig.dispose();
    }
    for (const peer of this.remotePeers.values()) {
      this.disposeHpBarAttachment(peer.hpBar);
      peer.rig.dispose();
    }
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    for (const t of this.texturesToDispose) t.dispose();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.renderer?.dispose();
  }
}
