import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  BackroomsEntityId,
  BackroomsEntityProfile,
  MonsterAiState,
} from './dimensionsTypes';

export const MONSTER_CODEX: Record<BackroomsEntityId, BackroomsEntityProfile> = {
  bacteria_howler: {
    id: 'bacteria_howler',
    nameAr: 'البكتيريا الصارخة (Howler)',
    originNameEn: 'Bacteria / Howler (Kane Pixels & Canon)',
    dangerTierAr: 'خطر حرج · مطارد متشنج',
    archetype: 'twitch_stalker',
    heightMeters: 2.85,
    patrolSpeed: 2.4,
    chaseSpeed: 6.1,
    visionRange: 17,
    hearingRange: 21,
    behaviorSummaryAr:
      'كيان طويل وأسود يشبه أسلاكاً متشابكة؛ يتجول بارتعاش سريع ثم يطلق صرخة معدنية ويركض نحو الضوضاء.',
    weaknessAr: 'اكتم الميكروفون وابتعد خلف الجدران المتعرجة في Level 0 أو ألقِ بطة فخ لتضليله.',
    comedyTraitAr: 'يرتعش بشكل هستيري إذا اصطدم بصندوق أو انزلق على قشرة موز.',
    primaryHex: '#09090b',
    secondaryHex: '#27272a',
    eyeHex: '#fde047',
    sensitiveToMic: true,
    hasCustomFbxSlot: true,
  },
  smiler: {
    id: 'smiler',
    nameAr: 'المبتسم (Smiler)',
    originNameEn: 'Entity 3 — The Smiler',
    dangerTierAr: 'خطر مميت في الظلام',
    archetype: 'ambush_darkness',
    heightMeters: 2.25,
    patrolSpeed: 2.3,
    chaseSpeed: 6.0,
    visionRange: 18,
    hearingRange: 14,
    behaviorSummaryAr:
      'لا يظهر منه سوى ابتسامة عريضة بيضاء متوهجة وعينين لامعتين في الممرات المعتمة؛ ينجذب للظلام ويهرب من الضوء القوي.',
    weaknessAr: 'سلّط كشاف Bodycam أو العصا المضيئة عليه مباشرة فيتراجع مرتبكاً!',
    comedyTraitAr: 'يغطي ابتسامته بيديه ويرتعش لو وجهت له الكشاف فجأة.',
    primaryHex: '#020617',
    secondaryHex: '#1e293b',
    eyeHex: '#ffffff',
    prefersDark: true,
    fearsFlashlight: true,
    hasCustomFbxSlot: true,
  },
  partygoer: {
    id: 'partygoer',
    nameAr: 'رواد الحفل (Partygoer =))',
    originNameEn: 'Entity 67 — Partygoers',
    dangerTierAr: 'مخادع وخطير · "=)"',
    archetype: 'deceptive_lure',
    heightMeters: 2.05,
    patrolSpeed: 2.2,
    chaseSpeed: 5.5,
    visionRange: 16,
    hearingRange: 15,
    behaviorSummaryAr:
      'مخلوق أصفر يحمل بالوناً ويرسم "=)" على وجهه؛ يتظاهر بالود والرقص لاستدراجك أولاً ثم يهاجم بسرعة!',
    weaknessAr: 'لا تقترب عندما يلوّح ويرقص لك؛ اهرب فور تغير إيقاعه إلى المطاردة.',
    comedyTraitAr: 'قد ينسى المطاردة ويرقص Scuba مع البالون أو يصفع وحشاً آخر أثناء الجري!',
    primaryHex: '#eab308',
    secondaryHex: '#ca8a04',
    eyeHex: '#991b1b',
    hasCustomFbxSlot: true,
  },
  skin_stealer: {
    id: 'skin_stealer',
    nameAr: 'سارق الجلود (Skin-Stealer)',
    originNameEn: 'Entity 10 — Skin-Stealer',
    dangerTierAr: 'خطر عالٍ · متسلل ومقلد',
    archetype: 'mimic_ambush',
    heightMeters: 2.2,
    patrolSpeed: 2.2,
    chaseSpeed: 5.6,
    visionRange: 16,
    hearingRange: 13,
    behaviorSummaryAr:
      'يتظاهر بالهدوء في البداية مقلداً وقفة البشر حتى يصبح على بعد أمتار قليلة ثم يكشف سرعته الحقيقية.',
    weaknessAr: 'الاختباء بالخزائن أو استخدام القنبلة الضوئية [G] عند اقترابه.',
    comedyTraitAr: 'يصفع أقرب كيان آخر إذا تصادما في ممر ضيق ثم يهرب كالمذنب.',
    primaryHex: '#d6d3d1',
    secondaryHex: '#78716c',
    eyeHex: '#f8fafc',
    hasCustomFbxSlot: true,
  },
  hound: {
    id: 'hound',
    nameAr: 'الكلب البشري (Hound)',
    originNameEn: 'Entity 8 — The Hound',
    dangerTierAr: 'خطر عالٍ · يتباطأ بالنظر المباشر',
    archetype: 'stare_sensitive',
    heightMeters: 1.4,
    patrolSpeed: 3.1,
    chaseSpeed: 6.3,
    visionRange: 16,
    hearingRange: 16,
    behaviorSummaryAr:
      'كائن يمشي على أربع بشعر أسود كثيف؛ سريع جداً لكنه يتجمد ويتردد إذا حدقت مباشرة في عينيه.',
    weaknessAr: 'انظر إليه مباشرة وأنت تتراجع للخلف ببطء أو ألقِ قنبلة ضوئية.',
    comedyTraitAr: 'يبدأ بالحك أو الدوران حول ذيله إن أصابته بطة مطاطية.',
    primaryHex: '#a8a29e',
    secondaryHex: '#18181b',
    eyeHex: '#ef4444',
    slowedByStare: true,
    hasCustomFbxSlot: true,
  },
  faceling: {
    id: 'faceling',
    nameAr: 'عديم الملامح (Faceling)',
    originNameEn: 'Entity 9 — Facelings',
    dangerTierAr: 'متوسط · محايد حتى يستفز',
    archetype: 'neutral_snap',
    heightMeters: 1.92,
    patrolSpeed: 2.0,
    chaseSpeed: 5.2,
    visionRange: 14,
    hearingRange: 11,
    behaviorSummaryAr:
      'يرتدي ملابس مكتبية أو يومية بوجه أملس تماماً بلا عينين ولا فم؛ يتركك وشأنك غالباً حتى تزاحمه أو تضيئه بقوة!',
    weaknessAr: 'أبقِ مسافة آمنة ولا تلتصق به أثناء مروره في المكاتب.',
    comedyTraitAr: 'يحدق بك بوجهه الفارغ ثم يؤدي حركة التصفيق الساخر إن سقطت على قشرة موز.',
    primaryHex: '#e7e5e4',
    secondaryHex: '#1e293b',
    eyeHex: '#cbd5e1',
    hasCustomFbxSlot: true,
  },
  clump: {
    id: 'clump',
    nameAr: 'كتلة الأذرع (The Clump)',
    originNameEn: 'Entity 5 — The Clump',
    dangerTierAr: 'خطر حرج · كمين فتحات التهوية',
    archetype: 'vent_ambusher',
    heightMeters: 1.6,
    patrolSpeed: 3.0,
    chaseSpeed: 5.9,
    visionRange: 14,
    hearingRange: 14,
    behaviorSummaryAr:
      'كتلة فوضوية من الأذرع الممدودة تتسلل قرب فتحات التهوية والزوايا الضيقة لخطف من يقترب.',
    weaknessAr: 'تجنب الزوايا المظلمة في Level 2 وLevel 3 وافحص الكاميرات [Q] أولاً.',
    comedyTraitAr: 'تتشابك أذرعه ببعضها أحياناً فيتدحرج في الممر!',
    primaryHex: '#44403c',
    secondaryHex: '#292524',
    eyeHex: '#a3e635',
    hasCustomFbxSlot: true,
  },
  deathmoth: {
    id: 'deathmoth',
    nameAr: 'عثّة الموت (Deathmoth)',
    originNameEn: 'Entity 4 — Deathmoth',
    dangerTierAr: 'خطر متوسط · تنجذب للضوء',
    archetype: 'light_seeker',
    heightMeters: 1.9,
    patrolSpeed: 2.8,
    chaseSpeed: 5.6,
    visionRange: 18,
    hearingRange: 10,
    behaviorSummaryAr:
      'حشرة ضخمة ذات أجنحة مرفرفة تنجذب بقوة إلى كشافات اللاعبين والمصابيح المشتعلة.',
    weaknessAr: 'أطفئ كشاف Bodycam مؤقتاً أو ألقِ عصا ضوء Glowstick لإلهائها!',
    comedyTraitAr: 'تدور بهستيريا حول أي عصا ضوئية تُرمى على الأرض متجاهلة اللاعبين.',
    primaryHex: '#78350f',
    secondaryHex: '#f59e0b',
    eyeHex: '#fbbf24',
    hasCustomFbxSlot: true,
  },
  wretch: {
    id: 'wretch',
    nameAr: 'البائس الحساس للصوت (The Wretch)',
    originNameEn: 'Entity 15 — The Wretch (Insanity)',
    dangerTierAr: 'خطر قصوى · يندفع نحو الميكروفون والركض',
    archetype: 'sound_frenzy',
    heightMeters: 2.0,
    patrolSpeed: 2.1,
    chaseSpeed: 6.4,
    visionRange: 9,
    hearingRange: 27,
    behaviorSummaryAr:
      'كائن قرمزي نحيل أضعف بصره الجنون لكنه يسمع صوت الميكروفون الحقيقي وخطوات الجري والبطات من مسافات بعيدة.',
    weaknessAr: 'الانحناء [C] أو كتم الميكروفون، واستخدام البطة المطاطية لتوجيهه بعيداً.',
    comedyTraitAr: 'يتجمد محاولاً تحديد مصدر ضحكتك في المايك ثم يتعثر.',
    primaryHex: '#7f1d1d',
    secondaryHex: '#450a0a',
    eyeHex: '#fb923c',
    sensitiveToMic: true,
    hasCustomFbxSlot: true,
  },
  run_warden: {
    id: 'run_warden',
    nameAr: 'حارس الطوارئ الأحمر (Level ! Warden)',
    originNameEn: 'Level ! Horde Warden',
    dangerTierAr: 'خطر أقصى · حارس مطاردة Level !',
    archetype: 'relentless_horde',
    heightMeters: 3.15,
    patrolSpeed: 3.0,
    chaseSpeed: 6.5,
    visionRange: 22,
    hearingRange: 22,
    behaviorSummaryAr:
      'كائن ضخم متوهج بأحمر الطوارئ يقود المطاردات العنيفة في Level ! وغرفة العقاب YOU CHEATED.',
    weaknessAr: 'الركض الذكي عبر العقبات والقنابل الضوئية [G] وتفعيل الخروج السريع.',
    comedyTraitAr: 'يضع بطة طوارئ صغيرة على كتفه ويصفع الكيانات التي تسد طريقه!',
    primaryHex: '#450a0a',
    secondaryHex: '#dc2626',
    eyeHex: '#fef08a',
    prefersDark: true,
    sensitiveToMic: true,
    hasCustomFbxSlot: true,
  },
};

