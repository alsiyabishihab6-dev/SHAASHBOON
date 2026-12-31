import {
  AchievementDef,
  ChainsSaveData,
  CharacterDef,
  CustomMapDef,
  FpsPlayerProfile,
  FpsWeaponId,
  GameSettings,
  JafaritoSaveData,
  SaveData,
} from '../types';
import { DimensionsSaveData } from '../dimensions3d/dimensionsTypes';
import { CHARACTERS, isValidAbilityType, registerNewCharacter } from '../characters/characterRegistry';
import {
  FREE_STARTER_DANCES,
  getEquippedDanceWheel,
  getOwnedDances,
} from '../fps3d/danceCatalog';
import { DEFAULT_PS_BINDINGS, normalizePsBindings } from '../input/gamepadManager';

const SAVE_STORAGE_KEY = 'shaashboon_2d_platformer_save_v2';
const JAFARITO_SAVE_KEY = 'jafarito_sxf4_save_v1';
const CHAINS_SAVE_KEY = 'shaashboon_chains_3d_save_v1';
const DIMENSIONS_SAVE_KEY = 'shaashboon_dimensions_3d_save_v1';

export const DEFAULT_FPS_COSMETICS = {
  visorColor: '#38bdf8',
  auraColor: '#f59e0b',
  armorTint: '#1e293b',
  glowIntensity: 0.65,
};

export const DEFAULT_FPS_STATS = {
  matchesPlayed: 0,
  headshots: 0,
  bestKillstreak: 0,
  survivalBestWave: 0,
  dominationCaptures: 0,
  totalDamage: 0,
};

export const DEFAULT_FPS_PROFILE: FpsPlayerProfile = {
  level: 1,
  xp: 0,
  rankPoints: 1200,
  kills: 0,
  wins: 0,
  selectedWeaponId: 'm416',
  weaponSkinHex: '#facc15',
  scopeType: 'x4',
  perspective: 'fps',
  lobbyBgId: 'neon_stage',
  selectedDance: 'hero_salute',
  ownedDances: [...FREE_STARTER_DANCES],
  equippedDances: [...FREE_STARTER_DANCES],
  friends: [],
  weaponUpgrades: {},
  cosmetics: { ...DEFAULT_FPS_COSMETICS },
  stats: { ...DEFAULT_FPS_STATS },
  fpsAchievements: {},
};

export interface FpsAchievementDef {
  id: string;
  titleAr: string;
  descAr: string;
  rewardCoins: number;
}

export const FPS_ACHIEVEMENTS: FpsAchievementDef[] = [
  { id: 'fps_first_blood', titleAr: 'أول انتصار', descAr: 'حقق أول فوز في حرب شعشبون.', rewardCoins: 100 },
  { id: 'fps_sharpshooter', titleAr: 'قناص محترف', descAr: 'حقق 25 إصابة رأس دقيقة.', rewardCoins: 180 },
  { id: 'fps_slayer_50', titleAr: 'أسطورة الساحة', descAr: 'اجمع 50 قتلاً في حرب شعشبون.', rewardCoins: 240 },
  { id: 'fps_survivor_w5', titleAr: 'صامد العاصفة', descAr: 'اوصل للموجة 5 في طور البقاء.', rewardCoins: 220 },
  { id: 'fps_armorer', titleAr: 'مهندس الترسانة', descAr: 'طوّر أي سلاح إلى المستوى 3 على الأقل.', rewardCoins: 150 },
];

