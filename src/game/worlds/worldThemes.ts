import { WorldBiome } from '../types';

export interface WorldTheme2D {
  id: WorldBiome;
  nameAr: string;
  nameEn: string;
  levelRange: [number, number];
  skyTop: string;
  skyBottom: string;
  mountainFar: number;
  mountainNear: number;
  hillColor: number;
  grassTop: string;
  grassRim: string;
  soilDark: string;
  soilLight: string;
  accentHex: string;
  accentNum: number;
  hazardColor: number;
  badgeGradient: string;
  descriptionAr: string;
}

export const WORLD_THEMES: Record<WorldBiome, WorldTheme2D> = {
  forest: {
    id: 'forest',
    nameAr: 'غابات شعشبون الخضراء',
    nameEn: 'Emerald Forest',
    levelRange: [1, 12],
    skyTop: '#38bdf8',
    skyBottom: '#bae6fd',
    mountainFar: 0x93c5fd,
    mountainNear: 0x5eead4,
    hillColor: 0x22c55e,
    grassTop: '#4ade80',
    grassRim: '#16a34a',
    soilDark: '#7c3f16',
    soilLight: '#a15824',
    accentHex: '#facc15',
    accentNum: 0xfacc15,
    hazardColor: 0xef4444,
    badgeGradient: 'from-emerald-500 to-lime-600',
    descriptionAr: 'مروج خضراء مشمسة بأنابيب قافزة وصناديق أسرار وأشجار مبهجة.',
  },
  islands: {
    id: 'islands',
    nameAr: 'جزر السحاب الفيروزية',
    nameEn: 'Cloud Islands',
    levelRange: [13, 25],
    skyTop: '#0284c7',
    skyBottom: '#7dd3fc',
    mountainFar: 0x67e8f9,
    mountainNear: 0x2dd4bf,
    hillColor: 0x14b8a6,
    grassTop: '#2dd4bf',
    grassRim: '#0d9488',
    soilDark: '#92400e',
    soilLight: '#d97706',
    accentHex: '#fde047',
    accentNum: 0xfde047,
    hazardColor: 0xf97316,
    badgeGradient: 'from-sky-400 to-teal-500',
    descriptionAr: 'جزر استوائية معلقة في السماء مع منصات متحركة ونسيم البحر.',
  },
  snow: {
    id: 'snow',
    nameAr: 'قمم الجبال الثلجية',
    nameEn: 'Snowy Peaks',
    levelRange: [26, 37],
    skyTop: '#64748b',
    skyBottom: '#e2e8f0',
    mountainFar: 0xcbd5e1,
    mountainNear: 0x93c5fd,
    hillColor: 0xe0f2fe,
    grassTop: '#f8fafc',
    grassRim: '#38bdf8',
    soilDark: '#334155',
    soilLight: '#475569',
    accentHex: '#60a5fa',
    accentNum: 0x60a5fa,
    hazardColor: 0x2563eb,
    badgeGradient: 'from-cyan-400 to-blue-600',
    descriptionAr: 'قمم جليدية زلقة تتلألأ بالثلوج والمنصات البلورية.',
  },
  desert: {
    id: 'desert',
    nameAr: 'صحراء الكثبان الذهبية',
    nameEn: 'Golden Dunes',
    levelRange: [38, 50],
    skyTop: '#ea580c',
    skyBottom: '#fed7aa',
    mountainFar: 0xfdba74,
    mountainNear: 0xf59e0b,
    hillColor: 0xd97706,
    grassTop: '#fbbf24',
    grassRim: '#d97706',
    soilDark: '#78350f',
    soilLight: '#b45309',
    accentHex: '#10b981',
    accentNum: 0x10b981,
    hazardColor: 0xdc2626,
    badgeGradient: 'from-amber-400 to-orange-600',
    descriptionAr: 'واحات وكثبان ذهبية وطرق سريعة للعربة.',
  },
  caves: {
    id: 'caves',
    nameAr: 'كهوف الكريستال المضيئة',
    nameEn: 'Crystal Caves',
    levelRange: [51, 62],
    skyTop: '#0f172a',
    skyBottom: '#312e81',
    mountainFar: 0x4338ca,
    mountainNear: 0x3730a3,
    hillColor: 0x4f46e5,
    grassTop: '#818cf8',
    grassRim: '#4f46e5',
    soilDark: '#1e1b4b',
    soilLight: '#312e81',
    accentHex: '#22d3ee',
    accentNum: 0x22d3ee,
    hazardColor: 0xf43f5e,
    badgeGradient: 'from-indigo-600 to-violet-700',
    descriptionAr: 'أنفاق متوهجة بالبلورات السحرية والفخاخ المتطورة.',
  },
  castles: {
    id: 'castles',
    nameAr: 'قلاع الملك شعشبون',
    nameEn: 'Royal Castles',
    levelRange: [63, 75],
    skyTop: '#1e293b',
    skyBottom: '#64748b',
    mountainFar: 0x475569,
    mountainNear: 0x334155,
    hillColor: 0x475569,
    grassTop: '#cbd5e1',
    grassRim: '#64748b',
    soilDark: '#1e293b',
    soilLight: '#334155',
    accentHex: '#fbbf24',
    accentNum: 0xfbbf24,
    hazardColor: 0xe11d48,
    badgeGradient: 'from-slate-500 to-amber-600',
    descriptionAr: 'أبراج حجرية شاهقة وحراس قلاع ومنصات مرتفعة.',
  },
  volcanic: {
    id: 'volcanic',
    nameAr: 'فوهات اللهب البركانية',
    nameEn: 'Volcanic Caldera',
    levelRange: [76, 88],
    skyTop: '#450a0a',
    skyBottom: '#b91c1c',
    mountainFar: 0x7f1d1d,
    mountainNear: 0x450a0a,
    hillColor: 0x292524,
    grassTop: '#f97316',
    grassRim: '#dc2626',
    soilDark: '#1c1917',
    soilLight: '#44403c',
    accentHex: '#fb923c',
    accentNum: 0xfb923c,
    hazardColor: 0xff3b00,
    badgeGradient: 'from-red-600 to-orange-600',
    descriptionAr: 'صخور بازلتية فوق بحيرات الحمم المتقدة.',
  },
  fantasy: {
    id: 'fantasy',
    nameAr: 'مملكة السحر والخيال',
    nameEn: 'Cosmic Fantasy',
    levelRange: [89, 100],
    skyTop: '#2e1065',
    skyBottom: '#a21caf',
    mountainFar: 0x7e22ce,
    mountainNear: 0x581c87,
    hillColor: 0x9333ea,
    grassTop: '#e879f9',
    grassRim: '#a21caf',
    soilDark: '#3b0764',
    soilLight: '#581c87',
    accentHex: '#2dd4bf',
    accentNum: 0x2dd4bf,
    hazardColor: 0xf43f5e,
    badgeGradient: 'from-fuchsia-500 to-purple-700',
    descriptionAr: 'المراحل النهائية الساحرة المؤدية إلى ذروة المرحلة 100.',
  },
};

export const WORLD_ORDER: WorldBiome[] = [
  'forest',
  'islands',
  'snow',
  'desert',
  'caves',
  'castles',
  'volcanic',
  'fantasy',
];

export function getWorldForLevel(levelId: number): WorldBiome {
  for (const w of WORLD_ORDER) {
    const [min, max] = WORLD_THEMES[w].levelRange;
    if (levelId >= min && levelId <= max) return w;
  }
  return 'fantasy';
}
