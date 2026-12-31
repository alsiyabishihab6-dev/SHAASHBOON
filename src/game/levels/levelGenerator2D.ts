import {
  Checkpoint2DDef,
  Coin2DDef,
  Enemy2DDef,
  EnemyKind2D,
  Hazard2DDef,
  Level2DDef,
  MysteryBlock2DDef,
  Pipe2DDef,
  Platform2DDef,
  Prop2DDef,
  WorldBiome,
} from '../types';
import { getWorldForLevel, WORLD_THEMES } from '../worlds/worldThemes';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_GROUND_Y = 540;

const CUSTOM_LEVELS: Record<number, Level2DDef> = {
  1: buildHandcraftedLevel1(),
  2: buildHandcraftedLevel2(),
};

function buildHandcraftedLevel1(): Level2DDef {
  const platforms: Platform2DDef[] = [
    { id: 'l1_g0', x: 0, y: BASE_GROUND_Y, w: 940, h: 200, kind: 'ground' },
    { id: 'l1_b1', x: 430, y: 400, w: 160, h: 32, kind: 'brick', oneWay: true },
    { id: 'l1_g1', x: 1060, y: BASE_GROUND_Y, w: 740, h: 200, kind: 'ground' },
    { id: 'l1_l1', x: 1220, y: 410, w: 180, h: 32, kind: 'ledge', oneWay: true },
    { id: 'l1_l2', x: 1470, y: 330, w: 170, h: 32, kind: 'ledge', oneWay: true },
    { id: 'l1_sec1', x: 1700, y: 230, w: 200, h: 32, kind: 'ledge', oneWay: true, accentColor: 0x10b981 },
    { id: 'l1_g2', x: 1930, y: BASE_GROUND_Y, w: 540, h: 200, kind: 'ground' },
    // Slide-under overhead beam showcase!
    { id: 'l1_arch', x: 2060, y: BASE_GROUND_Y - 82, w: 140, h: 32, kind: 'brick', oneWay: false },
    { id: 'l1_spr1', x: 2350, y: BASE_GROUND_Y - 22, w: 76, h: 22, kind: 'bounce' },
    { id: 'l1_g3', x: 2560, y: 450, w: 760, h: 290, kind: 'ground' },
    { id: 'l1_b2', x: 2780, y: 310, w: 220, h: 32, kind: 'brick', oneWay: true },
    {
      id: 'l1_m1',
      x: 3460,
      y: 450,
      w: 170,
      h: 32,
      kind: 'moving',
      moveAxis: 'x',
      moveRange: 130,
      moveSpeed: 1.5,
    },
    { id: 'l1_g4', x: 3820, y: 490, w: 680, h: 250, kind: 'ground' },
    {
      id: 'l1_m2',
      x: 4630,
      y: 400,
      w: 160,
      h: 32,
      kind: 'moving',
      moveAxis: 'y',
      moveRange: 85,
      moveSpeed: 1.8,
    },
    { id: 'l1_g5', x: 4920, y: 430, w: 800, h: 310, kind: 'ground' },
    { id: 'l1_sec2', x: 5250, y: 245, w: 190, h: 32, kind: 'brick', oneWay: true, accentColor: 0xf59e0b },
    { id: 'l1_step1', x: 5860, y: 410, w: 180, h: 34, kind: 'ledge', oneWay: false },
    { id: 'l1_step2', x: 6170, y: 370, w: 180, h: 34, kind: 'ledge', oneWay: false },
    { id: 'l1_goal', x: 6460, y: 440, w: 760, h: 300, kind: 'ground' },
  ];

  const pipes: Pipe2DDef[] = [
    { id: 'l1_p1', x: 760, bottomY: BASE_GROUND_Y, height: 92 },
    { id: 'l1_p2', x: 2260, bottomY: BASE_GROUND_Y, height: 108, isLauncher: true },
    { id: 'l1_p3', x: 4320, bottomY: 490, height: 96 },
  ];

  const blocks: MysteryBlock2DDef[] = [
    { id: 'l1_q1', x: 360, y: 400, reward: 'coins', amount: 15 },
    { id: 'l1_q2', x: 505, y: 270, reward: 'coins', amount: 20 },
    { id: 'l1_q3', x: 1310, y: 280, reward: 'coins', amount: 20 },
    { id: 'l1_q4', x: 2880, y: 185, reward: 'secret_gem', amount: 30 },
    { id: 'l1_q5', x: 5150, y: 300, reward: 'heart', amount: 1 },
  ];

  const checkpoints: Checkpoint2DDef[] = [
    { id: 'l1_cp1', x: 2640, y: 450 },
    { id: 'l1_cp2', x: 5000, y: 430 },
  ];

  const enemies: Enemy2DDef[] = [
    { id: 'l1_e1', kind: 'chili_patrol', x: 1380, y: BASE_GROUND_Y, minX: 1120, maxX: 1680, speed: 95 },
    { id: 'l1_e2', kind: 'chili_patrol', x: 3050, y: 450, minX: 2750, maxX: 3200, speed: 110 },
    { id: 'l1_e3', kind: 'sky_pepper', x: 3980, y: 340, minX: 3840, maxX: 4200, speed: 105 },
    { id: 'l1_e4', kind: 'spike_roller', x: 5400, y: 430, minX: 5160, maxX: 5620, speed: 130 },
  ];

  const hazards: Hazard2DDef[] = [
    { id: 'l1_h1', kind: 'spikes', x: 2940, y: 450, w: 72 },
    { id: 'l1_h2', kind: 'spinning_blade', x: 4070, y: 490 },
    { id: 'l1_h3', kind: 'spikes', x: 5540, y: 430, w: 72 },
  ];

  const coins: Coin2DDef[] = [
    { id: 'l1_c1', x: 260, y: 485, value: 10 },
    { id: 'l1_c2', x: 320, y: 485, value: 10 },
    { id: 'l1_c3', x: 470, y: 350, value: 10 },
    { id: 'l1_c4', x: 540, y: 350, value: 10 },
    { id: 'l1_c5', x: 995, y: 430, value: 10 },
    { id: 'l1_c6', x: 1550, y: 275, value: 10 },
    { id: 'l1_sc1', x: 1800, y: 175, value: 35, isSecret: true },
    { id: 'l1_cslide', x: 2130, y: BASE_GROUND_Y - 22, value: 15 },
    { id: 'l1_c7', x: 2380, y: 360, value: 10 },
    { id: 'l1_c8', x: 3460, y: 390, value: 10 },
    { id: 'l1_c9', x: 3530, y: 390, value: 10 },
    { id: 'l1_c10', x: 4630, y: 310, value: 10 },
    { id: 'l1_sc2', x: 5345, y: 190, value: 35, isSecret: true },
    { id: 'l1_c11', x: 5950, y: 355, value: 10 },
    { id: 'l1_c12', x: 6260, y: 315, value: 10 },
    { id: 'l1_c13', x: 6620, y: 385, value: 15 },
  ];

  const props: Prop2DDef[] = [
    { x: 120, y: BASE_GROUND_Y, kind: 'tree', scale: 1.05 },
    { x: 290, y: BASE_GROUND_Y, kind: 'flower' },
    { x: 620, y: BASE_GROUND_Y, kind: 'bush' },
    { x: 1140, y: BASE_GROUND_Y, kind: 'tree', scale: 0.92 },
    { x: 1620, y: BASE_GROUND_Y, kind: 'flower' },
    { x: 2680, y: 450, kind: 'tree', scale: 1.08 },
    { x: 3920, y: 490, kind: 'bush' },
    { x: 5080, y: 430, kind: 'tree', scale: 0.95 },
    { x: 6540, y: 440, kind: 'flower' },
    { x: 7020, y: 440, kind: 'tree', scale: 1.12 },
  ];

  return {
    id: 1,
    world: 'forest',
    nameAr: 'غابة البداية الخضراء',
    nameEn: 'Emerald Trail',
    subtitleAr: 'اقفز وتزحلق عبر المروج والأنابيب واكشف صناديق الأسرار!',
    difficulty: 1,
    rewardCoins: 65,
    worldWidth: 7220,
    worldHeight: 740,
    fallLimitY: 730,
    spawn: { x: 160, y: BASE_GROUND_Y - 60 },
    goal: { x: 6890, y: 440 },
    platforms,
    pipes,
    blocks,
    enemies,
    hazards,
    coins,
    checkpoints,
    props,
  };
}

