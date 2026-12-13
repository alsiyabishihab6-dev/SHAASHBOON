export interface StoryIntroSlide {
  chapterLabelAr: string;
  titleAr: string;
  bodyAr: string;
  atmosphereColor: string;
}

export type JafaritoStoryBeatId =
  | 'enter_mansion'
  | 'first_fuse'
  | 'basement_descent'
  | 'power_restored'
  | 'shed_opened'
  | 'study_unlocked'
  | 'final_sprint';

export interface JafaritoStoryBeat {
  id: JafaritoStoryBeatId;
  chapterAr: string;
  textAr: string;
}

/**
 * Brand-new long suspenseful horror narrative for THE BUTCHER JAFARITO (SXF4).
 * Separated cleanly across Opening Intro -> Active In-Game Chapters -> Part-1 Cliffhanger Finale.
 */
export const JAFARITO_MENU_TAGLINE_AR =
  'في ليلةٍ عاصفة على طريق وادي الضباب، حُبِستَ داخل قصر السفاح جعفريتو. أعد الطاقة للقبو، افتح أسرار المكتب، واهرب قبل أن تلتهمك عينه الواحدة.';

export const STORY_INTRO_SLIDES: StoryIntroSlide[] = [
  {
    chapterLabelAr: 'الفصل الأول · طريق وادي الضباب',
    titleAr: 'العاصفة التي لم تكن صدفة',
    bodyAr:
      'كنتَ تلاحق ملفاً قديماً عن اختفاء المسافرين عند منحدر وادي الضباب. عند منتصف الليل، انقطع بث المذياع وضربت صاعقةٌ محرك سيارتك، لتتوقف تماماً وسط غابةٍ يبتلعها المطر والظلام.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(51, 65, 85, 0.35), #030407 78%)',
  },
  {
    chapterLabelAr: 'الفصل الثاني · القصر المهجور',
    titleAr: 'قصر آل جعفريتو',
    bodyAr:
      'بين الأشجار الملتوية لاحَت نوافذ قصرٍ حجري ضخم. اندفعتَ عبر بوابته بحثاً عن هاتفٍ أو مأوى، وما إن خطوتَ داخل البهو الرخامي حتى انغلق القفل الإلكتروني خلفك بصوتٍ معدنيٍ حاسم.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(120, 53, 15, 0.28), #040305 78%)',
  },
  {
    chapterLabelAr: 'الفصل الثالث · أسطورة السفاح',
    titleAr: 'الجرّاح ذو العين الواحدة',
    bodyAr:
      'تروي السجلات الممزقة أن صاحب القصر — "جعفريتو" — رفض الشيخوخة والموت، فأجرى على نفسه جراحةً محرّمةً في القبو: مزّق أطرافه البشرية ليزرع مكانها ست أذرع عنكبوتية غارقة بالدم، وعيناً حمراء واحدة لا تنام.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(153, 27, 27, 0.36), #050102 78%)',
  },
  {
    chapterLabelAr: 'الفصل الرابع · خطة النجاة',
    titleAr: 'ثلاثة طوابق ومخرجٌ واحد',
    bodyAr:
      'البوابة الإلكترونية مفصولة عن الكهرباء وتحتاج إلى 3 فيوزات، ثم كسر صندوق المخزن بالعتلة في الحديقة لفتح مكتب جعفريتو، واستخراج الكود السري مع المفتاح الرئيسي في الجناح العلوي.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(180, 83, 9, 0.26), #030306 78%)',
  },
  {
    chapterLabelAr: 'الفصل الخامس · بداية الكابوس',
    titleAr: 'لا تُصدر صوتاً... لقد شعر بك',
    bodyAr:
      'توقفت خطواتك عند سماع صرير الخشب فوقك. اختبئ داخل الخزائن أو تحت الأسِرّة حين يشتد نبض قلبك... ولا تترك الكشاف مضاءً إن شعرت بعينه الحمراء تلاحقك في الممرات!',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(220, 38, 38, 0.42), #000000 80%)',
  },
];

export const GAMEPLAY_STORY_BEATS: Record<JafaritoStoryBeatId, JafaritoStoryBeat> = {
  enter_mansion: {
    id: 'enter_mansion',
    chapterAr: 'البداية · بهو القصر',
    textAr:
      'انغلق القفل الإلكتروني للبوابة! تملأ رائحة الصدأ والممرات الخشبية الطويلة المكان... ابحث عن 3 فيوزات لإعادة الطاقة من القبو.',
  },
  first_fuse: {
    id: 'first_fuse',
    chapterAr: 'أثرٌ في الظلام',
    textAr:
      'عثرتَ على أول فيوز! بجواره قصاصة ممزقة: "كل من نزل إلى قبو الجراحة لم يعد بنفس عدد الأطراف..."',
  },
  basement_descent: {
    id: 'basement_descent',
    chapterAr: 'النزول · قبو الذبح',
    textAr:
      'تهبط درجات الحجر المبلل نحو القبو... صدى خطوات جعفريتو يتردد في الأعلى ولوحة الكهرباء تقبع في الغرفة الشرقية.',
  },
  power_restored: {
    id: 'power_restored',
    chapterAr: 'التحوّل · عودة التيار',
    textAr:
      'اشتعلت الدوائر الكهربائية وارتفعت همهمة المولدات! الآن ابحث عن العتلة الحديدية وافتح صندوق المخزن في الحديقة الخلفية.',
  },
  shed_opened: {
    id: 'shed_opened',
    chapterAr: 'سر المخزن',
    textAr:
      'تحطّم قفل الصندوق! وجدتَ مفتاح مكتب جعفريتو مع ملاحظة دموية: "خبّأتُ رمز البوابة داخل مكتبي..."',
  },
  study_unlocked: {
    id: 'study_unlocked',
    chapterAr: 'مذكرات السفاح',
    textAr:
      'فُتح المكتب الخاص! السجل يكشف أن جعفريتو لم يكن وحده في هذا الوادي... خذ الورقة والمفتاح الرئيسي من الطابق العلوي!',
  },
  final_sprint: {
    id: 'final_sprint',
    chapterAr: 'المطاردة الأخيرة',
    textAr:
      'الباب الرئيسي مفتوح! كل أذرع السفاح تندفع نحوك — اركض بأقصى سرعتك عبر الممر العشبي إلى بوابة الشارع الحديدية!',
  },
};
