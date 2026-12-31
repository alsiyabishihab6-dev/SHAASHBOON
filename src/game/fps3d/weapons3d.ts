import * as THREE from 'three';
import { FpsScopeType, FpsWeaponCategory, FpsWeaponId, FpsWeaponRarity } from '../types';

export interface WeaponSpec3D {
  id: FpsWeaponId;
  nameAr: string;
  category: FpsWeaponCategory;
  categoryAr: string;
  rarity?: FpsWeaponRarity;
  accentColor?: number;
  damage: number;
  headshotDamage: number;
  pellets?: number;
  spread?: number;
  fireIntervalSec: number;
  magSize: number;
  reserveMax: number;
  reloadSec: number;
  defaultAdsFov: number;
  recoilKick: number;
  isMelee?: boolean;
  isExplosive?: boolean;
  isGrenade?: boolean;
  aoeRadius?: number;
  range: number;
  speedBonus: number;
  supportsScope?: boolean;
  unlockFpsLevel?: number;
}

export interface WeaponSpriteCrop {
  sheetUrl: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  barrelPointsRight?: boolean;
}

export const WEAPON_CATEGORIES: Array<{
  id: FpsWeaponCategory | 'all' | 'rare_legendary';
  labelAr: string;
}> = [
  { id: 'all', labelAr: 'الكل (64)' },
  { id: 'rare_legendary', labelAr: 'نادرة وأسطورية ✨' },
  { id: 'assault', labelAr: 'هجوم' },
  { id: 'smg', labelAr: 'رشاش خفيف' },
  { id: 'sniper', labelAr: 'قناصة' },
  { id: 'lmg', labelAr: 'ثقيل LMG' },
  { id: 'shotgun', labelAr: 'شوتجن' },
  { id: 'pistol', labelAr: 'مسدسات' },
  { id: 'explosive', labelAr: 'متفجرات' },
  { id: 'melee', labelAr: 'قريب' },
];

const SHEET_MODERN = '/assets/aistudio/DRO-TrlXUAA2B0a_4c121d6a.jpeg';
const SHEET_BLACKOPS = '/assets/aistudio/E8Hrdg8X0AA67zM_7b3912e0.jpeg';

export const WEAPON_SPRITE_CROPS: Partial<Record<FpsWeaponId, WeaponSpriteCrop>> = {
  // === Sheet 1: Modern Warfare Arsenal ===
  awm: { sheetUrl: SHEET_MODERN, sx: 0.005, sy: 0.02, sw: 0.225, sh: 0.068 },
  m40a3: { sheetUrl: SHEET_MODERN, sx: 0.005, sy: 0.145, sw: 0.225, sh: 0.068 },
  r700: { sheetUrl: SHEET_MODERN, sx: 0.005, sy: 0.265, sw: 0.225, sh: 0.068 },
  dragunov: { sheetUrl: SHEET_MODERN, sx: 0.005, sy: 0.39, sw: 0.225, sh: 0.068 },
  m21: { sheetUrl: SHEET_MODERN, sx: 0.005, sy: 0.505, sw: 0.225, sh: 0.068 },
  m14: { sheetUrl: SHEET_MODERN, sx: 0.002, sy: 0.62, sw: 0.22, sh: 0.068 },

  g36c: { sheetUrl: SHEET_MODERN, sx: 0.265, sy: 0.025, sw: 0.19, sh: 0.088 },
  akm: { sheetUrl: SHEET_MODERN, sx: 0.245, sy: 0.13, sw: 0.225, sh: 0.095 },
  m16a4: { sheetUrl: SHEET_MODERN, sx: 0.24, sy: 0.262, sw: 0.225, sh: 0.088 },
  m416: { sheetUrl: SHEET_MODERN, sx: 0.245, sy: 0.378, sw: 0.225, sh: 0.088 },
  stg44: { sheetUrl: SHEET_MODERN, sx: 0.255, sy: 0.498, sw: 0.2, sh: 0.092 },
  g3a4: { sheetUrl: SHEET_MODERN, sx: 0.245, sy: 0.615, sw: 0.22, sh: 0.078 },

  m240: { sheetUrl: SHEET_MODERN, sx: 0.49, sy: 0.02, sw: 0.225, sh: 0.078 },
  m60e4: { sheetUrl: SHEET_MODERN, sx: 0.495, sy: 0.135, sw: 0.225, sh: 0.078 },
  rpd: { sheetUrl: SHEET_MODERN, sx: 0.49, sy: 0.255, sw: 0.225, sh: 0.078 },
  w1200: { sheetUrl: SHEET_MODERN, sx: 0.49, sy: 0.388, sw: 0.225, sh: 0.072 },
  m1014: { sheetUrl: SHEET_MODERN, sx: 0.49, sy: 0.502, sw: 0.225, sh: 0.078 },

  p90: { sheetUrl: SHEET_MODERN, sx: 0.77, sy: 0.02, sw: 0.18, sh: 0.1 },
  vector: { sheetUrl: SHEET_MODERN, sx: 0.79, sy: 0.14, sw: 0.125, sh: 0.092, barrelPointsRight: true },
  skorpion: { sheetUrl: SHEET_MODERN, sx: 0.77, sy: 0.26, sw: 0.125, sh: 0.1 },
  mp5: { sheetUrl: SHEET_MODERN, sx: 0.755, sy: 0.37, sw: 0.19, sh: 0.1 },
  ak74u: { sheetUrl: SHEET_MODERN, sx: 0.74, sy: 0.48, sw: 0.225, sh: 0.115 },

  revolver: { sheetUrl: SHEET_MODERN, sx: 0.04, sy: 0.72, sw: 0.12, sh: 0.1, barrelPointsRight: true },
  m1911: { sheetUrl: SHEET_MODERN, sx: 0.285, sy: 0.72, sw: 0.115, sh: 0.1 },
  m9: { sheetUrl: SHEET_MODERN, sx: 0.525, sy: 0.72, sw: 0.115, sh: 0.1, barrelPointsRight: true },
  deagle: { sheetUrl: SHEET_MODERN, sx: 0.765, sy: 0.725, sw: 0.12, sh: 0.092 },

  rpg7: { sheetUrl: SHEET_MODERN, sx: 0.135, sy: 0.885, sw: 0.22, sh: 0.056 },
  m67: { sheetUrl: SHEET_MODERN, sx: 0.508, sy: 0.87, sw: 0.07, sh: 0.088 },

  // === Sheet 2: Black Ops Arsenal ===
  enfield: { sheetUrl: SHEET_BLACKOPS, sx: 0.245, sy: 0.018, sw: 0.24, sh: 0.078 },
  famas: { sheetUrl: SHEET_BLACKOPS, sx: 0.755, sy: 0.015, sw: 0.235, sh: 0.086 },
  galil: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.12, sw: 0.23, sh: 0.086 },
  aug: { sheetUrl: SHEET_BLACKOPS, sx: 0.245, sy: 0.125, sw: 0.23, sh: 0.09 },
  fnfal: { sheetUrl: SHEET_BLACKOPS, sx: 0.495, sy: 0.12, sw: 0.23, sh: 0.086 },
  commando: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.22, sw: 0.23, sh: 0.09 },
  g11: { sheetUrl: SHEET_BLACKOPS, sx: 0.25, sy: 0.23, sw: 0.23, sh: 0.082 },
  mp5k: { sheetUrl: SHEET_BLACKOPS, sx: 0.54, sy: 0.225, sw: 0.16, sh: 0.095 },
  mac11: { sheetUrl: SHEET_BLACKOPS, sx: 0.02, sy: 0.345, sw: 0.16, sh: 0.095 },
  pm63: { sheetUrl: SHEET_BLACKOPS, sx: 0.76, sy: 0.35, sw: 0.22, sh: 0.09 },
  mpl: { sheetUrl: SHEET_BLACKOPS, sx: 0.03, sy: 0.46, sw: 0.17, sh: 0.09 },
  spectre: { sheetUrl: SHEET_BLACKOPS, sx: 0.25, sy: 0.455, sw: 0.19, sh: 0.1 },
  kiparis: { sheetUrl: SHEET_BLACKOPS, sx: 0.51, sy: 0.455, sw: 0.2, sh: 0.1 },
  hk21: { sheetUrl: SHEET_BLACKOPS, sx: 0.755, sy: 0.45, sw: 0.23, sh: 0.095 },
  rpk: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.585, sw: 0.23, sh: 0.082 },
  stoner63: { sheetUrl: SHEET_BLACKOPS, sx: 0.495, sy: 0.575, sw: 0.23, sh: 0.086 },
  death_machine: { sheetUrl: SHEET_BLACKOPS, sx: 0.76, sy: 0.555, sw: 0.19, sh: 0.11 },
  olympia: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.7, sw: 0.235, sh: 0.072 },
  stakeout: { sheetUrl: SHEET_BLACKOPS, sx: 0.26, sy: 0.69, sw: 0.22, sh: 0.086 },
  spas12: { sheetUrl: SHEET_BLACKOPS, sx: 0.495, sy: 0.685, sw: 0.24, sh: 0.082 },
  hs10: { sheetUrl: SHEET_BLACKOPS, sx: 0.765, sy: 0.685, sw: 0.22, sh: 0.09 },
  ks23: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.8, sw: 0.23, sh: 0.072 },
  wa2000: { sheetUrl: SHEET_BLACKOPS, sx: 0.49, sy: 0.795, sw: 0.24, sh: 0.086 },
  l96a1: { sheetUrl: SHEET_BLACKOPS, sx: 0.745, sy: 0.795, sw: 0.245, sh: 0.086 },
  psg1: { sheetUrl: SHEET_BLACKOPS, sx: 0.005, sy: 0.905, sw: 0.235, sh: 0.086 },
};

