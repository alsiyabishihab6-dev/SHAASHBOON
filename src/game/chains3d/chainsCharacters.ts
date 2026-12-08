import * as THREE from 'three';
import { ChainsAnimState, CharacterDef } from '../types';
import { getMinecraftCharacterTextures3D } from '../fps3d/textures3d';

export interface ChainsCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headMesh: THREE.Mesh;
  torsoGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  chainRingMesh: THREE.Mesh;
  nameTagSprite: THREE.Sprite | null;
  animPhase: number;
  setFirstPersonLocal: (isFpsLocal: boolean) => void;
  updateAnimation: (
    dt: number,
    animState: ChainsAnimState,
    horizSpeed: number,
    tensionRatio: number
  ) => void;
  dispose: () => void;
}

function createNameTagSprite(username: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 40, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(username.slice(0, 16), 128, 29);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, 2.7, 0);
  sprite.scale.set(1.9, 0.42, 1);
  return sprite;
}

export function buildChainsCharacterRig(
  ch: CharacterDef,
  username: string,
  showNameTag: boolean
): ChainsCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposableMaterials: THREE.Material[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableTex: THREE.Texture[] = [];

  // Subtle ground contact disc
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.32,
  });
  const shadowGeo = new THREE.CircleGeometry(0.46, 16);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
  disposableMaterials.push(shadowMat);
  disposableGeos.push(shadowGeo);

  let headMesh: THREE.Mesh;
  let torsoGroup: THREE.Group;
  let leftArmPivot: THREE.Group;
  let rightArmPivot: THREE.Group;
  let leftLegPivot: THREE.Group;
  let rightLegPivot: THREE.Group;

  if (ch.isMinecraftSkin) {
    const mcPack = getMinecraftCharacterTextures3D(ch);
    const makeFaceMats = (
      textures: THREE.CanvasTexture[],
      alphaCutout = false
    ): THREE.MeshStandardMaterial[] =>
      textures.map((map) => {
        const m = new THREE.MeshStandardMaterial({
          map,
          roughness: 0.65,
          metalness: 0.05,
          ...(alphaCutout ? { alphaTest: 0.25, side: THREE.DoubleSide } : {}),
        });
        disposableMaterials.push(m);
        return m;
      });

    const legGeo = new THREE.BoxGeometry(0.35, 0.76, 0.35);
    disposableGeos.push(legGeo);
    const makeLeg = (xOffset: number, textures: THREE.CanvasTexture[]): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(xOffset, 0.76, 0);
      const mesh = new THREE.Mesh(legGeo, makeFaceMats(textures));
      mesh.position.y = -0.38;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      hip.add(mesh);
      return hip;
    };

    leftLegPivot = makeLeg(-0.19, mcPack.rightLeg);
    rightLegPivot = makeLeg(0.19, mcPack.leftLeg);
    bodyGroup.add(leftLegPivot, rightLegPivot);

    torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.18, 0);
    const torsoGeo = new THREE.BoxGeometry(0.76, 0.82, 0.38);
    disposableGeos.push(torsoGeo);
    const torsoMesh = new THREE.Mesh(torsoGeo, makeFaceMats(mcPack.torso));
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torsoGroup.add(torsoMesh);
    bodyGroup.add(torsoGroup);

    const armGeo = new THREE.BoxGeometry(0.32, 0.76, 0.32);
    disposableGeos.push(armGeo);
    const makeArm = (xOffset: number, textures: THREE.CanvasTexture[]): THREE.Group => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOffset, 1.5, 0);
      const mesh = new THREE.Mesh(armGeo, makeFaceMats(textures));
      mesh.position.y = -0.32;
      mesh.castShadow = true;
      shoulder.add(mesh);
      return shoulder;
    };

    leftArmPivot = makeArm(-0.54, mcPack.rightArm);
    rightArmPivot = makeArm(0.54, mcPack.leftArm);
    bodyGroup.add(leftArmPivot, rightArmPivot);

    const headGeo = new THREE.BoxGeometry(0.66, 0.66, 0.66);
    const hatGeo = new THREE.BoxGeometry(0.73, 0.73, 0.73);
    disposableGeos.push(headGeo, hatGeo);
    headMesh = new THREE.Mesh(headGeo, makeFaceMats(mcPack.head));
    headMesh.position.set(0, 1.94, 0);
    headMesh.castShadow = true;
    const hatMesh = new THREE.Mesh(hatGeo, makeFaceMats(mcPack.headHat, true));
    headMesh.add(hatMesh);
    bodyGroup.add(headMesh);
  } else {
    const shirtMat = new THREE.MeshStandardMaterial({
      color: ch.primaryColor,
      roughness: 0.55,
      metalness: 0.12,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: ch.secondaryColor,
      roughness: 0.68,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: ch.skinColor,
      roughness: 0.62,
    });
    disposableMaterials.push(shirtMat, pantsMat, skinMat);

    const legGeo = new THREE.BoxGeometry(0.34, 0.76, 0.34);
    const torsoGeo = new THREE.BoxGeometry(0.76, 0.82, 0.38);
    const armGeo = new THREE.BoxGeometry(0.3, 0.74, 0.3);
    const headGeo = new THREE.BoxGeometry(0.66, 0.66, 0.66);
    disposableGeos.push(legGeo, torsoGeo, armGeo, headGeo);

    leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.19, 0.76, 0);
    const llMesh = new THREE.Mesh(legGeo, pantsMat);
    llMesh.position.y = -0.38;
    llMesh.castShadow = true;
    leftLegPivot.add(llMesh);

    rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.19, 0.76, 0);
    const rlMesh = new THREE.Mesh(legGeo, pantsMat);
    rlMesh.position.y = -0.38;
    rlMesh.castShadow = true;
    rightLegPivot.add(rlMesh);

    torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.18, 0);
    const tMesh = new THREE.Mesh(torsoGeo, shirtMat);
    tMesh.castShadow = true;
    torsoGroup.add(tMesh);

    leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.54, 1.5, 0);
    const laMesh = new THREE.Mesh(armGeo, shirtMat);
    laMesh.position.y = -0.32;
    laMesh.castShadow = true;
    leftArmPivot.add(laMesh);

    rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.54, 1.5, 0);
    const raMesh = new THREE.Mesh(armGeo, shirtMat);
    raMesh.position.y = -0.32;
    raMesh.castShadow = true;
    rightArmPivot.add(raMesh);

    headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.position.set(0, 1.94, 0);
    headMesh.castShadow = true;

    bodyGroup.add(leftLegPivot, rightLegPivot, torsoGroup, leftArmPivot, rightArmPivot, headMesh);
  }

  // Waist iron harness belt + metallic shackle ring for 3D chain attachment
  const beltGeo = new THREE.BoxGeometry(0.82, 0.14, 0.44);
  const ringGeo = new THREE.TorusGeometry(0.14, 0.04, 8, 16);
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.82,
    roughness: 0.28,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.45,
    roughness: 0.55,
  });
  disposableGeos.push(beltGeo, ringGeo);
  disposableMaterials.push(ironMat, beltMat);

  const belt = new THREE.Mesh(beltGeo, beltMat);
  belt.position.set(0, -0.22, 0);
  torsoGroup.add(belt);

  const chainRingMesh = new THREE.Mesh(ringGeo, ironMat);
  chainRingMesh.position.set(0, -0.22, -0.24);
  torsoGroup.add(chainRingMesh);

  let nameTagSprite: THREE.Sprite | null = null;
  if (showNameTag) {
    nameTagSprite = createNameTagSprite(username);
    if (nameTagSprite.material.map) disposableTex.push(nameTagSprite.material.map);
    disposableMaterials.push(nameTagSprite.material);
    root.add(nameTagSprite);
  }

  const rig: ChainsCharacterRig = {
    root,
    bodyGroup,
    headMesh,
    torsoGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    chainRingMesh,
    nameTagSprite,
    animPhase: 0,
    setFirstPersonLocal: (isFpsLocal: boolean) => {
      bodyGroup.visible = !isFpsLocal;
      if (nameTagSprite) nameTagSprite.visible = !isFpsLocal;
    },
    updateAnimation: (dt, animState, horizSpeed, tensionRatio) => {
      const rate =
        animState === 'run'
          ? 12.5
          : animState === 'walk'
          ? 8.2
          : animState === 'climb'
          ? 9.0
          : animState === 'hang'
          ? 5.0
          : 2.4;
      rig.animPhase += dt * rate;
      const ph = rig.animPhase;

      let targetLL = 0;
      let targetRL = 0;
      let targetLA = 0;
      let targetRA = 0;
      let targetTorsoX = 0;
      let targetBodyY = 0;

      if (animState === 'walk' || animState === 'run') {
        const amp = animState === 'run' ? 0.85 : Math.min(0.6, 0.25 + horizSpeed * 0.08);
        targetLL = Math.sin(ph) * amp;
        targetRL = -Math.sin(ph) * amp;
        targetLA = -Math.sin(ph) * amp * 0.85;
        targetRA = Math.sin(ph) * amp * 0.85;
        targetTorsoX = animState === 'run' ? 0.14 : 0.06;
        targetBodyY = Math.abs(Math.sin(ph)) * 0.05;
      } else if (animState === 'jump') {
        targetLL = 0.42;
        targetRL = -0.34;
        targetLA = -2.25;
        targetRA = -2.05;
        targetTorsoX = -0.08;
      } else if (animState === 'fall') {
        targetLL = -0.28 + Math.sin(ph * 2.2) * 0.14;
        targetRL = 0.28 - Math.sin(ph * 2.2) * 0.14;
        targetLA = -2.45 + Math.sin(ph * 2.4) * 0.22;
        targetRA = -2.45 - Math.sin(ph * 2.4) * 0.22;
      } else if (animState === 'climb') {
        targetLA = -2.35 + Math.sin(ph) * 0.55;
        targetRA = -2.35 - Math.sin(ph) * 0.55;
        targetLL = -Math.sin(ph) * 0.48;
        targetRL = Math.sin(ph) * 0.48;
        targetTorsoX = 0.12;
      } else if (animState === 'hang') {
        targetLA = -2.85 + Math.sin(ph) * 0.12;
        targetRA = -2.85 - Math.sin(ph) * 0.12;
        targetLL = 0.2 + Math.sin(ph * 1.4) * 0.25;
        targetRL = -0.2 - Math.sin(ph * 1.4) * 0.25;
        targetTorsoX = -0.15;
      } else if (animState === 'impact') {
        targetLL = -0.68;
        targetRL = 0.56;
        targetLA = -0.95;
        targetRA = -0.95;
        targetTorsoX = 0.34;
        targetBodyY = -0.22;
      } else if (animState === 'pull') {
        targetLA = -1.45 + Math.sin(ph * 2.1) * 0.35;
        targetRA = -1.45 + Math.sin(ph * 2.1) * 0.35;
        targetTorsoX = -0.18 - tensionRatio * 0.12;
      } else {
        targetLA = Math.sin(ph) * 0.05;
        targetRA = -Math.sin(ph) * 0.05;
        targetTorsoX = tensionRatio > 0.75 ? -0.08 : 0;
      }

      const lambda = animState === 'impact' ? 24 : 14;
      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, targetLL, lambda, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, targetRL, lambda, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, targetLA, lambda, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, targetRA, lambda, dt);
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, targetTorsoX, lambda, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, targetBodyY, lambda, dt);
    },
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTex) t.dispose();
    },
  };

  return rig;
}