export const ENTITY_CODEX = MONSTER_CODEX;
export const MONSTER_CODEX_LIST: BackroomsEntityProfile[] = Object.values(MONSTER_CODEX);

export interface MonsterCombatSpec {
  attackRange: number;
  attackDamage: number;
  windupSec: number;
  cooldownSec: number;
  fovCos: number;
}

export const MONSTER_COMBAT_SPECS: Record<BackroomsEntityId, MonsterCombatSpec> = {
  bacteria_howler: { attackRange: 2.15, attackDamage: 24, windupSec: 0.44, cooldownSec: 1.35, fovCos: 0.1 },
  smiler: { attackRange: 2.05, attackDamage: 28, windupSec: 0.4, cooldownSec: 1.35, fovCos: -0.1 },
  partygoer: { attackRange: 2.0, attackDamage: 22, windupSec: 0.5, cooldownSec: 1.4, fovCos: 0.15 },
  skin_stealer: { attackRange: 2.0, attackDamage: 24, windupSec: 0.45, cooldownSec: 1.35, fovCos: 0.2 },
  hound: { attackRange: 1.9, attackDamage: 20, windupSec: 0.36, cooldownSec: 1.2, fovCos: 0.15 },
  faceling: { attackRange: 1.85, attackDamage: 16, windupSec: 0.52, cooldownSec: 1.5, fovCos: 0.25 },
  clump: { attackRange: 2.0, attackDamage: 22, windupSec: 0.38, cooldownSec: 1.25, fovCos: -0.15 },
  deathmoth: { attackRange: 1.95, attackDamage: 18, windupSec: 0.45, cooldownSec: 1.3, fovCos: 0.1 },
  wretch: { attackRange: 2.1, attackDamage: 26, windupSec: 0.42, cooldownSec: 1.3, fovCos: -0.5 },
  run_warden: { attackRange: 2.35, attackDamage: 32, windupSec: 0.52, cooldownSec: 1.45, fovCos: -0.25 },
};
export const ENTITY_COMBAT_SPECS = MONSTER_COMBAT_SPECS;