export const WEAPON_SKIN_PRESETS: Array<{ id: string; nameAr: string; hex: string }> = [
  { id: 'gold', nameAr: 'ذهبي ملكي', hex: '#facc15' },
  { id: 'cobalt', nameAr: 'أزرق كوبالت', hex: '#2563eb' },
  { id: 'crimson', nameAr: 'أحمر قرمزي', hex: '#dc2626' },
  { id: 'violet', nameAr: 'بنفسجي نيون', hex: '#7c3aed' },
  { id: 'carbon', nameAr: 'أسود كربوني', hex: '#1e293b' },
  { id: 'silver', nameAr: 'فضي تكتيكي', hex: '#cbd5e1' },
];

export const SCOPE_SPECS: Record<
  FpsScopeType,
  { id: FpsScopeType; nameAr: string; fov: number }
> = {
  red_dot: { id: 'red_dot', nameAr: 'نقطة حمراء (Red Dot)', fov: 58 },
  holo: { id: 'holo', nameAr: 'منظار هولوجرافي (Holo)', fov: 52 },
  x4: { id: 'x4', nameAr: 'منظار قنص 4X', fov: 38 },
  x8: { id: 'x8', nameAr: 'منظار بعيد المدى 8X', fov: 22 },
};

export const FPS_WEAPONS: Record<FpsWeaponId, WeaponSpec3D> = {
  // === ASSAULT RIFLES ===
  m416: {
    id: 'm416',
    nameAr: 'بندقية M4A1 التكتيكية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 30,
    headshotDamage: 60,
    fireIntervalSec: 0.095,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.35,
    defaultAdsFov: 44,
    recoilKick: 0.036,
    range: 135,
    speedBonus: 1.0,
    supportsScope: true,
  },
  akm: {
    id: 'akm',
    nameAr: 'كلاش AK-47 الأسطوري',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 38,
    headshotDamage: 76,
    fireIntervalSec: 0.12,
    magSize: 30,
    reserveMax: 210,
    reloadSec: 1.45,
    defaultAdsFov: 46,
    recoilKick: 0.055,
    range: 135,
    speedBonus: 0.98,
    supportsScope: true,
  },
  g36c: {
    id: 'g36c',
    nameAr: 'بندقية G36C الألمانية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 31,
    headshotDamage: 62,
    fireIntervalSec: 0.092,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.3,
    defaultAdsFov: 44,
    recoilKick: 0.034,
    range: 135,
    speedBonus: 1.01,
    supportsScope: true,
  },
  m16a4: {
    id: 'm16a4',
    nameAr: 'بندقية M16A4 الدقيقة',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 35,
    headshotDamage: 70,
    fireIntervalSec: 0.11,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.35,
    defaultAdsFov: 42,
    recoilKick: 0.032,
    range: 145,
    speedBonus: 0.99,
    supportsScope: true,
  },
  stg44: {
    id: 'stg44',
    nameAr: 'بندقية MP44 الكلاسيكية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 36,
    headshotDamage: 72,
    fireIntervalSec: 0.125,
    magSize: 30,
    reserveMax: 210,
    reloadSec: 1.5,
    defaultAdsFov: 48,
    recoilKick: 0.048,
    range: 125,
    speedBonus: 0.97,
    supportsScope: true,
  },
  g3a4: {
    id: 'g3a4',
    nameAr: 'بندقية G3A4 القتالية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 42,
    headshotDamage: 84,
    fireIntervalSec: 0.15,
    magSize: 20,
    reserveMax: 180,
    reloadSec: 1.45,
    defaultAdsFov: 42,
    recoilKick: 0.056,
    range: 150,
    speedBonus: 0.97,
    supportsScope: true,
  },
  enfield: {
    id: 'enfield',
    nameAr: 'بندقية Enfield البريطانية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 32,
    headshotDamage: 64,
    fireIntervalSec: 0.098,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.35,
    defaultAdsFov: 44,
    recoilKick: 0.036,
    range: 135,
    speedBonus: 1.0,
    supportsScope: true,
  },
  famas: {
    id: 'famas',
    nameAr: 'بندقية Famas السريعة',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 28,
    headshotDamage: 56,
    fireIntervalSec: 0.072,
    magSize: 25,
    reserveMax: 225,
    reloadSec: 1.3,
    defaultAdsFov: 45,
    recoilKick: 0.033,
    range: 125,
    speedBonus: 1.02,
    supportsScope: true,
  },
  galil: {
    id: 'galil',
    nameAr: 'بندقية Galil بـ35 طلقة',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 34,
    headshotDamage: 68,
    fireIntervalSec: 0.105,
    magSize: 35,
    reserveMax: 245,
    reloadSec: 1.4,
    defaultAdsFov: 44,
    recoilKick: 0.04,
    range: 138,
    speedBonus: 0.99,
    supportsScope: true,
  },
  aug: {
    id: 'aug',
    nameAr: 'بندقية AUG التكتيكية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 33,
    headshotDamage: 66,
    fireIntervalSec: 0.098,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.3,
    defaultAdsFov: 40,
    recoilKick: 0.032,
    range: 145,
    speedBonus: 1.01,
    supportsScope: true,
  },
  fnfal: {
    id: 'fnfal',
    nameAr: 'بندقية FN FAL نصف الآلية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 46,
    headshotDamage: 92,
    fireIntervalSec: 0.165,
    magSize: 20,
    reserveMax: 160,
    reloadSec: 1.45,
    defaultAdsFov: 40,
    recoilKick: 0.06,
    range: 155,
    speedBonus: 0.98,
    supportsScope: true,
  },
  commando: {
    id: 'commando',
    nameAr: 'بندقية Commando الخاصة',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 33,
    headshotDamage: 66,
    fireIntervalSec: 0.095,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.25,
    defaultAdsFov: 44,
    recoilKick: 0.036,
    range: 135,
    speedBonus: 1.02,
    supportsScope: true,
  },
  g11: {
    id: 'g11',
    nameAr: 'بندقية G11 المستقبلية',
    category: 'assault',
    categoryAr: 'هجومي',
    damage: 34,
    headshotDamage: 68,
    fireIntervalSec: 0.088,
    magSize: 48,
    reserveMax: 288,
    reloadSec: 1.5,
    defaultAdsFov: 40,
    recoilKick: 0.025,
    range: 145,
    speedBonus: 1.0,
    supportsScope: true,
  },

  // === SMGs ===
  mp5: {
    id: 'mp5',
    nameAr: 'رشاش MP5 السريع',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 25,
    headshotDamage: 48,
    fireIntervalSec: 0.075,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.2,
    defaultAdsFov: 52,
    recoilKick: 0.026,
    range: 95,
    speedBonus: 1.07,
    supportsScope: true,
  },
  mp5k: {
    id: 'mp5k',
    nameAr: 'رشاش MP5K المدمج',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 24,
    headshotDamage: 46,
    fireIntervalSec: 0.068,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.15,
    defaultAdsFov: 54,
    recoilKick: 0.028,
    range: 88,
    speedBonus: 1.1,
    supportsScope: true,
  },
  p90: {
    id: 'p90',
    nameAr: 'رشاش P90 بمخزن 50',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 23,
    headshotDamage: 44,
    fireIntervalSec: 0.066,
    magSize: 50,
    reserveMax: 300,
    reloadSec: 1.45,
    defaultAdsFov: 52,
    recoilKick: 0.024,
    range: 92,
    speedBonus: 1.07,
    supportsScope: true,
  },
  vector: {
    id: 'vector',
    nameAr: 'رشاش Mini Uzi السريع',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 21,
    headshotDamage: 42,
    fireIntervalSec: 0.056,
    magSize: 32,
    reserveMax: 256,
    reloadSec: 1.1,
    defaultAdsFov: 54,
    recoilKick: 0.024,
    range: 85,
    speedBonus: 1.1,
    supportsScope: true,
  },
  ak74u: {
    id: 'ak74u',
    nameAr: 'رشاش AK-74u القتالي',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 29,
    headshotDamage: 56,
    fireIntervalSec: 0.084,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.25,
    defaultAdsFov: 50,
    recoilKick: 0.034,
    range: 105,
    speedBonus: 1.06,
    supportsScope: true,
  },
  skorpion: {
    id: 'skorpion',
    nameAr: 'رشاش Skorpion الدقيق',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 22,
    headshotDamage: 44,
    fireIntervalSec: 0.072,
    magSize: 20,
    reserveMax: 200,
    reloadSec: 1.05,
    defaultAdsFov: 54,
    recoilKick: 0.02,
    range: 86,
    speedBonus: 1.11,
    supportsScope: true,
  },
  mac11: {
    id: 'mac11',
    nameAr: 'رشاش MAC11 الخاطف',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 20,
    headshotDamage: 40,
    fireIntervalSec: 0.054,
    magSize: 32,
    reserveMax: 256,
    reloadSec: 1.15,
    defaultAdsFov: 55,
    recoilKick: 0.03,
    range: 78,
    speedBonus: 1.12,
    supportsScope: true,
  },
  pm63: {
    id: 'pm63',
    nameAr: 'رشاش PM63 التكتيكي',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 24,
    headshotDamage: 48,
    fireIntervalSec: 0.074,
    magSize: 25,
    reserveMax: 225,
    reloadSec: 1.15,
    defaultAdsFov: 54,
    recoilKick: 0.024,
    range: 88,
    speedBonus: 1.09,
    supportsScope: true,
  },
  mpl: {
    id: 'mpl',
    nameAr: 'رشاش MPL المتوازن',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 25,
    headshotDamage: 50,
    fireIntervalSec: 0.078,
    magSize: 32,
    reserveMax: 256,
    reloadSec: 1.25,
    defaultAdsFov: 52,
    recoilKick: 0.024,
    range: 96,
    speedBonus: 1.07,
    supportsScope: true,
  },
  spectre: {
    id: 'spectre',
    nameAr: 'رشاش Spectre الخفي',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 24,
    headshotDamage: 48,
    fireIntervalSec: 0.068,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.2,
    defaultAdsFov: 52,
    recoilKick: 0.024,
    range: 92,
    speedBonus: 1.09,
    supportsScope: true,
  },
  kiparis: {
    id: 'kiparis',
    nameAr: 'رشاش Kiparis البرقي',
    category: 'smg',
    categoryAr: 'رشاش خفيف',
    damage: 23,
    headshotDamage: 45,
    fireIntervalSec: 0.064,
    magSize: 30,
    reserveMax: 240,
    reloadSec: 1.15,
    defaultAdsFov: 53,
    recoilKick: 0.025,
    range: 90,
    speedBonus: 1.1,
    supportsScope: true,
  },

  // === LMGs & HEAVY ===
  m240: {
    id: 'm240',
    nameAr: 'رشاش M240 SAW الثقيل',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 34,
    headshotDamage: 65,
    fireIntervalSec: 0.088,
    magSize: 100,
    reserveMax: 300,
    reloadSec: 2.3,
    defaultAdsFov: 48,
    recoilKick: 0.044,
    range: 140,
    speedBonus: 0.9,
    supportsScope: true,
  },
  m60e4: {
    id: 'm60e4',
    nameAr: 'رشاش M60E4 المدرع',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 41,
    headshotDamage: 80,
    fireIntervalSec: 0.115,
    magSize: 100,
    reserveMax: 300,
    reloadSec: 2.5,
    defaultAdsFov: 48,
    recoilKick: 0.052,
    range: 145,
    speedBonus: 0.88,
    supportsScope: true,
  },
  rpd: {
    id: 'rpd',
    nameAr: 'رشاش RPD الكلاسيكي',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 36,
    headshotDamage: 72,
    fireIntervalSec: 0.095,
    magSize: 100,
    reserveMax: 300,
    reloadSec: 2.25,
    defaultAdsFov: 48,
    recoilKick: 0.044,
    range: 140,
    speedBonus: 0.91,
    supportsScope: true,
  },
  rpk: {
    id: 'rpk',
    nameAr: 'رشاش RPK السوفييتي',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 37,
    headshotDamage: 74,
    fireIntervalSec: 0.10,
    magSize: 45,
    reserveMax: 270,
    reloadSec: 1.75,
    defaultAdsFov: 46,
    recoilKick: 0.046,
    range: 140,
    speedBonus: 0.95,
    supportsScope: true,
  },
  hk21: {
    id: 'hk21',
    nameAr: 'رشاش HK21 الرصاصي',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 35,
    headshotDamage: 70,
    fireIntervalSec: 0.092,
    magSize: 60,
    reserveMax: 300,
    reloadSec: 1.9,
    defaultAdsFov: 46,
    recoilKick: 0.042,
    range: 140,
    speedBonus: 0.93,
    supportsScope: true,
  },
  stoner63: {
    id: 'stoner63',
    nameAr: 'رشاش Stoner 63 السريع',
    category: 'lmg',
    categoryAr: 'ثقيل',
    damage: 33,
    headshotDamage: 66,
    fireIntervalSec: 0.082,
    magSize: 60,
    reserveMax: 300,
    reloadSec: 1.8,
    defaultAdsFov: 46,
    recoilKick: 0.038,
    range: 138,
    speedBonus: 0.95,
    supportsScope: true,
  },
  death_machine: {
    id: 'death_machine',
    nameAr: 'رشاش Death Machine الدوار',
    category: 'lmg',
    categoryAr: 'ميني غان',
    damage: 28,
    headshotDamage: 52,
    fireIntervalSec: 0.052,
    magSize: 120,
    reserveMax: 480,
    reloadSec: 2.2,
    defaultAdsFov: 56,
    recoilKick: 0.03,
    range: 125,
    speedBonus: 0.86,
  },

  // === SHOTGUNS ===
  w1200: {
    id: 'w1200',
    nameAr: 'شوزن W1200 المضخية',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 21,
    headshotDamage: 35,
    pellets: 7,
    spread: 0.058,
    fireIntervalSec: 0.72,
    magSize: 7,
    reserveMax: 56,
    reloadSec: 1.65,
    defaultAdsFov: 56,
    recoilKick: 0.12,
    range: 46,
    speedBonus: 1.02,
  },
  m1014: {
    id: 'm1014',
    nameAr: 'شوزن M1014 الأوتوماتيكية',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 18,
    headshotDamage: 30,
    pellets: 7,
    spread: 0.055,
    fireIntervalSec: 0.42,
    magSize: 6,
    reserveMax: 60,
    reloadSec: 1.5,
    defaultAdsFov: 56,
    recoilKick: 0.1,
    range: 45,
    speedBonus: 1.02,
  },
  spas12: {
    id: 'spas12',
    nameAr: 'شوزن SPAS-12 القتالية',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 20,
    headshotDamage: 34,
    pellets: 7,
    spread: 0.052,
    fireIntervalSec: 0.54,
    magSize: 8,
    reserveMax: 64,
    reloadSec: 1.55,
    defaultAdsFov: 56,
    recoilKick: 0.11,
    range: 50,
    speedBonus: 1.02,
  },
  olympia: {
    id: 'olympia',
    nameAr: 'شوزن Olympia المزدوجة',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 25,
    headshotDamage: 42,
    pellets: 8,
    spread: 0.062,
    fireIntervalSec: 0.35,
    magSize: 2,
    reserveMax: 48,
    reloadSec: 1.35,
    defaultAdsFov: 56,
    recoilKick: 0.14,
    range: 48,
    speedBonus: 1.04,
  },
  stakeout: {
    id: 'stakeout',
    nameAr: 'شوزن Stakeout الخشبية',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 22,
    headshotDamage: 36,
    pellets: 8,
    spread: 0.058,
    fireIntervalSec: 0.7,
    magSize: 6,
    reserveMax: 54,
    reloadSec: 1.6,
    defaultAdsFov: 56,
    recoilKick: 0.125,
    range: 46,
    speedBonus: 1.02,
  },
  hs10: {
    id: 'hs10',
    nameAr: 'شوزن HS-10 الخفيفة',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 17,
    headshotDamage: 29,
    pellets: 7,
    spread: 0.055,
    fireIntervalSec: 0.44,
    magSize: 6,
    reserveMax: 60,
    reloadSec: 1.45,
    defaultAdsFov: 56,
    recoilKick: 0.095,
    range: 44,
    speedBonus: 1.05,
  },
  ks23: {
    id: 'ks23',
    nameAr: 'مدفع الشوزن KS-23 الثقيل',
    category: 'shotgun',
    categoryAr: 'شوتجن',
    damage: 26,
    headshotDamage: 44,
    pellets: 8,
    spread: 0.06,
    fireIntervalSec: 0.85,
    magSize: 4,
    reserveMax: 40,
    reloadSec: 1.7,
    defaultAdsFov: 56,
    recoilKick: 0.15,
    range: 52,
    speedBonus: 0.99,
  },

  // === SNIPERS & MARKSMAN ===
  awm: {
    id: 'awm',
    nameAr: 'قناصة M82A1 الخارقة',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 120,
    headshotDamage: 250,
    fireIntervalSec: 0.88,
    magSize: 5,
    reserveMax: 45,
    reloadSec: 1.85,
    defaultAdsFov: 22,
    recoilKick: 0.17,
    range: 205,
    speedBonus: 0.92,
    supportsScope: true,
  },
  l96a1: {
    id: 'l96a1',
    nameAr: 'قناصة L96A1 الأسطورية',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 112,
    headshotDamage: 240,
    fireIntervalSec: 0.82,
    magSize: 5,
    reserveMax: 50,
    reloadSec: 1.75,
    defaultAdsFov: 22,
    recoilKick: 0.15,
    range: 200,
    speedBonus: 0.94,
    supportsScope: true,
  },
  m40a3: {
    id: 'm40a3',
    nameAr: 'قناصة M40A3 التكتيكية',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 105,
    headshotDamage: 225,
    fireIntervalSec: 0.78,
    magSize: 5,
    reserveMax: 50,
    reloadSec: 1.65,
    defaultAdsFov: 24,
    recoilKick: 0.14,
    range: 195,
    speedBonus: 0.95,
    supportsScope: true,
  },
  r700: {
    id: 'r700',
    nameAr: 'قناصة R700 الصيادة',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 108,
    headshotDamage: 230,
    fireIntervalSec: 0.84,
    magSize: 4,
    reserveMax: 48,
    reloadSec: 1.7,
    defaultAdsFov: 24,
    recoilKick: 0.15,
    range: 195,
    speedBonus: 0.95,
    supportsScope: true,
  },
  dragunov: {
    id: 'dragunov',
    nameAr: 'قناصة Dragunov SVD السريعة',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 78,
    headshotDamage: 165,
    fireIntervalSec: 0.34,
    magSize: 10,
    reserveMax: 70,
    reloadSec: 1.6,
    defaultAdsFov: 28,
    recoilKick: 0.095,
    range: 185,
    speedBonus: 0.96,
    supportsScope: true,
  },
  m21: {
    id: 'm21',
    nameAr: 'قناصة M21 الدقيقة',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 74,
    headshotDamage: 155,
    fireIntervalSec: 0.28,
    magSize: 10,
    reserveMax: 80,
    reloadSec: 1.55,
    defaultAdsFov: 28,
    recoilKick: 0.085,
    range: 180,
    speedBonus: 0.97,
    supportsScope: true,
  },
  m14: {
    id: 'm14',
    nameAr: 'بندقية M14 للقنص المتوسط',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 54,
    headshotDamage: 112,
    fireIntervalSec: 0.19,
    magSize: 20,
    reserveMax: 140,
    reloadSec: 1.45,
    defaultAdsFov: 38,
    recoilKick: 0.068,
    range: 165,
    speedBonus: 0.98,
    supportsScope: true,
  },
  wa2000: {
    id: 'wa2000',
    nameAr: 'قناصة WA2000 الملكية',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 85,
    headshotDamage: 180,
    fireIntervalSec: 0.36,
    magSize: 6,
    reserveMax: 60,
    reloadSec: 1.55,
    defaultAdsFov: 26,
    recoilKick: 0.09,
    range: 188,
    speedBonus: 0.96,
    supportsScope: true,
  },
  psg1: {
    id: 'psg1',
    nameAr: 'قناصة PSG1 الألمانية',
    category: 'sniper',
    categoryAr: 'قناصة',
    damage: 88,
    headshotDamage: 185,
    fireIntervalSec: 0.35,
    magSize: 5,
    reserveMax: 60,
    reloadSec: 1.55,
    defaultAdsFov: 25,
    recoilKick: 0.092,
    range: 192,
    speedBonus: 0.96,
    supportsScope: true,
  },

  // === EXPLOSIVES ===
  rpg7: {
    id: 'rpg7',
    nameAr: 'قاذف الصواريخ RPG-7',
    category: 'explosive',
    categoryAr: 'متفجرات',
    damage: 140,
    headshotDamage: 170,
    fireIntervalSec: 1.25,
    magSize: 1,
    reserveMax: 12,
    reloadSec: 1.7,
    defaultAdsFov: 50,
    recoilKick: 0.22,
    isExplosive: true,
    aoeRadius: 6.4,
    range: 140,
    speedBonus: 0.9,
  },
  m67: {
    id: 'm67',
    nameAr: 'قنبلة M67 المتشظية',
    category: 'explosive',
    categoryAr: 'متفجرات',
    damage: 125,
    headshotDamage: 150,
    fireIntervalSec: 0.95,
    magSize: 3,
    reserveMax: 12,
    reloadSec: 1.4,
    defaultAdsFov: 62,
    recoilKick: 0.08,
    isExplosive: true,
    isGrenade: true,
    aoeRadius: 6.8,
    range: 75,
    speedBonus: 1.12,
  },

  // === PISTOLS & MELEE ===
  revolver: {
    id: 'revolver',
    nameAr: 'مسدس USP.45 التكتيكي',
    category: 'pistol',
    categoryAr: 'مسدس',
    damage: 46,
    headshotDamage: 92,
    fireIntervalSec: 0.24,
    magSize: 12,
    reserveMax: 120,
    reloadSec: 1.1,
    defaultAdsFov: 54,
    recoilKick: 0.07,
    range: 95,
    speedBonus: 1.07,
  },
  m1911: {
    id: 'm1911',
    nameAr: 'مسدس M1911 الكلاسيكي',
    category: 'pistol',
    categoryAr: 'مسدس',
    damage: 48,
    headshotDamage: 96,
    fireIntervalSec: 0.25,
    magSize: 8,
    reserveMax: 96,
    reloadSec: 1.05,
    defaultAdsFov: 54,
    recoilKick: 0.075,
    range: 92,
    speedBonus: 1.08,
  },
  m9: {
    id: 'm9',
    nameAr: 'مسدس M9 السريع',
    category: 'pistol',
    categoryAr: 'مسدس',
    damage: 40,
    headshotDamage: 82,
    fireIntervalSec: 0.19,
    magSize: 15,
    reserveMax: 135,
    reloadSec: 1.05,
    defaultAdsFov: 54,
    recoilKick: 0.06,
    range: 90,
    speedBonus: 1.08,
  },
  deagle: {
    id: 'deagle',
    nameAr: 'مسدس Desert Eagle الفضي',
    category: 'pistol',
    categoryAr: 'مسدس ثقيل',
    damage: 62,
    headshotDamage: 122,
    fireIntervalSec: 0.3,
    magSize: 7,
    reserveMax: 98,
    reloadSec: 1.15,
    defaultAdsFov: 54,
    recoilKick: 0.095,
    range: 108,
    speedBonus: 1.06,
  },
  knife: {
    id: 'knife',
    nameAr: 'خنجر الليزر التكتيكي',
    category: 'melee',
    categoryAr: 'سلاح قريب',
    damage: 90,
    headshotDamage: 140,
    fireIntervalSec: 0.32,
    magSize: 1,
    reserveMax: 0,
    reloadSec: 0,
    defaultAdsFov: 68,
    recoilKick: 0.09,
    isMelee: true,
    range: 3.8,
    speedBonus: 1.16,
  },

  // === RARE & LEGENDARY ARSENAL (3D CUSTOM COIL/EMISSIVE BUILDS) ===
  chrono_dragon_ak: {
    id: 'chrono_dragon_ak',
    nameAr: 'كلاش تنين الزمن الأسطوري',
    category: 'assault',
    categoryAr: 'هجومي أسطوري',
    rarity: 'legendary',
    accentColor: 0x38bdf8,
    damage: 44,
    headshotDamage: 88,
    fireIntervalSec: 0.095,
    magSize: 36,
    reserveMax: 252,
    reloadSec: 1.25,
    defaultAdsFov: 43,
    recoilKick: 0.036,
    range: 155,
    speedBonus: 1.03,
    supportsScope: true,
  },
  quantum_sniper_x: {
    id: 'quantum_sniper_x',
    nameAr: 'قناصة كوانتم X الأسطورية',
    category: 'sniper',
    categoryAr: 'قناصة أسطورية',
    rarity: 'legendary',
    accentColor: 0xa855f7,
    damage: 135,
    headshotDamage: 280,
    fireIntervalSec: 0.78,
    magSize: 7,
    reserveMax: 63,
    reloadSec: 1.55,
    defaultAdsFov: 20,
    recoilKick: 0.14,
    range: 225,
    speedBonus: 0.96,
    supportsScope: true,
  },
  solar_valkyrie_smg: {
    id: 'solar_valkyrie_smg',
    nameAr: 'رشاش فالكيري الشمسي النادر',
    category: 'smg',
    categoryAr: 'رشاش نادر',
    rarity: 'rare',
    accentColor: 0xfacc15,
    damage: 28,
    headshotDamage: 56,
    fireIntervalSec: 0.058,
    magSize: 42,
    reserveMax: 294,
    reloadSec: 1.1,
    defaultAdsFov: 50,
    recoilKick: 0.021,
    range: 108,
    speedBonus: 1.12,
    supportsScope: true,
  },
  obsidian_plasma_shotgun: {
    id: 'obsidian_plasma_shotgun',
    nameAr: 'شوزن البلازما البركانية النادر',
    category: 'shotgun',
    categoryAr: 'شوتجن نادر',
    rarity: 'rare',
    accentColor: 0xf43f5e,
    damage: 24,
    headshotDamage: 42,
    pellets: 9,
    spread: 0.048,
    fireIntervalSec: 0.44,
    magSize: 8,
    reserveMax: 64,
    reloadSec: 1.4,
    defaultAdsFov: 55,
    recoilKick: 0.11,
    range: 56,
    speedBonus: 1.04,
  },
  cyber_katana_legend: {
    id: 'cyber_katana_legend',
    nameAr: 'كاتانا السايبر الأسطورية',
    category: 'melee',
    categoryAr: 'سيف أسطوري',
    rarity: 'legendary',
    accentColor: 0x22d3ee,
    damage: 135,
    headshotDamage: 195,
    fireIntervalSec: 0.28,
    magSize: 1,
    reserveMax: 0,
    reloadSec: 0,
    defaultAdsFov: 68,
    recoilKick: 0.07,
    isMelee: true,
    range: 4.5,
    speedBonus: 1.2,
  },
  // === 5 ULTRA-LEGENDARY LEVEL 100-500 MILESTONE WEAPONS ===
  solar_phoenix_ar: {
    id: 'solar_phoenix_ar',
    nameAr: 'فونيكس الشمس ★Lv.100',
    category: 'assault',
    categoryAr: 'أسطوري Lv.100',
    rarity: 'legendary',
    accentColor: 0xf59e0b,
    damage: 52,
    headshotDamage: 108,
    fireIntervalSec: 0.086,
    magSize: 45,
    reserveMax: 315,
    reloadSec: 1.15,
    defaultAdsFov: 42,
    recoilKick: 0.026,
    range: 175,
    speedBonus: 1.07,
    supportsScope: true,
    unlockFpsLevel: 100,
  },
  void_reaper_sniper: {
    id: 'void_reaper_sniper',
    nameAr: 'حاصد الفراغ ★Lv.200',
    category: 'sniper',
    categoryAr: 'قناصة أسطورية Lv.200',
    rarity: 'legendary',
    accentColor: 0xc084fc,
    damage: 165,
    headshotDamage: 350,
    fireIntervalSec: 0.68,
    magSize: 8,
    reserveMax: 72,
    reloadSec: 1.35,
    defaultAdsFov: 18,
    recoilKick: 0.11,
    range: 260,
    speedBonus: 1.02,
    supportsScope: true,
    unlockFpsLevel: 200,
  },
  dragon_emperor_lmg: {
    id: 'dragon_emperor_lmg',
    nameAr: 'إمبراطور التنين ★Lv.300',
    category: 'lmg',
    categoryAr: 'رشاش أسطوري Lv.300',
    rarity: 'legendary',
    accentColor: 0xef4444,
    damage: 48,
    headshotDamage: 96,
    fireIntervalSec: 0.072,
    magSize: 120,
    reserveMax: 480,
    reloadSec: 1.65,
    defaultAdsFov: 44,
    recoilKick: 0.03,
    range: 180,
    speedBonus: 1.03,
    supportsScope: true,
    unlockFpsLevel: 300,
  },
  nebula_plasma_smg: {
    id: 'nebula_plasma_smg',
    nameAr: 'السديم البلازمي ★Lv.400',
    category: 'smg',
    categoryAr: 'سريع أسطوري Lv.400',
    rarity: 'legendary',
    accentColor: 0x22d3ee,
    damage: 38,
    headshotDamage: 76,
    fireIntervalSec: 0.048,
    magSize: 55,
    reserveMax: 385,
    reloadSec: 0.95,
    defaultAdsFov: 48,
    recoilKick: 0.018,
    range: 145,
    speedBonus: 1.15,
    supportsScope: true,
    unlockFpsLevel: 400,
  },
  celestial_nova_cannon: {
    id: 'celestial_nova_cannon',
    nameAr: 'مدفع النوفا السماوي ★Lv.500',
    category: 'explosive',
    categoryAr: 'مدفع أسطوري Lv.500',
    rarity: 'legendary',
    accentColor: 0xfde047,
    damage: 170,
    headshotDamage: 260,
    fireIntervalSec: 0.62,
    magSize: 6,
    reserveMax: 54,
    reloadSec: 1.45,
    defaultAdsFov: 46,
    recoilKick: 0.09,
    isExplosive: true,
    aoeRadius: 6.8,
    range: 190,
    speedBonus: 1.04,
    supportsScope: true,
    unlockFpsLevel: 500,
  },
  scar_h: {
    id: 'scar_h',
    nameAr: 'بندقية SCAR-H الثقيلة',
    category: 'assault',
    categoryAr: 'هجوم ثقيل',
    rarity: 'rare',
    accentColor: 0xeab308,
    damage: 34,
    headshotDamage: 68,
    fireIntervalSec: 0.105,
    magSize: 28,
    reserveMax: 210,
    reloadSec: 1.3,
    defaultAdsFov: 50,
    recoilKick: 0.032,
    range: 135,
    speedBonus: 1.02,
    supportsScope: true,
  },
  kriss_vector_x: {
    id: 'kriss_vector_x',
    nameAr: 'فيكتور X الليزري',
    category: 'smg',
    categoryAr: 'رشاش سريع',
    rarity: 'rare',
    accentColor: 0x06b6d4,
    damage: 23,
    headshotDamage: 46,
    fireIntervalSec: 0.052,
    magSize: 38,
    reserveMax: 304,
    reloadSec: 1.05,
    defaultAdsFov: 54,
    recoilKick: 0.017,
    range: 96,
    speedBonus: 1.12,
    supportsScope: true,
  },
  barrett_50: {
    id: 'barrett_50',
    nameAr: 'قناصة باريت .50 الخارقة',
    category: 'sniper',
    categoryAr: 'قناصة ثقيلة',
    rarity: 'legendary',
    accentColor: 0xf97316,
    damage: 140,
    headshotDamage: 245,
    fireIntervalSec: 0.88,
    magSize: 5,
    reserveMax: 40,
    reloadSec: 1.85,
    defaultAdsFov: 20,
    recoilKick: 0.105,
    range: 240,
    speedBonus: 0.94,
    supportsScope: true,
  },
  plasma_launcher: {
    id: 'plasma_launcher',
    nameAr: 'قاذف البلازما النووي',
    category: 'explosive',
    categoryAr: 'بلازما متفجرة',
    rarity: 'legendary',
    accentColor: 0xc084fc,
    damage: 135,
    headshotDamage: 190,
    fireIntervalSec: 0.72,
    magSize: 4,
    reserveMax: 28,
    reloadSec: 1.65,
    defaultAdsFov: 48,
    recoilKick: 0.08,
    isExplosive: true,
    aoeRadius: 5.8,
    range: 165,
    speedBonus: 0.98,
    supportsScope: true,
  },
};

