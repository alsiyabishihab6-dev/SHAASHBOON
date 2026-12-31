import React, { useMemo, useState } from 'react';
import {
  Backpack,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  Compass,
  FileText,
  Flame,
  KeyRound,
  Medal,
  Wrench,
  X,
} from 'lucide-react';
import {
  JAFARITO_ITEM_CATALOG,
  JafaritoItemMeta,
} from '../../game/jafarito3d/jafaritoItems3d';
import { JAFARITO_CHAPTERS } from '../../game/jafarito3d/jafaritoStory';

interface JafaritoInventoryModalProps {
  collectedItemIds: string[];
  solvedPuzzleIds: string[];
  chapterIndex: number;
  initialSelectedItemId?: string | null;
  onClose: () => void;
}

const PUZZLE_LABELS: Array<{ id: string; titleAr: string; chapter: number }> = [
  { id: 'clock', titleAr: 'لغز ساعة الجد (12:00)', chapter: 2 },
  { id: 'books', titleAr: 'سر ترتيب كتب المكتبة', chapter: 3 },
  { id: 'safe', titleAr: 'خزنة غرفة الأرشيف (4 أرقام)', chapter: 3 },
  { id: 'cabin_chest', titleAr: 'صندوق كوخ الحارس الحديدي', chapter: 4 },
  { id: 'altar', titleAr: 'مذبح الميداليات الثلاث تحت الأرض', chapter: 5 },
];

const CATEGORIES: Array<'الكل' | JafaritoItemMeta['categoryAr']> = [
  'الكل',
  'مفتاح',
  'رسالة',
  'أداة',
  'ميدالية',
  'إضاءة',
];

function CategoryIcon({ category }: { category: JafaritoItemMeta['categoryAr'] }) {
  if (category === 'مفتاح') return <KeyRound className="w-4 h-4 text-amber-300" />;
  if (category === 'رسالة') return <FileText className="w-4 h-4 text-sky-300" />;
  if (category === 'أداة') return <Wrench className="w-4 h-4 text-orange-400" />;
  if (category === 'ميدالية') return <Medal className="w-4 h-4 text-yellow-300" />;
  return <Flame className="w-4 h-4 text-amber-400" />;
}

export const JafaritoInventoryModal: React.FC<JafaritoInventoryModalProps> = ({
  collectedItemIds,
  solvedPuzzleIds,
  chapterIndex,
  initialSelectedItemId,
  onClose,
}) => {
  const [activeCat, setActiveCat] = useState<'الكل' | JafaritoItemMeta['categoryAr']>('الكل');

  const collectedItems = useMemo(() => {
    const out: JafaritoItemMeta[] = [];
    for (const id of collectedItemIds) {
      const meta = JAFARITO_ITEM_CATALOG[id];
      if (meta) out.push(meta);
    }
    return out;
  }, [collectedItemIds]);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialSelectedItemId && JAFARITO_ITEM_CATALOG[initialSelectedItemId]) {
      return initialSelectedItemId;
    }
    return collectedItems[0]?.id ?? null;
  });

  const filteredItems = useMemo(() => {
    if (activeCat === 'الكل') return collectedItems;
    return collectedItems.filter((i) => i.categoryAr === activeCat);
  }, [collectedItems, activeCat]);

  const selectedItem =
    (selectedId ? JAFARITO_ITEM_CATALOG[selectedId] : null) || filteredItems[0] || null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-zinc-950 border-2 border-amber-700/80 rounded-3xl overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 bg-zinc-900/95 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-950/90 border border-amber-500/70 flex items-center justify-center">
              <Backpack className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                حقيبة الأدوات والوثائق السرية
              </h2>
              <p className="text-[11px] font-bold text-amber-300/90">
                المقتنيات: {collectedItems.length} · الألغاز المحلولة: {solvedPuzzleIds.length}/
                {PUZZLE_LABELS.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-red-800 text-zinc-100 font-black text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إغلاق [B]</span>
          </button>
        </div>

        {/* Category Tabs */}
        <div className="shrink-0 px-5 py-2.5 bg-zinc-950 border-b border-zinc-900 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                activeCat === cat
                  ? 'bg-amber-600 border-amber-300 text-zinc-950'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Body Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Collected Items List */}
          <div className="lg:col-span-5 space-y-2">
            <div className="text-xs font-black text-zinc-400">
              الأدوات والوثائق التي عثرت عليها ({filteredItems.length})
            </div>

            {filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 text-center text-xs font-bold text-zinc-400">
                لا توجد مقتنيات في هذا التصنيف بعد. استكشف القصر والكوخ والغابة!
              </div>
            ) : (
              <div className="space-y-2 max-h-[330px] overflow-y-auto pr-1">
                {filteredItems.map((item) => {
                  const isSel = selectedItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-right rounded-2xl border p-3 flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                        isSel
                          ? 'bg-amber-950/55 border-amber-400 shadow-lg'
                          : 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl border border-zinc-700 flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${item.accentHex}22` }}
                        >
                          <CategoryIcon category={item.categoryAr} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{item.nameAr}</div>
                          <div className="text-[10px] font-bold text-zinc-400">
                            {item.categoryAr} · الفصل {item.chapter}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Item Clue Inspector + 6-Chapter Progress */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-amber-700/60 bg-zinc-900/85 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                <BookOpenCheck className="w-4 h-4" />
                <span>فحص القطعة والدليل المرتبط</span>
              </div>

              {selectedItem ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-white">{selectedItem.nameAr}</h3>
                    <span
                      className="text-[10px] font-black px-2 py-0.5 rounded-lg border"
                      style={{
                        borderColor: selectedItem.accentHex,
                        color: selectedItem.accentHex,
                      }}
                    >
                      {selectedItem.categoryAr}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{selectedItem.descAr}</p>
                  <div className="rounded-xl bg-black/80 border border-amber-800/50 p-3 text-xs font-bold text-amber-100 leading-relaxed">
                    {selectedItem.clueTextAr}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-400">
                  التقط المفاتيح والرسائل والميداليات ثلاثية الأبعاد لعرض تفاصيلها هنا.
                </p>
              )}
            </div>

            {/* 6 Chapters & Puzzles Checklist */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-red-400 flex items-center gap-1.5">
                  <Compass className="w-4 h-4" />
                  <span>خريطة الفصول الستة والألغاز</span>
                </span>
                <span className="text-[11px] font-black text-zinc-300">
                  الفصل الحالي: {chapterIndex} / 6
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {JAFARITO_CHAPTERS.map((ch) => {
                  const done = chapterIndex > ch.num;
                  const active = chapterIndex === ch.num;
                  return (
                    <div
                      key={ch.num}
                      className={`rounded-xl border p-2.5 text-xs ${
                        active
                          ? 'bg-red-950/45 border-red-500/80 text-white'
                          : done
                          ? 'bg-emerald-950/35 border-emerald-700/60 text-emerald-200'
                          : 'bg-black/60 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <div className="font-black flex items-center justify-between gap-1">
                        <span className="truncate">{ch.titleAr}</span>
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-1 border-t border-zinc-800 space-y-1">
                {PUZZLE_LABELS.map((pz) => {
                  const solved = solvedPuzzleIds.includes(pz.id);
                  return (
                    <div
                      key={pz.id}
                      className="flex items-center justify-between text-[11px] font-bold"
                    >
                      <span className={solved ? 'text-emerald-300' : 'text-zinc-400'}>
                        {pz.titleAr} (ف{pz.chapter})
                      </span>
                      <span className={solved ? 'text-emerald-400 font-black' : 'text-zinc-500'}>
                        {solved ? 'تم الحل ✓' : 'مغلق'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