export interface MonsterMeshRig3D {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  propExtra?: THREE.Object3D;
  wingsGroup?: THREE.Group;
  fbxSlotGroup?: THREE.Group;
  dispose: () => void;
}

const optionalFbxProbeCache = new Map<string, boolean>();
const sharedFbxLoader = new FBXLoader();

/**
 * Real FBXLoader slot for optional external entity FBX meshes dropped in /public/assets/models/<id>.fbx.
 * Safely verifies availability without polluting console if no external FBX pack exists.
 */
export async function tryAttachOptionalFbxEntityMesh(
  id: BackroomsEntityId,
  rig: MonsterMeshRig3D
): Promise<boolean> {
  const url = `/assets/models/${id}.fbx`;
  if (optionalFbxProbeCache.get(url) === false) return false;
  try {
    const headRes = await fetch(url, { method: 'HEAD' });
    if (!headRes.ok) {
      optionalFbxProbeCache.set(url, false);
      return false;
    }
    optionalFbxProbeCache.set(url, true);
    const fbxObj = await sharedFbxLoader.loadAsync(url);
    fbxObj.scale.setScalar(0.01);
    rig.body.visible = false;
    rig.head.visible = false;
    rig.leftArm.visible = false;
    rig.rightArm.visible = false;
    rig.leftLeg.visible = false;
    rig.rightLeg.visible = false;
    rig.fbxSlotGroup?.clear();
    rig.fbxSlotGroup?.add(fbxObj);
    return true;
  } catch {
    optionalFbxProbeCache.set(url, false);
    return false;
  }
}