export const MAX_WEAPON_UPGRADE_LEVEL = 5;

export function getWeaponUpgradeCost(currentLevel: number): number {
  const lvl = Math.max(1, Math.min(MAX_WEAPON_UPGRADE_LEVEL, currentLevel));
  return lvl * 120;
}

export function getUpgradedWeaponSpec(weaponId: FpsWeaponId, upgradeLevel = 1): WeaponSpec3D {
  const base = FPS_WEAPONS[weaponId] ?? FPS_WEAPONS.m416;
  const lvl = Math.max(1, Math.min(MAX_WEAPON_UPGRADE_LEVEL, Math.round(upgradeLevel)));
  if (lvl <= 1) return base;
  const steps = lvl - 1;
  const dmgMul = 1 + steps * 0.07;
  const magMul = 1 + steps * 0.14;
  const reloadMul = Math.max(0.68, 1 - steps * 0.07);
  return {
    ...base,
    damage: Math.round(base.damage * dmgMul),
    headshotDamage: Math.round(base.headshotDamage * dmgMul),
    magSize: base.isMelee ? base.magSize : Math.max(base.magSize, Math.round(base.magSize * magMul)),
    reserveMax: base.isMelee ? base.reserveMax : Math.round(base.reserveMax * magMul),
    reloadSec: Number((base.reloadSec * reloadMul).toFixed(2)),
    recoilKick: Number((base.recoilKick * Math.max(0.75, 1 - steps * 0.05)).toFixed(3)),
  };
}

