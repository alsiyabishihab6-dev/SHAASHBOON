import { FpsDanceId, FpsPlayerProfile } from '../types';

export type DanceRarity = 'free' | 'standard' | 'rare' | 'legendary' | 'challenge';

export type DanceCategory = 'all' | 'viral' | 'celebration' | 'comedy' | 'tactical';

export interface FpsDanceDef {
  id: Exclude<FpsDanceId, 'none'>;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  category: Exclude<DanceCategory, 'all'>;
  rarity: DanceRarity;
  price: number;
  discountPercent?: number;
  unlockHintAr?: string;
  challengeKey?: 'wins_5' | 'kills_30' | 'headshots_15' | 'wave_4';
  bpm: number;
  loopSec: number;
  badgeColor: string;
  hasSyncedMusic: boolean;
}

export const DANCE_CATALOG: FpsDanceDef[] = [
  {
    id: 'hero_salute',
    nameAr: 'تحية البطل',
    nameEn: 'Hero Salute',
    subtitleAr: 'تحية عسكرية كلاسيكية أنيقة لافتتاح كل مواجهة.',
    category: 'tactical',
    rarity: 'free',
    price: 0,
    bpm: 100,
    loopSec: 2.0,
    badgeColor: '#38bdf8',
    hasSyncedMusic: true,
  },
  {
    id: 'victory_spin',
    nameAr: 'دوران النصر',
    nameEn: 'Victory Spin',
    subtitleAr: 'دوران سريع مبهج مع رفع الذراعين احتفالاً بالفوز.',
    category: 'celebration',
    rarity: 'free',
    price: 0,
    bpm: 126,
    loopSec: 2.2,
    badgeColor: '#facc15',
    hasSyncedMusic: true,
  },
  {
    id: 'flame_groove',
    nameAr: 'رقصة الشعلة',
    nameEn: 'Flame Groove',
    subtitleAr: 'إيقاع حماسي متناغم مع تأرجح الذراعين والجذع.',
    category: 'celebration',
    rarity: 'free',
    price: 0,
    bpm: 122,
    loopSec: 2.4,
    badgeColor: '#f97316',
    hasSyncedMusic: true,
  },
  {
    id: 'moon_hop',
    nameAr: 'قفزة القمر',
    nameEn: 'Moon Hop',
    subtitleAr: 'قفزات هوائية خفيفة بإحساس انعدام الجاذبية.',
    category: 'celebration',
    rarity: 'free',
    price: 0,
    bpm: 118,
    loopSec: 2.0,
    badgeColor: '#a855f7',
    hasSyncedMusic: true,
  },
  {
    id: 'scuba_dance',
    nameAr: 'رقصة السكوبا (Scuba Dance)',
    nameEn: 'Scuba Dance',
    subtitleAr: 'الرقصة الشهيرة: يد تمسك الأنف والأخرى تلوّح وتغوص مع ثني الركبتين وإيقاع متصاعد!',
    category: 'viral',
    rarity: 'rare',
    price: 180,
    discountPercent: 25,
    bpm: 128,
    loopSec: 2.5,
    badgeColor: '#06b6d4',
    hasSyncedMusic: true,
  },
  {
    id: 'scuba_scoop',
    nameAr: 'رقصة سوقوب سكوب (Scuba Scoop)',
    nameEn: 'Scuba Scoop',
    subtitleAr: 'غوصة استعراضية مضحكة مع تلويح مزدوج ودوران الكتفين على بيت السكوبا!',
    category: 'viral',
    rarity: 'rare',
    price: 220,
    bpm: 132,
    loopSec: 2.4,
    badgeColor: '#22d3ee',
    hasSyncedMusic: true,
  },
  {
    id: 'shaashboon_shuffle',
    nameAr: 'خطوة شعشبون السريعة',
    nameEn: 'Shaashboon Shuffle',
    subtitleAr: 'خطوات قدمين خاطفة يميناً ويساراً مثل نجوم الساحة.',
    category: 'viral',
    rarity: 'standard',
    price: 95,
    bpm: 130,
    loopSec: 2.2,
    badgeColor: '#34d399',
    hasSyncedMusic: true,
  },
  {
    id: 'robot_freeze',
    nameAr: 'روبوت الصدمة',
    nameEn: 'Cyber Robot',
    subtitleAr: 'حركات ميكانيكية متقطعة وتوقفات خاطفة بدقة الليزر.',
    category: 'viral',
    rarity: 'standard',
    price: 120,
    bpm: 114,
    loopSec: 2.6,
    badgeColor: '#60a5fa',
    hasSyncedMusic: true,
  },
  {
    id: 'duck_waddle',
    nameAr: 'مشية البطة العملاقة',
    nameEn: 'Duck Waddle',
    subtitleAr: 'رفرفة مرفقين وهزّة كوميدية ساخرة مستوحاة من وحش البطة!',
    category: 'comedy',
    rarity: 'standard',
    price: 110,
    discountPercent: 20,
    bpm: 116,
    loopSec: 2.4,
    badgeColor: '#fbbf24',
    hasSyncedMusic: true,
  },
  {
    id: 'floppy_panic',
    nameAr: 'فزعة التسلل المضحكة',
    nameEn: 'Floppy Panic',
    subtitleAr: 'اهتزاز كوميدي عشوائي للأطراف وكأن وحشاً يطاردك في الممر!',
    category: 'comedy',
    rarity: 'standard',
    price: 85,
    bpm: 140,
    loopSec: 1.8,
    badgeColor: '#fb7185',
    hasSyncedMusic: true,
  },
  {
    id: 'tactical_clap',
    nameAr: 'تصفيق القائد التكتيكي',
    nameEn: 'Tactical Clap',
    subtitleAr: 'تصفيق واثق ووقفة انتصار جماعية تنسجم مع الفرقة.',
    category: 'tactical',
    rarity: 'standard',
    price: 135,
    bpm: 120,
    loopSec: 2.2,
    badgeColor: '#818cf8',
    hasSyncedMusic: true,
  },
  {
    id: 'disco_fever',
    nameAr: 'حمّى الديسكو الخارقة',
    nameEn: 'Disco Fever',
    subtitleAr: 'إشارة للأعلى وللأسفل مع تمايل ديسكو مضيء لا يتوقف.',
    category: 'celebration',
    rarity: 'legendary',
    price: 340,
    discountPercent: 15,
    bpm: 126,
    loopSec: 2.6,
    badgeColor: '#e879f9',
    hasSyncedMusic: true,
  },
  {
    id: 'thunder_breakdance',
    nameAr: 'بريك دانس الرعد الأسطوري',
    nameEn: 'Thunder Breakdance',
    subtitleAr: 'هبوط استعراضي وحركات أرضية خاطفة وقفزة نهائية نارية.',
    category: 'celebration',
    rarity: 'legendary',
    price: 420,
    bpm: 136,
    loopSec: 2.8,
    badgeColor: '#f43f5e',
    hasSyncedMusic: true,
  },
  {
    id: 'champion_dab',
    nameAr: 'وقفة البطل الخارق',
    nameEn: 'Champion Flex',
    subtitleAr: 'يُفتح تلقائياً عند الفوز في 5 مباريات حرب شعشبون أو شرائه من المتجر.',
    category: 'tactical',
    rarity: 'challenge',
    price: 260,
    challengeKey: 'wins_5',
    unlockHintAr: 'حقق 5 انتصارات في حرب شعشبون أو افتحها فوراً بالعملات',
    bpm: 124,
    loopSec: 2.2,
    badgeColor: '#10b981',
    hasSyncedMusic: true,
  },
];