export function evaluateFpsAchievements(save: SaveData): {
  save: SaveData;
  newlyUnlocked: FpsAchievementDef[];
} {
  const fp = save.fpsProfile ?? DEFAULT_FPS_PROFILE;
  const stats = fp.stats ?? DEFAULT_FPS_STATS;
  const unlocked = { ...(fp.fpsAchievements ?? {}) };
  const upgrades = fp.weaponUpgrades ?? {};
  const maxUpgrade = Object.values(upgrades).reduce((mx, v) => Math.max(mx, v), 1);
  const newlyUnlocked: FpsAchievementDef[] = [];
  let bonusCoins = 0;

  const grant = (id: string, cond: boolean) => {
    if (cond && !unlocked[id]) {
      unlocked[id] = true;
      const def = FPS_ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        bonusCoins += def.rewardCoins;
        newlyUnlocked.push(def);
      }
    }
  };

  grant('fps_first_blood', fp.wins >= 1);
  grant('fps_sharpshooter', stats.headshots >= 25);
  grant('fps_slayer_50', fp.kills >= 50);
  grant('fps_survivor_w5', stats.survivalBestWave >= 5);
  grant('fps_armorer', maxUpgrade >= 3);

  const nextFp: FpsPlayerProfile = {
    ...fp,
    fpsAchievements: unlocked,
  };
  const owned = getOwnedDances(nextFp);
  if (fp.wins >= 5 && !owned.includes('champion_dab')) {
    owned.push('champion_dab');
  }
  nextFp.ownedDances = owned;
  nextFp.equippedDances = getEquippedDanceWheel({ ...nextFp, ownedDances: owned });

  return {
    save: {
      ...save,
      coins: save.coins + bonusCoins,
      fpsProfile: nextFp,
    },
    newlyUnlocked,
  };
}

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.55,
  sfxVolume: 0.75,
  musicEnabled: true,
  graphicsQuality: 'high',
  vibrationEnabled: true,
  cameraSensitivity: 1.0,
  showTouchControls: 'auto',
  fov: 74,
  fpsCap: 60,
  renderScale: 1.0,
  shadowQuality: 'medium',
  textureQuality: 'high',
  antiAliasing: true,
  autoQuality: false,
  moveSensitivity: 1.0,
  chainsPerspective: 'tps',
  touchLayout: {
    scale: 1.0,
    opacity: 0.85,
    joystickSide: 'left',
    bottomOffset: 16,
  },
  psBindings: { ...DEFAULT_PS_BINDINGS },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_stage',
    titleAr: 'انطلاقة شعشبون!',
    descAr: 'أكمل المرحلة الأولى بنجاح.',
    rewardCoins: 60,
    icon: 'trophy',
  },
  {
    id: 'coin_collector_100',
    titleAr: 'جامع الكنوز',
    descAr: 'اجمع 150 عملة ذهبية في رصيدك.',
    rewardCoins: 50,
    icon: 'coins',
  },
  {
    id: 'first_character',
    titleAr: 'صديق جديد',
    descAr: 'اشترِ أول شخصية جديدة من المتجر.',
    rewardCoins: 90,
    icon: 'star',
  },
  {
    id: 'world_explorer_10',
    titleAr: 'مستكشف العوالم',
    descAr: 'أكمل 10 مراحل مختلفة.',
    rewardCoins: 180,
    icon: 'compass',
  },
  {
    id: 'enemy_buster',
    titleAr: 'صائد الوحوش',
    descAr: 'اهزم 15 عدواً أثناء المغامرة.',
    rewardCoins: 120,
    icon: 'flame',
  },
  {
    id: 'boss_slayer',
    titleAr: 'قاهر الزعماء',
    descAr: 'اهزم زعيماً في ساحات قتال الزعماء!',
    rewardCoins: 250,
    icon: 'crown',
  },
  {
    id: 'master_100',
    titleAr: 'أسطورة شعشبون',
    descAr: 'أكمل المرحلة المئة (100)!',
    rewardCoins: 1000,
    icon: 'crown',
  },
  {
    id: 'master_120',
    titleAr: 'ملك الفردوس 120',
    descAr: 'أكمل جميع المراحل الـ 120 عبر العوالم العشرة!',
    rewardCoins: 1500,
    icon: 'crown',
  },
];

export interface FpsLevelMilestoneReward {
  level: number;
  weaponId: FpsWeaponId;
  weaponNameAr: string;
  characterId: string;
  characterNameAr: string;
}