export function isWeaponUnlockedForLevel(weaponId: FpsWeaponId, fpsLevel: number): boolean {
  const req = FPS_WEAPONS[weaponId]?.unlockFpsLevel ?? 0;
  return req <= 0 || fpsLevel >= req;
}

export const WEAPON_LIST: WeaponSpec3D[] = Object.values(FPS_WEAPONS);

export const ARMS_RACE_LADDER: FpsWeaponId[] = [
  'mac11',
  'mp5k',
  'p90',
  'famas',
  'm416',
  'aug',
  'akm',
  'spas12',
  'death_machine',
  'l96a1',
  'awm',
  'knife',
];

const sheetImageCache = new Map<string, Promise<HTMLImageElement | null>>();
const weaponSpriteTextureCache = new Map<FpsWeaponId, THREE.CanvasTexture>();

function loadSheetImage(url: string): Promise<HTMLImageElement | null> {
  let cached = sheetImageCache.get(url);
  if (cached) return cached;
  cached = new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  sheetImageCache.set(url, cached);
  return cached;
}

function buildKnifeCutoutCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  // Sleek tactical dagger pointing LEFT (-X)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(162, 52, 74, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#7c3aed';
  ctx.fillRect(148, 42, 16, 44);
  const grad = ctx.createLinearGradient(12, 48, 150, 74);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.5, '#a78bfa');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(148, 48);
  ctx.lineTo(14, 62);
  ctx.lineTo(44, 78);
  ctx.lineTo(148, 72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 62);
  ctx.lineTo(145, 52);
  ctx.stroke();
  return c;
}