function buildHandcraftedLevel2(): Level2DDef {
  const platforms: Platform2DDef[] = [
    { id: 'l2_g0', x: 0, y: BASE_GROUND_Y, w: 1280, h: 200, kind: 'ground' },
    { id: 'l2_b1', x: 520, y: 400, w: 180, h: 32, kind: 'brick', oneWay: true },
    { id: 'l2_g1', x: 1420, y: 500, w: 980, h: 240, kind: 'ground' },
    { id: 'l2_spr1', x: 2260, y: 478, w: 76, h: 22, kind: 'bounce' },
    { id: 'l2_g2', x: 2530, y: 430, w: 840, h: 310, kind: 'ground' },
    { id: 'l2_sec1', x: 2820, y: 240, w: 190, h: 32, kind: 'ledge', oneWay: true, accentColor: 0x10b981 },
    {
      id: 'l2_m1',
      x: 3540,
      y: 430,
      w: 160,
      h: 32,
      kind: 'moving',
      moveAxis: 'x',
      moveRange: 130,
      moveSpeed: 1.8,
    },
    {
      id: 'l2_m2',
      x: 3920,
      y: 380,
      w: 160,
      h: 32,
      kind: 'moving',
      moveAxis: 'y',
      moveRange: 80,
      moveSpeed: 1.9,
    },
    { id: 'l2_g3', x: 4230, y: 410, w: 860, h: 330, kind: 'ground' },
    { id: 'l2_b2', x: 4510, y: 270, w: 210, h: 32, kind: 'brick', oneWay: true },
    { id: 'l2_step1', x: 5230, y: 390, w: 190, h: 32, kind: 'ledge', oneWay: false },
    { id: 'l2_step2', x: 5560, y: 355, w: 190, h: 32, kind: 'ledge', oneWay: false },
    { id: 'l2_goal', x: 5880, y: 420, w: 780, h: 320, kind: 'ground' },
  ];

  const pipes: Pipe2DDef[] = [
    { id: 'l2_p1', x: 1080, bottomY: BASE_GROUND_Y, height: 100, isLauncher: true },
    { id: 'l2_p2', x: 4940, bottomY: 410, height: 96 },
  ];

  const blocks: MysteryBlock2DDef[] = [
    { id: 'l2_q1', x: 610, y: 265, reward: 'coins', amount: 20 },
    { id: 'l2_q2', x: 1820, y: 360, reward: 'coins', amount: 20 },
    { id: 'l2_q3', x: 4610, y: 150, reward: 'secret_gem', amount: 35 },
  ];

  return {
    id: 2,
    world: 'forest',
    nameAr: 'وادي القفزات والوحوش',
    nameEn: 'Beast Valley',
    subtitleAr: 'تحدّ الوحوش المتطورة عبر الجسور المتحركة والينابيع القافزة!',
    difficulty: 2,
    rewardCoins: 80,
    worldWidth: 6660,
    worldHeight: 740,
    fallLimitY: 730,
    spawn: { x: 160, y: BASE_GROUND_Y - 60 },
    goal: { x: 6340, y: 420 },
    platforms,
    pipes,
    blocks,
    checkpoints: [
      { id: 'l2_cp1', x: 2630, y: 430 },
      { id: 'l2_cp2', x: 4320, y: 410 },
    ],
    enemies: [
      { id: 'l2_e1', kind: 'chili_patrol', x: 760, y: BASE_GROUND_Y, minX: 480, maxX: 980, speed: 105 },
      { id: 'l2_e2', kind: 'spike_roller', x: 1840, y: 500, minX: 1520, maxX: 2150, speed: 125 },
      { id: 'l2_e3', kind: 'shadow_chaser', x: 2980, y: 430, minX: 2740, maxX: 3280, speed: 120 },
      { id: 'l2_e4', kind: 'sky_pepper', x: 4620, y: 240, minX: 4400, maxX: 4840, speed: 115 },
    ],
    hazards: [
      { id: 'l2_h1', kind: 'spikes', x: 920, y: BASE_GROUND_Y, w: 72 },
      { id: 'l2_h2', kind: 'spinning_blade', x: 1980, y: 500 },
      { id: 'l2_h3', kind: 'spikes', x: 4720, y: 410, w: 72 },
    ],
    coins: [
      { id: 'l2_c1', x: 350, y: 485, value: 10 },
      { id: 'l2_c2', x: 430, y: 485, value: 10 },
      { id: 'l2_c3', x: 1580, y: 440, value: 10 },
      { id: 'l2_c4', x: 2300, y: 340, value: 10 },
      { id: 'l2_sc1', x: 2915, y: 185, value: 35, isSecret: true },
      { id: 'l2_c5', x: 3540, y: 370, value: 10 },
      { id: 'l2_c6', x: 3920, y: 295, value: 15 },
      { id: 'l2_c7', x: 5650, y: 295, value: 15 },
    ],
    props: [
      { x: 140, y: BASE_GROUND_Y, kind: 'tree' },
      { x: 460, y: BASE_GROUND_Y, kind: 'flower' },
      { x: 1520, y: 500, kind: 'bush' },
      { x: 2710, y: 430, kind: 'tree' },
      { x: 4400, y: 410, kind: 'flower' },
      { x: 6480, y: 420, kind: 'tree', scale: 1.1 },
    ],
  };
}

