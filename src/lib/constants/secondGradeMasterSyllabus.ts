export type ExamPaper = "paper_1" | "paper_2" | "extra";

export interface SecondGradeSubjectDef {
  id: string;
  order: number;
  paper: ExamPaper;
  slug: string;
  name: string;
  nameHindi: string;
  shortLabel: string;
  dropCapPrefix: string;
  dropCapRest: string;
  dropCapSub: string;
  accentColor: string;
  topicRange: [number, number];
}

export interface SecondGradeTopicDef {
  id: number; // 1..100 canonical RPSC 2nd Grade; 101+ reserved for CET/3rd Grade/VDO extras
  subjectSlug: string;
  paper: ExamPaper;
  partLabel?: string;
  name: string;
  nameHindi: string;
  slug: string;
  examTags?: Array<"2nd_grade" | "cet" | "3rd_grade" | "vdo">;
}

export const SECOND_GRADE_SUBJECTS: SecondGradeSubjectDef[] = [
  {
    id: "sg-raj-geo",
    order: 0,
    paper: "paper_1",
    slug: "rajasthan-geography",
    name: "Rajasthan Geography",
    nameHindi: "राजस्थान का भूगोल",
    shortLabel: "राजस्थान भूगोल",
    dropCapPrefix: "भू",
    dropCapRest: "गोल",
    dropCapSub: "राजस्थान",
    accentColor: "cyan",
    topicRange: [1, 10],
  },
  {
    id: "sg-raj-hist",
    order: 1,
    paper: "paper_1",
    slug: "rajasthan-history",
    name: "Rajasthan History",
    nameHindi: "राजस्थान का इतिहास",
    shortLabel: "इतिहास",
    dropCapPrefix: "इ",
    dropCapRest: "तिहास",
    dropCapSub: "राजस्थान",
    accentColor: "blue",
    topicRange: [11, 17],
  },
  {
    id: "sg-art-culture",
    order: 2,
    paper: "paper_1",
    slug: "art-culture",
    name: "Art & Culture",
    nameHindi: "कला एवं संस्कृति",
    shortLabel: "कला संस्कृति",
    dropCapPrefix: "क",
    dropCapRest: "ला",
    dropCapSub: "एवं संस्कृति",
    accentColor: "indigo",
    topicRange: [18, 26],
  },
  {
    id: "sg-raj-polity",
    order: 3,
    paper: "paper_1",
    slug: "rajasthan-polity",
    name: "Rajasthan Polity",
    nameHindi: "राजस्थान की राजव्यवस्था",
    shortLabel: "राज. राजव्यवस्था",
    dropCapPrefix: "रा",
    dropCapRest: "जव्यवस्था",
    dropCapSub: "राजस्थान",
    accentColor: "emerald",
    topicRange: [27, 31],
  },
  {
    id: "sg-current",
    order: 4,
    paper: "paper_1",
    slug: "current-affairs",
    name: "Current Affairs",
    nameHindi: "समसामयिक घटनाक्रम",
    shortLabel: "समसामयिक",
    dropCapPrefix: "क",
    dropCapRest: "रेंट",
    dropCapSub: "अफेयर्स",
    accentColor: "amber",
    topicRange: [32, 33],
  },
  {
    id: "sg-world-india-geo",
    order: 5,
    paper: "paper_1",
    slug: "world-india-geography",
    name: "World & India Geography",
    nameHindi: "विश्व एवं भारत का भूगोल",
    shortLabel: "विश्व व भारत भूगोल",
    dropCapPrefix: "वि",
    dropCapRest: "श्व व भारत",
    dropCapSub: "भूगोल",
    accentColor: "teal",
    topicRange: [34, 38],
  },
  {
    id: "sg-eco-polity",
    order: 6,
    paper: "paper_1",
    slug: "indian-economy-polity",
    name: "Indian Economy & Polity",
    nameHindi: "भारतीय अर्थव्यवस्था एवं राजव्यवस्था",
    shortLabel: "भारत राजव्यवस्था",
    dropCapPrefix: "भा",
    dropCapRest: "रत",
    dropCapSub: "अर्थ. व राजव्यवस्था",
    accentColor: "sky",
    topicRange: [39, 44],
  },
  {
    id: "sg-psychology",
    order: 7,
    paper: "paper_1",
    slug: "educational-psychology",
    name: "Educational Psychology",
    nameHindi: "शैक्षिक मनोविज्ञान",
    shortLabel: "मनोविज्ञान",
    dropCapPrefix: "म",
    dropCapRest: "नोविज्ञान",
    dropCapSub: "शैक्षिक",
    accentColor: "purple",
    topicRange: [45, 56],
  },
  {
    id: "sg-english",
    order: 8,
    paper: "paper_2",
    slug: "english",
    name: "English (Paper-II)",
    nameHindi: "English (Paper-II)",
    shortLabel: "English",
    dropCapPrefix: "E",
    dropCapRest: "nglish",
    dropCapSub: "Paper-II (57–100)",
    accentColor: "rose",
    topicRange: [57, 100],
  },
];