function buildRareWeaponCutoutCanvas(weaponId: FpsWeaponId): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const spec = FPS_WEAPONS[weaponId];
  const hex = `#${(spec?.accentColor ?? 0x38bdf8).toString(16).padStart(6, '0')}`;

  if (weaponId === 'cyber_katana_legend') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(172, 60, 68, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(164, 46, 10, 44);
    const bladeGrad = ctx.createLinearGradient(14, 44, 166, 76);
    bladeGrad.addColorStop(0, '#f8fafc');
    bladeGrad.addColorStop(0.55, hex);
    bladeGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(164, 56);
    ctx.quadraticCurveTo(88, 46, 14, 56);
    ctx.lineTo(28, 70);
    ctx.quadraticCurveTo(96, 62, 164, 70);
    ctx.closePath();
    ctx.fill();
    return c;
  }

  // Barrel points LEFT (-X) matching existing thumbnails
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(42, 46, 152, 24, 5);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(174, 44, 62, 26, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(144, 66, 20, 34, 4);
  ctx.fill();
  // Barrel
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(10, 50, 44, 8);
  // Mag
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(96, 68);
  ctx.lineTo(118, 68);
  ctx.lineTo(108, 108);
  ctx.lineTo(86, 104);
  ctx.closePath();
  ctx.fill();
  // Scope/Rail
  if (spec.supportsScope) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(78, 28, 78, 14, 6);
    ctx.fill();
  }
  // Neon Rare/Legendary Core Trim
  ctx.fillStyle = hex;
  ctx.fillRect(48, 52, 118, 5);
  ctx.fillRect(92, 82, 20, 5);
  if (spec.supportsScope) ctx.fillRect(88, 33, 54, 4);
  return c;
}

function stripNearWhiteBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const diff = maxC - minC;
    if (r > 224 && g > 224 && b > 224 && diff < 28) {
      d[i + 3] = 0;
    } else if (r > 205 && g > 205 && b > 205 && diff < 22) {
      d[i + 3] = Math.round(d[i + 3] * 0.35);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Generates or returns a cached transparent-background 2D sprite CanvasTexture
 * for 2D Armory HUD cards, oriented consistently so barrel/tip points LEFT (-X / u=0).
 */
export function getWeaponCutoutTexture(weaponId: FpsWeaponId): THREE.CanvasTexture {
  const existing = weaponSpriteTextureCache.get(weaponId);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (weaponId === 'knife') {
    const knifeCanvas = buildKnifeCutoutCanvas();
    ctx?.drawImage(knifeCanvas, 0, 0);
  } else if (!WEAPON_SPRITE_CROPS[weaponId]) {
    const rareCanvas = buildRareWeaponCutoutCanvas(weaponId);
    ctx?.drawImage(rareCanvas, 0, 0);
  } else if (ctx) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(28, 46, 180, 26);
    ctx.fillRect(140, 66, 26, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  weaponSpriteTextureCache.set(weaponId, tex);

  const crop = WEAPON_SPRITE_CROPS[weaponId];
  if (crop) {
    void loadSheetImage(crop.sheetUrl).then((img) => {
      if (!img || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const sx = Math.round(crop.sx * img.width);
      const sy = Math.round(crop.sy * img.height);
      const sw = Math.max(8, Math.round(crop.sw * img.width));
      const sh = Math.max(8, Math.round(crop.sh * img.height));

      ctx.save();
      if (crop.barrelPointsRight) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(img, sx, sy, sw, sh, 4, 8, canvas.width - 8, canvas.height - 16);
      ctx.restore();

      stripNearWhiteBackground(ctx, canvas.width, canvas.height);
      tex.needsUpdate = true;
    });
  }

  return tex;
}

export interface BuiltViewmodels {
  root: THREE.Group;
  models: Record<FpsWeaponId, THREE.Group>;
  magGroups: Partial<Record<FpsWeaponId, THREE.Group>>;
  boltGroups: Partial<Record<FpsWeaponId, THREE.Group>>;
  opticGroups: Partial<Record<FpsWeaponId, Record<FpsScopeType, THREE.Group>>>;
  opticEyeY: Partial<Record<FpsWeaponId, Record<FpsScopeType, number>>>;
  minigunBarrels: THREE.Group | null;
  muzzleFlash: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  setSkinHex: (hex: string) => void;
  setAccentHex: (hexNum: number) => void;
  setScopeType: (scopeType: FpsScopeType) => void;
  getOpticEyeOffsetY: (weaponId: FpsWeaponId, scopeType: FpsScopeType) => number;
}

interface WeaponMeshMaterials {
  skinMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  polyMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
}

function makeCenteredExtrude(
  pts: Array<[number, number]>,
  depth: number,
  bevelSize = 0.004
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  // Rotate so shape X maps to -Z (forward barrel) and extrude Z maps to X (width)
  geo.rotateY(Math.PI / 2);
  return geo;
}

function buildProceduralWeaponAssembly(
  weaponId: FpsWeaponId,
  mats: WeaponMeshMaterials,
  forFirstPerson: boolean
): {
  gun: THREE.Group;
  magGroup?: THREE.Group;
  boltGroup?: THREE.Group;
  spinGroup?: THREE.Group;
  optics?: Record<FpsScopeType, THREE.Group>;
  opticCenterY?: Record<FpsScopeType, number>;
} {
  const spec = FPS_WEAPONS[weaponId];
  const gun = new THREE.Group();

  const isRare = spec.rarity === 'rare' || spec.rarity === 'legendary';
  const bodyMat = isRare
    ? new THREE.MeshStandardMaterial({
        color: spec.rarity === 'legendary' ? 0x0f172a : 0x1e293b,
        roughness: 0.22,
        metalness: 0.88,
      })
    : weaponId === 'akm' || weaponId === 'rpk' || weaponId === 'rpd' || weaponId === 'stg44' || weaponId === 'stakeout' || weaponId === 'olympia'
    ? mats.woodMat
    : mats.polyMat;

  const coreEmissive = isRare
    ? new THREE.MeshStandardMaterial({
        color: spec.accentColor ?? 0x38bdf8,
        emissive: spec.accentColor ?? 0x38bdf8,
        emissiveIntensity: spec.rarity === 'legendary' ? 1.4 : 0.95,
        roughness: 0.2,
        metalness: 0.4,
      })
    : mats.accentMat;

  // --- GRENADE M67 ---
  if (spec.isGrenade) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), mats.polyMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.02, 16), mats.goldMat);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.032, 12), mats.steelMat);
    neck.position.y = 0.074;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.068, 0.014), mats.steelMat);
    lever.position.set(0.036, 0.048, 0);
    lever.rotation.z = -0.35;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 8, 16), mats.goldMat);
    ring.position.set(-0.026, 0.088, 0);
    gun.add(body, band, neck, lever, ring);
    return { gun };
  }

  // --- MELEE: TACTICAL KNIFE / CYBER KATANA ---
  if (spec.isMelee) {
    const isKatana = weaponId === 'cyber_katana_legend';
    const bladeLen = isKatana ? 0.68 : 0.25;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, isKatana ? 0.22 : 0.12, 10), mats.polyMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0, isKatana ? 0.1 : 0.05);
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(isKatana ? 0.095 : 0.065, 0.018, 0.02),
      isKatana ? mats.goldMat : mats.steelMat
    );
    guard.position.set(0, 0, -0.01);

    const bladeShapePts: Array<[number, number]> = isKatana
      ? [
          [0, -0.01],
          [bladeLen * 0.7, -0.002],
          [bladeLen, 0.028],
          [bladeLen * 0.65, 0.028],
          [0, 0.016],
        ]
      : [
          [0, -0.014],
          [bladeLen * 0.78, -0.008],
          [bladeLen, 0.006],
          [0, 0.018],
        ];
    const blade = new THREE.Mesh(makeCenteredExtrude(bladeShapePts, 0.008, 0.002), mats.steelMat);
    blade.position.set(0, 0, -0.01);

    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.01, -0.015),
      new THREE.Vector3(0, isKatana ? 0.005 : -0.006, -0.01 - bladeLen * 0.65),
      new THREE.Vector3(0, isKatana ? 0.024 : 0.006, -0.01 - bladeLen),
    ]);
    const edgeGlow = new THREE.Mesh(new THREE.TubeGeometry(edgeCurve, 12, 0.0045, 6, false), coreEmissive);
    gun.add(grip, guard, blade, edgeGlow);
    if (!forFirstPerson) gun.rotation.x = -0.35;
    return { gun };
  }

  // --- RPG-7 / CELESTIAL NOVA CANNON LAUNCHER ---
  if (weaponId === 'rpg7' || weaponId === 'celestial_nova_cannon') {
    const isNova = weaponId === 'celestial_nova_cannon';
    const mainMat = isNova ? bodyMat : mats.darkSteelMat;
    const shieldMat = isNova ? mats.goldMat : mats.woodMat;
    const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.044, 0.74, 14), mainMat);
    mainTube.rotation.x = Math.PI / 2;
    mainTube.position.set(0, 0.02, -0.14);
    const woodShield = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.24, 12), shieldMat);
    woodShield.rotation.x = Math.PI / 2;
    woodShield.position.set(0, 0.02, -0.12);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.072, 0.2, 12),
      isNova ? coreEmissive : mats.polyMat
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 0.02, -0.58);
    const flareTail = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.064, 0.14, 12), mats.steelMat);
    flareTail.rotation.x = Math.PI / 2;
    flareTail.position.set(0, 0.02, 0.26);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.1, 0.04), mats.polyMat);
    grip.position.set(0, -0.05, -0.08);
    grip.rotation.x = 0.22;
    gun.add(mainTube, woodShield, cone, flareTail, grip);
    if (isNova) {
      const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.008, 8, 20), coreEmissive);
      halo1.position.set(0, 0.02, -0.44);
      const halo2 = halo1.clone();
      halo2.position.set(0, 0.02, -0.28);
      gun.add(halo1, halo2);
    }
    return { gun };
  }

  // --- FIREARMS: PISTOL, SMG, ASSAULT, SHOTGUN, LMG, SNIPER ---
  const isPistol = spec.category === 'pistol';
  const isSniper = spec.category === 'sniper';
  const isShotgun = spec.category === 'shotgun';
  const isLmg = spec.category === 'lmg';
  const isSmg = spec.category === 'smg';
  const isBullpup = weaponId === 'p90' || weaponId === 'aug' || weaponId === 'famas' || weaponId === 'wa2000';

  const recvLen = isPistol ? 0.19 : isSmg ? 0.28 : isSniper ? 0.42 : isLmg ? 0.4 : 0.34;
  const barrelLen = isPistol ? 0.09 : isSniper ? 0.56 : isShotgun ? 0.42 : isLmg ? 0.44 : isSmg ? 0.18 : 0.3;

  // Sculpted Upper + Lower Receiver (ExtrudeGeometry)
  const recvGeo = makeCenteredExtrude(
    [
      [-recvLen * 0.45, -0.032],
      [recvLen * 0.55, -0.032],
      [recvLen * 0.52, 0.042],
      [-recvLen * 0.48, 0.038],
    ],
    isPistol ? 0.034 : 0.048,
    0.005
  );
  const receiver = new THREE.Mesh(recvGeo, mats.skinMat);
  receiver.position.set(0, 0, isPistol ? -0.1 : -0.14);
  gun.add(receiver);

  // Pistol Grip
  const gripGeo = makeCenteredExtrude(
    [
      [-0.035, 0],
      [0.01, 0],
      [-0.015, -0.105],
      [-0.056, -0.098],
    ],
    0.032,
    0.004
  );
  const grip = new THREE.Mesh(gripGeo, isPistol ? mats.polyMat : bodyMat);
  grip.position.set(0, -0.025, isPistol ? -0.02 : -0.01);
  gun.add(grip);

  // Stock (Rifles / Snipers / LMGs / Shotguns)
  if (!isPistol) {
    const stockLen = isBullpup ? 0.14 : 0.24;
    const stockGeo = makeCenteredExtrude(
      [
        [-stockLen, -0.07],
        [0, -0.018],
        [0, 0.028],
        [-stockLen, 0.02],
      ],
      0.038,
      0.004
    );
    const stock = new THREE.Mesh(stockGeo, bodyMat);
    stock.position.set(0, 0, -0.14 + recvLen * 0.44);
    gun.add(stock);
  }

  // Handguard / Shroud
  if (!isPistol) {
    const hgLen = Math.max(0.14, barrelLen * 0.62);
    const hg = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.052, hgLen),
      isShotgun ? bodyMat : mats.darkSteelMat
    );
    hg.position.set(0, 0.005, -0.14 - recvLen * 0.52 - hgLen * 0.45);
    gun.add(hg);

    if (isShotgun) {
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, hgLen * 0.72, 12), mats.polyMat);
      pump.rotation.x = Math.PI / 2;
      pump.position.set(0, -0.028, -0.14 - recvLen * 0.52 - hgLen * 0.45);
      gun.add(pump);

      const underTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, barrelLen * 0.85, 10),
        mats.steelMat
      );
      underTube.rotation.x = Math.PI / 2;
      underTube.position.set(0, -0.018, -0.14 - recvLen * 0.52 - barrelLen * 0.42);
      gun.add(underTube);
    }
  }

  // Barrel & Lathe/Fluted Muzzle Brake
  const barrelZ = isPistol ? -0.1 - recvLen * 0.5 - barrelLen * 0.45 : -0.14 - recvLen * 0.52 - barrelLen * 0.5;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(isSniper ? 0.015 : 0.012, isSniper ? 0.017 : 0.014, barrelLen, 12),
    mats.steelMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, isPistol ? 0.018 : 0.012, barrelZ);
  gun.add(barrel);

  const muzzlePts = [
    new THREE.Vector2(0.012, 0),
    new THREE.Vector2(0.024, 0.008),
    new THREE.Vector2(0.024, 0.028),
    new THREE.Vector2(0.018, 0.042),
    new THREE.Vector2(0.024, 0.058),
    new THREE.Vector2(0.016, 0.068),
  ];
  const muzzleBrake = new THREE.Mesh(new THREE.LatheGeometry(muzzlePts, 10), mats.darkSteelMat);
  muzzleBrake.rotation.x = -Math.PI / 2;
  muzzleBrake.position.set(0, isPistol ? 0.018 : 0.012, barrelZ - barrelLen * 0.5);
  gun.add(muzzleBrake);

  // Sniper Optical Scope / Selectable Rail Optics (Red Dot, Holo, 4X, 8X)
  const railZ = isPistol ? -0.1 : -0.16;
  const topRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.012, recvLen * 0.82),
    mats.darkSteelMat
  );
  topRail.position.set(0, 0.046, railZ);
  gun.add(topRail);

  let optics: Record<FpsScopeType, THREE.Group> | undefined;
  let opticCenterY: Record<FpsScopeType, number> | undefined;

  if (spec.supportsScope && forFirstPerson) {
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

    // 1) Red Dot Reflex Sight
    const rd = new THREE.Group();
    rd.position.set(0, 0.074, railZ);
    const rdBase = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.055), mats.darkSteelMat);
    rdBase.position.y = -0.018;
    const rdRingL = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.034, 0.028), mats.darkSteelMat);
    rdRingL.position.x = -0.016;
    const rdRingR = rdRingL.clone();
    rdRingR.position.x = 0.016;
    const rdTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.005, 0.028), mats.darkSteelMat);
    rdTop.position.y = 0.017;
    const rdDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), dotMat);
    rd.add(rdBase, rdRingL, rdRingR, rdTop, rdDot);

    // 2) Holographic Sight
    const holo = new THREE.Group();
    holo.position.set(0, 0.077, railZ);
    const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.068), mats.darkSteelMat);
    hBase.position.y = -0.019;
    const hHoodL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.038, 0.056), mats.steelMat);
    hHoodL.position.x = -0.018;
    const hHoodR = hHoodL.clone();
    hHoodR.position.x = 0.018;
    const hTop = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.056), mats.steelMat);
    hTop.position.y = 0.019;
    const hReticle = new THREE.Mesh(new THREE.RingGeometry(0.0055, 0.0075, 16), holoMat);
    const hCenter = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 8), holoMat);
    holo.add(hBase, hHoodL, hHoodR, hTop, hReticle, hCenter);

    // 3) 4X Tactical ACOG
    const x4 = new THREE.Group();
    x4.position.set(0, 0.081, railZ);
    const x4Tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 14), mats.darkSteelMat);
    x4Tube.rotation.x = Math.PI / 2;
    const x4Bell = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.045, 14), mats.darkSteelMat);
    x4Bell.rotation.x = Math.PI / 2;
    x4Bell.position.z = -0.08;
    const x4Mount = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.06), mats.steelMat);
    x4Mount.position.y = -0.022;
    const x4Lens = new THREE.Mesh(new THREE.CircleGeometry(0.017, 14), coreEmissive);
    x4Lens.position.z = 0.072;
    x4.add(x4Tube, x4Bell, x4Mount, x4Lens);

    // 4) 8X Long-Range Sniper Optic
    const x8 = new THREE.Group();
    x8.position.set(0, 0.084, railZ);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 14), mats.darkSteelMat);
    tube.rotation.x = Math.PI / 2;
    const frontBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.021, 0.07, 14), mats.darkSteelMat);
    frontBell.rotation.x = Math.PI / 2;
    frontBell.position.z = -0.13;
    const backBell = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.05, 14), mats.darkSteelMat);
    backBell.rotation.x = Math.PI / 2;
    backBell.position.z = 0.12;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), coreEmissive);
    lens.position.z = 0.146;
    const mount1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.022), mats.steelMat);
    mount1.position.set(0, -0.024, -0.05);
    const mount2 = mount1.clone();
    mount2.position.set(0, -0.024, 0.05);
    x8.add(tube, frontBell, backBell, lens, mount1, mount2);

    gun.add(rd, holo, x4, x8);
    optics = { red_dot: rd, holo, x4, x8 };
    opticCenterY = { red_dot: 0.074, holo: 0.077, x4: 0.081, x8: 0.084 };
  } else if (isSniper || weaponId === 'aug' || weaponId === 'g11') {
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0, 0.082, -0.16);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 14), mats.darkSteelMat);
    tube.rotation.x = Math.PI / 2;
    const frontBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.021, 0.07, 14), mats.darkSteelMat);
    frontBell.rotation.x = Math.PI / 2;
    frontBell.position.z = -0.13;
    const backBell = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.05, 14), mats.darkSteelMat);
    backBell.rotation.x = Math.PI / 2;
    backBell.position.z = 0.12;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.026, 14), coreEmissive);
    lens.position.z = -0.166;
    lens.rotation.y = Math.PI;
    const mount1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.022), mats.steelMat);
    mount1.position.set(0, -0.024, -0.05);
    const mount2 = mount1.clone();
    mount2.position.set(0, -0.024, 0.05);
    scopeGroup.add(tube, frontBell, backBell, lens, mount1, mount2);
    gun.add(scopeGroup);
  } else {
    // Crisp mechanical front/rear iron sights
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.012), coreEmissive);
    frontPost.position.set(0, 0.044, barrelZ - barrelLen * 0.42);
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.016), mats.steelMat);
    rearSight.position.set(0, 0.052, railZ + recvLen * 0.34);
    gun.add(frontPost, rearSight);
  }

  // Futuristic TubeGeometry Energy Rail / Dragon Trim on Rare/Legendary Weapons
  if (isRare) {
    const plasmaPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.026, 0.022, -0.04),
      new THREE.Vector3(0.029, 0.025, -0.18),
      new THREE.Vector3(0.025, 0.02, -0.34),
      new THREE.Vector3(0.02, 0.016, barrelZ - barrelLen * 0.25),
    ]);
    const tubeRight = new THREE.Mesh(new THREE.TubeGeometry(plasmaPath, 16, 0.006, 6, false), coreEmissive);
    const tubeLeft = tubeRight.clone();
    tubeLeft.scale.x = -1;
    gun.add(tubeRight, tubeLeft);

    if (
      weaponId === 'chrono_dragon_ak' ||
      weaponId === 'solar_phoenix_ar' ||
      weaponId === 'dragon_emperor_lmg' ||
      weaponId === 'void_reaper_sniper' ||
      weaponId === 'nebula_plasma_smg'
    ) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 5), mats.goldMat);
      crest.rotation.x = -Math.PI * 0.36;
      crest.position.set(0, 0.068, barrelZ - 0.04);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.14), coreEmissive);
      wingL.position.set(-0.034, 0.022, -0.2);
      wingL.rotation.z = 0.25;
      const wingR = wingL.clone();
      wingR.position.x = 0.034;
      wingR.rotation.z = -0.25;
      gun.add(crest, wingL, wingR);
    }
  }

  // Detachable Magazine Group
  const magGroup = new THREE.Group();
  magGroup.position.set(0, -0.045, isPistol ? -0.02 : isBullpup ? 0.05 : -0.19);
  if (isLmg && weaponId !== 'rpk') {
    const drum = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.095), mats.darkSteelMat);
    const beltStripe = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.022, 0.07), mats.goldMat);
    beltStripe.position.y = 0.028;
    magGroup.add(drum, beltStripe);
  } else if (weaponId === 'p90') {
    const p90Mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.024, 0.22), coreEmissive);
    p90Mag.position.set(0, 0.098, -0.08);
    magGroup.add(p90Mag);
  } else {
    const magLen = isPistol ? 0.095 : isSmg ? 0.145 : isSniper ? 0.085 : 0.135;
    const curveShift = spec.category === 'assault' || weaponId === 'ak74u' || weaponId === 'rpk' ? 0.028 : 0.008;
    const magGeo = makeCenteredExtrude(
      [
        [-0.024, 0],
        [0.026, 0],
        [0.026 + curveShift, -magLen],
        [-0.02 + curveShift, -magLen - 0.012],
      ],
      0.03,
      0.003
    );
    const magMesh = new THREE.Mesh(magGeo, mats.steelMat);
    const magStripe = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.046), isRare ? coreEmissive : mats.goldMat);
    magStripe.position.set(0, -magLen * 0.5, -curveShift * 0.5);
    magGroup.add(magMesh, magStripe);
  }
  magGroup.userData.basePos = magGroup.position.clone();
  gun.add(magGroup);

  // Reciprocating Charging Bolt Group
  const boltGroup = new THREE.Group();
  boltGroup.position.set(0.03, 0.02, isPistol ? -0.09 : -0.14);
  const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.034, 8), mats.goldMat);
  boltHandle.rotation.z = Math.PI / 2;
  boltGroup.add(boltHandle);
  boltGroup.userData.basePos = boltGroup.position.clone();
  gun.add(boltGroup);

  // Spinning Rotary Barrels for Death Machine Minigun
  let spinGroup: THREE.Group | undefined;
  if (weaponId === 'death_machine') {
    spinGroup = new THREE.Group();
    spinGroup.position.set(0, 0.008, -0.58);
    for (let b = 0; b < 6; b++) {
      const ang = (b / 6) * Math.PI * 2;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 8), mats.steelMat);
      br.rotation.x = Math.PI / 2;
      br.position.set(Math.cos(ang) * 0.034, Math.sin(ang) * 0.034, 0);
      spinGroup.add(br);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.024, 12), mats.goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, -0.1);
    spinGroup.add(collar);
    gun.add(spinGroup);
  }

  return { gun, magGroup, boltGroup, spinGroup, optics, opticCenterY };
}

