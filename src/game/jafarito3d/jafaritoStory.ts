export interface StoryIntroSlide {
  chapterLabelAr: string;
  titleAr: string;
  bodyAr: string;
  atmosphereColor: string;
}

export type JafaritoStoryBeatId =
  | 'ch1_storm_arrival'
  | 'ch2_mansion_entered'
  | 'ch2_clock_solved'
  | 'ch3_secret_library'
  | 'ch3_safe_opened'
  | 'ch4_storm_forest'
  | 'ch5_catacomb_chamber'
  | 'ch5_truth_revealed'
  | 'ch6_final_gate'
  | 'ch6_ritual_banish'
  | 'ch6_secret_hatch';

export interface JafaritoStoryBeat {
  id: JafaritoStoryBeatId;
  chapterNum: number;
  chapterAr: string;
  textAr: string;
}

export interface JafaritoChapterMeta {
  num: number;
  titleAr: string;
  shortDescAr: string;
}

export const JAFARITO_CHAPTERS: JafaritoChapterMeta[] = [
  {
    num: 1,
    titleAr: 'الفصل الأول: الوصول إلى القصر واكتشاف المكان',
    shortDescAr: 'استكشف الطريق المظلم وكوخ الحارس تحت المطر لفتح بوابة القصر الكبرى.',
  },
  {
    num: 2,
    titleAr: 'الفصل الثاني: استكشاف القصر والأدلة الأولى',
    shortDescAr: 'فتّش بهو الرخام وقاعة الطعام، واقرأ رسالة المعماري لحل لغز ساعة الجد.',
  },
  {
    num: 3,
    titleAr: 'الفصل الثالث: الغرف السرية وألغاز المكتبة',
    shortDescAr: 'رتّب كتب المكتبة الأثرية لتحريك الجدار السري وافتح خزنة الأرقام والرموز.',
  },
  {
    num: 4,
    titleAr: 'الفصل الرابع: الغابة العاصفة والمنطقة المهجورة',
    shortDescAr: 'اخرج أثناء اشتداد البرق والرعد لجمع العتلة وميداليتي الشمس والقمر.',
  },
  {
    num: 5,
    titleAr: 'الفصل الخامس: الأقبية والغرفة السرية الحقيقية',
    shortDescAr: 'اكسر قفل القبو وانزل للغرفة السرية الضخمة لتكشف سر جعفريتو.',
  },
  {
    num: 6,
    titleAr: 'الفصل السادس: المواجهة الأخيرة عند البوابة',
    shortDescAr: 'اركض عبر نفق الهروب إلى البوابة الحديدية الكبرى أثناء عاصفة جعفريتو.',
  },
];

export const JAFARITO_MENU_TAGLINE_AR =
  'قصر آل جعفريتو الضخم، الغابة العاصفة، والأنفاق السرية تحت الأرض — 6 فصول من الرعب والألغاز المتشابكة قبل المواجهة الأخيرة عند البوابة.';

export const STORY_INTRO_SLIDES: StoryIntroSlide[] = [
  {
    chapterLabelAr: 'الفصل الأول · طريق وادي الضباب',
    titleAr: 'الوصول وسط العاصفة',
    bodyAr:
      'ضربت صاعقةٌ محرك سيارتك على الطريق الجبلي المؤدي لوادي الضباب. وسط المطر الغزير، تلمع فوانيس قصرٍ حجريٍ ضخم خلف الأشجار الكثيفة وكوخ حارسٍ مهجور.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(51, 65, 85, 0.38), #030407 78%)',
  },
  {
    chapterLabelAr: 'الفصل الثاني · القصر ذو الطوابق',
    titleAr: 'مفاتيح الأجنحة وساعة الجد',
    bodyAr:
      'قصر آل جعفريتو ليس منزلاً عادياً؛ ممراتٌ ملتوية، ثريا عملاقة، ونوافذ تتقاذف ستائرها الرياح. بين الرسائل المختومة بالشمع وساعة الجد تتناثر أولى الحقائق.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(120, 53, 15, 0.30), #040305 78%)',
  },
  {
    chapterLabelAr: 'الفصل الثالث · الغرف المخفية',
    titleAr: 'المكتبة والجدار المتحرك',
    bodyAr:
      'تروي دفاتر أمين المكتبة عن ممرٍّ سري خلف أحد الرفوف يقود إلى غرفة خزائن محصنة، بينما يطاردك السفاح ذو العين الحمراء والأذرع الستة في الطوابق.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(153, 27, 27, 0.36), #050102 78%)',
  },
  {
    chapterLabelAr: 'الفصل الرابع والخامس · تحت الأرض',
    titleAr: 'الغابة العاصفة ثم الغرفة السرية',
    bodyAr:
      'ستضطر للخروج نحو البئر المهجور وكوخ الغابة وسط الرعد، ثم العودة لكسر بوابة الأقبية والوصول إلى الغرفة السرية الضخمة التي تخفي أصل جعفريتو ومخرج الهروب.',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(180, 83, 9, 0.28), #030306 78%)',
  },
  {
    chapterLabelAr: 'الفصل السادس · القاعدة الذهبية',
    titleAr: 'استخدم كل أداة في حقيبتك',
    bodyAr:
      'كل مفتاحٍ أو ميداليةٍ أو رسالةٍ تلتقطها تُحفظ في حقيبة أدواتك المنظمة. اختبئ داخل الخزائن وتحت الأسِرّة عند سماع نبض قلبك... فجعفريتو لا يرحم عند البوابة الأخيرة!',
    atmosphereColor: 'radial-gradient(circle at 50% 42%, rgba(220, 38, 38, 0.44), #000000 80%)',
  },
];