export function buildDimensionMonsterMesh3D(id: BackroomsEntityId): MonsterMeshRig3D {
  const prof = MONSTER_CODEX[id];
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const shadowGeo = new THREE.CircleGeometry(id === 'run_warden' || id === 'clump' ? 0.9 : 0.62, 18);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  geos.push(shadowGeo);
  mats.push(shadowMat);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  const mkBox = (w: number, h: number, d: number, hex: string, emissiveHex?: string, emInt = 0.9) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geos.push(g);
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness: 0.64,
      metalness: 0.16,
      ...(emissiveHex ? { emissive: new THREE.Color(emissiveHex), emissiveIntensity: emInt } : {}),
    });
    mats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  };

  const body = new THREE.Group();
  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const fbxSlotGroup = new THREE.Group();
  let propExtra: THREE.Object3D | undefined;
  let wingsGroup: THREE.Group | undefined;

  if (id === 'smiler') {
    // Translucent dark haze body + floating glowing white crescent eyes & wide toothy grin!
    const core = mkBox(0.55, 1.3, 0.35, '#020617');
    core.position.y = 1.2;
    body.add(core);
    head.position.set(0, 1.95, 0);
    const mask = mkBox(0.62, 0.6, 0.48, '#020617');
    const eyeL = mkBox(0.14, 0.14, 0.06, '#ffffff', '#ffffff', 1.8);
    eyeL.position.set(-0.15, 0.12, 0.26);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.15;
    // Iconic Smiler wide crescent teeth
    for (let t = -3; t <= 3; t += 1) {
      const tooth = mkBox(0.06, 0.08, 0.05, '#ffffff', '#ffffff', 1.9);
      tooth.position.set(t * 0.065, -0.14 + Math.abs(t) * 0.025, 0.26);
      head.add(tooth);
    }
    head.add(mask, eyeL, eyeR);
    leftArm.position.set(-0.36, 1.5, 0);
    leftArm.add(mkBox(0.12, 0.72, 0.12, '#09090b')).position.set(0, -0.32, 0);
    rightArm.position.set(0.36, 1.5, 0);
    rightArm.add(mkBox(0.12, 0.72, 0.12, '#09090b')).position.set(0, -0.32, 0);
    leftLeg.position.set(-0.16, 0.62, 0);
    leftLeg.add(mkBox(0.14, 0.6, 0.14, '#09090b')).position.set(0, -0.3, 0);
    rightLeg.position.set(0.16, 0.62, 0);
    rightLeg.add(mkBox(0.14, 0.6, 0.14, '#09090b')).position.set(0, -0.3, 0);
  } else if (id === 'bacteria_howler') {
    // Tall jet-black spindly tangled wire Bacteria entity matching Images 4 & 6
    const jet = '#050507';
    const wireCol = '#141418';
    const spine = mkBox(0.11, 1.25, 0.11, jet);
    spine.position.y = 1.48;
    const crossBar = mkBox(0.86, 0.09, 0.11, jet);
    crossBar.position.set(0, 1.98, 0);
    crossBar.rotation.z = 0.09;
    const tendrilA = mkBox(0.06, 0.92, 0.06, wireCol);
    tendrilA.position.set(-0.16, 1.42, 0.06);
    tendrilA.rotation.z = 0.18;
    const tendrilB = mkBox(0.06, 0.85, 0.06, wireCol);
    tendrilB.position.set(0.18, 1.38, -0.05);
    tendrilB.rotation.z = -0.22;
    body.add(spine, crossBar, tendrilA, tendrilB);

    head.position.set(0, 2.26, 0.04);
    const camHead = mkBox(0.28, 0.34, 0.24, jet);
    const sideLoop = mkBox(0.42, 0.08, 0.08, wireCol);
    sideLoop.position.set(0, 0.14, 0);
    sideLoop.rotation.z = -0.18;
    const lensSlit = mkBox(0.16, 0.04, 0.04, '#52525b');
    lensSlit.position.set(0, 0.02, 0.13);
    head.add(camHead, sideLoop, lensSlit);

    leftArm.position.set(-0.42, 1.96, 0);
    const upperL = mkBox(0.07, 0.72, 0.07, jet);
    upperL.position.set(-0.08, -0.32, 0.04);
    upperL.rotation.z = -0.22;
    const lowerL = mkBox(0.055, 0.74, 0.055, jet);
    lowerL.position.set(-0.22, -0.96, 0.08);
    lowerL.rotation.z = 0.18;
    leftArm.add(upperL, lowerL);

    rightArm.position.set(0.42, 1.96, 0);
    const upperR = mkBox(0.07, 0.72, 0.07, jet);
    upperR.position.set(0.08, -0.32, 0.04);
    upperR.rotation.z = 0.22;
    const lowerR = mkBox(0.055, 0.74, 0.055, jet);
    lowerR.position.set(0.22, -0.96, 0.08);
    lowerR.rotation.z = -0.18;
    rightArm.add(upperR, lowerR);

    leftLeg.position.set(-0.14, 0.96, 0);
    const legUpperL = mkBox(0.07, 0.96, 0.07, jet);
    legUpperL.position.y = -0.48;
    legUpperL.rotation.z = 0.05;
    leftLeg.add(legUpperL);

    rightLeg.position.set(0.14, 0.96, 0);
    const legUpperR = mkBox(0.07, 0.96, 0.07, jet);
    legUpperR.position.y = -0.48;
    legUpperR.rotation.z = -0.05;
    rightLeg.add(legUpperR);
    root.scale.setScalar(1.22);
  } else if (id === 'partygoer') {
    const torso = mkBox(0.72, 0.85, 0.44, prof.primaryHex);
    torso.position.y = 1.15;
    body.add(torso);
    head.position.set(0, 1.88, 0);
    const hBox = mkBox(0.62, 0.58, 0.54, prof.primaryHex);
    const eyeL = mkBox(0.09, 0.12, 0.06, prof.eyeHex, prof.eyeHex, 1.0);
    eyeL.position.set(-0.14, 0.08, 0.27);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    const smile = mkBox(0.32, 0.07, 0.06, prof.eyeHex, prof.eyeHex, 1.0);
    smile.position.set(0, -0.1, 0.27);
    head.add(hBox, eyeL, eyeR, smile);

    leftArm.position.set(-0.48, 1.48, 0);
    const armL = mkBox(0.22, 0.72, 0.22, prof.secondaryHex);
    armL.position.y = -0.32;
    leftArm.add(armL);
    rightArm.position.set(0.48, 1.48, 0);
    rightArm.add(armL.clone());
    // Iconic Balloon attached to right hand!
    const str = mkBox(0.04, 0.6, 0.04, '#f8fafc');
    str.position.set(0, -0.5, 0.18);
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xbe185d, emissiveIntensity: 0.45 })
    );
    balloon.position.set(0, -0.18, 0.24);
    geos.push(balloon.geometry);
    mats.push(balloon.material as THREE.Material);
    rightArm.add(str, balloon);
    propExtra = balloon;

    leftLeg.position.set(-0.18, 0.74, 0);
    const legL = mkBox(0.24, 0.74, 0.24, prof.secondaryHex);
    legL.position.y = -0.37;
    leftLeg.add(legL);
    rightLeg.position.set(0.18, 0.74, 0);
    rightLeg.add(legL.clone());
  } else if (id === 'clump') {
    // Cluster of multiple jutting limbs around dark biomass
    const core = mkBox(0.92, 0.88, 0.92, prof.primaryHex);
    core.position.y = 0.95;
    body.add(core);
    head.position.set(0, 1.42, 0.35);
    head.add(mkBox(0.42, 0.42, 0.42, prof.secondaryHex));
    const eye = mkBox(0.16, 0.12, 0.08, prof.eyeHex, prof.eyeHex, 1.2);
    eye.position.set(0, 0.05, 0.22);
    head.add(eye);
    leftArm.position.set(-0.55, 1.0, 0);
    const a1 = mkBox(0.2, 0.95, 0.2, prof.secondaryHex);
    a1.position.y = -0.35;
    const a2 = mkBox(0.18, 0.85, 0.18, prof.primaryHex);
    a2.position.set(-0.15, -0.25, 0.24);
    leftArm.add(a1, a2);
    rightArm.position.set(0.55, 1.0, 0);
    rightArm.add(a1.clone(), a2.clone());
    leftLeg.position.set(-0.26, 0.6, 0);
    leftLeg.add(mkBox(0.22, 0.6, 0.22, prof.primaryHex)).position.set(0, -0.3, 0);
    rightLeg.position.set(0.26, 0.6, 0);
    rightLeg.add(mkBox(0.22, 0.6, 0.22, prof.primaryHex)).position.set(0, -0.3, 0);
  } else if (id === 'deathmoth') {
    const torso = mkBox(0.42, 0.95, 0.42, prof.primaryHex);
    torso.position.y = 1.35;
    body.add(torso);
    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 1.5, -0.18);
    const wingL = mkBox(1.15, 0.9, 0.06, prof.secondaryHex, '#b45309', 0.4);
    wingL.position.x = -0.68;
    const wingR = wingL.clone();
    wingR.position.x = 0.68;
    wingsGroup.add(wingL, wingR);
    body.add(wingsGroup);
    head.position.set(0, 1.96, 0.12);
    head.add(mkBox(0.44, 0.4, 0.44, prof.primaryHex));
    const eyeL = mkBox(0.12, 0.12, 0.06, prof.eyeHex, prof.eyeHex, 1.5);
    eyeL.position.set(-0.11, 0.05, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    head.add(eyeL, eyeR);
    leftArm.position.set(-0.34, 1.52, 0);
    leftArm.add(mkBox(0.16, 0.56, 0.16, prof.primaryHex)).position.set(0, -0.25, 0);
    rightArm.position.set(0.34, 1.52, 0);
    rightArm.add(mkBox(0.16, 0.56, 0.16, prof.primaryHex)).position.set(0, -0.25, 0);
    leftLeg.position.set(-0.14, 0.88, 0);
    leftLeg.add(mkBox(0.14, 0.75, 0.14, prof.primaryHex)).position.set(0, -0.36, 0);
    rightLeg.position.set(0.14, 0.88, 0);
    rightLeg.add(mkBox(0.14, 0.75, 0.14, prof.primaryHex)).position.set(0, -0.36, 0);
  } else {
    // skin_stealer, hound, faceling, wretch, run_warden
    const scaleH =
      id === 'run_warden'
        ? 1.38
        : id === 'skin_stealer'
        ? 1.12
        : id === 'hound'
        ? 0.82
        : 1.0;

    const torso = mkBox(0.68, 0.8, 0.36, prof.primaryHex);
    torso.position.y = 1.12;
    body.add(torso);

    if (id === 'faceling') {
      const jacket = mkBox(0.72, 0.82, 0.38, prof.secondaryHex);
      jacket.position.y = 1.12;
      body.add(jacket);
    } else if (id === 'run_warden') {
      const shoulderL = mkBox(0.42, 0.34, 0.44, prof.secondaryHex, '#dc2626', 1.1);
      shoulderL.position.set(-0.52, 1.44, 0);
      const shoulderR = shoulderL.clone();
      shoulderR.position.x = 0.52;
      const miniDuck = mkBox(0.18, 0.18, 0.22, '#facc15', '#ca8a04', 0.8);
      miniDuck.position.set(0.52, 1.68, 0);
      body.add(shoulderL, shoulderR, miniDuck);
    }

    head.position.set(0, 1.82, 0);
    const headMesh = mkBox(0.5, 0.5, 0.5, id === 'faceling' ? '#f5f5f4' : prof.primaryHex);
    head.add(headMesh);
    if (id === 'hound') {
      // Shaggy black hair tufts
      const hair = mkBox(0.56, 0.26, 0.54, prof.secondaryHex);
      hair.position.set(0, 0.18, 0);
      head.add(hair);
    }
    if (id !== 'faceling') {
      const eyeL = mkBox(0.11, 0.09, 0.06, prof.eyeHex, prof.eyeHex, 1.2);
      eyeL.position.set(-0.12, 0.04, 0.26);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;
      head.add(eyeL, eyeR);
    }

    leftArm.position.set(-0.48, 1.44, 0);
    const armLen = id === 'skin_stealer' ? 0.92 : 0.72;
    const armL = mkBox(0.22, armLen, 0.22, prof.primaryHex);
    armL.position.y = -armLen * 0.45;
    leftArm.add(armL);
    rightArm.position.set(0.48, 1.44, 0);
    rightArm.add(armL.clone());

    leftLeg.position.set(-0.18, 0.74, 0);
    const legL = mkBox(0.24, 0.74, 0.24, id === 'faceling' ? prof.secondaryHex : prof.primaryHex);
    legL.position.y = -0.37;
    leftLeg.add(legL);
    rightLeg.position.set(0.18, 0.74, 0);
    rightLeg.add(legL.clone());

    root.scale.setScalar(scaleH);
    if (id === 'hound') {
      body.rotation.x = 0.55;
      head.position.set(0, 1.42, 0.42);
    }
  }

  root.add(body, head, leftArm, rightArm, leftLeg, rightLeg, fbxSlotGroup);

  const rig: MonsterMeshRig3D = {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    propExtra,
    wingsGroup,
    fbxSlotGroup,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };

  void tryAttachOptionalFbxEntityMesh(id, rig);
  return rig;
}

