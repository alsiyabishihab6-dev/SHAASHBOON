import {
  AchievementDef,
  ChainsSaveData,
  CharacterDef,
  FpsPlayerProfile,
  GameSettings,
  JafaritoSaveData,
  SaveData,
} from '../types';
import { CHARACTERS, isValidAbilityType, registerNewCharacter } from '../characters/characterRegistry';
import { DEFAULT_PS_BINDINGS, normalizePsBindings } from '../input/gamepadManager';

const SAVE_STORAGE_KEY = 'shaashboon_2d_platformer_save_v2';
const JAFARITO_SAVE_KEY = 'jafarito_sxf4_save_v1';
const CHAINS_SAVE_KEY = 'shaashboon_chains_3d_save_v1';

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
  friends: [],
};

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
    descAr: 'أكمل جميع المراحل المئة!',
    rewardCoins: 1000,
    icon: 'crown',
  },
];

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
    fpsProfile: { ...DEFAULT_FPS_PROFILE, friends: [] },
    achievements: {},
    totalEnemiesDefeated: 0,
    totalBossesDefeated: 0,
    totalSecretsFound: 0,
    settings: { ...DEFAULT_SETTINGS },
    googleProfile: {
      connected: false,
      playerName: 'لاعب شعشبون',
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
    const rawGraphics = parsed.settings?.graphicsQuality;
    const normalizedGraphics =
      rawGraphics === 'low' || rawGraphics === 'medium' || rawGraphics === 'high'
        ? rawGraphics
        : 'high';

    return {
      ...base,
      ...parsed,
      totalBossesDefeated: parsed.totalBossesDefeated ?? 0,
      selectedCharacterId: safeSelected,
      accountAvatarId: safeAvatar,
      customCharacters: customChars,
      fpsProfile: {
        ...DEFAULT_FPS_PROFILE,
        ...(parsed.fpsProfile ?? {}),
        friends: Array.isArray(parsed.fpsProfile?.friends) ? parsed.fpsProfile.friends : [],
      },
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        graphicsQuality: normalizedGraphics,
        touchLayout: {
          ...DEFAULT_SETTINGS.touchLayout!,
          ...(parsed.settings?.touchLayout ?? {}),
        },
        psBindings: normalizePsBindings(parsed.settings?.psBindings),
      },
      shaashboonAccount: parsed.shaashboonAccount
        ? {
            uid: String(parsed.shaashboonAccount.uid ?? ''),
            playerId: String(parsed.shaashboonAccount.playerId ?? ''),
            displayName: String(
              parsed.shaashboonAccount.displayName ??
                parsed.googleProfile?.playerName ??
                'لاعب شعشبون'
            ),
            avatarId: migrateCharId(parsed.shaashboonAccount.avatarId ?? safeAvatar),
            createdAtIso: String(
              parsed.shaashboonAccount.createdAtIso ?? new Date().toISOString()
            ),
            onboardingCompleted: Boolean(parsed.shaashboonAccount.onboardingCompleted),
            recoveryLinked: Boolean(parsed.shaashboonAccount.recoveryLinked),
            friendsCount: Math.max(0, Number(parsed.shaashboonAccount.friendsCount ?? 0)),
          }
        : undefined,
      googleProfile: {
        connected: Boolean(parsed.googleProfile?.connected ?? false),
        playerName: String(
          parsed.googleProfile?.playerName ??
            parsed.shaashboonAccount?.displayName ??
            base.googleProfile?.playerName ??
            'لاعب شعشبون'
        ),
        lastSyncedAt: parsed.googleProfile?.lastSyncedAt ?? null,
      },
      completedLevels: parsed.completedLevels ?? {},
      unlockedCharacters: unlocked,
      purchasedCharacters: purchased,
      achievements,
    };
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

  return { save: next, newlyUnlocked };
}

export function createInitialJafaritoSave(): JafaritoSaveData {
  return {
    version: 2,
    lastDifficulty: 'medium',
    winsByDifficulty: { easy: 0, medium: 0, hard: 0, impossible: 0 },
    bestEscapeSecByDifficulty: {},
    totalCaptures: 0,
    totalEscapes: 0,
    escapesByEnding: { car: 0, main_door: 0 },
    highestCheckpoint: null,
  };
}

export function loadJafaritoSave(): JafaritoSaveData {
  try {
    const raw = localStorage.getItem(JAFARITO_SAVE_KEY);
    if (!raw) return createInitialJafaritoSave();
    const parsed = JSON.parse(raw) as Partial<JafaritoSaveData>;
    const base = createInitialJafaritoSave();
    const rawCp = parsed.highestCheckpoint as unknown as Record<string, unknown> | null | undefined;
    const validCp =
      rawCp &&
      typeof rawCp === 'object' &&
      Array.isArray(rawCp.collectedTools) &&
      Array.isArray(rawCp.collectedCarParts) &&
      Array.isArray(rawCp.installedCarParts) &&
      Array.isArray(rawCp.unlockedLocks) &&
      Array.isArray(rawCp.solvedPuzzles) &&
      Array.isArray(rawCp.discoveredClues)
        ? (rawCp as unknown as JafaritoSaveData['highestCheckpoint'])
        : null;
    return {
      ...base,
      ...parsed,
      version: 2,
      winsByDifficulty: {
        ...base.winsByDifficulty,
        ...(parsed.winsByDifficulty ?? {}),
      },
      bestEscapeSecByDifficulty: {
        ...(parsed.bestEscapeSecByDifficulty ?? {}),
      },
      escapesByEnding: {
        car: parsed.escapesByEnding?.car ?? 0,
        main_door: parsed.escapesByEnding?.main_door ?? 0,
      },
      highestCheckpoint: validCp,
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

