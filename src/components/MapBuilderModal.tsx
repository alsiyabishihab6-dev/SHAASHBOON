import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Building2,
  Car,
  Check,
  Download,
  Eraser,
  Hospital,
  Map as MapIcon,
  Plus,
  RotateCw,
  School,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  CustomMapBlockKind,
  CustomMapDef,
  CustomMapObject,
  CustomMapTheme,
} from '../game/types';

interface MapBuilderModalProps {
  open: boolean;
  ownerUid: string;
  ownerName: string;
  savedMaps: CustomMapDef[];
  initialMap?: CustomMapDef | null;
  onSaveMap: (mapDef: CustomMapDef) => Promise<void> | void;
  onDeleteMap: (mapId: string) => Promise<void> | void;
  onSelectForPlay?: (mapDef: CustomMapDef) => void;
  onClose: () => void;
}

type ToolKind = CustomMapBlockKind | 'spawn_blue' | 'spawn_red' | 'erase';

const BLOCK_CATALOG: Array<{
  kind: ToolKind;
  labelAr: string;
  color: string;
  short: string;
}> = [
  { kind: 'wall', labelAr: 'جدار خرساني', color: '#94a3b8', short: 'جدار' },
  { kind: 'building', labelAr: 'مبنى سكني', color: '#cbd5e1', short: 'مبنى' },
  { kind: 'school', labelAr: 'مدرسة', color: '#14b8a6', short: 'مدرسة' },
  { kind: 'hospital', labelAr: 'مستشفى', color: '#38bdf8', short: 'مستشفى' },
  { kind: 'tower', labelAr: 'عمارة عالية', color: '#64748b', short: 'عمارة' },
  { kind: 'crate', labelAr: 'صناديق غطاء', color: '#d97706', short: 'صندوق' },
  { kind: 'ramp', labelAr: 'منحدر تكتيكي', color: '#a855f7', short: 'منحدر' },
  { kind: 'tree', labelAr: 'شجرة', color: '#22c55e', short: 'شجرة' },
  { kind: 'car', labelAr: 'سيارة قابلة للقيادة', color: '#3b82f6', short: 'سيارة' },
  { kind: 'motorcycle', labelAr: 'دراجة نارية', color: '#f43f5e', short: 'دراجة' },
  { kind: 'spawn_blue', labelAr: 'منطقة الفريق الأزرق', color: '#0ea5e9', short: 'أزرق' },
  { kind: 'spawn_red', labelAr: 'منطقة الفريق الأحمر', color: '#ef4444', short: 'أحمر' },
  { kind: 'erase', labelAr: 'حذف عنصر', color: '#f97316', short: 'مسح' },
];

const THEMES: Array<{ id: CustomMapTheme; labelAr: string; bg: string }> = [
  { id: 'city_day', labelAr: 'مدينة نهارية', bg: '#64748b' },
  { id: 'desert', labelAr: 'صحراء عسكرية', bg: '#d9a86c' },
  { id: 'cyber_night', labelAr: 'مدينة نيون ليلية', bg: '#1e1b4b' },
  { id: 'snow', labelAr: 'قاعدة ثلجية', bg: '#bae6fd' },
  { id: 'island', labelAr: 'جزيرة خضراء', bg: '#2e6f31' },
];