export function animateDimensionMonster3D(
  rig: MonsterMeshRig3D,
  id: BackroomsEntityId,
  t: number,
  speed: number,
  state: MonsterAiState,
  dt = 0.016
): void {
  if (rig.wingsGroup) {
    rig.wingsGroup.rotation.y = Math.sin(t * 16) * 0.45;
  }

  if (state === 'tripped') {
    rig.root.rotation.x = THREE.MathUtils.lerp(rig.root.rotation.x, -1.35, 0.25);
    rig.leftArm.rotation.x = -1.8;
    rig.rightArm.rotation.x = -1.8;
    return;
  }
  rig.root.rotation.x = THREE.MathUtils.lerp(rig.root.rotation.x, 0, 0.22);

  if (state === 'stunned') {
    rig.head.rotation.y = Math.sin(t * 14) * 0.45;
    rig.leftArm.rotation.x = -2.2;
    rig.rightArm.rotation.x = -2.2;
    return;
  }

  if (state === 'brawl') {
    // Slapstick monster-vs-monster slap fight!
    rig.leftArm.rotation.x = -1.6 + Math.sin(t * 22) * 0.9;
    rig.rightArm.rotation.x = -1.6 - Math.sin(t * 22) * 0.9;
    rig.head.rotation.z = Math.sin(t * 14) * 0.25;
    return;
  }

  if (state === 'windup') {
    rig.body.position.y = Math.sin(t * 22) * 0.05;
    rig.leftArm.rotation.x = -2.65;
    rig.rightArm.rotation.x = -2.65;
    rig.leftArm.rotation.z = -0.35;
    rig.rightArm.rotation.z = 0.35;
    rig.head.rotation.y = 0;
    return;
  }

  if (state === 'cooldown') {
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.75, 0.25);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.75, 0.25);
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    return;
  }

  if (state === 'dance' || state === 'lure') {
    const bounce = Math.abs(Math.sin(t * 7)) * 0.22;
    rig.body.position.y = bounce;
    rig.head.position.y = (id === 'bacteria_howler' ? 2.28 : 1.88) + bounce;
    rig.rightArm.rotation.x = -2.25;
    rig.rightArm.rotation.z = -0.45;
    rig.leftArm.rotation.x = -1.1 + Math.sin(t * 7) * 0.6;
    rig.leftArm.rotation.z = -0.45;
    rig.leftLeg.rotation.x = Math.sin(t * 7) * 0.4;
    rig.rightLeg.rotation.x = -Math.sin(t * 7) * 0.4;
    if (state === 'dance') rig.root.rotation.y += dt * 2.2;
    return;
  }

  rig.body.position.y = id === 'smiler' ? Math.sin(t * 3.5) * 0.14 : 0;
  rig.head.position.y =
    id === 'bacteria_howler'
      ? 2.28
      : id === 'hound'
      ? 1.42
      : id === 'clump'
      ? 1.42
      : 1.85;
  rig.head.rotation.z = id === 'bacteria_howler' ? Math.sin(t * 24) * 0.16 : 0;

  const stride =
    Math.min(1, speed / 4) *
    Math.sin(t * (state === 'chase' ? 12.5 : state === 'investigate' ? 8.5 : 6.2));
  rig.leftLeg.rotation.x = stride * 0.68;
  rig.rightLeg.rotation.x = -stride * 0.68;
  if (state === 'chase') {
    rig.leftArm.rotation.x = -1.35 + stride * 0.25;
    rig.rightArm.rotation.x = -1.35 - stride * 0.25;
  } else if (state === 'investigate') {
    rig.leftArm.rotation.x = -0.65 + stride * 0.35;
    rig.rightArm.rotation.x = -0.65 - stride * 0.35;
    rig.head.rotation.y = Math.sin(t * 4.5) * 0.55;
  } else {
    rig.leftArm.rotation.x = -stride * 0.55;
    rig.rightArm.rotation.x = stride * 0.55;
  }
  rig.leftArm.rotation.z = 0;
  rig.rightArm.rotation.z = 0;
  if (state !== 'investigate') {
    rig.head.rotation.y = Math.sin(t * 2.1) * 0.16;
  }
}
