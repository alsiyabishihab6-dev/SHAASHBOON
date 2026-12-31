import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  FileUp,
  Pencil,
  RotateCw,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio/soundEngine';
import {
  buildImportedGroupFromPayload,
  createCustomMapFromImported3D,
  parseAndOptimize3DMapFile,
  Parsed3DMapAnalysis,
} from '../game/fps3d/modelMapImporter';
import { CustomMapDef } from '../game/types';

interface Import3DMapModalProps {
  open: boolean;
  ownerUid: string;
  ownerName: string;
  savedMaps: CustomMapDef[];
  onSaveMap: (mapDef: CustomMapDef) => Promise<void> | void;
  onDeleteMap: (mapId: string) => Promise<void> | void;
  onSelectForRoom: (mapDef: CustomMapDef) => void;
  onClose: () => void;
}

export const Import3DMapModal: React.FC<Import3DMapModalProps> = ({
  open,
  ownerUid,
  ownerName,
  savedMaps,
  onSaveMap,
  onDeleteMap,
  onSelectForRoom,
  onClose,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [optimizeMobile, setOptimizeMobile] = useState(true);
  const [mapName, setMapName] = useState('خريطة 3D مستوردة');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Parsed3DMapAnalysis | null>(null);
  const [selectedLibraryMapId, setSelectedLibraryMapId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [autoRotatePreview, setAutoRotatePreview] = useState(true);

  const importedLibraryMaps = savedMaps.filter((m) => Boolean(m.importedModel));

  const previewPayload =
    analysis?.payload ??
    importedLibraryMaps.find((m) => m.id === selectedLibraryMapId)?.importedModel ??
    null;

  // Interactive Three.js preview with OrbitControls rotation/zoom
  useEffect(() => {
    if (!open || !mountRef.current) return;
    const container = mountRef.current;
    const w = Math.max(260, container.clientWidth || 420);
    const h = Math.max(220, container.clientHeight || 300);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.5, 800);
    camera.position.set(85, 68, 95);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.15);
    const sun = new THREE.DirectionalLight(0xffffff, 1.65);
    sun.position.set(60, 110, 45);
    scene.add(hemi, sun);

    const grid = new THREE.GridHelper(160, 20, 0x38bdf8, 0x1e293b);
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotatePreview;
    controls.autoRotateSpeed = 1.6;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    let importedGroup: THREE.Group | null = null;
    if (previewPayload) {
      importedGroup = buildImportedGroupFromPayload(previewPayload);
      scene.add(importedGroup);

      // Draw subtle collider wireframes so player sees solid bounds
      for (const c of previewPayload.colliders.slice(0, 24)) {
        const cw = Math.max(0.5, c.maxX - c.minX);
        const ch = Math.max(0.5, c.maxY - c.minY);
        const cd = Math.max(0.5, c.maxZ - c.minZ);
        const boxGeo = new THREE.BoxGeometry(cw, ch, cd);
        const edges = new THREE.EdgesGeometry(boxGeo);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
        );
        line.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
        scene.add(line);
        boxGeo.dispose();
      }
    }

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      controls.dispose();
      if (importedGroup) {
        importedGroup.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry?.dispose();
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material?.dispose();
          }
        });
      }
      renderer.dispose();
    };
  }, [open, previewPayload, autoRotatePreview]);

  if (!open) return null;

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoading(true);
    setErrorMsg(null);
    setSelectedLibraryMapId(null);
    try {
      const parsed = await parseAndOptimize3DMapFile(file, {
        optimizeForMobile: optimizeMobile,
        targetSpan: 132,
      });
      setAnalysis(parsed);
      const baseName = file.name.replace(/\.(glb|gltf|obj|fbx)$/i, '').slice(0, 32);
      setMapName(baseName || 'خريطة 3D مستوردة');
      soundEngine.playCoin();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحليل ملف الخريطة ثلاثي الأبعاد.');
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToLibrary = async (useInRoomAfter: boolean) => {
    if (!analysis) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const mapDef = createCustomMapFromImported3D({
        name: mapName,
        ownerUid,
        ownerName,
        payload: analysis.payload,
      });
      await onSaveMap(mapDef);
      setSelectedLibraryMapId(mapDef.id);
      soundEngine.playChestOpen();
      if (useInRoomAfter) {
        onSelectForRoom(mapDef);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الخريطة في مكتبتك.');
    } finally {
      setSaving(false);
    }
  };

  const handleRenameMap = async (mapDef: CustomMapDef) => {
    const nextName = renameDraft.trim().slice(0, 40);
    if (!nextName) return;
    setSaving(true);
    try {
      await onSaveMap({ ...mapDef, name: nextName, updatedAtMs: Date.now() });
      setRenameDraft('');
      soundEngine.playUiClick();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5">
      <div className="bg-zinc-950/95 border border-sky-400/50 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-white/10 bg-zinc-900/70">
          <div className="flex items-center gap-2.5">
            <Box className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-sky-300">
                استيراد خريطة 3D (GLB / glTF / OBJ / FBX)
              </h2>
              <p className="text-[11px] text-zinc-400">
                عاين الخريطة ودوّرها وحسّنها للهاتف واحفظها في مكتبتك ثم شاركها داخل الغرفة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 game-scroll">
          {/* Left: File Picker + Preview */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf,.obj,.fbx"
                onChange={handleFileChosen}
                className="hidden"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-sky-500 to-indigo-600 hover:brightness-110 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <FileUp className="w-4 h-4" />
                <span>{loading ? 'جاري فحص وتحويل الخريطة...' : 'فتح ملف خريطة من الجهاز'}</span>
              </button>

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs font-bold text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={optimizeMobile}
                  onChange={(e) => setOptimizeMobile(e.target.checked)}
                  className="accent-sky-400"
                />
                <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                <span>تحسين للهواتف</span>
              </label>

              <button
                type="button"
                onClick={() => setAutoRotatePreview((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  autoRotatePreview
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-zinc-900 text-zinc-400'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>تدوير تلقائي</span>
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 3D Interactive Canvas */}
            <div className="relative rounded-2xl border border-white/15 bg-zinc-950 overflow-hidden h-[270px] sm:h-[320px]">
              <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
              {!previewPayload && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-4 bg-zinc-950/55">
                  <Box className="w-10 h-10 text-sky-400/70 mb-2" />
                  <p className="text-xs font-black text-zinc-200">
                    اختر ملف 3D (.GLB / .glTF / .OBJ / .FBX) لمعاينته هنا
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    اسحب بإصبعك أو الفأرة لتدوير الخريطة ثلاثية الأبعاد قبل حفظها
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/65 text-[10px] font-bold text-sky-200">
                اسحب للتدوير · عجلة الفأرة للتقريب
              </div>
            </div>

            {analysis && (
              <div className="bg-zinc-900/80 border border-emerald-400/40 rounded-2xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>الملف متوافق وجاهز للّعب ({analysis.format.toUpperCase()})</span>
                  </div>
                  <span className="text-[11px] text-zinc-300 font-bold tabular-nums">
                    {analysis.partCount} مجسم · {analysis.optimizedTriangles} مثلث · {analysis.colliderCount} حاجز تصادم
                  </span>
                </div>

                {analysis.warnings.map((w, i) => (
                  <p key={i} className="text-[11px] text-amber-300 font-semibold">
                    {w}
                  </p>
                ))}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={mapName}
                    onChange={(e) => setMapName(e.target.value)}
                    maxLength={40}
                    placeholder="اسم الخريطة..."
                    className="flex-1 min-w-[160px] bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveToLibrary(false)}
                    className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-sky-300" />
                    <span>حفظ في مكتبتي</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveToLibrary(true)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 text-zinc-950 text-xs font-black cursor-pointer"
                  >
                    حفظ واستخدام في الغرفة
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Saved Imported 3D Maps Library */}
          <div className="lg:col-span-5 bg-zinc-900/60 border border-white/10 rounded-2xl p-3.5 flex flex-col gap-3">
            <div className="text-xs font-black text-amber-300">
              مكتبة خرائطي المستوردة ({importedLibraryMaps.length})
            </div>

            {importedLibraryMaps.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-zinc-400">
                <p>لا توجد خرائط مستوردة محفوظة بعد.</p>
                <p className="text-[11px] text-zinc-500 mt-1">
                  استورد ملف GLB أو OBJ أو FBX واحفظه هنا لمشاركته مع أصدقائك في الغرف.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto game-scroll pr-0.5">
                {importedLibraryMaps.map((cm) => {
                  const isSel = selectedLibraryMapId === cm.id;
                  const meta = cm.importedModel!;
                  return (
                    <div
                      key={cm.id}
                      className={`p-2.5 rounded-xl border transition ${
                        isSel
                          ? 'bg-sky-950/50 border-sky-400'
                          : 'bg-zinc-950/75 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAnalysis(null);
                            setSelectedLibraryMapId(cm.id);
                            setRenameDraft(cm.name);
                          }}
                          className="text-right min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-black text-white truncate">{cm.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {meta.sourceFormat.toUpperCase()} · {meta.triangleCount} مثلث · {meta.colliders.length} حاجز
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectForRoom(cm);
                              onClose();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[10px] font-black cursor-pointer"
                          >
                            اختيار
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedLibraryMapId === cm.id) setSelectedLibraryMapId(null);
                              void onDeleteMap(cm.id);
                            }}
                            className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white cursor-pointer"
                            title="حذف الخريطة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isSel && (
                        <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            maxLength={40}
                            placeholder="إعادة تسمية..."
                            className="flex-1 bg-zinc-900 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleRenameMap(cm)}
                            className="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>تغيير</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