function createEmptyMap(ownerUid: string, ownerName: string): CustomMapDef {
  return {
    id: `cmap_${Date.now().toString(36)}`,
    name: 'خريطتي الخاصة 3D',
    ownerUid,
    ownerName,
    theme: 'city_day',
    groundSize: 160,
    blueSpawn: { x: 0, z: 58 },
    redSpawn: { x: 0, z: -58 },
    objects: [
      { id: 'st_sch1', kind: 'school', x: -34, z: 20, rotY: 0 },
      { id: 'st_hosp1', kind: 'hospital', x: 34, z: -20, rotY: 0 },
      { id: 'st_tow1', kind: 'tower', x: -38, z: -36, rotY: 0 },
      { id: 'st_tow2', kind: 'tower', x: 38, z: 36, rotY: 0 },
      { id: 'st_w1', kind: 'wall', x: -12, z: 0, rotY: 0 },
      { id: 'st_w2', kind: 'wall', x: 12, z: 0, rotY: 0 },
      { id: 'st_car_b', kind: 'car', x: 8, z: 48, rotY: 0, colorHex: '#3b82f6' },
      { id: 'st_moto_b', kind: 'motorcycle', x: -8, z: 48, rotY: 0, colorHex: '#0ea5e9' },
      { id: 'st_car_r', kind: 'car', x: -8, z: -48, rotY: Math.PI, colorHex: '#ef4444' },
      { id: 'st_moto_r', kind: 'motorcycle', x: 8, z: -48, rotY: Math.PI, colorHex: '#f97316' },
    ],
    updatedAtMs: Date.now(),
  };
}