export const LEVEL_MILESTONE_REWARDS: FpsLevelMilestoneReward[] = [
  {
    level: 100,
    weaponId: 'solar_phoenix_ar',
    weaponNameAr: 'فونيكس الشمس الأسطوري',
    characterId: 'legend_100_solaris',
    characterNameAr: 'فارس الشمس الأسطوري (Lv.100)',
  },
  {
    level: 200,
    weaponId: 'void_reaper_sniper',
    weaponNameAr: 'قناصة حاصد الفراغ الخارق',
    characterId: 'legend_200_abyss',
    characterNameAr: 'شبح الهاوية الأسطوري (Lv.200)',
  },
  {
    level: 300,
    weaponId: 'dragon_emperor_lmg',
    weaponNameAr: 'مدفع إمبراطور التنين',
    characterId: 'legend_300_drakon',
    characterNameAr: 'إمبراطور التنين الذهبي (Lv.300)',
  },
  {
    level: 400,
    weaponId: 'nebula_plasma_smg',
    weaponNameAr: 'رشاش السديم البلازمي',
    characterId: 'legend_400_tempest',
    characterNameAr: 'عاصفة النجوم النيون (Lv.400)',
  },
  {
    level: 500,
    weaponId: 'celestial_nova_cannon',
    weaponNameAr: 'مدفع النوفا السماوي الأعظم',
    characterId: 'legend_500_celestial',
    characterNameAr: 'الحارس السماوي الأعظم (Lv.500)',
  },
];

