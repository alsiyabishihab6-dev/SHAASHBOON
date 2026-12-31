import * as THREE from 'three';
import { CharacterDef, FpsCharacterCosmetics, FpsDanceId, FpsWeaponId } from '../types';
import { getCharacterHeadTexture3D, getMinecraftCharacterTextures3D } from './textures3d';
import { buildHeldGunMesh3D } from './weapons3d';

export interface RobloxRig3D {
  root: THREE.Group;
  headMesh: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  torsoGroup: THREE.Group;
  hitMeshes: THREE.Mesh[];
  headHitMeshes: THREE.Mesh[];
  walkPhase: number;
  flashTimer: number;
  setHeldWeapon: (weaponId: FpsWeaponId, skinHex: string) => void;
  setCosmetics: (cosmetics?: FpsCharacterCosmetics) => void;
  dispose: () => void;
}

/**
 * Builds a stylized 3D hero character (Roblox blocky hero OR full 6-face UV Minecraft character
 * when `ch.isMinecraftSkin` is true). Feet rest squarely on y = 0.
 */
export function buildRobloxCharacterRig3D(
  ch: CharacterDef,
  isEnemy = false,
  weaponId: FpsWeaponId = 'm416',
  skinHex = '#facc15'
): RobloxRig3D {
  const root = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const headHitMeshes: THREE.Mesh[] = [];
  const disposableMaterials: THREE.Material[] = [];

  // Ground shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.35,
  });
  disposableMaterials.push(shadowMat);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.52, 16), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  let headMesh: THREE.Mesh;
  let leftArmPivot: THREE.Group;
  let rightArmPivot: THREE.Group;
  let leftLegPivot: THREE.Group;
  let rightLegPivot: THREE.Group;
  let torsoGroup: THREE.Group;

  if (ch.isMinecraftSkin) {
    const mcPack = getMinecraftCharacterTextures3D(ch);
    const makeFaceMats = (
      textures: THREE.CanvasTexture[],
      opts?: { alphaCutout?: boolean }
    ): THREE.MeshStandardMaterial[] =>
      textures.map((map) => {
        const m = new THREE.MeshStandardMaterial({
          map,
          roughness: 0.65,
          metalness: 0.04,
          ...(opts?.alphaCutout
            ? { alphaTest: 0.25, side: THREE.DoubleSide }
            : {}),
        });
        disposableMaterials.push(m);
        return m;
      });

    // Legs (hip at y = 0.78 -> box 0.36x0.78x0.36 centered at -0.39 -> bottom at 0!)
    const makeMcLeg = (xOffset: number, textures: THREE.CanvasTexture[]): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(xOffset, 0.78, 0);
      const legMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.78, 0.36),
        makeFaceMats(textures)
      );
      legMesh.position.y = -0.39;
      legMesh.castShadow = true;
      hip.add(legMesh);
      hitMeshes.push(legMesh);
      return hip;
    };

    // -X is character's right side when facing +Z
    leftLegPivot = makeMcLeg(-0.2, mcPack.rightLeg);
    rightLegPivot = makeMcLeg(0.2, mcPack.leftLeg);
    root.add(leftLegPivot, rightLegPivot);

    // Torso (y = 0.78 .. 1.62)
    torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.2, 0);
    const torsoMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.84, 0.4),
      makeFaceMats(mcPack.torso)
    );
    torsoMesh.castShadow = true;
    torsoGroup.add(torsoMesh);
    hitMeshes.push(torsoMesh);
    root.add(torsoGroup);

    // Arms (-X = Character Right Arm, +X = Character Left Arm)
    const makeMcArm = (xOffset: number, textures: THREE.CanvasTexture[]): THREE.Group => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOffset, 1.54, 0);
      const armMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.78, 0.34),
        makeFaceMats(textures)
      );
      armMesh.position.y = -0.32;
      armMesh.castShadow = true;
      shoulder.add(armMesh);
      hitMeshes.push(armMesh);
      return shoulder;
    };

    leftArmPivot = makeMcArm(-0.57, mcPack.rightArm);
    rightArmPivot = makeMcArm(0.57, mcPack.leftArm);
    root.add(leftArmPivot, rightArmPivot);

    // Head + Outer Hat Layer
    headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.68, 0.68),
      makeFaceMats(mcPack.head)
    );
    headMesh.position.set(0, 1.98, 0);
    headMesh.castShadow = true;
    const hatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.75, 0.75),
      makeFaceMats(mcPack.headHat, { alphaCutout: true })
    );
    headMesh.add(hatMesh);
    root.add(headMesh);
    hitMeshes.push(headMesh);
    headHitMeshes.push(headMesh);
  } else {
    const shirtMat = new THREE.MeshStandardMaterial({
      color: ch.primaryColor,
      roughness: 0.52,
      metalness: 0.12,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: ch.secondaryColor,
      roughness: 0.65,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: isEnemy ? 0xef4444 : ch.accentColor,
      emissive: isEnemy ? 0x991b1b : ch.accentColor,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.35,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: ch.skinColor,
      roughness: 0.62,
      metalness: 0.05,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.72,
      metalness: 0.15,
    });
    disposableMaterials.push(shirtMat, pantsMat, accentMat, skinMat, shoeMat);

    // Legs (hip at y = 0.78 -> foot bottom at 0)
    const makeLeg = (xOffset: number): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(xOffset, 0.78, 0);

      const legGeo = new THREE.BoxGeometry(0.34, 0.64, 0.36);
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.32;
      leg.castShadow = true;
      hip.add(leg);
      hitMeshes.push(leg);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.17, 0.43), shoeMat);
      boot.position.set(0, -0.7, 0.03);
      boot.castShadow = true;
      hip.add(boot);
      hitMeshes.push(boot);

      const bootCuff = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.4), accentMat);
      bootCuff.position.set(0, -0.61, 0.02);
      hip.add(bootCuff);

      return hip;
    };

    leftLegPivot = makeLeg(-0.2);
    rightLegPivot = makeLeg(0.2);
    root.add(leftLegPivot, rightLegPivot);

    // Torso (from y = 0.78 to 1.62) + Tactical Vest & Backpack depth
    torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.2, 0);

    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.84, 0.44), shirtMat);
    torsoMesh.castShadow = true;
    torsoGroup.add(torsoMesh);
    hitMeshes.push(torsoMesh);

    const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.48), shoeMat);
    vestFront.position.y = 0.08;
    torsoGroup.add(vestFront);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.16), shoeMat);
    backpack.position.set(0, 0.08, -0.28);
    torsoGroup.add(backpack);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.49), shoeMat);
    belt.position.y = -0.32;
    torsoGroup.add(belt);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.5), accentMat);
    badge.position.y = 0.12;
    torsoGroup.add(badge);

    root.add(torsoGroup);

    // Arms with Shoulder Pauldrons
    const makeArm = (xOffset: number): THREE.Group => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOffset, 1.54, 0);

      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.38), shoeMat);
      pauldron.position.y = -0.02;
      shoulder.add(pauldron);

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.46, 0.32), shirtMat);
      sleeve.position.y = -0.22;
      sleeve.castShadow = true;
      shoulder.add(sleeve);
      hitMeshes.push(sleeve);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.3), skinMat);
      hand.position.y = -0.58;
      shoulder.add(hand);
      hitMeshes.push(hand);

      return shoulder;
    };

    leftArmPivot = makeArm(-0.58);
    rightArmPivot = makeArm(0.58);
    root.add(leftArmPivot, rightArmPivot);

    // Blocky Roblox Head with Portrait Photo mapped onto the front (+Z) face + Brow Visor Accent!
    const faceTex = getCharacterHeadTexture3D(ch);
    const sideMat = new THREE.MeshStandardMaterial({
      color: ch.outfitStyle === 'cat' ? 0xd6d3d1 : ch.skinColor,
      roughness: 0.58,
    });
    const topHairMat = new THREE.MeshStandardMaterial({
      color: ch.outfitStyle === 'hijab' ? ch.primaryColor : ch.accentColor,
      roughness: 0.45,
    });
    const frontPortraitMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.42,
      metalness: 0.05,
    });
    disposableMaterials.push(sideMat, topHairMat, frontPortraitMat);

    const headMaterials = [sideMat, sideMat, topHairMat, sideMat, frontPortraitMat, topHairMat];
    headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), headMaterials);
    headMesh.position.set(0, 1.98, 0);
    headMesh.castShadow = true;

    const visorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.7), accentMat);
    visorTrim.position.set(0, 0.28, 0.01);
    headMesh.add(visorTrim);

    root.add(headMesh);
    hitMeshes.push(headMesh);
    headHitMeshes.push(headMesh);

    if (ch.outfitStyle === 'cat') {
      const earGeo = new THREE.ConeGeometry(0.12, 0.22, 4);
      const earL = new THREE.Mesh(earGeo, topHairMat);
      earL.position.set(-0.2, 2.4, 0);
      const earR = new THREE.Mesh(earGeo, topHairMat);
      earR.position.set(0.2, 2.4, 0);
      root.add(earL, earR);
    }

    // Ultra-Legendary Lv.100+ Aura, Shoulder Energy Wings, and Floating Halo Crown
    if ((ch.fpsUnlockLevel ?? 0) >= 100 || (ch.mythicTier ?? 0) > 0) {
      const mythicMat = new THREE.MeshStandardMaterial({
        color: ch.accentColor,
        emissive: ch.accentColor,
        emissiveIntensity: 1.25,
        roughness: 0.2,
        metalness: 0.8,
      });
      disposableMaterials.push(mythicMat);

      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 22), mythicMat);
      haloRing.rotation.x = Math.PI / 2;
      haloRing.position.set(0, 2.52, 0);
      root.add(haloRing);

      const groundAura = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.84, 24), mythicMat);
      groundAura.rotation.x = -Math.PI / 2;
      groundAura.position.y = 0.03;
      root.add(groundAura);

      for (const side of [-1, 1]) {
        const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.06), mythicMat);
        wingBlade.position.set(side * 0.56, 0.18, -0.34);
        wingBlade.rotation.z = side * 0.42;
        wingBlade.rotation.y = side * -0.25;
        torsoGroup.add(wingBlade);

        const upperFeather = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.05), mythicMat);
        upperFeather.position.set(side * 0.48, 0.42, -0.36);
        upperFeather.rotation.z = side * 0.65;
        torsoGroup.add(upperFeather);
      }
    }
  }

  let heldGunGroup: THREE.Group | null = buildHeldGunMesh3D(weaponId, skinHex);
  rightArmPivot.add(heldGunGroup);
  if (isEnemy) {
    rightArmPivot.rotation.x = -1.15;
  }

  let cosmeticGroupRoot: THREE.Group | null = null;
  let cosmeticHeadGroup: THREE.Group | null = null;
  let cosmeticTorsoGroup: THREE.Group | null = null;

  const applyCosmetics = (cosmetics?: FpsCharacterCosmetics) => {
    if (cosmeticGroupRoot) {
      root.remove(cosmeticGroupRoot);
      cosmeticGroupRoot.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose();
        }
      });
      cosmeticGroupRoot = null;
    }
    if (cosmeticHeadGroup) {
      headMesh.remove(cosmeticHeadGroup);
      cosmeticHeadGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose();
        }
      });
      cosmeticHeadGroup = null;
    }
    if (cosmeticTorsoGroup) {
      torsoGroup.remove(cosmeticTorsoGroup);
      cosmeticTorsoGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose();
        }
      });
      cosmeticTorsoGroup = null;
    }
    if (!cosmetics) return;

    const glow = Math.max(0.15, Math.min(1.5, cosmetics.glowIntensity ?? 0.65));
    const visorMat = new THREE.MeshStandardMaterial({
      color: cosmetics.visorColor || '#38bdf8',
      emissive: cosmetics.visorColor || '#38bdf8',
      emissiveIntensity: glow,
      roughness: 0.22,
      metalness: 0.75,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: cosmetics.auraColor || '#f59e0b',
      transparent: true,
      opacity: Math.min(0.85, 0.25 + glow * 0.45),
      side: THREE.DoubleSide,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: cosmetics.armorTint || '#1e293b',
      roughness: 0.35,
      metalness: 0.65,
    });

    cosmeticGroupRoot = new THREE.Group();
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 24), auraMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.025;
    cosmeticGroupRoot.add(auraRing);
    root.add(cosmeticGroupRoot);

    cosmeticHeadGroup = new THREE.Group();
    const goggleStrip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.08), visorMat);
    goggleStrip.position.set(0, 0.14, 0.33);
    cosmeticHeadGroup.add(goggleStrip);
    headMesh.add(cosmeticHeadGroup);

    cosmeticTorsoGroup = new THREE.Group();
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.46), armorMat);
      pauldron.position.set(side * 0.49, 0.34, 0);
      cosmeticTorsoGroup.add(pauldron);
    }
    const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), visorMat);
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.12, 0.23);
    cosmeticTorsoGroup.add(chestCore);
    torsoGroup.add(cosmeticTorsoGroup);
  };

  return {
    root,
    headMesh,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    torsoGroup,
    hitMeshes,
    headHitMeshes,
    walkPhase: Math.random() * Math.PI * 2,
    flashTimer: 0,
    setHeldWeapon: (nextWeapon: FpsWeaponId, nextSkin: string) => {
      if (heldGunGroup) {
        rightArmPivot.remove(heldGunGroup);
        heldGunGroup.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry?.dispose();
          }
        });
      }
      heldGunGroup = buildHeldGunMesh3D(nextWeapon, nextSkin);
      rightArmPivot.add(heldGunGroup);
    },
    setCosmetics: applyCosmetics,
    dispose: () => {
      applyCosmetics(undefined);
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
        }
      });
      for (const m of disposableMaterials) {
        m.dispose();
      }
    },
  };
}