export const MapBuilderModal: React.FC<MapBuilderModalProps> = ({
  open,
  ownerUid,
  ownerName,
  savedMaps,
  initialMap,
  onSaveMap,
  onDeleteMap,
  onSelectForPlay,
  onClose,
}) => {
  const [draft, setDraft] = useState<CustomMapDef>(() =>
    initialMap ? { ...initialMap, objects: [...initialMap.objects] } : createEmptyMap(ownerUid, ownerName)
  );
  const [activeTool, setActiveTool] = useState<ToolKind>('building');
  const [rotDeg, setRotDeg] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(
        initialMap
          ? { ...initialMap, objects: [...initialMap.objects] }
          : createEmptyMap(ownerUid, ownerName)
      );
      setStatusMsg(null);
    }
  }, [open, initialMap, ownerUid, ownerName]);

  const half = draft.groundSize / 2;

  // Live 3D Three.js Preview of the custom map!
  useEffect(() => {
    if (!open || !previewMountRef.current) return;
    const container = previewMountRef.current;
    const w = Math.max(240, container.clientWidth || 340);
    const h = Math.max(200, container.clientHeight || 260);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      draft.theme === 'cyber_night'
        ? 0x0b132b
        : draft.theme === 'desert'
        ? 0xd9a86c
        : draft.theme === 'snow'
        ? 0xbfe3fa
        : 0x60a5fa
    );

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.5, 600);
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.1);
    const dir = new THREE.DirectionalLight(0xffffff, 1.5);
    dir.position.set(50, 90, 40);
    scene.add(hemi, dir);

    const groundColor =
      draft.theme === 'cyber_night'
        ? 0x0f172a
        : draft.theme === 'desert'
        ? 0xc2935b
        : draft.theme === 'snow'
        ? 0xe2e8f0
        : draft.theme === 'island'
        ? 0x2e6f31
        : 0x475569;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(draft.groundSize, draft.groundSize),
      new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.85 })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const grid = new THREE.GridHelper(draft.groundSize, 16, 0x38bdf8, 0x1e293b);
    grid.position.y = 0.08;
    scene.add(grid);

    const addBox = (
      x: number,
      y: number,
      z: number,
      bw: number,
      bh: number,
      bd: number,
      col: number,
      ry = 0
    ) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      m.position.set(x, y, z);
      m.rotation.y = ry;
      scene.add(m);
    };

    const bMarker = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.4, 20),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
    );
    bMarker.position.set(draft.blueSpawn.x, 0.2, draft.blueSpawn.z);
    const rMarker = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.4, 20),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    rMarker.position.set(draft.redSpawn.x, 0.2, draft.redSpawn.z);
    scene.add(bMarker, rMarker);

    for (const obj of draft.objects) {
      const sc = obj.scale ?? 1;
      const ry = obj.rotY ?? 0;
      if (obj.kind === 'wall') addBox(obj.x, 2 * sc, obj.z, 10.5 * sc, 4 * sc, 1.4 * sc, 0x94a3b8, ry);
      else if (obj.kind === 'building') addBox(obj.x, 3.5 * sc, obj.z, 9 * sc, 7 * sc, 8 * sc, 0xcbd5e1, ry);
      else if (obj.kind === 'school') addBox(obj.x, 3.7, obj.z, 20, 7.4, 12, 0x14b8a6, ry);
      else if (obj.kind === 'hospital') addBox(obj.x, 4.7, obj.z, 22, 9.4, 14, 0xf8fafc, ry);
      else if (obj.kind === 'tower') addBox(obj.x, 12 * sc, obj.z, 12 * sc, 24 * sc, 12 * sc, 0x475569, ry);
      else if (obj.kind === 'crate') addBox(obj.x, 0.95, obj.z, 2, 1.9, 2, 0xd97706, ry);
      else if (obj.kind === 'ramp') addBox(obj.x, 0.7, obj.z, 5, 1.4, 7, 0xa855f7, ry);
      else if (obj.kind === 'tree') addBox(obj.x, 2.8, obj.z, 2.5, 5.6, 2.5, 0x16a34a, ry);
      else if (obj.kind === 'car') addBox(obj.x, 0.75, obj.z, 2.3, 1.5, 4.5, 0x3b82f6, ry);
      else if (obj.kind === 'motorcycle') addBox(obj.x, 0.65, obj.z, 0.9, 1.3, 2.1, 0xf43f5e, ry);
    }

    let angle = 0.65;
    let raf = 0;
    const renderFrame = () => {
      angle += 0.005;
      const dist = draft.groundSize * 0.88;
      camera.position.set(Math.cos(angle) * dist, draft.groundSize * 0.56, Math.sin(angle) * dist);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderFrame);
    };
    renderFrame();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [open, draft]);

  const handleGridClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    const worldX = Math.round((nx - 0.5) * draft.groundSize);
    const worldZ = Math.round((nz - 0.5) * draft.groundSize);

    if (activeTool === 'erase') {
      let bestIdx = -1;
      let bestDist = 14;
      draft.objects.forEach((o, i) => {
        const d = Math.hypot(o.x - worldX, o.z - worldZ);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      if (bestIdx >= 0) {
        const nextObjs = [...draft.objects];
        nextObjs.splice(bestIdx, 1);
        setDraft({ ...draft, objects: nextObjs, updatedAtMs: Date.now() });
      }
      return;
    }

    if (activeTool === 'spawn_blue') {
      setDraft({ ...draft, blueSpawn: { x: worldX, z: worldZ }, updatedAtMs: Date.now() });
      return;
    }
    if (activeTool === 'spawn_red') {
      setDraft({ ...draft, redSpawn: { x: worldX, z: worldZ }, updatedAtMs: Date.now() });
      return;
    }

    if (draft.objects.length >= 135) {
      setStatusMsg('وصلت للحد الأقصى للعناصر (135) لضمان سلاسة الأداء!');
      return;
    }

    const newObj: CustomMapObject = {
      id: `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      kind: activeTool,
      x: worldX,
      z: worldZ,
      rotY: (rotDeg * Math.PI) / 180,
      scale: 1,
      colorHex:
        activeTool === 'car'
          ? '#3b82f6'
          : activeTool === 'motorcycle'
          ? '#f43f5e'
          : '#38bdf8',
    };
    setDraft({
      ...draft,
      objects: [...draft.objects, newObj],
      updatedAtMs: Date.now(),
    });
  };

  // 2D Sketch / Image -> 3D Map Converter Wizard
  const handleConvertImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const gridN = 14;
        const canvas = document.createElement('canvas');
        canvas.width = gridN;
        canvas.height = gridN;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, gridN, gridN);
        const pixels = ctx.getImageData(0, 0, gridN, gridN).data;
        const objs: CustomMapObject[] = [];
        let blueSpawn = { x: 0, z: Math.round(half * 0.72) };
        let redSpawn = { x: 0, z: Math.round(-half * 0.72) };

        const step = draft.groundSize / gridN;
        for (let gy = 0; gy < gridN; gy++) {
          for (let gx = 0; gx < gridN; gx++) {
            const idx = (gy * gridN + gx) * 4;
            const r = pixels[idx];
            const g = pixels[idx + 1];
            const b = pixels[idx + 2];
            const a = pixels[idx + 3];
            if (a < 40) continue;
            const wx = Math.round((gx + 0.5 - gridN / 2) * step);
            const wz = Math.round((gy + 0.5 - gridN / 2) * step);
            const bright = (r + g + b) / 3;

            if (b > 165 && r < 95 && g < 150) {
              blueSpawn = { x: wx, z: wz };
            } else if (r > 175 && g < 90 && b < 90) {
              redSpawn = { x: wx, z: wz };
            } else if (g > r + 28 && g > b + 20) {
              objs.push({ id: `imp_${gx}_${gy}`, kind: 'tree', x: wx, z: wz, scale: 1 });
            } else if (bright < 85 && objs.length < 110) {
              objs.push({
                id: `imp_${gx}_${gy}`,
                kind: bright < 42 ? 'building' : 'wall',
                x: wx,
                z: wz,
                rotY: 0,
              });
            } else if (r > 180 && g > 150 && b < 90 && objs.length < 110) {
              objs.push({ id: `imp_${gx}_${gy}`, kind: 'car', x: wx, z: wz, colorHex: '#f59e0b' });
            }
          }
        }
        if (Math.hypot(blueSpawn.x - redSpawn.x, blueSpawn.z - redSpawn.z) < 20) {
          blueSpawn = { x: 0, z: Math.round(half * 0.72) };
          redSpawn = { x: 0, z: Math.round(-half * 0.72) };
        }
        setDraft({
          ...draft,
          name: file.name.replace(/\.[^/.]+$/, '').slice(0, 28) || 'خريطة محولة 3D',
          blueSpawn,
          redSpawn,
          objects: objs,
          updatedAtMs: Date.now(),
        });
        setStatusMsg(`تم تحويل الصورة بنجاح إلى خريطة 3D تضم ${objs.length} عنصراً!`);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Partial<CustomMapDef>;
        if (!Array.isArray(parsed.objects)) {
          setStatusMsg('ملف الخريطة غير صالح.');
          return;
        }
        setDraft({
          id: `cmap_${Date.now().toString(36)}`,
          name: String(parsed.name || 'خريطة مستوردة').slice(0, 34),
          ownerUid,
          ownerName,
          theme: (parsed.theme as CustomMapTheme) || 'city_day',
          groundSize: Math.max(80, Math.min(360, Number(parsed.groundSize) || 160)),
          blueSpawn: parsed.blueSpawn ?? { x: 0, z: 58 },
          redSpawn: parsed.redSpawn ?? { x: 0, z: -58 },
          objects: parsed.objects.slice(0, 135),
          updatedAtMs: Date.now(),
        });
        setStatusMsg('تم استيراد الخريطة بنجاح! اضغط حفظ لتثبيتها في حسابك.');
      } catch {
        setStatusMsg('تعذر قراءة ملف JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name || 'shaashboon_map'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAndSync = async (andPlay = false) => {
    setSaving(true);
    try {
      const toSave: CustomMapDef = {
        ...draft,
        ownerUid,
        ownerName,
        name: draft.name.trim() || 'خريطة مخصصة',
        updatedAtMs: Date.now(),
      };
      await onSaveMap(toSave);
      setStatusMsg('تم حفظ الخريطة في حسابك والسحابة بنجاح!');
      if (andPlay && onSelectForPlay) {
        onSelectForPlay(toSave);
        onClose();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر حفظ الخريطة');
    } finally {
      setSaving(false);
    }
  };

  const objectCountLabel = useMemo(() => `${draft.objects.length} / 135 عنصر`, [draft.objects.length]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-2 sm:p-4 overflow-y-auto" dir="rtl">
      <div className="w-full max-w-6xl bg-slate-900 border border-purple-500/40 rounded-3xl p-4 sm:p-5 text-white shadow-2xl my-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Wand2 className="w-6 h-6 text-purple-400" />
            <div>
              <h2 className="text-lg font-black text-white">معالج إنشاء وتحويل الخرائط ثلاثية الأبعاد (3D)</h2>
              <p className="text-xs text-slate-300">
                صمّم خريطتك أو ارفع مخطط صورة / JSON ليتم تحويلها إلى عالم 3D وحفظها داخل حسابك
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
          >
            <X className="w-4 h-4" /> إغلاق
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-4">
          {/* Right Controls & Saved Maps */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3 space-y-2.5">
              <div className="text-xs font-black text-purple-300 flex items-center justify-between">
                <span>إعدادات الخريطة</span>
                <span>{objectCountLabel}</span>
              </div>
              <input
                type="text"
                value={draft.name}
                maxLength={36}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="اسم الخريطة..."
                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={draft.theme}
                  onChange={(e) => setDraft({ ...draft, theme: e.target.value as CustomMapTheme })}
                  className="bg-slate-900 border border-white/15 rounded-xl px-2 py-2 text-xs text-white"
                >
                  {THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.labelAr}
                    </option>
                  ))}
                </select>
                <select
                  value={draft.groundSize}
                  onChange={(e) => setDraft({ ...draft, groundSize: Number(e.target.value) })}
                  className="bg-slate-900 border border-white/15 rounded-xl px-2 py-2 text-xs text-white"
                >
                  <option value={120}>حجم متوسط (120م)</option>
                  <option value={160}>حجم كبير (160م)</option>
                  <option value={240}>حجم ضخم (240م)</option>
                  <option value={320}>مدينة عملاقة (320م)</option>
                </select>
              </div>
            </div>

            {/* Tool Palette */}
            <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-cyan-300">عناصر البناء (اضغط ثم انقر على الخريطة)</span>
                <button
                  type="button"
                  onClick={() => setRotDeg((r) => (r + 90) % 360)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" /> {rotDeg}°
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {BLOCK_CATALOG.map((item) => {
                  const selected = activeTool === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => setActiveTool(item.kind)}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition flex items-center justify-center gap-1 ${
                        selected
                          ? 'bg-purple-600/40 border-purple-400 text-white'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Image & JSON Converter Wizard */}
            <div className="bg-gradient-to-br from-purple-950/60 to-slate-950 border border-purple-500/30 rounded-2xl p-3 space-y-2">
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> محول الخرائط التلقائي 3D
              </div>
              <p className="text-[11px] text-slate-300">
                ارفع صورة مخطط خريطة (الأسود = مباني وجدران، الأخضر = أشجار، الأزرق/الأحمر = مناطق الفريقين) أو ملف JSON:
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleConvertImageFile(f);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportJson(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="flex-1 px-2.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" /> تحويل صورة لـ 3D
                </button>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  استيراد JSON
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> تصدير
                </button>
              </div>
            </div>

            {/* Account Saved Maps */}
            <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-300">خرائطي المحفوظة ({savedMaps.length})</span>
                <button
                  type="button"
                  onClick={() => setDraft(createEmptyMap(ownerUid, ownerName))}
                  className="text-[11px] font-bold px-2 py-1 rounded-lg bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> خريطة جديدة
                </button>
              </div>
              {savedMaps.length === 0 ? (
                <div className="text-[11px] text-slate-400">لا توجد خرائط محفوظة بعد — صمم خريطتك واحفظها في حسابك!</div>
              ) : (
                <div className="max-h-32 overflow-y-auto space-y-1.5">
                  {savedMaps.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 bg-slate-900 border border-white/10 rounded-xl px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => setDraft({ ...m, objects: [...m.objects] })}
                        className="text-right flex-1 truncate text-xs font-bold text-white hover:text-cyan-300"
                      >
                        {m.name} ({m.objects.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMap(m.id)}
                        className="p-1 text-rose-400 hover:text-rose-300"
                        title="حذف الخريطة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Left Interactive 2D Grid + Live 3D Preview */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Interactive Top-Down Map Board */}
              <div className="bg-slate-950 border border-white/15 rounded-2xl p-3 flex flex-col">
                <div className="text-xs font-bold text-slate-300 mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <MapIcon className="w-4 h-4 text-cyan-400" /> لوحة التصميم التفاعلية (انقر للوضع)
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, objects: [] })}
                    className="text-[11px] text-rose-300 hover:underline flex items-center gap-1"
                  >
                    <Eraser className="w-3 h-3" /> تفريغ الكل
                  </button>
                </div>
                <div
                  onClick={handleGridClick}
                  className="relative w-full aspect-square rounded-xl border border-cyan-500/30 overflow-hidden cursor-crosshair select-none"
                  style={{
                    backgroundColor:
                      THEMES.find((t) => t.id === draft.theme)?.bg ?? '#475569',
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                    backgroundSize: '12.5% 12.5%',
                  }}
                >
                  {/* Blue Spawn */}
                  <div
                    className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-sky-500 border-2 border-white shadow-lg flex items-center justify-center text-[9px] font-black"
                    style={{
                      left: `${((draft.blueSpawn.x + half) / draft.groundSize) * 100}%`,
                      top: `${((draft.blueSpawn.z + half) / draft.groundSize) * 100}%`,
                    }}
                    title="منطقة الفريق الأزرق"
                  >
                    B
                  </div>
                  {/* Red Spawn */}
                  <div
                    className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-rose-500 border-2 border-white shadow-lg flex items-center justify-center text-[9px] font-black"
                    style={{
                      left: `${((draft.redSpawn.x + half) / draft.groundSize) * 100}%`,
                      top: `${((draft.redSpawn.z + half) / draft.groundSize) * 100}%`,
                    }}
                    title="منطقة الفريق الأحمر"
                  >
                    R
                  </div>
                  {/* Map Objects */}
                  {draft.objects.map((o) => {
                    const meta = BLOCK_CATALOG.find((c) => c.kind === o.kind);
                    return (
                      <div
                        key={o.id}
                        className="absolute w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded border border-white/70 shadow"
                        style={{
                          backgroundColor: meta?.color || '#38bdf8',
                          left: `${((o.x + half) / draft.groundSize) * 100}%`,
                          top: `${((o.z + half) / draft.groundSize) * 100}%`,
                          transform: `rotate(${Math.round(((o.rotY ?? 0) * 180) / Math.PI)}deg)`,
                        }}
                        title={meta?.labelAr || o.kind}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Live 3D Three.js Preview */}
              <div className="bg-slate-950 border border-white/15 rounded-2xl p-3 flex flex-col">
                <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-purple-400" />
                  <span>معاينة حية ثلاثية الأبعاد 3D</span>
                  <span className="mr-auto flex items-center gap-1.5 text-[10px] text-slate-400">
                    <School className="w-3.5 h-3.5" />
                    <Hospital className="w-3.5 h-3.5" />
                    <Car className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div
                  ref={previewMountRef}
                  className="w-full aspect-square rounded-xl overflow-hidden border border-white/10 bg-slate-900"
                />
              </div>
            </div>

            {statusMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-200">
                {statusMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveAndSync(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-black flex items-center gap-1.5"
              >
                <Check className="w-4 h-4 text-emerald-400" />
                {saving ? 'جاري الحفظ...' : 'حفظ في حسابي'}
              </button>
              {onSelectForPlay && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveAndSync(true)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:brightness-110 text-xs font-black flex items-center gap-1.5 shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  حفظ واعتماد الخريطة للعب
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