export function applyFpsMilestoneUnlocks(save: SaveData): {
  save: SaveData;
  newlyUnlockedMilestones: FpsLevelMilestoneReward[];
} {
  const fpsLevel = save.fpsProfile?.level ?? 1;
  const unlockedChars = [...save.unlockedCharacters];
  const purchasedChars = [...save.purchasedCharacters];
  const newlyUnlockedMilestones: FpsLevelMilestoneReward[] = [];

  for (const m of LEVEL_MILESTONE_REWARDS) {
    if (fpsLevel >= m.level) {
      const hadBefore = purchasedChars.includes(m.characterId);
      if (!unlockedChars.includes(m.characterId)) unlockedChars.push(m.characterId);
      if (!purchasedChars.includes(m.characterId)) purchasedChars.push(m.characterId);
      if (!hadBefore) {
        newlyUnlockedMilestones.push(m);
      }
    }
  }

  return {
    save: {
      ...save,
      unlockedCharacters: unlockedChars,
      purchasedCharacters: purchasedChars,
    },
    newlyUnlockedMilestones,
  };
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDailyChallengeState(dateKey = getTodayDateKey()): NonNullable<SaveData['dailyChallenge']> {
  return {
    dateKey,
    completed: false,
    targetCoins: 150,
    progressCoins: 0,
    claimedChest: false,
  };
}

export function createInitialSave(): SaveData {
  return {
    version: 3,
    coins: 120,
    highestUnlockedLevel: 1,
    completedLevels: {},
    unlockedCharacters: ['mc_flame_hood'],
    purchasedCharacters: ['mc_flame_hood'],
    selectedCharacterId: 'mc_flame_hood',
    accountAvatarId: 'mc_flame_hood',
    customCharacters: [],
    customMaps: [],
    fpsProfile: { ...DEFAULT_FPS_PROFILE, friends: [] },
    achievements: {},
    totalEnemiesDefeated: 0,
    totalBossesDefeated: 0,
    totalSecretsFound: 0,
    dailyChallenge: createDailyChallengeState(),
    prizeChestsOpened: 0,
    settings: { ...DEFAULT_SETTINGS },
    googleProfile: {
      connected: false,
      playerName: 'SHIHAB AL SIYABI',
      lastSyncedAt: null,
    },
  };
}

function sanitizeCustomCharacter(ch: CharacterDef): CharacterDef {
  if (isValidAbilityType(ch.ability)) {
    return { ...ch, isCustom: true };
  }
  const fallback = CHARACTERS[0];
  return {
    ...ch,
    isCustom: true,
    ability: fallback.ability,
    abilityNameAr: fallback.abilityNameAr,
    abilityDescAr: fallback.abilityDescAr,
  };
}

const LEGACY_CHAR_MAP: Record<string, string> = {
  jafarito: 'mc_flame_hood',
  shaashboon: 'mc_flame_hood',
  weird_shaashboon: 'mc_smile_man',
  cyber_thunder_king: 'mc_dark_flame',
  crimson_jet_hero: 'mc_ljl_crimson',
  phantom_oni: 'mc_red_eye_suit',
  jacko_sniper: 'mc_herobrine',
  cryo_ninja_ice: 'mc_aziz_blue',
  tpose_cat_meme: 'mc_whiskers_cat',
  bubble_tear_cat: 'mc_sad_blue',
  neon_creeper: 'mc_my_skin',
  inferno_creeper: 'mc_flame_hood',
  volt_creeper: 'mc_balresss',
  pou_fighter: 'mc_potato_king',
  armored_turtle: 'mc_soldier_klem',
  doritos_blaze: 'mc_flame_hood',
  salad_crisp: 'mc_blob_green',
  mummy_phantom: 'mc_saudi_shemagh',
  ryu_master: 'mc_rgb_hoodie',
  royal_frog_king: 'mc_krolik_bunny',
  chubby_champion: 'mc_mr_smiling',
  giggle_prankster: 'mc_eheh_orange',
  elder_grandpa: 'mc_saudi_shemagh',
  dazzling_smile: 'mc_smile_man',
  turbo_granny: 'mc_vila_girl',
  flame_skull: 'mc_red_eye_suit',
  rockstar_blaze: 'mc_balresss',
  mango_runner: 'mc_harish_orange',
  disco_queen: 'mc_naira_pink',
};

function migrateCharId(id: string): string {
  return LEGACY_CHAR_MAP[id] ?? id;
}

export function loadSaveData(): SaveData {
  try {
    const raw =
      localStorage.getItem(SAVE_STORAGE_KEY) ||
      localStorage.getItem('shaashboon_2d_platformer_save_v1') ||
      localStorage.getItem('jafarito_eat_the_burrito_save_v1');
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createInitialSave();

    const customChars: CharacterDef[] = Array.isArray(parsed.customCharacters)
      ? parsed.customCharacters
          .filter((c): c is CharacterDef => Boolean(c && c.id && c.avatarUrl))
          .map(sanitizeCustomCharacter)
      : [];
    for (const customCh of customChars) {
      registerNewCharacter(customCh);
    }

    const validIds = new Set(CHARACTERS.map((c) => c.id));
    const unlocked = Array.from(
      new Set(
        (parsed.unlockedCharacters ?? ['mc_flame_hood'])
          .map(migrateCharId)
          .filter((id) => validIds.has(id))
      )
    );
    const purchased = Array.from(
      new Set(
        (parsed.purchasedCharacters ?? ['mc_flame_hood'])
          .map(migrateCharId)
          .filter((id) => validIds.has(id))
      )
    );
    if (!unlocked.includes('mc_flame_hood')) unlocked.unshift('mc_flame_hood');
    if (!purchased.includes('mc_flame_hood')) purchased.unshift('mc_flame_hood');
    for (const customCh of customChars) {
      if (!unlocked.includes(customCh.id)) unlocked.push(customCh.id);
      if (!purchased.includes(customCh.id)) purchased.push(customCh.id);
    }

    const achievements = { ...(parsed.achievements ?? {}) };
    if (achievements['first_burrito']) {
      achievements['first_stage'] = true;
    }

    const migratedSelected = migrateCharId(parsed.selectedCharacterId ?? 'mc_flame_hood');
    const safeSelected = validIds.has(migratedSelected) ? migratedSelected : 'mc_flame_hood';
    const migratedAvatar = migrateCharId(parsed.accountAvatarId ?? safeSelected);
    const safeAvatar = validIds.has(migratedAvatar) ? migratedAvatar : safeSelected;

    const loadedSave: SaveData = {
      ...base,
      ...parsed,
      totalBossesDefeated: parsed.totalBossesDefeated ?? 0,
      selectedCharacterId: safeSelected,
      accountAvatarId: safeAvatar,
      customCharacters: customChars,
      customMaps: Array.isArray(parsed.customMaps)
        ? parsed.customMaps.filter((m): m is CustomMapDef => Boolean(m && m.id && m.name))
        : [],
      fpsProfile: (() => {
        const mergedFp: FpsPlayerProfile = {
          ...DEFAULT_FPS_PROFILE,
          ...(parsed.fpsProfile ?? {}),
          friends: Array.isArray(parsed.fpsProfile?.friends) ? parsed.fpsProfile.friends : [],
          weaponUpgrades: { ...(parsed.fpsProfile?.weaponUpgrades ?? {}) },
          cosmetics: {
            ...DEFAULT_FPS_COSMETICS,
            ...(parsed.fpsProfile?.cosmetics ?? {}),
          },
          stats: {
            ...DEFAULT_FPS_STATS,
            ...(parsed.fpsProfile?.stats ?? {}),
          },
          fpsAchievements: { ...(parsed.fpsProfile?.fpsAchievements ?? {}) },
        };
        const owned = getOwnedDances(mergedFp);
        if (mergedFp.wins >= 5 && !owned.includes('champion_dab')) {
          owned.push('champion_dab');
        }
        mergedFp.ownedDances = owned;
        mergedFp.equippedDances = getEquippedDanceWheel(mergedFp);
        return mergedFp;
      })(),
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        touchLayout: {
          ...DEFAULT_SETTINGS.touchLayout!,
          ...(parsed.settings?.touchLayout ?? {}),
        },
        psBindings: normalizePsBindings(parsed.settings?.psBindings),
      },
      googleProfile: {
        ...base.googleProfile,
        ...(parsed.googleProfile ?? {}),
      },
      completedLevels: parsed.completedLevels ?? {},
      unlockedCharacters: unlocked,
      purchasedCharacters: purchased,
      achievements,
      dailyChallenge:
        parsed.dailyChallenge && parsed.dailyChallenge.dateKey === getTodayDateKey()
          ? {
              dateKey: parsed.dailyChallenge.dateKey,
              completed: Boolean(parsed.dailyChallenge.completed),
              targetCoins: parsed.dailyChallenge.targetCoins || 150,
              progressCoins: parsed.dailyChallenge.progressCoins ?? 0,
              claimedChest: Boolean(parsed.dailyChallenge.claimedChest),
            }
          : createDailyChallengeState(),
      prizeChestsOpened: parsed.prizeChestsOpened ?? 0,
    };
    return applyFpsMilestoneUnlocks(loadedSave).save;
  } catch {
    return createInitialSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function evaluateAchievements(save: SaveData): {
  save: SaveData;
  newlyUnlocked: AchievementDef[];
} {
  const next: SaveData = {
    ...save,
    achievements: { ...save.achievements },
    unlockedCharacters: [...save.unlockedCharacters],
  };

  const completedCount = Object.values(next.completedLevels).filter((r) => r.completed).length;
  for (const ch of CHARACTERS) {
    if (
      next.highestUnlockedLevel >= ch.unlockLevel &&
      !next.unlockedCharacters.includes(ch.id)
    ) {
      next.unlockedCharacters.push(ch.id);
    }
  }

  const newlyUnlocked: AchievementDef[] = [];
  const check = (id: string, condition: boolean) => {
    if (condition && !next.achievements[id]) {
      next.achievements[id] = true;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        next.coins += def.rewardCoins;
        newlyUnlocked.push(def);
      }
    }
  };

  check('first_stage', Boolean(next.completedLevels[1]?.completed));
  check('coin_collector_100', next.coins >= 150);
  check('first_character', next.purchasedCharacters.length >= 2);
  check('world_explorer_10', completedCount >= 10);
  check('enemy_buster', next.totalEnemiesDefeated >= 15);
  check('boss_slayer', (next.totalBossesDefeated ?? 0) >= 1);
  check('master_100', Boolean(next.completedLevels[100]?.completed));
  check('master_120', Boolean(next.completedLevels[120]?.completed));

  return { save: next, newlyUnlocked };
}

export function addDailyChallengeProgress(save: SaveData, gainedCoins: number): SaveData {
  const today = getTodayDateKey();
  const current =
    save.dailyChallenge && save.dailyChallenge.dateKey === today
      ? save.dailyChallenge
      : createDailyChallengeState(today);
  const nextProgress = Math.min(current.targetCoins, (current.progressCoins ?? 0) + Math.max(0, gainedCoins));
  return {
    ...save,
    dailyChallenge: {
      ...current,
      progressCoins: nextProgress,
      completed: current.completed || nextProgress >= current.targetCoins,
    },
  };
}

export function createInitialJafaritoSave(): JafaritoSaveData {
  return {
    version: 1,
    lastDifficulty: 'medium',
    winsByDifficulty: { easy: 0, medium: 0, hard: 0, impossible: 0 },
    bestEscapeSecByDifficulty: {},
    totalCaptures: 0,
    totalEscapes: 0,
    endingsUnlocked: [],
    highestCheckpoint: null,
  };
}

export function loadJafaritoSave(): JafaritoSaveData {
  try {
    const raw = localStorage.getItem(JAFARITO_SAVE_KEY);
    if (!raw) return createInitialJafaritoSave();
    const parsed = JSON.parse(raw) as Partial<JafaritoSaveData>;
    const base = createInitialJafaritoSave();
    return {
      ...base,
      ...parsed,
      winsByDifficulty: {
        ...base.winsByDifficulty,
        ...(parsed.winsByDifficulty ?? {}),
      },
      bestEscapeSecByDifficulty: {
        ...(parsed.bestEscapeSecByDifficulty ?? {}),
      },
      endingsUnlocked: Array.isArray(parsed.endingsUnlocked)
        ? Array.from(new Set(parsed.endingsUnlocked))
        : [],
    };
  } catch {
    return createInitialJafaritoSave();
  }
}

export function persistJafaritoSave(data: JafaritoSaveData): void {
  try {
    localStorage.setItem(JAFARITO_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function createInitialChainsSave(): ChainsSaveData {
  return {
    version: 1,
    highestCheckpointIndex: 0,
    lastCheckpoint: null,
    bestRunSec: null,
    completions: 0,
  };
}

export function loadChainsSave(): ChainsSaveData {
  try {
    const raw = localStorage.getItem(CHAINS_SAVE_KEY);
    if (!raw) return createInitialChainsSave();
    const parsed = JSON.parse(raw) as Partial<ChainsSaveData>;
    const base = createInitialChainsSave();
    return {
      ...base,
      ...parsed,
      highestCheckpointIndex: Math.max(0, Number(parsed.highestCheckpointIndex ?? 0)),
      completions: Math.max(0, Number(parsed.completions ?? 0)),
      bestRunSec:
        typeof parsed.bestRunSec === 'number' && Number.isFinite(parsed.bestRunSec)
          ? parsed.bestRunSec
          : null,
      lastCheckpoint: parsed.lastCheckpoint ?? null,
    };
  } catch {
    return createInitialChainsSave();
  }
}

export function persistChainsSave(data: ChainsSaveData): void {
  try {
    localStorage.setItem(CHAINS_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function createInitialDimensionsSave(): DimensionsSaveData {
  return {
    version: 3,
    selectedSkinId: 'hazmat_yellow',
    preferredStartMorph: 'normal',
    allowChaosMorphs: true,
    playMode: 'solo',
    currentDimension: 'level_0',
    discoveredDimensions: ['level_0'],
    encounteredMonsters: [],
    unlockedEmotes: [
      'scuba_dance',
      'shaashboon_shuffle',
      'hero_salute',
      'laugh_out_loud',
      'dramatic_cry',
      'fake_faint',
      'taunt_point',
      'celebrate_jump',
    ],
    equippedEmotes: [
      'scuba_dance',
      'shaashboon_shuffle',
      'hero_salute',
      'laugh_out_loud',
      'dramatic_cry',
      'fake_faint',
      'taunt_point',
      'celebrate_jump',
    ],
    totalEscapes: 0,
    totalNoclips: 0,
    inventory: [],
    bodycamSettings: {
      fov: 90,
      mouseSensitivity: 1.0,
      shakeEnabled: true,
      shakeIntensityScale: 0.75,
      staticDistortion: true,
      subtitlesEnabled: true,
      graphicsQuality: 'high',
      shadowsEnabled: false,
      particlesEnabled: false,
      debugLogsEnabled: false,
      voiceMode: 'ptt',
      micSensitivity: 1.0,
      micEnabled: false,
      micConsentGranted: false,
      speakerVolume: 0.85,
    },
    lastSavedAt: null,
  };
}

export function loadDimensionsSave(): DimensionsSaveData {
  try {
    const raw = localStorage.getItem(DIMENSIONS_SAVE_KEY);
    if (!raw) return createInitialDimensionsSave();
    const parsed = JSON.parse(raw) as Partial<DimensionsSaveData>;
    const base = createInitialDimensionsSave();
    const validLevelIds = new Set([
      'level_0', 'level_1', 'level_2', 'level_3', 'level_4', 'level_5', 'level_6',
      'level_7', 'level_8', 'level_9', 'level_10', 'level_11', 'level_37', 'level_94',
      'level_188', 'level_neg_1', 'level_neg_2', 'level_0_2', 'level_manila', 'level_fun',
      'level_exclamation', 'level_the_end', 'level_998', 'level_you_cheated',
    ]);
    const validEntityIds = new Set([
      'bacteria_howler', 'smiler', 'partygoer', 'skin_stealer', 'hound',
      'faceling', 'clump', 'deathmoth', 'wretch', 'run_warden',
    ]);
    const safeCurrent =
      parsed.currentDimension && validLevelIds.has(parsed.currentDimension)
        ? parsed.currentDimension
        : 'level_0';
    const discovered = Array.isArray(parsed.discoveredDimensions)
      ? Array.from(new Set(parsed.discoveredDimensions.filter((id) => validLevelIds.has(id))))
      : base.discoveredDimensions;
    if (!discovered.includes('level_0')) discovered.unshift('level_0');

    const needsV3Upgrade = (parsed.version ?? 0) < 3;

    return {
      ...base,
      ...parsed,
      version: 3,
      selectedSkinId:
        needsV3Upgrade && (!parsed.selectedSkinId || parsed.selectedSkinId === 'mc_flame_hood')
          ? 'hazmat_yellow'
          : parsed.selectedSkinId ?? 'hazmat_yellow',
      currentDimension: safeCurrent,
      discoveredDimensions: discovered,
      encounteredMonsters: Array.isArray(parsed.encounteredMonsters)
        ? Array.from(new Set(parsed.encounteredMonsters.filter((id) => validEntityIds.has(id))))
        : [],
      unlockedEmotes:
        Array.isArray(parsed.unlockedEmotes) && parsed.unlockedEmotes.length > 0
          ? Array.from(new Set([...base.unlockedEmotes, ...parsed.unlockedEmotes]))
          : base.unlockedEmotes,
      equippedEmotes:
        Array.isArray(parsed.equippedEmotes) && parsed.equippedEmotes.length > 0
          ? parsed.equippedEmotes.slice(0, 8)
          : base.equippedEmotes,
      inventory: needsV3Upgrade ? [] : Array.isArray(parsed.inventory) ? parsed.inventory : [],
      bodycamSettings: {
        ...base.bodycamSettings,
        ...(parsed.bodycamSettings ?? {}),
        ...(needsV3Upgrade ? { shadowsEnabled: false, particlesEnabled: false } : {}),
        // Never silently reactivate live mic across cold boots without explicit toggle
        micEnabled: false,
      },
    };
  } catch {
    return createInitialDimensionsSave();
  }
}

export function persistDimensionsSave(data: DimensionsSaveData): void {
  try {
    localStorage.setItem(DIMENSIONS_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}


