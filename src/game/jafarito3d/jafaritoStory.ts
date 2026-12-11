export interface StoryIntroSlide {
  chapterLabelAr: string;
  titleAr: string;
  bodyAr: string;
  atmosphereColor: string;
}

export type JafaritoStoryBeatId =
  | 'enter_estate'
  | 'first_clue'
  | 'surveillance_truth'
  | 'storage_breached'
  | 'secret_library_opened'
  | 'basement_red_light'
  | 'car_repair_progress'
  | 'main_door_progress'
  | 'escape_ready';

export interface JafaritoStoryBeat {
  id: JafaritoStoryBeatId;
  chapterAr: string;
  textAr: string;
}

export type EstateSymbolId = 'eye' | 'key' | 'skull' | 'moon' | 'gear' | 'flame';

export interface EstateSymbolMeta {
  id: EstateSymbolId;
  labelAr: string;
  glyph: string;
}

export const ESTATE_SYMBOLS: EstateSymbolMeta[] = [
  { id: 'eye', labelAr: 'العين', glyph: '👁' },
  { id: 'key', labelAr: 'المفتاح', glyph: '🗝' },
  { id: 'skull', labelAr: 'الجمجمة', glyph: '💀' },
  { id: 'moon', labelAr: 'الهلال', glyph: '🌙' },
  { id: 'gear', labelAr: 'الترس', glyph: '⚙' },
  { id: 'flame', labelAr: 'الشعلة', glyph: '🕯' },
];

export interface EstateDiscoveryItem {
  id: string;
  kind: 'note' | 'recording' | 'symbol_clue';
  titleAr: string;
  locationAr: string;
  bodyAr: string;
  symbolHint?: { position: 1 | 2 | 3 | 4; symbolId: EstateSymbolId };
}

/**
 * Narrative for THE ABANDONED ESTATE (السفاح جعفريتو — العقار المهجور).
 * Kept deliberately mysterious at the beginning: the player discovers notes,
 * surveillance tapes, and hidden rooms gradually while inside the house.
 */
export const JAFARITO_MENU_TAGLINE_AR =
  'عاصفةٌ ليلية تقودك نحو منزلٍ ضخم ومعزول... الأبواب انغلقت والاتصالات انقطعت، وجعفريتو يراقب كل ممر. اجمع الأدوات، اكشف الأسرار، واختر طريق نجاتك.';

export const STORY_INTRO_SLIDES: StoryIntroSlide[] = [
  {
    chapterLabelAr: 'التمهيد · عاصفة منتصف الليل',
    titleAr: 'طريقٌ مقطوع وعاصفة بلا رحمة',
    bodyAr:
      'انحرفت سيارتك على طريقٍ مهجور بعد انقطاع الإشارة وهطول عاصفةٍ عنيفة. وسط الأشجار والضباب، لم يبدُ أمامك سوى ضوءٍ خافت يتسلل من نافذة منزلٍ ضخم ومعزول.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(51, 65, 85, 0.36), #030407 78%)',
  },
  {
    chapterLabelAr: 'الخطوة الأولى · البهو الكبير',
    titleAr: 'دخلتَ بحثاً عن النجدة...',
    bodyAr:
      'طرقْتَ الباب الثقيل فلم يجب أحد، لكنه فُتح ببطءٍ تحت ثقل الريح. خطوتَ إلى الصالة الرئيسية بحثاً عن هاتفٍ أو مساعدة، وما إن التفتَّ خلفك حتى أُوصِدت الأقفال المعدنية دفعةً واحدة!',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(120, 53, 15, 0.3), #040305 78%)',
  },
  {
    chapterLabelAr: 'الصمت المريب · مكانٌ مأهول',
    titleAr: 'هذا المنزل ليس فارغاً',
    bodyAr:
      'لا إشارة في هاتفك والكهرباء ترتجف في الجدران الرطبة. بين الأثاث المقلوب والممرات الطويلة ثمة كاميرات مراقبة قديمة وأثرُ أقدامٍ حديثة... صاحب هذا المنزل — جعفريتو — يعيش هنا، ويراقب خطواتك.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(153, 27, 27, 0.36), #050102 78%)',
  },
  {
    chapterLabelAr: 'طريقا النجاة · استكشف بحذر',
    titleAr: 'الهروب لن يكون سهلاً',
    bodyAr:
      'المخرج الرئيسي مقفولٌ بأربعة أقفال معقدة، وفي المرآب الخلفي تقبع سيارةٌ قديمة تحتاج قطعاً مفقودة لتدور من جديد. استكشف الغرف، اقرأ الملاحظات، حل الألغاز، وابقَ حياً.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(185, 28, 28, 0.44), #000000 80%)',
  },
];