export function buildFpsViewmodels(heroAccentHex: number, skinHex: string): BuiltViewmodels {
  const root = new THREE.Group();

  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.22 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: heroAccentHex,
    emissive: heroAccentHex,
    emissiveIntensity: 0.75,
    roughness: 0.28,
    metalness: 0.35,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex),
    roughness: 0.28,
    metalness: 0.78,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.68, metalness: 0.12 });
  const polyMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.56, metalness: 0.25 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.86 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 });

  const sharedMats: WeaponMeshMaterials = {
    skinMat,
    darkSteelMat,
    steelMat,
    woodMat,
    polyMat,
    goldMat: goldTrimMat,
    accentMat,
  };

  const makeGlovedHand = (isLeft: boolean): THREE.Group => {
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.074, 0.3), gloveMat);
    arm.position.set(0, -0.02, 0.14);
    g.add(arm);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.2), accentMat);
    stripe.position.set(0, 0.012, 0.12);
    g.add(stripe);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.048, 0.08), plateMat);
    knuckle.position.set(isLeft ? 0.005 : -0.005, 0.02, -0.01);
    g.add(knuckle);
    return g;
  };

  let minigunBarrels: THREE.Group | null = null;
  const magGroups: Partial<Record<FpsWeaponId, THREE.Group>> = {};
  const boltGroups: Partial<Record<FpsWeaponId, THREE.Group>> = {};
  const opticGroups: Partial<Record<FpsWeaponId, Record<FpsScopeType, THREE.Group>>> = {};
  const opticEyeY: Partial<Record<FpsWeaponId, Record<FpsScopeType, number>>> = {};

  const buildWeaponView = (weaponId: FpsWeaponId): THREE.Group => {
    const g = new THREE.Group();
    const spec = FPS_WEAPONS[weaponId];
    const isPistol = spec.category === 'pistol';
    const isGrenade = Boolean(spec.isGrenade);
    const isKnife = Boolean(spec.isMelee);

    const built = buildProceduralWeaponAssembly(weaponId, sharedMats, true);
    built.gun.position.set(0, 0.01, isPistol || isGrenade ? -0.14 : -0.12);
    g.add(built.gun);

    if (built.magGroup) magGroups[weaponId] = built.magGroup;
    if (built.boltGroup) boltGroups[weaponId] = built.boltGroup;
    if (built.spinGroup) minigunBarrels = built.spinGroup;
    if (built.optics && built.opticCenterY) {
      opticGroups[weaponId] = built.optics;
      opticEyeY[weaponId] = {
        red_dot: built.opticCenterY.red_dot + 0.01,
        holo: built.opticCenterY.holo + 0.01,
        x4: built.opticCenterY.x4 + 0.01,
        x8: built.opticCenterY.x8 + 0.01,
      };
    }

    if (isKnife) {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.06, -0.07, 0.04);
      g.add(rHand);
      const lHand = makeGlovedHand(true);
      lHand.position.set(-0.22, -0.1, -0.05);
      lHand.rotation.y = -0.35;
      g.add(lHand);
    } else if (isPistol || isGrenade) {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.015, -0.075, 0.05);
      g.add(rHand);
    } else {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.035, -0.09, 0.06);
      g.add(rHand);
      const lHand = makeGlovedHand(true);
      lHand.position.set(-0.075, -0.075, -0.26);
      lHand.rotation.y = -0.32;
      g.add(lHand);
    }

    return g;
  };

  const allWeaponIds = Object.keys(FPS_WEAPONS) as FpsWeaponId[];
  const models = {} as Record<FpsWeaponId, THREE.Group>;
  for (const id of allWeaponIds) {
    models[id] = buildWeaponView(id);
    models[id].visible = id === 'm416';
    root.add(models[id]);
  }

  const applyScopeType = (scopeType: FpsScopeType) => {
    for (const id of allWeaponIds) {
      const set = opticGroups[id];
      if (!set) continue;
      (Object.keys(set) as FpsScopeType[]).forEach((k) => {
        set[k].visible = k === scopeType;
      });
    }
  };
  applyScopeType('x4');

  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), flashMat);
  muzzleFlash.position.set(0, 0.025, -0.78);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  return {
    root,
    models,
    magGroups,
    boltGroups,
    opticGroups,
    opticEyeY,
    minigunBarrels,
    muzzleFlash,
    skinMat,
    accentMat,
    setSkinHex: (hex: string) => {
      skinMat.color.set(hex);
    },
    setAccentHex: (hexNum: number) => {
      accentMat.color.setHex(hexNum);
      accentMat.emissive.setHex(hexNum);
    },
    setScopeType: applyScopeType,
    getOpticEyeOffsetY: (weaponId: FpsWeaponId, scopeType: FpsScopeType) => {
      const map = opticEyeY[weaponId];
      if (map) return map[scopeType] ?? 0.088;
      return 0.056;
    },
  };
}

export function buildHeldGunMesh3D(weaponId: FpsWeaponId, skinHex: string): THREE.Group {
  const g = new THREE.Group();
  const spec = FPS_WEAPONS[weaponId];
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex),
    roughness: 0.3,
    metalness: 0.72,
  });
  const sharedMats: WeaponMeshMaterials = {
    skinMat,
    darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.44, metalness: 0.85 }),
    steelMat: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.88 }),
    woodMat: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.68, metalness: 0.12 }),
    polyMat: new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.56, metalness: 0.25 }),
    goldMat: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.86 }),
    accentMat: new THREE.MeshStandardMaterial({
      color: spec.accentColor ?? 0x38bdf8,
      emissive: spec.accentColor ?? 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.4,
    }),
  };

  const { gun } = buildProceduralWeaponAssembly(weaponId, sharedMats, false);
  // In third-person right arm pivot, +Z is forward whereas our assembly aims toward -Z -> rotate Y PI & scale neatly
  gun.rotation.y = Math.PI;
  gun.scale.setScalar(1.18);
  gun.position.set(0, -0.58, 0.16);
  g.add(gun);
  return g;
}