export const FREE_STARTER_DANCES: Array<Exclude<FpsDanceId, 'none'>> = [
  'hero_salute',
  'victory_spin',
  'flame_groove',
  'moon_hop',
];

export function getDanceRarityLabelAr(rarity: DanceRarity): string {
  switch (rarity) {
    case 'legendary':
      return 'أسطوري';
    case 'rare':
      return 'نادر';
    case 'challenge':
      return 'تحدي';
    case 'free':
      return 'مجاني';
    default:
      return 'أساسي';
  }
}

export function getDanceDef(id: FpsDanceId): FpsDanceDef | null {
  if (id === 'none') return null;
  return DANCE_CATALOG.find((d) => d.id === id) ?? null;
}

export function getDanceEffectivePrice(dance: FpsDanceDef): number {
  if (dance.price <= 0) return 0;
  if (!dance.discountPercent || dance.discountPercent <= 0) return dance.price;
  return Math.max(10, Math.round(dance.price * (1 - dance.discountPercent / 100)));
}

export function getOwnedDances(profile?: FpsPlayerProfile): Array<Exclude<FpsDanceId, 'none'>> {
  const base = new Set<Exclude<FpsDanceId, 'none'>>(FREE_STARTER_DANCES);
  for (const id of profile?.ownedDances ?? []) {
    if ((id as FpsDanceId) !== 'none' && DANCE_CATALOG.some((item) => item.id === id)) {
      base.add(id);
    }
  }
  const wins = profile?.wins ?? 0;
  if (wins >= 5) base.add('champion_dab');
  return Array.from(base);
}

export function getEquippedDanceWheel(profile?: FpsPlayerProfile): Array<Exclude<FpsDanceId, 'none'>> {
  const owned = new Set(getOwnedDances(profile));
  const raw = (profile?.equippedDances ?? []).filter(
    (d): d is Exclude<FpsDanceId, 'none'> => (d as FpsDanceId) !== 'none' && owned.has(d)
  );
  if (raw.length > 0) return raw.slice(0, 6);
  const selected =
    profile?.selectedDance && profile.selectedDance !== 'none' && owned.has(profile.selectedDance)
      ? profile.selectedDance
      : 'hero_salute';
  const defaults = Array.from(new Set<Exclude<FpsDanceId, 'none'>>([selected, ...getOwnedDances(profile)]));
  return defaults.slice(0, 6);
}
