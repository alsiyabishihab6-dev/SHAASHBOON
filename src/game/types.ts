export type GameScreen =
  | 'menu'
  | 'playing'
  | 'online_arena'
  | 'paused'
  | 'victory'
  | 'gameover'
  | 'level100'
  | 'fps_lobby'
  | 'fps_3d';

export type FpsWeaponCategory =
  | 'assault'
  | 'smg'
  | 'sniper'
  | 'lmg'
  | 'shotgun'
  | 'pistol'
  | 'explosive'
  | 'melee';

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
  | 'knife';

export type FpsMapId =
  | 'desert_camp'
  | 'cyber_city'
  | 'cargo_factory'
  | 'volcanic_fortress';

export type FpsScopeType = 'red_dot' | 'holo' | 'x4' | 'x8';
export type FpsPerspective = 'fps' | 'tps';
export type FpsGameMode =
  | 'battle_royale'
  | 'tdm'
  | 'weapon_master'
  | 'arms_race'
  | 'domination'
  | 'sniper_only'
  | 'ffa'
  | 'search_destroy'
  | 'range';
export type FpsBrDropPhase = 'plane' | 'freefall' | 'parachute' | 'ground';
export type FpsDanceId = 'none' | 'victory_spin' | 'flame_groove' | 'moon_hop' | 'hero_salute';

export interface FpsFriendEntry {
  uid: string;
  username: string;
  addedAt: string;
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
  selectedDance: FpsDanceId;
  friends: FpsFriendEntry[];
}

export type WorldBiome =
  | 'forest'
  | 'islands'
  | 'snow'
  | 'desert'
  | 'caves'
  | 'castles'
  | 'volcanic'
  | 'fantasy';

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

export type GraphicsQuality = 'low' | 'medium' | 'high';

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
  fpsCap?: 30 | 60 | 120;
  renderScale?: number;
  touchLayout?: TouchLayoutSettings;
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
  fpsProfile?: FpsPlayerProfile;
  achievements: Record<string, boolean>;
  totalEnemiesDefeated: number;
  totalBossesDefeated: number;
  totalSecretsFound: number;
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