export const GAMEPLAY_STORY_BEATS: Record<JafaritoStoryBeatId, JafaritoStoryBeat> = {
  enter_estate: {
    id: 'enter_estate',
    chapterAr: 'الصالة الرئيسية · البداية',
    textAr:
      'انغلقت الأبواب خلفك وانقطعت الاتصالات! استكشف المنزل، فتّش الغرف عن الأدوات والملاحظات، واختر بين إصلاح سيارة المرآب أو فتح أقفال البوابة الرئيسية.',
  },
  first_clue: {
    id: 'first_clue',
    chapterAr: 'أثرٌ في الغرف',
    textAr:
      'هذه القصاصات لم تُكتب من فراغ... كل غرفة تخفي طرف خيط عن جعفريتو، وعن أماكن الأدوات الموزعة في الطوابق.',
  },
  surveillance_truth: {
    id: 'surveillance_truth',
    chapterAr: 'غرفة المراقبة',
    textAr:
      'الشاشات المصدوعة لا تزال تسجّل! جعفريتو لم يغادر هذا المنزل منذ سنوات... والممر السري في المكتبة قد يقودك لما أخفاه.',
  },
  storage_breached: {
    id: 'storage_breached',
    chapterAr: 'غرفة التخزين',
    textAr:
      'انفتح قفل المخزن أخيراً! هذه المعدات والقطع تفتح أمامك مسارين للهروب — إمّا تجميع أجزاء السيارة أو كسر أقفال البوابة.',
  },
  secret_library_opened: {
    id: 'secret_library_opened',
    chapterAr: 'الممر السري · المكتبة',
    textAr:
      'تزحزحت الخزانة الخشبية بصوتٍ ثقيل لتكشف ممراً سرياً خلف الجدران! خُذ حذرك: الأصوات العالية تجذب جعفريتو فوراً.',
  },
  basement_red_light: {
    id: 'basement_red_light',
    chapterAr: 'القبو المظلم',
    textAr:
      'الضوء الأحمر الخافت بالكاد يكشف جدران القبو الرطبة... هنا تتقاطع الأنابيب القديمة وتُحفظ أخطر أسرار المنزل.',
  },
  car_repair_progress: {
    id: 'car_repair_progress',
    chapterAr: 'المرآب · تجهيز السيارة',
    textAr:
      'تم تركيب قطعة جديدة في سيارة المرآب! استمر في جمع وتركيب القطع الخمس — البطارية، المفتاح، قطعة المحرك، الإطار، والوقود.',
  },
  main_door_progress: {
    id: 'main_door_progress',
    chapterAr: 'البوابة الرئيسية · تفكيك الأقفال',
    textAr:
      'سقط أحد أقفال البوابة الرئيسية! بقي القليل لفتح الممر إلى الساحة الخارجية والنجاة عبر البوابة الحديدية.',
  },
  escape_ready: {
    id: 'escape_ready',
    chapterAr: 'لحظة الحسم!',
    textAr:
      'المخرج مفتوح أمامك الآن! اندفع نحو الحرية قبل أن يغلق جعفريتو الطريق عليك في الظلام!',
  },
};

