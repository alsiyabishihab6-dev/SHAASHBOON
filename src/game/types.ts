export type ActiveGameApp = 'shaashboon' | 'harb' | 'jafarito';

export type GameScreen =
  | 'menu'
  | 'playing'
  | 'online_arena'
  | 'paused'
  | 'victory'
  | 'gameover'
  | 'level100'
  | 'fps_lobby'
  | 'fps_3d'
  | 'jafarito_app'
  | 'chains_3d'
  | 'dimensions_3d';

export type FpsWeaponCategory =
  | 'assault'
  | 'smg'
  | 'sniper'
  | 'lmg'
  | 'shotgun'
  | 'pistol'
  | 'explosive'
  | 'melee';

export type FpsWeaponRarity = 'standard' | 'rare' | 'legendary';

export type FpsWeaponId =
  | 'm416'
  | 'akm'
  | 'g36c'
  | 'm16a4'
  | 'stg44'
  | 'g3a4'
  | 'enfield'
  | 'famas'
  | 'galil'
  | 'aug'
  | 'fnfal'
  | 'commando'
  | 'g11'
  | 'mp5'
  | 'mp5k'
  | 'p90'
  | 'vector'
  | 'ak74u'
  | 'skorpion'
  | 'mac11'
  | 'pm63'
  | 'mpl'
  | 'spectre'
  | 'kiparis'
  | 'm240'
  | 'm60e4'
  | 'rpd'
  | 'rpk'
  | 'hk21'
  | 'stoner63'
  | 'death_machine'
  | 'w1200'
  | 'm1014'
  | 'spas12'
  | 'olympia'
  | 'stakeout'
  | 'hs10'
  | 'ks23'
  | 'awm'
  | 'm40a3'
  | 'r700'
  | 'dragunov'
  | 'm21'
  | 'm14'
  | 'wa2000'
  | 'l96a1'
  | 'psg1'
  | 'rpg7'
  | 'm67'
  | 'revolver'
  | 'm1911'
  | 'm9'
  | 'deagle'
  | 'knife'
  | 'chrono_dragon_ak'
  | 'quantum_sniper_x'
  | 'solar_valkyrie_smg'
  | 'obsidian_plasma_shotgun'
  | 'cyber_katana_legend'
  | 'solar_phoenix_ar'
  | 'void_reaper_sniper'
  | 'dragon_emperor_lmg'
  | 'nebula_plasma_smg'
  | 'celestial_nova_cannon'
  | 'scar_h'
  | 'kriss_vector_x'
  | 'barrett_50'
  | 'plasma_launcher';

export type FpsMapId =
  | 'desert_camp'
  | 'cyber_city'
  | 'cargo_factory'
  | 'volcanic_fortress'
  | 'snow_outpost'
  | 'ancient_ruins'
  | 'neon_harbor'
  | 'sky_citadel'
  | 'desert_arena'
  | 'space_station'
  | 'mega_city'
  | 'custom_map';

export type CustomMapBlockKind =
  | 'wall'
  | 'building'
  | 'school'
  | 'hospital'
  | 'tower'
  | 'ramp'
  | 'crate'
  | 'car'
  | 'motorcycle'
  | 'tree';

export type CustomMapTheme = 'city_day' | 'desert' | 'cyber_night' | 'snow' | 'island';

export interface CustomMapObject {
  id: string;
  kind: CustomMapBlockKind;
  x: number;
  z: number;
  rotY?: number;
  scale?: number;
  colorHex?: string;
}

export interface ImportedMeshPart {
  positions: number[];
  indices?: number[];
  colorHex: string;
}

export interface ImportedColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Imported3DMapPayload {
  sourceFormat: 'glb' | 'gltf' | 'obj' | 'fbx';
  fileName: string;
  triangleCount: number;
  optimizedForMobile: boolean;
  scaleFactor: number;
  parts: ImportedMeshPart[];
  colliders: ImportedColliderBox[];
}

export interface CustomMapDef {
  id: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  theme: CustomMapTheme;
  groundSize: number;
  blueSpawn: { x: number; z: number };
  redSpawn: { x: number; z: number };
  objects: CustomMapObject[];
  importedModel?: Imported3DMapPayload;
  updatedAtMs: number;
}

export type FpsScopeType = 'red_dot' | 'holo' | 'x4' | 'x8';
export type FpsPerspective = 'fps' | 'tps';
export type FpsGameMode =
  | 'battle_royale'
  | 'quad_team'
  | 'tdm'
  | 'survival'
  | 'weapon_master'
  | 'arms_race'
  | 'domination'
  | 'sniper_only'
  | 'ffa'
  | 'search_destroy'
  | 'range';