export interface DanceSyncOptions {
  syncStartedAtMs?: number;
  nowMs?: number;
  partySlotIndex?: number;
  comedyMode?: boolean;
}

export interface DancePoseState {
  torsoPosY: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headPosY: number;
  headPosZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  leftArmX: number;
  leftArmY: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmY: number;
  rightArmZ: number;
  leftLegX: number;
  leftLegZ: number;
  rightLegX: number;
  rightLegZ: number;
  rootSpinDelta?: number;
}

const DANCE_BPM: Record<Exclude<FpsDanceId, 'none'>, number> = {
  victory_spin: 126,
  flame_groove: 132,
  moon_hop: 118,
  hero_salute: 112,
};

export function isSpinningDance(danceId?: FpsDanceId | null): boolean {
  return danceId === 'victory_spin';
}

export function evaluateDancePose(
  dance: Exclude<FpsDanceId, 'none'>,
  beatPhase: number,
  dt: number,
  comedyBoost = false
): DancePoseState {
  const w = beatPhase * Math.PI * 2;
  const half = beatPhase * Math.PI;

  const p: DancePoseState = {
    torsoPosY: 1.2,
    torsoRotX: 0,
    torsoRotY: 0,
    torsoRotZ: 0,
    headPosY: 1.98,
    headPosZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0,
    leftArmY: 0,
    leftArmZ: 0,
    rightArmX: 0,
    rightArmY: 0,
    rightArmZ: 0,
    leftLegX: 0,
    leftLegZ: 0,
    rightLegX: 0,
    rightLegZ: 0,
  };

  switch (dance) {
    case 'victory_spin':
      p.rootSpinDelta = dt * 3.9;
      p.leftArmX = -2.4 + Math.sin(w) * 0.35;
      p.rightArmX = -2.4 - Math.sin(w) * 0.35;
      p.leftLegX = Math.sin(w) * 0.25;
      p.rightLegX = -Math.sin(w) * 0.25;
      p.torsoPosY = 1.2 + Math.abs(Math.sin(w)) * 0.14;
      p.headPosY = 1.98 + Math.abs(Math.sin(w)) * 0.14;
      break;

    case 'flame_groove':
      p.leftArmZ = -0.5 - Math.abs(Math.sin(w)) * 0.72;
      p.rightArmZ = 0.5 + Math.abs(Math.cos(w)) * 0.72;
      p.leftArmX = Math.sin(w) * 0.65;
      p.rightArmX = -Math.sin(w) * 0.65;
      p.leftLegX = Math.sin(half) * 0.42;
      p.rightLegX = -Math.sin(half) * 0.42;
      p.torsoRotZ = Math.sin(w) * 0.14;
      p.torsoPosY = 1.18 + Math.abs(Math.cos(w)) * 0.08;
      break;

    case 'moon_hop': {
      const b = Math.abs(Math.sin(w * 0.65));
      p.torsoPosY = 1.2 + b * 0.22;
      p.headPosY = 1.98 + b * 0.22;
      p.leftLegX = -b * 0.5;
      p.rightLegX = b * 0.38;
      p.leftArmX = -0.95 + Math.sin(w) * 0.55;
      p.rightArmX = -0.95 - Math.sin(w) * 0.55;
      break;
    }

    case 'hero_salute':
      p.rightArmX = -1.72;
      p.rightArmZ = 0.36;
      p.leftArmX = 0.14;
      p.torsoPosY = 1.2 + Math.sin(half) * 0.03;
      p.headRotX = Math.sin(half) * 0.06;
      break;

  }

  if (comedyBoost) {
    p.torsoRotZ += Math.sin(w * 2) * 0.1;
  }

  return p;
}

