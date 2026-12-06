import * as THREE from 'three';
import { FpsScopeType, FpsWeaponCategory, FpsWeaponId } from '../types';

export interface WeaponSpec3D {
  id: FpsWeaponId;
  nameAr: string;
  category: FpsWeaponCategory;
  categoryAr: string;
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
}

export interface WeaponSpriteCrop {
  sheetUrl: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  barrelPointsRight?: boolean;
}

export const WEAPON_CATEGORIES: Array<{ id: FpsWeaponCategory | 'all'; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل (54)' },
  { id: 'assault', labelAr: 'هجوم' },
  { id: 'smg', labelAr: 'رشاش خفيف' },
  { id: 'sniper', labelAr: 'قناصة' },
  { id: 'lmg', labelAr: 'ثقيل LMG' },
  { id: 'shotgun', labelAr: 'شوتجن' },
  { id: 'pistol', labelAr: 'مسدسات' },
  { id: 'explosive', labelAr: 'متفجرات' },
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
};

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
 * oriented consistently so barrel/tip points toward LEFT (-X / u=0).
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
  } else if (ctx) {
    // Immediate placeholder silhouette until sprite sheet finishes decoding (fast cached)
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
  minigunBarrels: THREE.Group | null;
  muzzleFlash: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  setSkinHex: (hex: string) => void;
  setAccentHex: (hexNum: number) => void;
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
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.38, metalness: 0.85 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.86 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 });

  const makeGlovedHand = (isLeft: boolean): THREE.Group => {
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.078, 0.32), gloveMat);
    arm.position.set(0, -0.02, 0.14);
    g.add(arm);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.016, 0.22), accentMat);
    stripe.position.set(0, 0.012, 0.12);
    g.add(stripe);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.05, 0.084), plateMat);
    knuckle.position.set(isLeft ? 0.005 : -0.005, 0.02, -0.01);
    g.add(knuckle);
    return g;
  };

  let minigunBarrels: THREE.Group | null = null;

  const buildSpriteWeaponView = (weaponId: FpsWeaponId): THREE.Group => {
    const g = new THREE.Group();
    const spec = FPS_WEAPONS[weaponId];
    const tex = getWeaponCutoutTexture(weaponId);

    const isPistol = spec.category === 'pistol';
    const isGrenade = Boolean(spec.isGrenade);
    const isKnife = Boolean(spec.isMelee);
    const isSniper = spec.category === 'sniper';
    const isLmg = spec.category === 'lmg';
    const isExplosive = weaponId === 'rpg7';

    const len = isGrenade
      ? 0.24
      : isKnife
      ? 0.36
      : isPistol
      ? 0.34
      : isSniper
      ? 0.92
      : isLmg || isExplosive
      ? 0.82
      : spec.category === 'smg'
      ? 0.52
      : 0.68;

    const h = isGrenade ? 0.22 : isKnife ? 0.18 : isPistol ? 0.22 : 0.32;

    const cardMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.25,
    });

    // Multi-slice layered sprite cutout panels so the 2D weapon sprite has crisp 3D depth in FPS view
    const offsets = [-0.014, 0, 0.014];
    for (const dx of offsets) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, h), cardMat);
      plane.rotation.y = -Math.PI / 2; // Barrel (-X) faces forward (-Z)
      plane.position.set(dx, 0.01, isPistol || isGrenade ? -0.18 : -0.26);
      g.add(plane);
    }

    // Top skin-tinted tactical sight rail so weapon skin presets customize every gun
    if (!isGrenade && !isKnife) {
      const railTrim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, len * 0.36), skinMat);
      railTrim.position.set(0, h * 0.24, isPistol ? -0.17 : -0.24);
      g.add(railTrim);
    }

    if (weaponId === 'death_machine') {
      const spinGroup = new THREE.Group();
      spinGroup.position.set(0, -0.02, -0.58);
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), steelMat);
        br.rotation.x = Math.PI / 2;
        br.position.set(Math.cos(ang) * 0.036, Math.sin(ang) * 0.036, 0);
        spinGroup.add(br);
      }
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.024, 12), goldTrimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0, -0.08);
      spinGroup.add(collar);
      g.add(spinGroup);
      minigunBarrels = spinGroup;
    }

    if (isKnife) {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.08, -0.09, 0.02);
      g.add(rHand);
      const lHand = makeGlovedHand(true);
      lHand.position.set(-0.22, -0.1, -0.05);
      lHand.rotation.y = -0.35;
      g.add(lHand);
    } else if (isPistol || isGrenade) {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.02, -0.08, 0.05);
      g.add(rHand);
    } else {
      const rHand = makeGlovedHand(false);
      rHand.position.set(0.04, -0.1, 0.06);
      g.add(rHand);
      const lHand = makeGlovedHand(true);
      lHand.position.set(-0.08, -0.08, -0.26);
      lHand.rotation.y = -0.32;
      g.add(lHand);
    }

    return g;
  };

  const allWeaponIds = Object.keys(FPS_WEAPONS) as FpsWeaponId[];
  const models = {} as Record<FpsWeaponId, THREE.Group>;
  for (const id of allWeaponIds) {
    models[id] = buildSpriteWeaponView(id);
    models[id].visible = id === 'm416';
    root.add(models[id]);
  }

  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), flashMat);
  muzzleFlash.position.set(0, 0.025, -0.78);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  return {
    root,
    models,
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
  };
}

export function buildHeldGunMesh3D(weaponId: FpsWeaponId, skinHex: string): THREE.Group {
  const g = new THREE.Group();
  const spec = FPS_WEAPONS[weaponId];
  const tex = getWeaponCutoutTexture(weaponId);

  const isPistol = spec.category === 'pistol';
  const isKnife = Boolean(spec.isMelee);
  const isGrenade = Boolean(spec.isGrenade);
  const len = isGrenade
    ? 0.28
    : isKnife
    ? 0.44
    : isPistol
    ? 0.42
    : spec.category === 'sniper'
    ? 1.15
    : spec.category === 'lmg' || weaponId === 'rpg7'
    ? 1.02
    : spec.category === 'smg'
    ? 0.64
    : 0.86;
  const h = isGrenade ? 0.26 : isKnife ? 0.22 : isPistol ? 0.28 : 0.42;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
    roughness: 0.45,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex),
    roughness: 0.3,
    metalness: 0.72,
  });

  // In third-person right arm pivot, +Z is forward! Rotate LEFT (-X) sprite by +PI/2 so it points along +Z.
  for (const dx of [-0.015, 0.015]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, h), mat);
    panel.rotation.y = Math.PI / 2;
    panel.position.set(dx, -0.58, len * 0.34);
    g.add(panel);
  }

  if (!isGrenade && !isKnife) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, len * 0.35), skinMat);
    trim.position.set(0, -0.58 + h * 0.25, len * 0.34);
    g.add(trim);
  }

  return g;
}