export type FpsBrDropPhase = 'plane' | 'freefall' | 'parachute' | 'ground';
export type FpsDanceId =
  | 'none'
  | 'victory_spin'
  | 'flame_groove'
  | 'moon_hop'
  | 'hero_salute'
  | 'scuba_dance'
  | 'scuba_scoop'
  | 'shaashboon_shuffle'
  | 'robot_freeze'
  | 'duck_waddle'
  | 'floppy_panic'
  | 'tactical_clap'
  | 'disco_fever'
  | 'thunder_breakdance'
  | 'champion_dab'
  | 'laugh_out_loud'
  | 'dramatic_cry'
  | 'fake_faint'
  | 'taunt_point'
  | 'celebrate_jump'
  | 'weird_worm_wiggle';

export interface FpsFriendEntry {
  uid: string;
  username: string;
  addedAt: string;
}

export interface FpsFriendRequest {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}

export interface FpsSquadSlot {
  uid: string;
  username: string;
  characterId: string;
  weaponId: FpsWeaponId;
  skinHex: string;
  dance: FpsDanceId;
  ready: boolean;
  isLeader: boolean;
  slotIndex: number; // 0 = leader, 1..3 = squadmates
}

export interface FpsSquadRoomState {
  squadCode: string;
  leaderUid: string;
  mode: FpsGameMode;
  mapId: FpsMapId | 'auto';
  matchRoomCode: string | null;
  launching: boolean;
  members: FpsSquadSlot[];
}

export interface FpsSquadInvite {
  squadCode: string;
  fromUid: string;
  fromUsername: string;
  mode: FpsGameMode;
  mapId: FpsMapId | 'auto';
  createdAtMs: number;
}

export type FpsCustomRoomMode = '1v1' | '2v2' | '3v3' | '5v5' | '10v10';
export type FpsCustomRoomTeam = 'blue' | 'red';

export interface FpsCustomRoomMember {
  uid: string;
  username: string;
  characterId: string;
  weaponId: FpsWeaponId;
  skinHex: string;
  team: FpsCustomRoomTeam;
  ready: boolean;
  isOwner: boolean;
  joinedAtMs: number;
}

export interface FpsCustomRoomState {
  roomCode: string;
  roomName: string;
  ownerUid: string;
  mode: FpsCustomRoomMode;
  mapId: FpsMapId;
  hasPassword: boolean;
  isPrivate: boolean;
  durationSec: number;
  maxPerTeam: number;
  status: 'lobby' | 'launching' | 'in_match';
  matchRoomCode: string | null;
  members: FpsCustomRoomMember[];
  customMapData?: CustomMapDef | null;
}

export interface FpsCustomRoomInvite {
  roomCode: string;
  roomName: string;
  fromUid: string;
  fromUsername: string;
  mode: FpsCustomRoomMode;
  mapId: FpsMapId;
  hasPassword: boolean;
  createdAtMs: number;
}

export interface FpsCharacterCosmetics {
  visorColor: string;
  auraColor: string;
  armorTint: string;
  glowIntensity: number;
}

export interface FpsStatsSummary {
  matchesPlayed: number;
  headshots: number;
  bestKillstreak: number;
  survivalBestWave: number;
  dominationCaptures: number;
  totalDamage: number;
}

export interface FpsPlayerProfile {
  level: number;
  xp: number;
  rankPoints: number;
  kills: number;
  wins: number;
  selectedWeaponId: FpsWeaponId;
  weaponSkinHex: string;
  scopeType: FpsScopeType;
  perspective: FpsPerspective;
  lobbyBgId: 'neon_stage' | 'desert_base' | 'cyber_blue' | 'crimson_night';
  selectedMapId?: FpsMapId | 'auto';
  selectedCustomMapId?: string | null;
  selectedDance: FpsDanceId;
  ownedDances?: Array<Exclude<FpsDanceId, 'none'>>;
  equippedDances?: Array<Exclude<FpsDanceId, 'none'>>;
  friends: FpsFriendEntry[];
  weaponUpgrades?: Record<string, number>;
  cosmetics?: FpsCharacterCosmetics;
  stats?: FpsStatsSummary;
  fpsAchievements?: Record<string, boolean>;
}

export type WorldBiome =
  | 'forest'
  | 'islands'
  | 'snow'
  | 'desert'
  | 'caves'
  | 'castles'
  | 'volcanic'
  | 'fantasy'
  | 'ocean_abyss'
  | 'sky_paradise';