const ARABIC_STAGE_PREFIXES: Record<WorldBiome, string[]> = {
  forest: ['درب الشجر', 'ممر النسيم', 'تلة الفراشات', 'جسر الأوراق', 'وادي الزمرد'],
  islands: ['جزيرة المرجان', 'جسر الغيوم', 'أرخبيل الشمس', 'شلال السماء', 'مرفأ النسيم'],
  snow: ['قمة الجليد', 'نفق الصقيع', 'جبل البلور', 'منحدر الثلج', 'قلعة الشتاء'],
  desert: ['كثبان الذهب', 'واحة التحدي', 'سراب الشمس', 'وادي الرمال', 'معبد الصبار'],
  caves: ['مغارة الياقوت', 'جسر الظلال', 'صدى الكريستال', 'أعماق الليل', 'منجم النجوم'],
  castles: ['برج الفرسان', 'بوابة الملك', 'بهو الأبطال', 'جسر الحرس', 'قاعة التاج'],
  volcanic: ['فوهة اللهب', 'صخور الحمم', 'نهر الجمر', 'رماد البركان', 'جبل النار'],
  fantasy: ['مجرة شعشبون', 'قوس قزح', 'بوابة الأحلام', 'عالم النجوم', 'عرش الأسطورة'],
  ocean_abyss: ['أعماق المرجان', 'تيار الهاوية', 'كهف اللؤلؤ', 'مد الأعماق', 'معبد المحيط'],
  sky_paradise: ['جناح السحاب', 'معبر الشمس', 'سلم الفردوس', 'قبة النور', 'عرش السماء'],
};