const t = (
  id: number,
  subjectSlug: string,
  paper: ExamPaper,
  nameHindi: string,
  name: string,
  slug: string,
  partLabel?: string
): SecondGradeTopicDef => ({
  id,
  subjectSlug,
  paper,
  partLabel,
  name,
  nameHindi,
  slug,
  examTags: ["2nd_grade"],
});

export const SECOND_GRADE_TOPICS: SecondGradeTopicDef[] = [
  // 1. राजस्थान का भूगोल (1-10)
  t(1, "rajasthan-geography", "paper_1", "1. भौतिक विशेषताएं (Physical Features)", "Physical Features of Rajasthan", "raj-physical-features"),
  t(2, "rajasthan-geography", "paper_1", "2. जलवायु (Climate)", "Climate of Rajasthan", "raj-climate"),
  t(3, "rajasthan-geography", "paper_1", "3. अपवाह तंत्र / नदियाँ (Drainage System)", "Drainage System and Rivers of Rajasthan", "raj-drainage-system"),
  t(4, "rajasthan-geography", "paper_1", "4. प्राकृतिक वनस्पति (Natural Vegetation)", "Natural Vegetation of Rajasthan", "raj-natural-vegetation"),
  t(5, "rajasthan-geography", "paper_1", "5. कृषि (Agriculture)", "Agriculture of Rajasthan", "raj-agriculture"),
  t(6, "rajasthan-geography", "paper_1", "6. पशुधन एवं डेयरी विकास (Livestock & Dairy)", "Livestock and Dairy Development of Rajasthan", "raj-livestock-dairy"),
  t(7, "rajasthan-geography", "paper_1", "7. जनसांख्यिकीय विशेषताएं (Demographics)", "Demographics of Rajasthan", "raj-demographics"),
  t(8, "rajasthan-geography", "paper_1", "8. जनजातियाँ (Tribes)", "Tribes of Rajasthan", "raj-tribes"),
  t(9, "rajasthan-geography", "paper_1", "9. उद्योग (Industries)", "Industries of Rajasthan", "raj-industries"),
  t(10, "rajasthan-geography", "paper_1", "10. पर्यटन और प्रमुख पर्यटन केंद्र", "Tourism and Major Tourist Centres of Rajasthan", "raj-tourism"),

  // 2. राजस्थान का इतिहास (11-17)
  t(11, "rajasthan-history", "paper_1", "11. प्राचीन स्थल (कालीबंगा, आहड़, गणेश्वर, बैराठ आदि)", "Ancient Sites (Kalibangan, Ahar, Ganeshwar, Bairath etc.)", "raj-ancient-sites"),
  t(12, "rajasthan-history", "paper_1", "12. प्रमुख राजवंश व सल्तनत संबंध (मेवाड़, रणथंभौर, जालोर)", "Major Dynasties & Relations with Sultanate (Mewar, Ranthambore, Jalore)", "raj-dynasties-sultanate"),
  t(13, "rajasthan-history", "paper_1", "13. राजस्थान और मुगल (सांगा, प्रताप, मानसिंह, चंद्रसेन, रायसिंह, राजसिंह)", "Rajasthan and Mughals (Sanga, Pratap, Man Singh, Chandrasen, Rai Singh, Raj Singh)", "raj-and-mughals"),
  t(14, "rajasthan-history", "paper_1", "14. 1857 की क्रांति", "Revolt of 1857 in Rajasthan", "raj-revolt-1857"),
  t(15, "rajasthan-history", "paper_1", "15. राजनीतिक जनजागृति व प्रजामंडल आंदोलन", "Political Awakening and Prajamandal Movements", "raj-prajamandal-awakening"),
  t(16, "rajasthan-history", "paper_1", "16. किसान और आदिवासी आंदोलन", "Peasant and Tribal Movements", "raj-peasant-tribal-movements"),
  t(17, "rajasthan-history", "paper_1", "17. राजस्थान का एकीकरण", "Integration of Rajasthan", "raj-integration"),

  // 3. कला एवं संस्कृति (18-26)
  t(18, "art-culture", "paper_1", "18. लोक देवता और देवियां", "Folk Deities and Goddesses of Rajasthan", "raj-folk-deities"),
  t(19, "art-culture", "paper_1", "19. राजस्थान के प्रमुख संत", "Major Saints and Sects of Rajasthan", "raj-saints"),
  t(20, "art-culture", "paper_1", "20. स्थापत्य कला: मंदिर, किले, महल और स्मारक", "Architecture: Temples, Forts, Palaces and Monuments", "raj-architecture"),
  t(21, "art-culture", "paper_1", "21. चित्रकला: विभिन्न स्कूल / शैलियाँ", "Painting Schools and Styles of Rajasthan", "raj-paintings"),
  t(22, "art-culture", "paper_1", "22. मेले और त्योहार (Fairs & Festivals)", "Fairs and Festivals of Rajasthan", "raj-fairs-festivals"),
  t(23, "art-culture", "paper_1", "23. रीति-रिवाज, वेशभूषा, आभूषण और हस्तशिल्प", "Customs, Costumes, Ornaments and Handicrafts", "raj-customs-attire-handicrafts"),
  t(24, "art-culture", "paper_1", "24. लोक संगीत, नृत्य और प्रदर्शन कला", "Folk Music, Dance and Performing Arts", "raj-music-dance-drama"),
  t(25, "art-culture", "paper_1", "25. भाषा और साहित्य", "Rajasthani Language and Literature", "raj-language-literature"),
  t(26, "art-culture", "paper_1", "26. राजस्थान की प्रमुख हस्तियां", "Prominent Personalities of Rajasthan", "raj-personalities"),

  // 4. राजस्थान की राजव्यवस्था (27-31)
  t(27, "rajasthan-polity", "paper_1", "27. राज्यपाल, मुख्यमंत्री और मंत्रिपरिषद", "Governor, Chief Minister and Council of Ministers", "raj-governor-cm-council"),
  t(28, "rajasthan-polity", "paper_1", "28. राज्य विधानसभा व उच्च न्यायालय", "State Legislative Assembly and High Court", "raj-vidhansabha-high-court"),
  t(29, "rajasthan-polity", "paper_1", "29. पंचायती राज व शहरी स्थानीय स्वशासन", "Panchayati Raj and Urban Local Self-Government", "raj-panchayati-urban-local"),
  t(30, "rajasthan-polity", "paper_1", "30. राज्य सचिवालय, संभागीय आयुक्त, जिला प्रशासन", "State Secretariat, Divisional Commissioner and District Administration", "raj-secretariat-district-admin"),
  t(31, "rajasthan-polity", "paper_1", "31. प्रमुख आयोग (RPSC, RSHRC, RSCW, RSFC, RSEC, RSLA) व लोकायुक्त", "Major Commissions and Lokayukta", "raj-commissions-lokayukta"),

  // 5. समसामयिक घटनाक्रम (32-33)
  t(32, "current-affairs", "paper_1", "32. प्रमुख व्यक्ति, स्थान, मुद्दे एवं नई कल्याणकारी योजनाएं", "Major Persons, Places, Issues & Welfare Schemes", "current-schemes-issues"),
  t(33, "current-affairs", "paper_1", "33. आर्थिक-राजनीतिक गतिशीलता, खेल-क्रीड़ा, पुरस्कार व पुस्तकें", "Socio-Economic & Political Trends, Sports, Awards & Books", "current-sports-awards-books"),

  // 6. विश्व एवं भारत का भूगोल (34-38)
  t(34, "world-india-geography", "paper_1", "34. महाद्वीप, महासागर और वैश्विक पवन तंत्र", "Continents, Oceans and Global Wind Systems", "world-continents-oceans-winds"),
  t(35, "world-india-geography", "paper_1", "35. पर्यावरणीय मुद्दे, प्रमुख मानव व्यवसाय, जनसंख्या व प्रवास", "Environmental Issues, Human Occupations, Population & Migration", "world-environment-population"),
  t(36, "world-india-geography", "paper_1", "36. भारत: भौतिक विशेषताएं एवं जलवायु तंत्र (मानसून)", "India: Physical Features and Climate System (Monsoon)", "india-physical-climate-monsoon"),
  t(37, "world-india-geography", "paper_1", "37. भारत: अपवाह तंत्र (नदियाँ)", "India: Drainage System (Rivers)", "india-drainage-rivers"),
  t(38, "world-india-geography", "paper_1", "38. भारत: प्राकृतिक वनस्पति, जैव विविधता व ऊर्जा संसाधन", "India: Natural Vegetation, Biodiversity and Energy Resources", "india-vegetation-biodiversity-energy"),

  // 7. भारतीय अर्थव्यवस्था एवं राजव्यवस्था (39-44)
  t(39, "indian-economy-polity", "paper_1", "39. कृषि, उद्योग, सेवा क्षेत्र में वृद्धि व भारत का विदेशी व्यापार", "Growth in Agriculture, Industry, Services & Foreign Trade of India", "india-economy-sectors-trade"),
  t(40, "indian-economy-polity", "paper_1", "40. संवैधानिक विकास, संविधान सभा और बी.आर. अंबेडकर की भूमिका", "Constitutional Development, Constituent Assembly & Dr. B.R. Ambedkar", "india-constitutional-development"),
  t(41, "indian-economy-polity", "paper_1", "41. नागरिकता, मौलिक अधिकार, नीति निदेशक तत्व व मौलिक कर्तव्य", "Citizenship, Fundamental Rights, DPSP and Fundamental Duties", "india-rights-dpsp-duties"),
  t(42, "indian-economy-polity", "paper_1", "42. राष्ट्रपति, उपराष्ट्रपति, प्रधानमंत्री और मंत्रिपरिषद", "President, Vice-President, Prime Minister & Council of Ministers", "india-executive-president-pm"),
  t(43, "indian-economy-polity", "paper_1", "43. संसद, सर्वोच्च न्यायालय और चुनाव आयोग", "Parliament, Supreme Court and Election Commission", "india-parliament-sc-ec"),
  t(44, "indian-economy-polity", "paper_1", "44. भारत की विदेश नीति, नेहरू का योगदान, प्रमुख शक्तियां व पड़ोसी देश", "India Foreign Policy, Nehru's Contribution & Neighbouring Countries", "india-foreign-policy-neighbours"),

  // 8. शैक्षिक मनोविज्ञान (45-56)
  t(45, "educational-psychology", "paper_1", "45. शैक्षिक मनोविज्ञान: प्रकृति, क्षेत्र और निहितार्थ", "Educational Psychology: Nature, Scope and Implications", "psy-nature-scope"),
  t(46, "educational-psychology", "paper_1", "46. अधिगमकर्ता का समग्र विकास (संज्ञानात्मक, सामाजिक, नैतिक, शारीरिक)", "Holistic Development of Learner", "psy-learner-development"),
  t(47, "educational-psychology", "paper_1", "47. अधिगम: अर्थ, प्रकार व व्यवहारवादी दृष्टिकोण", "Learning: Meaning, Types & Behaviourist Approaches", "psy-learning-behaviourist"),
  t(48, "educational-psychology", "paper_1", "48. अधिगम: संज्ञानात्मक, सामाजिक संज्ञानात्मक व रचनावादी दृष्टिकोण", "Learning: Cognitive, Social Cognitive & Constructivist Approaches", "psy-learning-cognitive-constructivist"),
  t(49, "educational-psychology", "paper_1", "49. व्यक्तित्व: सिद्धांत और मापन", "Personality: Theories and Assessment", "psy-personality"),
  t(50, "educational-psychology", "paper_1", "50. समायोजन और मानसिक स्वास्थ्य", "Adjustment and Mental Health", "psy-adjustment-mental-health"),
  t(51, "educational-psychology", "paper_1", "51. बुद्धि: अर्थ, सिद्धांत और मापन", "Intelligence: Meaning, Theories and Measurement", "psy-intelligence"),
  t(52, "educational-psychology", "paper_1", "52. सृजनात्मकता और भावनात्मक बुद्धिमत्ता (EI)", "Creativity and Emotional Intelligence (EI)", "psy-creativity-ei"),
  t(53, "educational-psychology", "paper_1", "53. अभिप्रेरणा: प्रकार, सिद्धांत और शिक्षण-अधिगम निहितार्थ", "Motivation: Types, Theories & Classroom Implications", "psy-motivation"),
  t(54, "educational-psychology", "paper_1", "54. व्यक्तिगत विभिन्नताएं: अर्थ, स्रोत और कक्षा निहितार्थ", "Individual Differences: Meaning, Sources & Implications", "psy-individual-differences"),
  t(55, "educational-psychology", "paper_1", "55. समावेशी शिक्षा (Inclusive Education)", "Inclusive Education", "psy-inclusive-education"),
  t(56, "educational-psychology", "paper_1", "56. 21वीं सदी के कौशल का विकास: अवधारणा और रणनीतियाँ", "Developing 21st Century Skills: Concept & Strategies", "psy-21st-century-skills"),

  // Paper-II: English (57-100)
  // Part-I: Secondary & Sr. Secondary Standard (57-72)
  t(57, "english", "paper_2", "57. Parts of Speech (Nouns, Verbs, Adjectives, Adverbs)", "Parts of Speech (Nouns, Verbs, Adjectives, Adverbs)", "eng-parts-of-speech", "Part-I: Grammar"),
  t(58, "english", "paper_2", "58. Use of Articles and Determiners", "Use of Articles and Determiners", "eng-articles-determiners", "Part-I: Grammar"),
  t(59, "english", "paper_2", "59. Tenses", "Tenses", "eng-tenses", "Part-I: Grammar"),
  t(60, "english", "paper_2", "60. Use of Prepositions", "Use of Prepositions", "eng-prepositions", "Part-I: Grammar"),
  t(61, "english", "paper_2", "61. Modal Auxiliaries", "Modal Auxiliaries", "eng-modal-auxiliaries", "Part-I: Grammar"),
  t(62, "english", "paper_2", "62. Degrees of Adjectives (Comparative & Superlative)", "Degrees of Adjectives (Comparative & Superlative)", "eng-degrees-adjectives", "Part-I: Grammar"),
  t(63, "english", "paper_2", "63. Subordination and Coordination (Compound & Complex)", "Subordination and Coordination (Compound & Complex)", "eng-subordination-coordination", "Part-I: Grammar"),
  t(64, "english", "paper_2", "64. Transformation: Affirmative, Negative, Interrogative & Imperative", "Transformation: Affirmative, Negative, Interrogative & Imperative", "eng-transformation-sentences", "Part-I: Grammar"),
  t(65, "english", "paper_2", "65. Transformation: Active and Passive Voice", "Transformation: Active and Passive Voice", "eng-active-passive", "Part-I: Grammar"),
  t(66, "english", "paper_2", "66. Transformation: Direct and Indirect Speech", "Transformation: Direct and Indirect Speech", "eng-direct-indirect", "Part-I: Grammar"),
  t(67, "english", "paper_2", "67. Phrasal Verbs", "Phrasal Verbs", "eng-phrasal-verbs", "Part-I: Grammar"),
  t(68, "english", "paper_2", "68. Proverbs & Idiomatic Expressions", "Proverbs & Idiomatic Expressions", "eng-proverbs-idioms", "Part-I: Grammar"),
  t(69, "english", "paper_2", "69. Words Often Misspelt and Confused", "Words Often Misspelt and Confused", "eng-misspelt-confused", "Part-I: Grammar"),
  t(70, "english", "paper_2", "70. One Word Substitution", "One Word Substitution", "eng-one-word-substitution", "Part-I: Grammar"),
  t(71, "english", "paper_2", "71. Synonyms and Antonyms", "Synonyms and Antonyms", "eng-synonyms-antonyms", "Part-I: Grammar"),
  t(72, "english", "paper_2", "72. Phonetic Transcription", "Phonetic Transcription", "eng-phonetic-transcription", "Part-I: Grammar"),

  // Part-II: Graduation Standard & Literature (73-93)
  t(73, "english", "paper_2", "73. Basic Sentence Patterns & Clause Analysis (SVOCA)", "Basic Sentence Patterns & Clause Analysis (SVOCA)", "eng-sentence-patterns-svoca", "Part-II: Graduation"),
  t(74, "english", "paper_2", "74. Reading Comprehension, Vocabulary & Poetry Appreciation", "Reading Comprehension, Vocabulary & Poetry Appreciation", "eng-comprehension-appreciation", "Part-II: Graduation"),
  t(75, "english", "paper_2", "75. Literary Devices (Simile, Metaphor, Personification, Pun, Hyperbole, Alliteration, Onomatopoeia)", "Literary Devices", "eng-literary-devices", "Part-II: Graduation"),
  t(76, "english", "paper_2", "76. Literary Forms (Sonnet, Ode, Elegy, Ballad, Soliloquy, Dramatic Monologue, Stream of Consciousness)", "Literary Forms", "eng-literary-forms", "Part-II: Graduation"),
  t(77, "english", "paper_2", "77. Major Literary Periods (Renaissance, Metaphysical, Jacobean, Neoclassical, Romantic, Victorian, Modern)", "Major Literary Periods", "eng-literary-periods", "Part-II: Graduation"),
  t(78, "english", "paper_2", "78. Major Literary Movements (Romanticism, Gothic, Pre-Raphaelite, Realism, Existentialism)", "Major Literary Movements", "eng-literary-movements", "Part-II: Graduation"),
  t(79, "english", "paper_2", "79. Shakespeare: Sonnet 30 & Milton: On His 23rd Birthday", "Shakespeare: Sonnet 30 & Milton: On His 23rd Birthday", "eng-poem-shakespeare-milton", "Poetry"),
  t(80, "english", "paper_2", "80. John Donne: The Sunne Rising & Dryden: A Song for St. Cecilia's Day", "John Donne: The Sunne Rising & Dryden: A Song for St. Cecilia's Day", "eng-poem-donne-dryden", "Poetry"),
  t(81, "english", "paper_2", "81. Wordsworth: The Solitary Reaper & Keats: A Thing of Beauty", "Wordsworth: The Solitary Reaper & Keats: A Thing of Beauty", "eng-poem-wordsworth-keats", "Poetry"),
  t(82, "english", "paper_2", "82. Browning: The Last Ride Together & Tennyson: Ulysses", "Browning: The Last Ride Together & Tennyson: Ulysses", "eng-poem-browning-tennyson", "Poetry"),
  t(83, "english", "paper_2", "83. T. S. Eliot: The Love Song of J. Alfred Prufrock", "T. S. Eliot: The Love Song of J. Alfred Prufrock", "eng-poem-eliot-prufrock", "Poetry"),
  t(84, "english", "paper_2", "84. Pablo Neruda: Keeping Quiet & Nissim Ezekiel: Night of the Scorpion", "Pablo Neruda: Keeping Quiet & Nissim Ezekiel: Night of the Scorpion", "eng-poem-neruda-ezekiel", "Poetry"),
  t(85, "english", "paper_2", "85. Kamala Das: My Mother at Sixty-Six & Kolatkar: The Bus", "Kamala Das: My Mother at Sixty-Six & Kolatkar: The Bus", "eng-poem-das-kolatkar", "Poetry"),
  t(86, "english", "paper_2", "86. Sri Aurobindo: The Pilgrim of Night & Toru Dutt: Our Casuarina Tree", "Sri Aurobindo: The Pilgrim of Night & Toru Dutt: Our Casuarina Tree", "eng-poem-aurobindo-dutt", "Poetry"),
  t(87, "english", "paper_2", "87. Francis Bacon: Of Studies & Addison: Meditations in Westminster Abbey", "Francis Bacon: Of Studies & Addison: Meditations in Westminster Abbey", "eng-prose-bacon-addison", "Prose, Fiction & Drama"),
  t(88, "english", "paper_2", "88. Charles Lamb: My Relations & G. B. Shaw: Freedom", "Charles Lamb: My Relations & G. B. Shaw: Freedom", "eng-prose-lamb-shaw", "Prose, Fiction & Drama"),
  t(89, "english", "paper_2", "89. Alphonse Daudet: The Last Lesson & Pearl S. Buck: The Enemy", "Alphonse Daudet: The Last Lesson & Pearl S. Buck: The Enemy", "eng-prose-daudet-buck", "Prose, Fiction & Drama"),
  t(90, "english", "paper_2", "90. Charles Dickens: A Tale of Two Cities", "Charles Dickens: A Tale of Two Cities", "eng-fiction-tale-two-cities", "Prose, Fiction & Drama"),
  t(91, "english", "paper_2", "91. R. K. Narayan: Malgudi Days", "R. K. Narayan: Malgudi Days", "eng-fiction-malgudi-days", "Prose, Fiction & Drama"),
  t(92, "english", "paper_2", "92. William Shakespeare: Macbeth", "William Shakespeare: Macbeth", "eng-drama-macbeth", "Prose, Fiction & Drama"),
  t(93, "english", "paper_2", "93. Anton Chekhov: A Marriage Proposal", "Anton Chekhov: A Marriage Proposal", "eng-drama-marriage-proposal", "Prose, Fiction & Drama"),

  // Part-III: Teaching Methods (94-100)
  t(94, "english", "paper_2", "94. Basic Principles of Second Language Teaching", "Basic Principles of Second Language Teaching", "eng-elt-principles", "Part-III: Teaching Methods"),
  t(95, "english", "paper_2", "95. Developing the Four Language Skills (LSRW)", "Developing the Four Language Skills (LSRW)", "eng-elt-lsrw", "Part-III: Teaching Methods"),
  t(96, "english", "paper_2", "96. Teaching of Language Forms (Prose, Poetry, Grammar, Composition)", "Teaching of Language Forms (Prose, Poetry, Grammar, Composition)", "eng-elt-language-forms", "Part-III: Teaching Methods"),
  t(97, "english", "paper_2", "97. Approaches & Methods: GTM, Direct & Structural Method", "Approaches & Methods: GTM, Direct & Structural Method", "eng-elt-gtm-direct-structural", "Part-III: Teaching Methods"),
  t(98, "english", "paper_2", "98. Approaches & Methods: Audio-Lingual & Communicative (CLT)", "Approaches & Methods: Audio-Lingual & Communicative (CLT)", "eng-elt-audiolingual-clt", "Part-III: Teaching Methods"),
  t(99, "english", "paper_2", "99. Remedial Teaching & Error Analysis in English", "Remedial Teaching & Error Analysis in English", "eng-elt-remedial-error-analysis", "Part-III: Teaching Methods"),
  t(100, "english", "paper_2", "100. Evaluation in English Language", "Evaluation in English Language", "eng-elt-evaluation", "Part-III: Teaching Methods"),
];