export type CharacterAbilityType =
  | 'royal_crown_nova'
  | 'chaotic_hair_whirl'
  | 'orbital_thunder_strike'
  | 'crimson_jet_overdrive'
  | 'phantom_katana_slash'
  | 'jacko_sniper_volley'
  | 'cryo_tsunami_burst'
  | 'tpose_levitation_spin'
  | 'bubble_tidal_cannon'
  | 'creeper_tnt_detonation'
  | 'hellfire_ember_eruption'
  | 'neon_chain_lightning'
  | 'pou_elastic_smash'
  | 'armored_shell_spin'
  | 'chili_crunch_nova'
  | 'crispy_salad_heal'
  | 'cursed_bandage_snare'
  | 'dragon_shoryu_burst'
  | 'royal_frog_barrage'
  | 'chubby_gravity_bounce'
  | 'giggle_sonic_ring'
  | 'elder_earthquake_clap'
  | 'dazzling_smile_flash'
  | 'granny_turbo_slipper'
  | 'skull_sonic_roar'
  | 'rock_guitar_shockwave'
  | 'mango_slip_trap'
  | 'disco_spotlight_stun';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'slide'
  | 'jump'
  | 'land'
  | 'fall'
  | 'death'
  | 'victory'
  | 'ability';

export type VoiceProfile =
  | 'male'
  | 'female'
  | 'kid'
  | 'elder'
  | 'cat'
  | 'frog'
  | 'fish'
  | 'fighter';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface SpriteSheet2DConfig {
  url: string;
  frameWidth: number;
  frameHeight: number;
  animations?: Partial<Record<CharacterAnimState, { start: number; end: number; frameRate?: number }>>;
}

export interface HeadCropRect {
  sx: number; // 0..1 normalized X start
  sy: number; // 0..1 normalized Y start
  sw: number; // 0..1 normalized width
  sh: number; // 0..1 normalized height
}

export interface CharacterDef {
  id: string;
  nameAr: string;
  nameEn: string;
  titleAr: string;
  ability: CharacterAbilityType;
  abilityNameAr: string;
  abilityDescAr: string;
  cooldownSec: number;
  durationSec: number;
  price: number;
  unlockLevel: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  skinColor: number;
  speedMultiplier: number;
  jumpMultiplier: number;
  avatarUrl: string;
  /** Natural direction the face looks in the source image (+1 = right, -1 = left). Ensures face mirrors to match movement direction! */
  faceNaturalDir: 1 | -1;
  headCrop: HeadCropRect;
  outfitStyle: 'adventurer' | 'casual' | 'martial' | 'hijab' | 'traditional' | 'onesie' | 'cat' | 'cartoon';
  voiceProfile: VoiceProfile;
  spriteSheet?: SpriteSheet2DConfig;
  isMinecraftSkin?: boolean;
  isCustom?: boolean;
  fpsUnlockLevel?: number;
  mythicTier?: number;
}

export interface Platform2DDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ground' | 'ledge' | 'brick' | 'moving' | 'bounce' | 'ice';
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  movePhase?: number;
  oneWay?: boolean;
  accentColor?: number;
}

export interface Pipe2DDef {
  id: string;
  x: number;
  bottomY: number;
  height: number;
  isLauncher?: boolean;
}

export interface MysteryBlock2DDef {
  id: string;
  x: number;
  y: number;
  reward: 'coins' | 'secret_gem' | 'heart';
  amount: number;
}

export type EnemyKind2D = 'chili_patrol' | 'spike_roller' | 'sky_pepper' | 'shadow_chaser';

export interface Enemy2DDef {
  id: string;
  kind: EnemyKind2D;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  isBoss?: boolean;
}

export interface Hazard2DDef {
  id: string;
  kind: 'spikes' | 'spinning_blade' | 'lava_pool';
  x: number;
  y: number;
  w?: number;
}

export interface Coin2DDef {
  id: string;
  x: number;
  y: number;
  value: number;
  isSecret?: boolean;
}

export interface Checkpoint2DDef {
  id: string;
  x: number;
  y: number;
}

export interface Prop2DDef {
  x: number;
  y: number;
  kind: 'tree' | 'flower' | 'bush' | 'crystal' | 'cactus' | 'torch';
  scale?: number;
}

export interface Level2DDef {
  id: number;
  world: WorldBiome;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  difficulty: number;
  rewardCoins: number;
  worldWidth: number;
  worldHeight: number;
  fallLimitY: number;
  spawn: { x: number; y: number };
  goal: { x: number; y: number };
  platforms: Platform2DDef[];
  pipes: Pipe2DDef[];
  blocks: MysteryBlock2DDef[];
  enemies: Enemy2DDef[];
  hazards: Hazard2DDef[];
  coins: Coin2DDef[];
  checkpoints: Checkpoint2DDef[];
  props: Prop2DDef[];
}

