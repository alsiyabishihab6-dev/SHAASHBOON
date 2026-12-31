import * as THREE from 'three';

export type JafaritoCollectibleKind =
  | 'lantern'
  | 'foyer_key'
  | 'library_key'
  | 'garden_key'
  | 'master_key'
  | 'letter'
  | 'cipher_tablet'
  | 'crowbar'
  | 'medallion_sun'
  | 'medallion_moon'
  | 'medallion_eye'
  | 'battery';

export interface JafaritoItemMeta {
  id: string;
  kind: JafaritoCollectibleKind;
  nameAr: string;
  chapter: number;
  categoryAr: 'مفتاح' | 'رسالة' | 'أداة' | 'ميدالية' | 'إضاءة';
  descAr: string;
  clueTextAr: string;
  accentHex: string;
}

export const JAFARITO_ITEM_CATALOG: Record<string, JafaritoItemMeta> = {
  storm_lantern: {
    id: 'storm_lantern',
    kind: 'lantern',
    nameAr: 'فانوس العاصفة النحاسي',
    chapter: 1,
    categoryAr: 'إضاءة',
    descAr: 'فانوس عاصفة نحاسي عتيق يقوّي مجال رؤيتك وسط الأمطار والضباب.',
    clueTextAr: 'يضيء محيطك تلقائياً ويحفظ طاقة كشاف اليد في العاصفة.',
    accentHex: '#f59e0b',
  },
  foyer_gate_key: {
    id: 'foyer_gate_key',
    kind: 'foyer_key',
    nameAr: 'مفتاح بوابة القصر الحديدي',
    chapter: 1,
    categoryAr: 'مفتاح',
    descAr: 'مفتاح حديدي ثقيل منقوش عليه شعار عائلة آل جعفريتو.',
    clueTextAr: 'يفتح الباب المزدوج الرئيسي لدخول بهو القصر.',
    accentHex: '#94a3b8',
  },
  letter_foyer: {
    id: 'letter_foyer',
    kind: 'letter',
    nameAr: 'رسالة المعماري الممزقة',
    chapter: 2,
    categoryAr: 'رسالة',
    descAr: 'رقعة جلدية مختومة بالشمع الأحمر تخفي تحذيراً حول ساعة البهو.',
    clueTextAr:
      '«عندما تتوقف ساعة الجد عند منتصف الليل وتصطف اللوحات الثلاث، ينفتح قفل مفتاح المكتبة الأثرية!»',
    accentHex: '#fef3c7',
  },
  library_key: {
    id: 'library_key',
    kind: 'library_key',
    nameAr: 'مفتاح المكتبة الأثرية',
    chapter: 2,
    categoryAr: 'مفتاح',
    descAr: 'مفتاح نحاسي مزخرف بمقبض معيني يخص الجناح الشرقي.',
    clueTextAr: 'يفتح باب المكتبة القديمة في الطابق الأرضي.',
    accentHex: '#eab308',
  },
  letter_library: {
    id: 'letter_library',
    kind: 'letter',
    nameAr: 'دفتر أمين المكتبة السري',
    chapter: 3,
    categoryAr: 'رسالة',
    descAr: 'مذكرة قديمة تشرح آلية تحريك خزانة الكتب المخفية ورمز الخزنة.',
    clueTextAr:
      '«لتحريك الخزانة السرية اسحب المجلدات بالترتيب: القرمزي ← الذهبي ← الكحلي. أما رمز الخزنة السرية فاقرأه على اللوحات الثلاث في القصر: السيف (4) - العين (7) - القمر (2) - الخاتم (9).»',
    accentHex: '#fde68a',
  },
  safe_cipher_tablet: {
    id: 'safe_cipher_tablet',
    kind: 'cipher_tablet',
    nameAr: 'لوح الخزنة المعدني',
    chapter: 3,
    categoryAr: 'رسالة',
    descAr: 'لوح نحاسي محفور عليه خريطة السرداب والغابة الخلفية.',
    clueTextAr:
      '«القبر الحجري والميداليات الثلاث: ابحث عن ميدالية الشمس في كوخ الحارس وميدالية القمر عند البئر المهجور، ثم اجمع ميدالية العين في أنفاق القبو.»',
    accentHex: '#38bdf8',
  },
  garden_gate_key: {
    id: 'garden_gate_key',
    kind: 'garden_key',
    nameAr: 'مفتاح بوابة الغابة الخلفية',
    chapter: 3,
    categoryAr: 'مفتاح',
    descAr: 'مفتاح برونزي طويل بأسنان مزدوجة يفتح البوابة الخلفية نحو العاصفة.',
    clueTextAr: 'يتيح الخروج من الجناح الغربي إلى الغابة العاصفة والمنطقة المهجورة.',
    accentHex: '#34d399',
  },
  crowbar: {
    id: 'crowbar',
    kind: 'crowbar',
    nameAr: 'العتلة الحديدية الثقيلة',
    chapter: 4,
    categoryAr: 'أداة',
    descAr: 'عتلة فولاذية معقوفة صلبة لخلع الأقفال الصدئة والأبواب الخشبية.',
    clueTextAr: 'تُستخدم لكسر قفل صندوق الكوخ، بوابة القبو السفلية، وسلاسل البوابة الأخيرة.',
    accentHex: '#f97316',
  },
  medallion_sun: {
    id: 'medallion_sun',
    kind: 'medallion_sun',
    nameAr: 'ميدالية الشمس البرونزية',
    chapter: 4,
    categoryAr: 'ميدالية',
    descAr: 'قرص برونزي ثقيل محفور بأشعة الشمس الذهبية.',
    clueTextAr: 'القطعة الأولى للختم الثلاثي في الغرفة السرية تحت الأرض.',
    accentHex: '#fbbf24',
  },
  medallion_moon: {
    id: 'medallion_moon',
    kind: 'medallion_moon',
    nameAr: 'ميدالية القمر الفضية',
    chapter: 4,
    categoryAr: 'ميدالية',
    descAr: 'ميدالية فضية بارزة على شكل هلال منقوش بالرموز.',
    clueTextAr: 'القطعة الثانية للختم الثلاثي في الغرفة السرية تحت الأرض.',
    accentHex: '#cbd5e1',
  },
  medallion_eye: {
    id: 'medallion_eye',
    kind: 'medallion_eye',
    nameAr: 'ميدالية العين الحمراء',
    chapter: 5,
    categoryAr: 'ميدالية',
    descAr: 'ميدالية حديدية داكنة تتوسطها جوهرة قرمزية تشبه عين جعفريتو.',
    clueTextAr: 'القطعة الثالثة للختم الثلاثي؛ ضع الشمس ثم القمر ثم العين على المذبح!',
    accentHex: '#ef4444',
  },
  catacomb_origin_letter: {
    id: 'catacomb_origin_letter',
    kind: 'letter',
    nameAr: 'وثيقة سر جعفريتو الحقيقي',
    chapter: 5,
    categoryAr: 'رسالة',
    descAr: 'الملف الأسود الكامل من الغرفة السرية تحت الأرض.',
    clueTextAr:
      '«لم يكن جعفريتو يعمل بمفرده... القصر كان مختبراً لصفقة وادي الضباب، والممر السري يؤدي للخارج خلف البوابة الحديدية!»',
    accentHex: '#f87171',
  },
  master_storm_key: {
    id: 'master_storm_key',
    kind: 'master_key',
    nameAr: 'المفتاح الرئيسي لبوابة العاصفة',
    chapter: 5,
    categoryAr: 'مفتاح',
    descAr: 'المفتاح الذهبي المهيب لقفل البوابة الحديدية الكبرى على الطريق.',
    clueTextAr: 'مع العتلة الحديدية يفتح البوابة الحديدية النهائية للهروب من وادي الضباب!',
    accentHex: '#facc15',
  },
  battery_1: {
    id: 'battery_1',
    kind: 'battery',
    nameAr: 'بطارية كشاف عتيقة',
    chapter: 1,
    categoryAr: 'إضاءة',
    descAr: 'بطارية جافة تعيد شحن الكشاف +45%.',
    clueTextAr: 'تشحن كشاف اليد فور التقاطها.',
    accentHex: '#22c55e',
  },
};

function makeParchmentCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#efe2c3';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(120, 74, 34, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 240);

  ctx.strokeStyle = '#3e2715';
  ctx.lineWidth = 3;
  for (let y = 42; y < 210; y += 26) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.bezierCurveTo(95, y - 5, 165, y + 5, 222, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds true multi-part 3D models (ZERO cube/box placeholders!) for every collectible.
 */
export function buildCollectibleMesh3D(
  kind: JafaritoCollectibleKind,
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): THREE.Group {
  const g = new THREE.Group();

  if (
    kind === 'foyer_key' ||
    kind === 'library_key' ||
    kind === 'garden_key' ||
    kind === 'master_key'
  ) {
    const color =
      kind === 'foyer_key'
        ? '#cbd5e1'
        : kind === 'library_key'
        ? '#d97706'
        : kind === 'garden_key'
        ? '#34d399'
        : '#facc15';
    const keyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.25,
        metalness: 0.9,
        roughness: 0.24,
      })
    );

    // Ornate bow ring
    const bow = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.11, 0.024, 10, 20)), keyMat);
    bow.position.set(-0.18, 0.02, 0);
    bow.rotation.x = Math.PI * 0.5;
    g.add(bow);

    // Decorative collar ring
    const collar = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.04, 0.015, 8, 14)), keyMat);
    collar.position.set(-0.06, 0.02, 0);
    collar.rotation.y = Math.PI * 0.5;
    g.add(collar);

    // Cylindrical shaft
    const shaft = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 10)),
      keyMat
    );
    shaft.rotation.z = Math.PI * 0.5;
    shaft.position.set(0.08, 0.02, 0);
    g.add(shaft);

    // Custom extruded ward teeth
    const toothShape = new THREE.Shape();
    toothShape.moveTo(0, 0);
    toothShape.lineTo(0.11, 0);
    toothShape.lineTo(0.11, -0.075);
    toothShape.lineTo(0.078, -0.075);
    toothShape.lineTo(0.078, -0.038);
    toothShape.lineTo(0.042, -0.038);
    toothShape.lineTo(0.042, -0.085);
    toothShape.lineTo(0, -0.085);
    toothShape.closePath();
    const teeth = new THREE.Mesh(
      trackGeom(
        new THREE.ExtrudeGeometry(toothShape, {
          depth: 0.018,
          bevelEnabled: true,
          bevelThickness: 0.004,
          bevelSize: 0.004,
          bevelSegments: 2,
        })
      ),
      keyMat
    );
    teeth.rotation.x = Math.PI * 0.5;
    teeth.position.set(0.13, 0.029, 0);
    g.add(teeth);
    return g;
  }

  if (kind === 'crowbar') {
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b45309',
        emissive: '#7c2d12',
        emissiveIntensity: 0.2,
        metalness: 0.85,
        roughness: 0.36,
      })
    );
    const tipMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.2 })
    );
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.02, 0),
      new THREE.Vector3(0.02, 0.02, 0),
      new THREE.Vector3(0.24, 0.06, 0),
      new THREE.Vector3(0.32, 0.14, 0),
      new THREE.Vector3(0.25, 0.21, 0),
    ]);
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(curve, 22, 0.024, 8, false)),
      ironMat
    );
    g.add(bar);

    const claw = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.038, 0.09, 6)), tipMat);
    claw.position.set(-0.36, 0.02, 0);
    claw.rotation.z = Math.PI * 0.5;
    g.add(claw);
    return g;
  }

  if (kind === 'letter' || kind === 'cipher_tablet') {
    const tex = trackTex(makeParchmentCanvasTexture());
    const paperMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        color: kind === 'cipher_tablet' ? '#bae6fd' : '#fef3c7',
        roughness: 0.88,
        metalness: kind === 'cipher_tablet' ? 0.55 : 0.02,
        side: THREE.DoubleSide,
      })
    );
    const sealMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: kind === 'cipher_tablet' ? '#0284c7' : '#b91c1c',
        emissive: kind === 'cipher_tablet' ? '#0284c7' : '#7f1d1d',
        emissiveIntensity: 0.3,
        roughness: 0.35,
      })
    );

    // Rolled parchment body + outer ribbon/seal
    const roll = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 16, 1, false)),
      paperMat
    );
    roll.rotation.z = Math.PI * 0.5;
    roll.position.y = 0.055;
    g.add(roll);

    const sheet = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 16, 1, true, -0.45, 0.9)),
      paperMat
    );
    sheet.rotation.z = Math.PI * 0.5;
    sheet.position.set(0, -0.07, 0.04);
    g.add(sheet);

    const wax = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.048, 0.052, 0.024, 14)), sealMat);
    wax.position.set(0.02, 0.11, 0.02);
    g.add(wax);
    return g;
  }

  if (kind === 'lantern') {
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.3 })
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.78,
        roughness: 0.15,
      })
    );
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 14)), brassMat);
    base.position.y = 0.04;
    g.add(base);

    const chimney = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 14)), glassMat);
    chimney.position.y = 0.18;
    g.add(chimney);

    const cap = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.12, 0.08, 14)), brassMat);
    cap.position.y = 0.32;
    g.add(cap);

    const handle = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.12, 0.014, 8, 18, Math.PI)),
      brassMat
    );
    handle.position.y = 0.35;
    g.add(handle);
    return g;
  }

  if (kind === 'medallion_sun' || kind === 'medallion_moon' || kind === 'medallion_eye') {
    const rimColor =
      kind === 'medallion_sun' ? '#f59e0b' : kind === 'medallion_moon' ? '#cbd5e1' : '#7f1d1d';
    const gemColor =
      kind === 'medallion_sun' ? '#fef08a' : kind === 'medallion_moon' ? '#38bdf8' : '#ef4444';

    const coinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rimColor,
        metalness: 0.88,
        roughness: 0.25,
        emissive: rimColor,
        emissiveIntensity: 0.2,
      })
    );
    const gemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: gemColor,
        emissive: gemColor,
        emissiveIntensity: 0.9,
        roughness: 0.12,
        metalness: 0.25,
      })
    );

    const disc = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.17, 0.17, 0.036, 20)), coinMat);
    disc.rotation.x = Math.PI * 0.5;
    g.add(disc);

    const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.17, 0.022, 10, 24)), coinMat);
    g.add(rim);

    const emblem = new THREE.Mesh(
      kind === 'medallion_moon'
        ? trackGeom(new THREE.TorusGeometry(0.08, 0.025, 8, 16, Math.PI * 1.3))
        : trackGeom(new THREE.OctahedronGeometry(0.068, 0)),
      gemMat
    );
    emblem.position.z = 0.024;
    g.add(emblem);
    return g;
  }

  // Vintage cylindrical dry-cell battery (brass cap + green sleeve)
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#15803d',
      emissive: '#166534',
      emissiveIntensity: 0.25,
      roughness: 0.45,
      metalness: 0.3,
    })
  );
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.88, roughness: 0.24 })
  );
  const cell = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.068, 0.068, 0.24, 14)), sleeveMat);
  g.add(cell);
  const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.072, 0.072, 0.035, 14)), capMat);
  top.position.y = 0.125;
  g.add(top);
  const nub = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10)), capMat);
  nub.position.y = 0.15;
  g.add(nub);
  return g;
}