export const ESTATE_DISCOVERIES: Record<string, EstateDiscoveryItem> = {
  note_foyer_log: {
    id: 'note_foyer_log',
    kind: 'note',
    titleAr: 'ورقة ممزقة على طاولة الصالة',
    locationAr: 'الصالة الرئيسية',
    bodyAr:
      '«إن كنت تقرأ هذا بعد أن انغلق الباب خلفك، فلا تصدّق أن المنزل مهجور. الهاتف مقطوع من غرفة المراقبة، وإصلاح السيارة في المرآب أو تحطيم الأقفال الأربعة هو أملك الوحيد.»',
  },
  tape_surveillance_1: {
    id: 'tape_surveillance_1',
    kind: 'recording',
    titleAr: 'شريط مراقبة رقم #03',
    locationAr: 'غرفة المراقبة',
    bodyAr:
      '«صوت جعفريتو في التسجيل: دخل ضيف جديد في العاصفة... ظنّ أنه يبحث عن مساعدة. أخفيتُ مفتاح الصيانة في القبو، وخبّأتُ مفتاح النحاس خلف رفوف المكتبة القديمة. لن يخرج بسهولة!»',
  },
  note_garage_checklist: {
    id: 'note_garage_checklist',
    kind: 'note',
    titleAr: 'دفتر صيانة السيارة القديمة',
    locationAr: 'مرآب السيارات',
    bodyAr:
      '«قائمة تشغيل السيارة: (1) بطارية السيارة — في القبو قرب المولد، (2) قطعة المحرك — في غرفة الصيانة بعد فك الترس، (3) جالون الوقود — داخل غرفة التخزين المغلقة، (4) الإطار الاحتياطي — في غرفة النوم العلوية، (5) مفتاح السيارة — وراء الممر السري للمكتبة.»',
  },
  note_library_book: {
    id: 'note_library_book',
    kind: 'note',
    titleAr: 'مخطوطة الرف المتحرك',
    locationAr: 'المكتبة القديمة',
    bodyAr:
      '«في الممر الخلفي خلف المكتبة يحتفظ جعفريتو بمقتنيات من مرّوا قبلك. حرّك المجلد الأحمر المشقوق على الرف لتنزلق الخزانة، لكن استعد لهدير الخشب القديم.»',
  },
  clue_symbol_1: {
    id: 'clue_symbol_1',
    kind: 'symbol_clue',
    titleAr: 'لوح الملاحظة الأول (الرمز 1)',
    locationAr: 'غرفة الطعام الكبيرة',
    bodyAr:
      'نُقِش على إطار اللوحة المائلة خلف مائدة الطعام: «الترتيب الأول لقفل الباب الرئيسي هو رمز العين (👁) التي لا تغفو».',
    symbolHint: { position: 1, symbolId: 'eye' },
  },
  clue_symbol_2: {
    id: 'clue_symbol_2',
    kind: 'symbol_clue',
    titleAr: 'مذكرة المراقبة الثانية (الرمز 2)',
    locationAr: 'غرفة المراقبة',
    bodyAr:
      'ملصق أصفر تحت الشاشة اليسرى: «ثاني رمز في قفل الرموز القديم هو الهلال (🌙) — ساعة العاصفة».',
    symbolHint: { position: 2, symbolId: 'moon' },
  },
  clue_symbol_3: {
    id: 'clue_symbol_3',
    kind: 'symbol_clue',
    titleAr: 'حفر الحجر الثالث (الرمز 3)',
    locationAr: 'القبو المظلم',
    bodyAr:
      'خُطَّ بالطباشير الأحمر على حجر القبو: «الرمز الثالث لقفل المخرج هو الجمجمة (💀)».',
    symbolHint: { position: 3, symbolId: 'skull' },
  },
  clue_symbol_4: {
    id: 'clue_symbol_4',
    kind: 'symbol_clue',
    titleAr: 'يوميات الغرفة العلوية (الرمز 4)',
    locationAr: 'غرفة النوم العلوية',
    bodyAr:
      'صفحة أخيرة مخبأة تحت السرير: «الرمز الرابع والأخير لفتح القفل الأثري هو المفتاح (🗝) — الترتيب الكامل: عين ← هلال ← جمجمة ← مفتاح».',
    symbolHint: { position: 4, symbolId: 'key' },
  },
  tape_basement_victim: {
    id: 'tape_basement_victim',
    kind: 'recording',
    titleAr: 'تسجيل مسجّل باليد — القبو',
    locationAr: 'القبو المظلم',
    bodyAr:
      '«إن وصلت للقبو... احذر الخشب الصارخ في الطابق العلوي والممر الطويل، فجعفريتو يسمع الخطوات السريعة. قطّاعة الأقفال في غرفة التخزين هي الحل لسلسلة الباب الرئيسي!»',
  },
};

export const MAIN_CIPHER_SOLUTION: EstateSymbolId[] = ['eye', 'moon', 'skull', 'key'];