export type PsButtonId =
  | 'cross'
  | 'circle'
  | 'square'
  | 'triangle'
  | 'l1'
  | 'r1'
  | 'l2'
  | 'r2'
  | 'l3'
  | 'r3'
  | 'dpad_up'
  | 'dpad_down'
  | 'dpad_left'
  | 'dpad_right';

export type PsActionId =
  | 'jump'
  | 'crouch'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'switch_weapon'
  | 'interact'
  | 'hide'
  | 'flashlight'
  | 'ability'
  | 'pause';

export type PsControllerBindings = Record<PsButtonId, PsActionId>;

export interface TouchLayoutSettings {
  scale: number; // 0.7 .. 1.35
  opacity: number; // 0.35 .. 1.0
  joystickSide: 'left' | 'right';
  bottomOffset: number; // 0 .. 48 px
}

export interface GameSettings {
  musicVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  vibrationEnabled: boolean;
  cameraSensitivity: number;
  showTouchControls: 'auto' | 'always' | 'off';
  fov?: number;
  fpsCap?: 30 | 60 | 90 | 120;
  renderScale?: number;
  shadowQuality?: 'off' | 'low' | 'medium' | 'high';
  textureQuality?: 'low' | 'medium' | 'high';
  antiAliasing?: boolean;
  autoQuality?: boolean;
  moveSensitivity?: number;
  chainsPerspective?: 'fps' | 'tps';
  touchLayout?: TouchLayoutSettings;
  psBindings?: PsControllerBindings;
}

export interface LevelResult {
  completed: boolean;
  bestCoins: number;
  totalCoins: number;
  bestTimeSec: number;
  stars: number;
}

export interface SaveData {
  version: number;
  coins: number;
  highestUnlockedLevel: number;
  completedLevels: Record<number, LevelResult>;
  unlockedCharacters: string[];
  purchasedCharacters: string[];
  selectedCharacterId: string;
  accountAvatarId?: string;
  customCharacters?: CharacterDef[];
  customMaps?: CustomMapDef[];
  fpsProfile?: FpsPlayerProfile;
  achievements: Record<string, boolean>;
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
  dailyChallenge?: {
    dateKey: string;
    completed: boolean;
    targetCoins: number;
    progressCoins?: number;
    claimedChest?: boolean;
  };
  prizeChestsOpened?: number;
  settings: GameSettings;
  googleProfile: {
    connected: boolean;
    playerName: string;
    lastSyncedAt: string | null;
  };
}

export interface AchievementDef {
  id: string;
  titleAr: string;
  descAr: string;
  rewardCoins: number;
  icon: 'trophy' | 'coins' | 'star' | 'flame' | 'crown' | 'compass';
}

export interface HudSnapshot {
  levelId: number;
  levelNameAr: string;
  world: WorldBiome;
  hearts: number;
  maxHearts: number;
  coinsCollected: number;
  totalLevelCoins: number;
  secretsFound: number;
  totalSecrets: number;
  elapsedSec: number;
  abilityCooldownRatio: number;
  abilityActive: boolean;
  checkpointIndex: number;
  totalCheckpoints: number;
  distanceProgress: number;
  animState: CharacterAnimState;
}

export type OnlineGameMode = '1v1' | '2v2' | 'coop_boss';

export interface OnlineBossDef {
  id: string;
  nameAr: string;
  titleAr: string;
  maxHp: number;
  rewardCoins: number;
  biome: WorldBiome;
  primaryColor: number;
  accentColor: number;
}

export interface OnlineArenaPlayerState {
  id: string;
  username: string;
  characterId: string;
  team: 'red' | 'blue' | 'coop';
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  facing: 1 | -1;
  animState: CharacterAnimState;
  hp: number;
  maxHp: number;
  damageDealt: number;
}

export interface OnlineRoomStatePayload {
  roomCode: string;
  mode: OnlineGameMode;
  maxPlayers: number;
  biome: WorldBiome;
  bossId: string;
  bossNameAr: string;
  bossHp: number;
  bossMaxHp: number;
  bossX: number;
  bossY: number;
  bossDir: 1 | -1;
  bossAttackPhase: 'idle' | 'charge' | 'slam' | 'fireballs';
  bossProjectiles: Array<{ id: number; x: number; y: number; vx: number; vy: number }>;
  playerProjectiles: Array<{
    id: number;
    ownerId: string;
    team: 'red' | 'blue' | 'coop';
    x: number;
    y: number;
    color: number;
  }>;
  status: 'waiting' | 'fighting' | 'victory' | 'defeat';
  winnerTeam: 'red' | 'blue' | 'coop' | null;
  players: OnlineArenaPlayerState[];
  rewardCoins: number;
  roundGeneration?: number;
}