export function animateRobloxRig3D(
  rig: RobloxRig3D,
  dt: number,
  moveSpeed: number,
  isAiming: boolean,
  dance: FpsDanceId = 'none',
  isSliding = false,
  reloadProgress = 0,
  isDead = false,
  syncOpts?: DanceSyncOptions
): void {
  if (rig.flashTimer > 0) {
    rig.flashTimer = Math.max(0, rig.flashTimer - dt);
  }

  if (isDead) {
    rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, 0, 12, dt);
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, 0, 12, dt);
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, -1.35, 10, dt);
    rig.torsoGroup.position.y = THREE.MathUtils.damp(rig.torsoGroup.position.y, 0.36, 10, dt);
    rig.headMesh.position.y = THREE.MathUtils.damp(rig.headMesh.position.y, 0.56, 10, dt);
    rig.headMesh.position.z = THREE.MathUtils.damp(rig.headMesh.position.z, -0.62, 10, dt);
    rig.headMesh.rotation.set(0, 0, 0);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, -0.32, 10, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, -0.18, 10, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, -0.78, 10, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, -0.92, 10, dt);
    return;
  }

  if (dance !== 'none' && moveSpeed < 0.35 && !isSliding) {
    const beatsPerSec = (DANCE_BPM[dance] ?? 120) / 60;
    let beatPhase: number;
    if (syncOpts?.syncStartedAtMs && syncOpts.syncStartedAtMs > 0) {
      const nowMs = syncOpts.nowMs ?? Date.now();
      beatPhase = Math.max(0, (nowMs - syncOpts.syncStartedAtMs) / 1000) * beatsPerSec;
    } else {
      rig.walkPhase += dt * beatsPerSec;
      beatPhase = rig.walkPhase;
    }

    const pose = evaluateDancePose(dance, beatPhase, dt, syncOpts?.comedyMode);
    if (pose.rootSpinDelta) {
      rig.root.rotation.y += pose.rootSpinDelta;
    }
    rig.torsoGroup.position.y = pose.torsoPosY;
    rig.torsoGroup.rotation.set(pose.torsoRotX, pose.torsoRotY, pose.torsoRotZ);
    rig.headMesh.position.set(0, pose.headPosY, pose.headPosZ);
    rig.headMesh.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
    rig.leftArmPivot.rotation.set(pose.leftArmX, pose.leftArmY, pose.leftArmZ);
    rig.rightArmPivot.rotation.set(pose.rightArmX, pose.rightArmY, pose.rightArmZ);
    rig.leftLegPivot.rotation.set(pose.leftLegX, 0, pose.leftLegZ);
    rig.rightLegPivot.rotation.set(pose.rightLegX, 0, pose.rightLegZ);
    return;
  }

  rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, 0, 12, dt);
  rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, 0, 12, dt);
  rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, 0, 10, dt);
  rig.headMesh.position.z = THREE.MathUtils.damp(rig.headMesh.position.z, 0, 12, dt);
  rig.headMesh.rotation.x = THREE.MathUtils.damp(rig.headMesh.rotation.x, 0, 12, dt);
  rig.headMesh.rotation.y = THREE.MathUtils.damp(rig.headMesh.rotation.y, 0, 12, dt);
  rig.headMesh.rotation.z = THREE.MathUtils.damp(rig.headMesh.rotation.z, 0, 12, dt);
  rig.leftArmPivot.rotation.y = THREE.MathUtils.damp(rig.leftArmPivot.rotation.y, 0, 12, dt);
  rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, 0, 10, dt);
  rig.rightArmPivot.rotation.y = THREE.MathUtils.damp(rig.rightArmPivot.rotation.y, 0, 12, dt);
  rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, 0, 10, dt);
  rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0, 12, dt);
  rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, 0, 12, dt);

  if (isSliding) {
    rig.torsoGroup.position.y = THREE.MathUtils.damp(rig.torsoGroup.position.y, 0.64, 16, dt);
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, 0.34, 16, dt);
    rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, -0.16, 16, dt);
    rig.headMesh.position.y = THREE.MathUtils.damp(rig.headMesh.position.y, 1.38, 16, dt);
    rig.headMesh.position.z = THREE.MathUtils.damp(rig.headMesh.position.z, 0.16, 16, dt);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, -1.48, 16, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0.52, 16, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, 0.95, 16, dt);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, -0.28, 16, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, -0.95, 16, dt);
    return;
  }

  rig.headMesh.position.y = 1.98;

  if (moveSpeed > 0.25) {
    rig.walkPhase += dt * Math.min(14, moveSpeed * 2.4);
    const s = Math.sin(rig.walkPhase);
    rig.leftLegPivot.rotation.x = s * 0.72;
    rig.rightLegPivot.rotation.x = -s * 0.72;
    rig.leftArmPivot.rotation.x = -s * 0.55;
    rig.rightArmPivot.rotation.x = isAiming ? -1.18 + s * 0.08 : s * 0.55;
    rig.torsoGroup.position.y = 1.2 + Math.abs(Math.cos(rig.walkPhase)) * 0.05;
  } else {
    rig.walkPhase += dt * 2.2;
    const breath = Math.sin(rig.walkPhase) * 0.02;
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0, 8, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0, 8, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, breath, 8, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightArmPivot.rotation.x,
      isAiming ? -1.18 : -breath,
      8,
      dt
    );
    rig.torsoGroup.position.y = 1.2 + breath * 0.4;
  }

  if (reloadProgress > 0 && reloadProgress < 1) {
    const phaseSin = Math.sin(reloadProgress * Math.PI);
    rig.rightArmPivot.rotation.x = -0.92 - phaseSin * 0.25;
    rig.rightArmPivot.rotation.z = 0.28 * phaseSin;
    rig.leftArmPivot.rotation.x = -1.25 - Math.sin(reloadProgress * Math.PI * 2) * 0.22;
    rig.leftArmPivot.rotation.z = -0.35 * phaseSin;
  }
}
