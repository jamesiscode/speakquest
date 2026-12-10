import type { Level } from '../types/readAloud';

export type DebateLevel = 'P4' | 'P5' | 'P6';
export type DebateSide = 'for' | 'against';
export type DebateDifficulty = 'easy' | 'medium' | 'hard';

export interface DebateSideContent {
  side: DebateSide;
  label: string;
  stanceSummary: string;
  focusSkill: string;
  easy: {
    modelSpeech: string;
  };
  medium: {
    frames: string[];
    linkingChips: string[];
    exampleSpeech: string;
  };
  hard: {
    bulletCues: string[];
    keyConnectors: string[];
    exampleSpeech: string;
  };
}

export interface DebateTopic {
  id: string;
  level: DebateLevel;
  number: 1 | 2;
  motion: string;
  category: string;
  forSide: DebateSideContent;
  againstSide: DebateSideContent;
}

export const DEBATE_LEVELS: DebateLevel[] = ['P4', 'P5', 'P6'];

export function isDebateLevel(level: Level): level is DebateLevel {
  return level === 'P4' || level === 'P5' || level === 'P6';
}

export const DEBATE_TOPICS: DebateTopic[] = [
  // Primary 4
  {
    id: 'deb-p4-1',
    level: 'P4',
    number: 1,
    motion: 'Primary students should have no homework on weekends.',
    category: 'School & Family Life',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'Students need weekend rest, outdoor play, and family time.',
      focusSkill: 'Clear opening opinion, steady pauses at commas, and confident final -s/-ed endings.',
      easy: {
        modelSpeech:
          'Good morning, teachers and classmates. I strongly agree that primary students should have no homework on weekends. First, we already work hard from Monday to Friday and need two days to rest our minds. For example, students can visit parks, ride bicycles, or read storybooks with their parents on Saturday. When we relax over the weekend, we return to school feeling fresh and ready to learn. Therefore, weekend homework should be removed for primary students.',
      },
      medium: {
        frames: [
          'I strongly agree that primary students should have no homework on weekends because ___.',
          'First, after five busy school days, students need time to ___.',
          'For example, on Saturday and Sunday, my family and I can ___.',
          'Therefore, giving us homework-free weekends helps us ___.',
        ],
        linkingChips: [
          'In addition,',
          'rest our minds',
          'family time',
          'As a result,',
          'feel refreshed',
        ],
        exampleSpeech:
          'I strongly agree that primary students should have no homework on weekends because rest helps children grow healthy and happy. First, after five busy school days, students need time to sleep well and play outdoors. For example, on Saturday and Sunday, my family and I can hike in a country park or visit Grandma for dim sum. Therefore, giving us homework-free weekends helps us feel refreshed for Monday morning.',
      },
      hard: {
        bulletCues: [
          'Busy weekday schedule from Monday to Friday',
          'Time for outdoor sports, hobbies, and rest',
          'Quality weekend bonding with family',
          'Higher energy and focus on Monday morning',
        ],
        keyConnectors: [
          'I firmly believe that...',
          'Firstly,',
          'For instance,',
          'Furthermore,',
          'In conclusion,',
        ],
        exampleSpeech:
          'I firmly believe that primary students should enjoy homework-free weekends. Firstly, children spend five full days studying and attending after-school activities, so their brains need proper rest. For instance, students can join swimming classes, practise music, or spend warm family time together. Furthermore, well-rested students concentrate much better in class on Monday. In conclusion, removing weekend homework supports both happiness and better learning.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'A small amount of weekend homework keeps learning habits strong.',
      focusSkill: 'Polite disagreement tone, clear word stress on reasons, and crisp final consonants.',
      easy: {
        modelSpeech:
          'Good morning, everyone. I respectfully disagree with the motion because a small amount of weekend homework helps students remember what they learnt. First, if we stop reading and practising for two whole days, it is easy to forget new vocabulary and maths steps. For example, spending just twenty minutes on a short worksheet keeps our skills sharp. Parents can also check our progress and encourage us at home. Therefore, light weekend homework is helpful for primary students.',
      },
      medium: {
        frames: [
          'I respectfully disagree that students should have no weekend homework because ___.',
          'First, a short task on Saturday helps us ___.',
          'For example, if I spend twenty minutes reviewing, I can ___.',
          'Therefore, keeping light weekend homework is good because ___.',
        ],
        linkingChips: [
          'However,',
          'good study habits',
          'remember clearly',
          'In fact,',
          'not too much',
        ],
        exampleSpeech:
          'I respectfully disagree that students should have no weekend homework because short practice builds steady study habits. First, a short task on Saturday helps us remember new English words before Monday arrives. For example, if I spend twenty minutes reviewing, I can still play outside for the rest of the day. Therefore, keeping light weekend homework is good because it balances learning and fun.',
      },
      hard: {
        bulletCues: [
          'Short revision prevents forgetting weekday lessons',
          'Builds responsibility and time-management habits',
          'Chance for parents to see school progress',
          'Light tasks still leave plenty of play time',
        ],
        keyConnectors: [
          'I respectfully oppose the motion...',
          'To begin with,',
          'For example,',
          'On the other hand,',
          'To sum up,',
        ],
        exampleSpeech:
          'I respectfully oppose the motion because light weekend homework strengthens our learning. To begin with, two full days without any revision can make new spelling and maths formulas fade quickly. For example, one short reading exercise takes less than half an hour and leaves plenty of time for games and family outings. It also lets parents see how well we are doing at school. To sum up, sensible weekend homework builds confident, independent learners.',
      },
    },
  },
  {
    id: 'deb-p4-2',
    level: 'P4',
    number: 2,
    motion: 'Every primary class should keep a class pet.',
    category: 'Classroom Community',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'Caring for a class pet teaches teamwork, kindness, and responsibility.',
      focusSkill: 'Warm persuasive voice, clear list pauses, and strong consonant clusters.',
      easy: {
        modelSpeech:
          'Hello, judges and friends. I strongly believe that every primary class should keep a class pet. First, taking turns to feed a goldfish or a hamster teaches students to be responsible and caring. For example, classmates can work in small pairs to clean the habitat and write daily observation notes. A friendly pet also makes the classroom feel cheerful and helps nervous students relax. Therefore, having a class pet brings wonderful lessons beyond textbooks.',
      },
      medium: {
        frames: [
          'I strongly believe that every primary class should keep a class pet because ___.',
          'First, when students take turns caring for an animal, they learn ___.',
          'For example, our class could keep a small pet like ___ and ___.',
          'Therefore, a class pet would make our classroom ___.',
        ],
        linkingChips: [
          'work together',
          'learn responsibility',
          'Besides,',
          'gentle and kind',
          'For this reason,',
        ],
        exampleSpeech:
          'I strongly believe that every primary class should keep a class pet because it teaches kindness and teamwork every day. First, when students take turns caring for an animal, they learn responsibility and patience. For example, our class could keep a small pet like a turtle and record how much it eats each morning. Therefore, a class pet would make our classroom a warmer, happier place to learn.',
      },
      hard: {
        bulletCues: [
          'Daily care builds teamwork and responsibility',
          'Real-life science observation of animal habits',
          'Calming effect on stressed or shy students',
          'Easy-to-care pets like fish or turtles',
        ],
        keyConnectors: [
          'I am strongly in favour of...',
          'First of all,',
          'For instance,',
          'Moreover,',
          'For these reasons,',
        ],
        exampleSpeech:
          'I am strongly in favour of keeping a class pet in every primary classroom. First of all, feeding a pet on a roster teaches pupils teamwork and real responsibility. For instance, watching goldfish or a small tortoise up close turns science lessons into exciting real-life discoveries. Moreover, a gentle animal helps students feel calm and cheerful during busy school weeks. For these reasons, every class would benefit from a well-cared-for class pet.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'Classrooms can be noisy, and some students have allergies or weekend care issues.',
      focusSkill: 'Clear explanation of cause and effect, steady pacing, and crisp -s/-ed endings.',
      easy: {
        modelSpeech:
          'Good morning, teachers and classmates. I disagree that every primary class should keep a class pet. First, loud classroom bells and thirty lively students can easily frighten small animals. Second, some classmates may have fur allergies, and nobody stays at school during long holidays to look after the pet. Instead of keeping animals indoors, students can visit nature parks or read wildlife books. Therefore, classrooms are not the best home for pets.',
      },
      medium: {
        frames: [
          'I disagree that every primary class should keep a class pet because ___.',
          'First, a busy classroom is not safe or comfortable for animals since ___.',
          'For example, during school holidays or long weekends, ___.',
          'Therefore, instead of a class pet, classes should ___.',
        ],
        linkingChips: [
          'allergies',
          'noisy environment',
          'In addition,',
          'holiday care',
          'As a result,',
        ],
        exampleSpeech:
          'I disagree that every primary class should keep a class pet because animals need quiet spaces and full-time care. First, a busy classroom is not safe or comfortable for animals since noise and sudden movements can scare them. For example, during school holidays or long weekends, no teachers or pupils are in the room to feed them. Therefore, instead of a class pet, classes should grow green plants together.',
      },
      hard: {
        bulletCues: [
          'Classroom noise and crowds stress small animals',
          'Risk of student allergies or accidental bites',
          'No caretaker during weekends and holidays',
          'Classroom plants or park visits as better alternatives',
        ],
        keyConnectors: [
          'I must disagree with this motion...',
          'Firstly,',
          'Another concern is...',
          'Instead,',
          'In short,',
        ],
        exampleSpeech:
          'I must disagree with this motion because a primary classroom is not a suitable home for a pet. Firstly, constant chatter and bell sounds can cause real stress to sensitive creatures. Another concern is student allergies and the problem of who feeds the animal during typhoon days or long holidays. Instead, classes can care for classroom plants or visit local nature reserves safely. In short, keeping pets out of classrooms protects both animals and students.',
      },
    },
  },

  // Primary 5
  {
    id: 'deb-p5-1',
    level: 'P5',
    number: 1,
    motion: 'Students should use e-tablets instead of heavy paper textbooks at school.',
    category: 'Digital Learning',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'E-tablets lighten heavy school bags, save paper, and offer interactive tools.',
      focusSkill: 'Clear multi-syllable words (textbooks, interactive, backpacks) and smooth phrasing.',
      easy: {
        modelSpeech:
          'Ladies and gentlemen, I strongly support using e-tablets instead of heavy paper textbooks at school. First, Hong Kong students often carry backpacks stuffed with thick books, which can hurt their backs and shoulders. With one light tablet, pupils can store every subject, listen to audio pronunciation, and zoom into diagrams easily. E-tablets also save thousands of sheets of paper every term, helping protect our forests. Therefore, switching to e-tablets makes learning lighter, greener, and smarter.',
      },
      medium: {
        frames: [
          'I strongly support using e-tablets instead of heavy paper textbooks because ___.',
          'First, carrying one slim tablet helps protect students from ___.',
          'For example, on an e-tablet, students can ___.',
          'Therefore, replacing paper textbooks with e-tablets is a smart choice since ___.',
        ],
        linkingChips: [
          'heavy backpacks',
          'eco-friendly',
          'Moreover,',
          'interactive audio',
          'Consequently,',
        ],
        exampleSpeech:
          'I strongly support using e-tablets instead of heavy paper textbooks because modern classrooms need lighter, smarter tools. First, carrying one slim tablet helps protect students from carrying heavy backpacks up and down the stairs. For example, on an e-tablet, students can check dictionary meanings instantly and watch science animations. Therefore, replacing paper textbooks with e-tablets is a smart choice since it saves trees and boosts classroom engagement.',
      },
      hard: {
        bulletCues: [
          'Protects backs and shoulders from heavy schoolbags',
          'Instant access to audio clips, dictionaries, and videos',
          'Reduces paper waste and printing costs',
          'All notes and books organised in one device',
        ],
        keyConnectors: [
          'I firmly advocate that...',
          'To start with,',
          'A clear example is...',
          'On top of that,',
          'For all these reasons,',
        ],
        exampleSpeech:
          'I firmly advocate that students should use e-tablets instead of heavy paper textbooks. To start with, lugging six or seven thick books in a backpack every morning is tiring and unhealthy for growing backs. A clear example is that one lightweight tablet holds every subject alongside built-in dictionaries and clear audio guides. On top of that, digital books cut down paper waste and keep every worksheet neatly organised. For all these reasons, e-tablets are the better way forward.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'Paper books protect eyesight, avoid distractions, and never run out of battery.',
      focusSkill: 'Controlled pacing, contrasting connectors ("however", "unlike"), and clear endings.',
      easy: {
        modelSpeech:
          'Good afternoon, teachers and fellow students. I oppose replacing paper textbooks with e-tablets because protecting our eyesight and focus comes first. Staring at bright screens for six lessons a day causes tired eyes and makes it tempting to open games or messages. Unlike tablets, paper books never run out of battery, freeze during a lesson, or crack if dropped on the floor. Students also remember information better when they highlight and write notes on real pages. Therefore, traditional textbooks should stay in our classrooms.',
      },
      medium: {
        frames: [
          'I oppose replacing paper textbooks with e-tablets because ___.',
          'First, using screens all day at school can harm ___.',
          'For example, unlike paper books, an e-tablet can easily ___.',
          'Therefore, keeping paper textbooks helps students ___.',
        ],
        linkingChips: [
          'eye strain',
          'avoid distractions',
          'However,',
          'run out of battery',
          'In conclusion,',
        ],
        exampleSpeech:
          'I oppose replacing paper textbooks with e-tablets because printed books protect our eyes and keep us focused. First, using screens all day at school can harm our eyesight since we already use devices at home. For example, unlike paper books, an e-tablet can easily run out of battery right in the middle of a test. Therefore, keeping paper textbooks helps students concentrate calmly without pop-up distractions.',
      },
      hard: {
        bulletCues: [
          'Prolonged screen time increases eye strain and fatigue',
          'Pop-ups and apps distract students during lessons',
          'Battery failure, Wi-Fi drops, and repair costs',
          'Better memory when reading and annotating on paper',
        ],
        keyConnectors: [
          'I strongly disagree with...',
          'Firstly,',
          'Unlike digital screens,',
          'Furthermore,',
          'In summary,',
        ],
        exampleSpeech:
          'I strongly disagree with replacing paper textbooks with e-tablets. Firstly, looking at glowing screens from morning assembly until after-school homework places heavy strain on young eyes. Unlike digital screens, printed textbooks never lose battery power, suffer Wi-Fi delays, or tempt learners with distracting notifications. Furthermore, writing notes in pencil on real paper helps students remember key points far more deeply. In summary, paper textbooks remain safer, fairer, and more reliable for primary learning.',
      },
    },
  },
  {
    id: 'deb-p5-2',
    level: 'P5',
    number: 2,
    motion: 'School tuck shops should only sell healthy snacks and water.',
    category: 'Health & Nutrition',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'Healthy tuck shop choices prevent sugar crashes and build lifelong habits.',
      focusSkill: 'Expressive emphasis on persuasive points and clean pronunciation of food terms.',
      easy: {
        modelSpeech:
          'Good morning, judges and classmates. I strongly agree that school tuck shops should only sell healthy snacks and water. During recess, sugary drinks and fried snacks give us a quick burst of energy followed by a sleepy crash in the next lesson. If the tuck shop sells fresh fruit cups, wholemeal sandwiches, and plain water, students stay alert and protect their teeth. Schools teach health education in class, so our tuck shop should match what we learn. Therefore, offering only nutritious snacks helps every pupil thrive.',
      },
      medium: {
        frames: [
          'I strongly agree that school tuck shops should only sell healthy snacks and water because ___.',
          'First, eating sugary snacks or drinking sweet drinks at recess can cause ___.',
          'For example, healthier choices such as ___ give students ___.',
          'Therefore, a healthy-only tuck shop encourages students to ___.',
        ],
        linkingChips: [
          'steady energy',
          'protect our teeth',
          'Additionally,',
          'fresh fruit',
          'As a result,',
        ],
        exampleSpeech:
          'I strongly agree that school tuck shops should only sell healthy snacks and water because good food fuels better learning. First, eating sugary snacks or drinking sweet drinks at recess can cause tired eyes and poor focus during afternoon lessons. For example, healthier choices such as apple slices, corn cups, and water give students steady energy without excess sugar. Therefore, a healthy-only tuck shop encourages students to build smart eating habits early.',
      },
      hard: {
        bulletCues: [
          'Avoids afternoon sugar crashes and sleepiness',
          'Protects teeth and supports healthy growth',
          'School tuck shop should match health lessons',
          'Tasty healthy options like fruit, yoghurt, and sandwiches',
        ],
        keyConnectors: [
          'I am firmly in favour of...',
          'First and foremost,',
          'For instance,',
          'In addition,',
          'Ultimately,',
        ],
        exampleSpeech:
          'I am firmly in favour of selling only healthy snacks and water at school tuck shops. First and foremost, sugary snacks and soft drinks cause sudden energy spikes that leave students sluggish in class. For instance, tasty options like chilled fruit, boiled corn, and whole-grain buns provide steady energy while protecting growing teeth. In addition, schools should practise what they teach in health lessons rather than tempting pupils with junk food. Ultimately, a healthy tuck shop supports sharper minds and stronger bodies.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'Occasional treats teach self-control and keep recess choices enjoyable.',
      focusSkill: 'Balanced tone, smooth transitions, and clear distinction between "should" and "should not".',
      easy: {
        modelSpeech:
          'Hello, everyone. I respectfully disagree that school tuck shops should ban all treats and sell only healthy food. While healthy snacks are important, enjoying a small biscuit or an occasional iced lemon tea teaches students how to practise balance and self-control. If the tuck shop removes every favourite snack, some children may simply buy unhealthy sweets from shops outside school instead. Offering a mix of healthy meals alongside small, portion-controlled treats is much fairer. Therefore, students should be trusted to make balanced choices.',
      },
      medium: {
        frames: [
          'I respectfully disagree that tuck shops should only sell healthy snacks and water because ___.',
          'First, having both healthy snacks and occasional small treats teaches students ___.',
          'For example, if a tuck shop removes all treats, some pupils might ___.',
          'Therefore, offering a balanced menu is better because ___.',
        ],
        linkingChips: [
          'self-control',
          'balanced choices',
          'However,',
          'small portions',
          'For this reason,',
        ],
        exampleSpeech:
          'I respectfully disagree that tuck shops should only sell healthy snacks and water because learning self-control is part of growing up. First, having both healthy snacks and occasional small treats teaches students how to make balanced choices on their own. For example, if a tuck shop removes all treats, some pupils might rush to convenience stores right after school. Therefore, offering a balanced menu is better because it keeps recess enjoyable and realistic.',
      },
      hard: {
        bulletCues: [
          'Students learn moderation and smart self-control',
          'Strict bans push kids toward outside shops after school',
          'Small treats celebrate hard work or birthdays',
          'Labelled portions better than total bans',
        ],
        keyConnectors: [
          'I beg to differ with the motion...',
          'To begin with,',
          'On the contrary,',
          'For example,',
          'Therefore,',
        ],
        exampleSpeech:
          'I beg to differ with the motion that tuck shops should only sell healthy snacks and water. To begin with, students need real practice in moderation, and choosing between fruit and a small treat helps build self-control. On the contrary, strict bans often push pupils to buy large packs of sweets outside school gates. For example, clear portion sizes and traffic-light labels guide smart eating without taking away all enjoyment. Therefore, balanced choice works better than an outright ban.',
      },
    },
  },

  // Primary 6
  {
    id: 'deb-p6-1',
    level: 'P6',
    number: 1,
    motion: 'Primary students should have 45 minutes of daily outdoor sports or recess.',
    category: 'Well-being & Active Life',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'Daily outdoor movement boosts concentration, physical fitness, and mental health.',
      focusSkill: 'Confident S1-interview delivery, varied pitch for key points, and clean pauses.',
      easy: {
        modelSpeech:
          'Honourable judges, teachers, and classmates, I strongly support giving primary students forty-five minutes of daily outdoor sports or recess. In Hong Kong, upper-primary pupils spend long hours sitting at desks preparing for tests and secondary school interviews. Daily outdoor exercise strengthens our hearts, refreshes our brains, and reduces stress so we actually learn faster afterwards. Furthermore, team games like basketball and badminton build friendships and sportsmanship that no worksheet can teach. For these reasons, daily outdoor time should be guaranteed for every child.',
      },
      medium: {
        frames: [
          'I strongly support giving primary students 45 minutes of daily outdoor sports or recess because ___.',
          'First, after long hours of sitting in class, outdoor movement helps students ___.',
          'For example, playing team sports or walking in the playground teaches ___.',
          'Therefore, making 45 minutes of outdoor activity a daily habit will ___.',
        ],
        linkingChips: [
          'reduce stress',
          'boost concentration',
          'Furthermore,',
          'team spirit',
          'In conclusion,',
        ],
        exampleSpeech:
          'I strongly support giving primary students 45 minutes of daily outdoor sports or recess because healthy bodies power sharp minds. First, after long hours of sitting in class, outdoor movement helps students release stress and regain concentration. For example, playing team sports or walking in the playground teaches cooperation, fairness, and resilience. Therefore, making 45 minutes of outdoor activity a daily habit will improve both happiness and academic focus.',
      },
      hard: {
        bulletCues: [
          'Counteracts long hours of sitting and screen study',
          'Proven boost to memory, mood, and afternoon focus',
          'Builds teamwork, resilience, and outdoor Vitamin D',
          'Prevents burnout before S1 transition',
        ],
        keyConnectors: [
          'I wholeheartedly support...',
          'Firstly,',
          'Beyond physical fitness,',
          'Research and experience show...',
          'To conclude,',
        ],
        exampleSpeech:
          'I wholeheartedly support providing forty-five minutes of daily outdoor sports or recess for every primary student. Firstly, upper-primary pupils face heavy academic demands, and daily fresh air prevents mental burnout. Beyond physical fitness, outdoor play stimulates brain alertness and helps students retain lessons much better in the afternoon. Playing group games also nurtures communication and resilience before secondary school. To conclude, daily outdoor exercise is an investment in healthier, happier learners.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'Tight school schedules, hot weather, and limited campus space make 45 daily minutes impractical.',
      focusSkill: 'Logical structure, measured persuasive tone, and crisp articulation of complex words.',
      easy: {
        modelSpeech:
          'Good afternoon, everyone. While exercise is valuable, I disagree that primary schools must schedule forty-five minutes of outdoor sports every single day. First, many Hong Kong school campuses are compact, and hot, humid, or rainy weather often makes outdoor playgrounds unsafe. Second, adding forty-five minutes of daily recess would either cut core lessons like English and science or force students to stay at school much later. Instead, two well-planned PE lessons plus short stretching breaks between classes are far more practical. Therefore, a flexible timetable works better than a strict daily rule.',
      },
      medium: {
        frames: [
          'While exercise is important, I disagree with making 45 minutes of outdoor sports compulsory every day because ___.',
          'First, Hong Kong schools often face challenges such as ___.',
          'For example, if 45 minutes are taken from the timetable every day, students might ___.',
          'Therefore, instead of a strict 45-minute rule, schools should ___.',
        ],
        linkingChips: [
          'compact campus',
          'humid weather',
          'timetable pressure',
          'Instead,',
          'more practical',
        ],
        exampleSpeech:
          'While exercise is important, I disagree with making 45 minutes of outdoor sports compulsory every day because school timetables and weather are unpredictable. First, Hong Kong schools often face challenges such as small playgrounds and sudden rainstorms or extreme heat warnings. For example, if 45 minutes are taken from the timetable every day, students might have to finish school later and rush home for dinner. Therefore, instead of a strict 45-minute rule, schools should combine PE lessons with short indoor movement breaks.',
      },
      hard: {
        bulletCues: [
          'Limited playground space in dense HK campuses',
          'Frequent rain, heat warnings, and poor air days',
          'Reduces core lesson time or lengthens school day',
          'Flexible PE + short classroom stretch breaks work better',
        ],
        keyConnectors: [
          'Although fitness matters, I oppose...',
          'To begin with,',
          'In practical terms,',
          'Rather than a rigid rule,',
          'Consequently,',
        ],
        exampleSpeech:
          'Although fitness matters, I oppose requiring forty-five minutes of outdoor sports every single day in primary school. To begin with, crowded urban campuses rarely have enough space for all classes to exercise safely at once, and Hong Kong summers bring intense heat and heavy rain. In practical terms, squeezing forty-five extra minutes into each day would shorten academic lessons or delay dismissal. Rather than a rigid rule, combining regular PE lessons with brisk classroom stretch breaks keeps pupils active without disrupting learning.',
      },
    },
  },
  {
    id: 'deb-p6-2',
    level: 'P6',
    number: 2,
    motion: 'AI study tools help students learn better than studying alone.',
    category: 'Future & Technology',
    forSide: {
      side: 'for',
      label: 'For (Agree)',
      stanceSummary: 'AI tools give instant feedback, clear explanations, and personalised practice.',
      focusSkill: 'Clear formal debate phrasing, steady rhythm on long sentences, and confident conclusion.',
      easy: {
        modelSpeech:
          'Good afternoon, judges and fellow debaters. I strongly agree that AI study tools help students learn better than studying completely alone. When a student gets stuck on a difficult maths problem or an English pronunciation rule at home, studying alone can feel frustrating. An AI tool acts like a patient tutor, offering instant feedback, step-by-step hints, and extra practice at the exact right level. Of course, students must still think carefully and avoid copying answers blindly. Used wisely, AI study tools build both confidence and independence.',
      },
      medium: {
        frames: [
          'I strongly agree that AI study tools help students learn better than studying alone because ___.',
          'First, when a pupil feels stuck while revising at home, an AI tool can ___.',
          'For example, in English speaking or writing practice, AI gives ___.',
          'Therefore, when used responsibly, AI study tools help learners ___.',
        ],
        linkingChips: [
          'instant feedback',
          'patient tutor',
          'step-by-step hints',
          'used responsibly',
          'In conclusion,',
        ],
        exampleSpeech:
          'I strongly agree that AI study tools help students learn better than studying alone because timely feedback turns mistakes into progress. First, when a pupil feels stuck while revising at home, an AI tool can explain tricky ideas in simple steps right away. For example, in English speaking or writing practice, AI gives immediate tips on word endings and grammar slips. Therefore, when used responsibly, AI study tools help learners grow faster and feel more confident.',
      },
      hard: {
        bulletCues: [
          'Immediate feedback prevents repeating the same mistakes',
          'Personalised difficulty and step-by-step hints',
          'Helps shy students ask questions anytime',
          'Must be used as a coach, not a shortcut',
        ],
        keyConnectors: [
          'I firmly maintain that...',
          'Firstly,',
          'A practical example is...',
          'Admittedly, students must...',
          'All in all,',
        ],
        exampleSpeech:
          'I firmly maintain that AI study tools help students learn better than studying completely alone. Firstly, studying alone often means waiting days to discover a mistake, whereas AI provides instant explanations and tailored follow-up practice. A practical example is checking oral pronunciation or reviewing grammar patterns at home before an assessment. Admittedly, students must use AI as a coach rather than copying full answers. All in all, smart guidance beats struggling in silence.',
      },
    },
    againstSide: {
      side: 'against',
      label: 'Against (Disagree)',
      stanceSummary: 'Studying alone builds deep thinking, memory, and resilience without over-reliance on AI.',
      focusSkill: 'Thoughtful counter-arguments, clear contrast stress, and strong closing cadence.',
      easy: {
        modelSpeech:
          'Honourable judges and classmates, I respectfully disagree that AI study tools are better than studying on our own. First, when students rely on instant AI hints every time a question feels hard, they miss the chance to struggle, think deeply, and solve problems independently. Second, AI tools can occasionally make mistakes, and in real school exams we must rely solely on our own memory and reasoning. Quiet solo study with a textbook and notebook trains real patience and original thinking. Therefore, independent study remains essential for true learning.',
      },
      medium: {
        frames: [
          'I respectfully disagree that AI study tools help students learn better than studying alone because ___.',
          'First, if students always depend on AI for quick answers, they may lose ___.',
          'For example, during a real school exam or oral interview, ___.',
          'Therefore, practising independently without AI builds ___.',
        ],
        linkingChips: [
          'independent thinking',
          'over-reliance',
          'In contrast,',
          'real exam conditions',
          'To sum up,',
        ],
        exampleSpeech:
          'I respectfully disagree that AI study tools help students learn better than studying alone because real learning requires personal effort. First, if students always depend on AI for quick answers, they may lose the patience to solve tough questions themselves. For example, during a real school exam or oral interview, no AI assistant is allowed beside our desk. Therefore, practising independently without AI builds stronger memory and genuine confidence.',
      },
      hard: {
        bulletCues: [
          'Over-reliance weakens independent problem-solving',
          'No AI allowed during real exams and interviews',
          'AI answers can sometimes be inaccurate or misleading',
          'Solo revision strengthens memory and grit',
        ],
        keyConnectors: [
          'I respectfully challenge this motion...',
          'First of all,',
          'In contrast,',
          'Furthermore,',
          'To conclude,',
        ],
        exampleSpeech:
          'I respectfully challenge this motion because true understanding grows when students think through challenges themselves. First of all, leaning on AI hints too quickly creates over-reliance and weakens our problem-solving muscles. In contrast, studying alone with notes and past errors forces our brain to recall facts and test ideas actively—just as we must do in real exams. Furthermore, AI tools are not always right and cannot replace human judgement. To conclude, independent study builds lasting skills that technology cannot hand us.',
      },
    },
  },
];

export function getDebatesForLevel(level: DebateLevel): DebateTopic[] {
  return DEBATE_TOPICS.filter((topic) => topic.level === level);
}