export type JafaritoDifficulty = 'easy' | 'medium' | 'hard' | 'impossible';

export type JafaritoAnimName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'turn'
  | 'headMove'
  | 'eyeMove'
  | 'hairMove'
  | 'search'
  | 'listen'
  | 'chase'
  | 'stop'
  | 'doorInteract';

export interface JafaritoCheckpointData {
  difficulty: JafaritoDifficulty;
  fusesPlaced: number;
  breakerFixed: boolean;
  hasStudyKey: boolean;
  hasMasterKey: boolean;
  hasCrowbar: boolean;
  foundKeypadCode: boolean;
  chapterIndex?: number;
  collectedItemIds?: string[];
  solvedPuzzleIds?: string[];
  savedAtIso: string;
}

export type JafaritoEndingId = 'escape' | 'ritual' | 'secret_basement';

export interface JafaritoSaveData {
  version: number;
  lastDifficulty: JafaritoDifficulty;
  winsByDifficulty: Record<JafaritoDifficulty, number>;
  bestEscapeSecByDifficulty: Partial<Record<JafaritoDifficulty, number>>;
  totalCaptures: number;
  totalEscapes: number;
  endingsUnlocked?: JafaritoEndingId[];
  highestCheckpoint: JafaritoCheckpointData | null;
}

export interface JafaritoCoopMember {
  uid: string;
  username: string;
  ready: boolean;
  isHost: boolean;
  alive: boolean;
  escaped: boolean;
}

export interface JafaritoCoopRoomState {
  roomCode: string;
  hostUid: string;
  difficulty: JafaritoDifficulty;
  status: 'lobby' | 'playing' | 'victory' | 'gameover';
  members: JafaritoCoopMember[];
}

export type ChainsBiomeId =
  | 'forest'
  | 'mountains'
  | 'caves'
  | 'ice'
  | 'volcano'
  | 'sky_islands'
  | 'castle';

export type ChainsAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'impact'
  | 'climb'
  | 'hang'
  | 'pull';

export type ChainsPerspective = 'fps' | 'tps';

export interface ChainsCheckpointRecord {
  checkpointIndex: number;
  biomeId: ChainsBiomeId;
  elapsedSec: number;
  savedAtIso: string;
  roomCode?: string | null;
}

export interface ChainsSaveData {
  version: number;
  highestCheckpointIndex: number;
  lastCheckpoint: ChainsCheckpointRecord | null;
  bestRunSec: number | null;
  completions: number;
}

export interface ChainsOnlinePlayerState {
  uid: string;
  username: string;
  characterId: string;
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  animState: ChainsAnimState;
  grounded: boolean;
  hanging: boolean;
  climbing: boolean;
  pulling: boolean;
  connected: boolean;
}

export interface ChainsRoomStatePayload {
  roomCode: string;
  hostUid: string;
  isPublic: boolean;
  maxPlayers: number;
  checkpointIndex: number;
  status: 'active' | 'victory';
  teamRespawnSeq: number;
  victoryAtMs: number | null;
  players: ChainsOnlinePlayerState[];
}

export interface ChainsPublicRoomSummary {
  roomCode: string;
  hostUsername: string;
  playerCount: number;
  maxPlayers: number;
  checkpointIndex: number;
}

export interface ChainsHudSnapshot {
  biomeId: ChainsBiomeId;
  biomeNameAr: string;
  heightMeters: number;
  summitMeters: number;
  progressPct: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  nextCheckpointMeters: number;
  perspective: ChainsPerspective;
  playerCount: number;
  maxPlayers: number;
  connectionState: 'offline' | 'connecting' | 'connected' | 'reconnecting';
  roomCode: string | null;
  maxChainDistance: number;
  maxChainLimit: number;
  chainTensionRatio: number;
  hangingTeammateName: string | null;
  localHanging: boolean;
  canPullTeammate: boolean;
  canClimb: boolean;
  interactHintAr: string | null;
  elapsedSec: number;
  fps: number;
  teamRespawnBannerSec: number;
  victoryReached: boolean;
  relicsCollected?: number;
  totalRelics?: number;
}