type StageArchetype = 'valley_hills' | 'mountain_climb' | 'slide_gauntlet' | 'sky_bridges' | 'fortress_citadel';

/**
 * Generates 120 distinct stages across 10 biomes using 5 rotating structural archetypes,
 * slide-under tunnels, stepped mountain staircases, floating island paths, and biome bosses!
 */
export function getLevel2DDefinition(levelId: number): Level2DDef {
  const clamped = Math.max(1, Math.min(120, Math.floor(levelId)));
  if (CUSTOM_LEVELS[clamped]) {
    return CUSTOM_LEVELS[clamped];
  }

  const world = getWorldForLevel(clamped);
  const theme = WORLD_THEMES[world];
  const rand = mulberry32(clamped * 7919 + 4211);
  const difficulty = Math.min(12, 1 + Math.floor((clamped - 1) / 10));

  const archetypes: StageArchetype[] = [
    'valley_hills',
    'mountain_climb',
    'slide_gauntlet',
    'sky_bridges',
    'fortress_citadel',
  ];
  const archetype = archetypes[(clamped - 1) % archetypes.length];

  const platforms: Platform2DDef[] = [];
  const pipes: Pipe2DDef[] = [];
  const blocks: MysteryBlock2DDef[] = [];
  const enemies: Enemy2DDef[] = [];
  const hazards: Hazard2DDef[] = [];
  const coins: Coin2DDef[] = [];
  const checkpoints: Checkpoint2DDef[] = [];
  const props: Prop2DDef[] = [];

  const segments = 13 + Math.min(7, Math.floor(clamped / 13));
  let curX = 920;
  let curY = BASE_GROUND_Y;

  platforms.push({
    id: `L${clamped}_g0`,
    x: 0,
    y: BASE_GROUND_Y,
    w: 900,
    h: 220,
    kind: world === 'snow' ? 'ice' : 'ground',
  });

  props.push({
    x: 110,
    y: BASE_GROUND_Y,
    kind:
      world === 'desert'
        ? 'cactus'
        : world === 'caves' || world === 'fantasy' || world === 'ocean_abyss'
        ? 'crystal'
        : world === 'castles' || world === 'volcanic'
        ? 'torch'
        : 'tree',
  });

  const enemyPool: EnemyKind2D[] =
    world === 'forest' || world === 'islands'
      ? ['chili_patrol', 'sky_pepper', 'spike_roller']
      : ['chili_patrol', 'spike_roller', 'sky_pepper', 'shadow_chaser'];

  for (let i = 1; i <= segments; i++) {
    const gap =
      archetype === 'sky_bridges'
        ? 135 + difficulty * 5 + rand() * 75
        : 105 + difficulty * 5 + rand() * 65;
    curX += gap;

    // Archetype-driven elevation contour
    if (archetype === 'mountain_climb') {
      const climbBias = i < segments * 0.55 ? -58 : 42;
      curY = Math.max(255, Math.min(565, curY + climbBias + (rand() - 0.5) * 40));
    } else if (archetype === 'fortress_citadel') {
      curY = i % 2 === 0 ? 410 : 510;
    } else {
      const dy = (rand() - 0.45) * 95;
      curY = Math.max(290, Math.min(565, curY + dy));
    }

    const isCheckpoint = i === Math.floor(segments / 3) || i === Math.floor((segments * 2) / 3);
    const roll = rand();

    // Sky bridges & vertical lifts
    if (
      !isCheckpoint &&
      ((archetype === 'sky_bridges' && i % 2 === 1) || roll < 0.22)
    ) {
      const isVertical = i % 2 === 0;
      const w = 165 + rand() * 45;
      platforms.push({
        id: `L${clamped}_m${i}`,
        x: curX,
        y: curY,
        w,
        h: 32,
        kind: 'moving',
        moveAxis: isVertical ? 'y' : 'x',
        moveRange: isVertical ? 82 : 115,
        moveSpeed: 1.45 + difficulty * 0.13,
        movePhase: rand() * Math.PI * 2,
      });
      coins.push({
        id: `L${clamped}_mc${i}`,
        x: curX + w * 0.5,
        y: curY - 62,
        value: 10 + Math.floor(difficulty / 2),
      });
      curX += w + (isVertical ? 20 : 120);
      continue;
    }

    const segW = isCheckpoint ? 760 : archetype === 'slide_gauntlet' ? 620 : 480 + Math.floor(rand() * 320);
    platforms.push({
      id: `L${clamped}_g${i}`,
      x: curX,
      y: curY,
      w: segW,
      h: 760 - curY,
      kind: world === 'snow' && rand() < 0.55 ? 'ice' : 'ground',
    });

    if (isCheckpoint) {
      checkpoints.push({
        id: `L${clamped}_cp${i}`,
        x: curX + 120,
        y: curY,
      });
    }

    // Slide-under low tunnel hazard! (Standing hits, sliding zooms right under!)
    if (
      !isCheckpoint &&
      segW >= 540 &&
      (archetype === 'slide_gauntlet' || rand() < 0.28)
    ) {
      const archX = curX + segW * 0.44;
      platforms.push({
        id: `L${clamped}_arch${i}`,
        x: archX,
        y: curY - 82,
        w: 145,
        h: 30,
        kind: 'brick',
        oneWay: false,
      });
      coins.push({
        id: `L${clamped}_sc_sl${i}`,
        x: archX + 72,
        y: curY - 22,
        value: 15,
      });
    }

    // Upper stepped ledge + ?-Block combo
    if (segW >= 460 && rand() < 0.68) {
      const lx = curX + 95 + rand() * 80;
      const ly = curY - 132;
      platforms.push({
        id: `L${clamped}_l${i}`,
        x: lx,
        y: ly,
        w: 175,
        h: 32,
        kind: archetype === 'fortress_citadel' || rand() < 0.5 ? 'brick' : 'ledge',
        oneWay: true,
      });
      blocks.push({
        id: `L${clamped}_q${i}`,
        x: lx + 85,
        y: ly - 115,
        reward: i % 5 === 0 ? 'heart' : i % 3 === 0 ? 'secret_gem' : 'coins',
        amount: i % 3 === 0 ? 32 : 14 + difficulty * 2,
      });
    }

    // Pipes or Bounce Springs
    if (!isCheckpoint && segW > 500 && rand() < 0.34) {
      pipes.push({
        id: `L${clamped}_pipe${i}`,
        x: curX + segW - 108,
        bottomY: curY,
        height: 92,
        isLauncher: rand() < 0.5,
      });
    } else if (!isCheckpoint && (archetype === 'mountain_climb' || rand() < 0.25)) {
      platforms.push({
        id: `L${clamped}_spr${i}`,
        x: curX + segW - 106,
        y: curY - 22,
        w: 76,
        h: 22,
        kind: 'bounce',
      });
      curY = Math.max(275, curY - 68);
    }

    // Secret High Platform
    if (i === 4 || i === segments - 2) {
      const sx = curX + segW * 0.36;
      const sy = curY - 200;
      platforms.push({
        id: `L${clamped}_sec${i}`,
        x: sx,
        y: sy,
        w: 175,
        h: 30,
        kind: 'ledge',
        oneWay: true,
        accentColor: theme.accentNum,
      });
      coins.push({
        id: `L${clamped}_sc${i}`,
        x: sx + 88,
        y: sy - 50,
        value: 35 + difficulty * 3,
        isSecret: true,
      });
    }

    coins.push({
      id: `L${clamped}_c${i}`,
      x: curX + segW * 0.5,
      y: curY - 58,
      value: 10 + Math.floor(difficulty / 2),
    });

    if (!isCheckpoint && i > 1 && rand() < 0.65 + difficulty * 0.03) {
      const ek = enemyPool[Math.floor(rand() * enemyPool.length)];
      enemies.push({
        id: `L${clamped}_e${i}`,
        kind: ek,
        x: curX + segW * 0.55,
        y: ek === 'sky_pepper' ? curY - 135 : curY,
        minX: curX + 60,
        maxX: curX + segW - 70,
        speed: 98 + difficulty * 14,
      });
    }

    if (!isCheckpoint && i > 2 && rand() < 0.34 + difficulty * 0.03) {
      const hx = curX + Math.min(segW - 95, Math.max(95, segW * 0.68));
      hazards.push({
        id: `L${clamped}_h${i}`,
        kind: world === 'volcanic' ? 'lava_pool' : i % 2 === 0 ? 'spinning_blade' : 'spikes',
        x: hx,
        y: curY,
        w: 72,
      });
    }

    props.push({
      x: curX + 68,
      y: curY,
      kind:
        world === 'desert'
          ? 'cactus'
          : world === 'caves' || world === 'fantasy' || world === 'ocean_abyss'
          ? 'crystal'
          : world === 'castles' || world === 'volcanic'
          ? 'torch'
          : i % 2 === 0
          ? 'tree'
          : 'flower',
    });

    curX += segW;
  }

  curX += 130;
  const goalY = 440;
  platforms.push({
    id: `L${clamped}_goal`,
    x: curX,
    y: goalY,
    w: 820,
    h: 320,
    kind: 'ground',
  });

  // Mini-Boss every 5th stage, Major World Boss every 10th stage!
  if (clamped % 5 === 0) {
    enemies.push({
      id: `L${clamped}_boss`,
      kind: 'shadow_chaser',
      x: curX + 270,
      y: goalY,
      minX: curX + 115,
      maxX: curX + 460,
      speed: 145 + difficulty * 11,
      isBoss: true,
    });
  }

  const worldWidth = curX + 820;
  const prefixes = ARABIC_STAGE_PREFIXES[world];
  const stageTitle = prefixes[(clamped - 1) % prefixes.length];

  const specialNameAr =
    clamped === 120
      ? 'عرش الفردوس الأعلى (المرحلة 120)'
      : clamped === 110
      ? 'قلب أعماق المحيط (المرحلة 110)'
      : clamped === 100
      ? 'قمة مملكة السحر (المرحلة 100)'
      : `${stageTitle} #${clamped}`;

  const specialNameEn =
    clamped === 120
      ? 'Celestial Summit 120'
      : clamped === 110
      ? 'Abyssal Leviathan Sanctum'
      : clamped === 100
      ? 'Cosmic Fantasy Summit'
      : `${theme.nameEn} Stage ${clamped}`;

  return {
    id: clamped,
    world,
    nameAr: specialNameAr,
    nameEn: specialNameEn,
    subtitleAr: theme.descriptionAr,
    difficulty,
    rewardCoins: 60 + clamped * 3,
    worldWidth,
    worldHeight: 740,
    fallLimitY: 730,
    spawn: { x: 150, y: BASE_GROUND_Y - 60 },
    goal: { x: curX + 580, y: goalY },
    platforms,
    pipes,
    blocks,
    enemies,
    hazards,
    coins,
    checkpoints,
    props,
  };
}