export const GAMEPLAY_STORY_BEATS: Record<JafaritoStoryBeatId, JafaritoStoryBeat> = {
  ch1_storm_arrival: {
    id: 'ch1_storm_arrival',
    chapterNum: 1,
    chapterAr: 'الفصل الأول · الطريق العاصف',
    textAr:
      'البوابة الحديدية الكبرى خلفك مقفلة بسلاسل ضخمة! أمامك القصر، وعلى يسار الطريق يقبع كوخ الحارس القديم — افتشه للعثور على فانوس العاصفة ومفتاح القصر.',
  },
  ch2_mansion_entered: {
    id: 'ch2_mansion_entered',
    chapterNum: 2,
    chapterAr: 'الفصل الثاني · البهو المهيب',
    textAr:
      'انفتح الباب المزدوج للقصر بصريرٍ مرعب! اقرأ رسالة المعماري المختومة على الطاولة، وتفقد ساعة الجد في عمق البهو لفتح المكتبة الأثرية.',
  },
  ch2_clock_solved: {
    id: 'ch2_clock_solved',
    chapterNum: 2,
    chapterAr: 'الفصل الثاني · سر الساعة',
    textAr:
      'تحركت تروس الساعة وتوقفت عند منتصف الليل! التقط مفتاح المكتبة الأثرية من الدرج المخفي، واحذر خطوات جعفريتو في الممرات.',
  },
  ch3_secret_library: {
    id: 'ch3_secret_library',
    chapterNum: 3,
    chapterAr: 'الفصل الثالث · الخزانة المتحركة',
    textAr:
      'انزلقت خزانة الكتب العملاقة جانباً لتكشف غرفة الأرشيف السرية! استخدم أدلة اللوحات ودفتر أمين المكتبة لفتح الخزنة المعدنية.',
  },
  ch3_safe_opened: {
    id: 'ch3_safe_opened',
    chapterNum: 3,
    chapterAr: 'الفصل الثالث · خريطة الوادي',
    textAr:
      'انفتحت الخزنة! معك الآن مفتاح بوابة الغابة الخلفية ولوح الشفرة — حان وقت الخروج إلى العاصفة في الجناح الغربي.',
  },
  ch4_storm_forest: {
    id: 'ch4_storm_forest',
    chapterNum: 4,
    chapterAr: 'الفصل الرابع · العاصفة في الغابة',
    textAr:
      'تشتد الرياح والبرق خارج القصر! ابحث عن العتلة الحديدية في المنطقة المهجورة، ثم اجمع ميدالية الشمس وميدالية القمر بين الكوخ والبئر، وقد خرج جعفريتو لمطاردتك!',
  },
  ch5_catacomb_chamber: {
    id: 'ch5_catacomb_chamber',
    chapterNum: 5,
    chapterAr: 'الفصل الخامس · أنفاق تحت الأرض',
    textAr:
      'انخلع قفل السرداب! هذه الأنفاق المظلمة تقود إلى الغرفة السرية الضخمة تحت القصر. اعثر على ميدالية العين الثالثة وضع الميداليات الثلاث على المذبح!',
  },
  ch5_truth_revealed: {
    id: 'ch5_truth_revealed',
    chapterNum: 5,
    chapterAr: 'الفصل الخامس · الحقيقة المروعة',
    textAr:
      'اشتعل الختم الثلاثي! التقط وثيقة أصل جعفريتو والمفتاح الرئيسي: يمكنك الهرب عبر البوابة الحديدية الكبرى، أو فتح فتحة الطوارئ السفلية بزاوية القبو، أو الصعود للغرفة الطقسية العليا لختم جعفريتو!',
  },
  ch6_final_gate: {
    id: 'ch6_final_gate',
    chapterNum: 6,
    chapterAr: 'الفصل السادس · الهروب الأخير',
    textAr:
      'خرجتَ من النفق السري إلى العاصفة! جعفريتو يندفع بأقصى سرعة خلفك — اركض إلى البوابة الحديدية الكبرى (z = 48) واستخدم العتلة والمفتاح الرئيسي للنجاة!',
  },
  ch6_ritual_banish: {
    id: 'ch6_ritual_banish',
    chapterNum: 6,
    chapterAr: 'النهاية الطقسية · الغرفة العليا',
    textAr:
      'توهّجت الدائرة الطقسية في الطابق العلوي وابتلعت لعنة آل جعفريتو داخل القصر إلى الأبد!',
  },
  ch6_secret_hatch: {
    id: 'ch6_secret_hatch',
    chapterNum: 6,
    chapterAr: 'النهاية السرية · فتحة القبو الخفية',
    textAr:
      'انفتحت بوابة الفيضان السرية أسفل الغرفة المخفية لتقودك خارج وادي الضباب دون أن يلاحظك أحد!',
  },
};
