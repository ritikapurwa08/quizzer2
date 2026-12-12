import fs from "fs";
import path from "path";
import { SECOND_GRADE_TOPICS, SECOND_GRADE_SUBJECTS } from "../src/lib/constants/secondGradeMasterSyllabus";
import { comparePoolQuestions } from "../src/lib/pool/sortQuestions";

const CWD = process.cwd();
const RAJ_DIR = path.join(CWD, "data", "questions", "rajasthan-gk");
const IND_DIR = path.join(CWD, "data", "questions", "indian-gk");
const ENG_DIR = path.join(CWD, "data", "questions", "english", "topics");
const WG_FILE = path.join(CWD, "data", "questions", "world_india_gk", "output", "world_geography.json");
const IP_FILE = path.join(CWD, "data", "questions", "world_india_gk", "output", "indian_polity.json");

const OUT_SG_DIR = path.join(CWD, "data", "questions", "second-grade");
const OUT_EXTRA_DIR = path.join(CWD, "data", "questions", "extra");

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const TRIBE_REGEX = /जनजाति|सहरिया|गरासिया|भील|मीणा|डामोर|कथौड़ी|कथोड़ी|कंजर|सांसी|अनुसूचित जनजाति|आदिवासियों/;

function readJsonQuestions(filePath: string): any[] {
  if (!fs.existsSync(filePath)) return [];
  const raw = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  return Array.isArray(raw) ? raw : raw.questions || [];
}

function readRaj(num: number): any[] {
  return readJsonQuestions(path.join(RAJ_DIR, `topic_${String(num).padStart(2, "0")}.json`));
}

function optionsAsText(opts: any): string {
  if (!opts) return "";
  if (Array.isArray(opts)) {
    return opts.map((o) => (typeof o === "string" ? o : o?.text || "")).join(" ");
  }
  return Object.values(opts).join(" ");
}

/**
 * Normalizes ONLY structure for world_geography / indian_polity raw objects
 * WITHOUT altering the meaning of correct_answer or explanation!
 */
function normalizeWorldIndiaQuestion(raw: any, prefix: string, idx: number, subTopicName: string): any {
  const optsObj = raw.options;
  let optionsList: string[] = [];
  if (Array.isArray(optsObj)) {
    optionsList = optsObj.map((o: any) => (typeof o === "string" ? o : o?.text || ""));
  } else if (optsObj && typeof optsObj === "object") {
    optionsList = ["A", "B", "C", "D", "E"]
      .filter((k) => optsObj[k] !== undefined && String(optsObj[k]).trim() !== "")
      .map((k) => String(optsObj[k]).trim());
  }

  const rawAns = String(raw.correctAnswer || raw.correct_answer || raw.answer || "A").trim().toUpperCase();
  let answerLetter = "A";
  let correctAnswer = "opt1";
  const optM = rawAns.match(/^OPT(\d+)$/);
  if (optM) {
    const oIdx = Math.max(0, parseInt(optM[1], 10) - 1);
    answerLetter = LETTERS[oIdx] || "A";
    correctAnswer = `opt${oIdx + 1}`;
  } else if (LETTERS.includes(rawAns)) {
    const oIdx = LETTERS.indexOf(rawAns);
    answerLetter = rawAns;
    correctAnswer = `opt${oIdx + 1}`;
  }

  const qText = raw.questionText || raw.question || "";
  return {
    id: `${prefix}_${String(raw.id || idx + 1).padStart(4, "0")}`,
    source: "RPSC_PYQ",
    sourceId: raw.id,
    type: raw.type || "mcq",
    question: qText,
    questionText: qText,
    options: optionsList,
    answer: answerLetter,
    correctAnswer,
    explanation: raw.explanation || "",
    difficulty: raw.difficulty || "medium",
    ...(raw.exam ? { exam: raw.exam } : {}),
    ...(raw.year ? { year: raw.year } : {}),
    meta: {
      ...(raw.meta || {}),
      subTopic: subTopicName || raw.topic || "",
      sourceTopic: raw.topic || subTopicName || "",
    },
  };
}

function classifyHistory17(q: any): 11 | 12 | 13 | 15 | "extra" {
  const st = (q.meta?.subTopic || q.sourceTopic || "").trim();
  const txt = ((q.questionText || q.question || "") + " " + optionsAsText(q.options) + " " + (q.explanation || "")).toLowerCase();

  if (st === "महाजनपद काल में राजस्थान") {
    return /बैराठ|विराटनगर|आहड़|कालीबंगा|गणेश्वर|नगरी|बालाथल|बागोर/.test(txt) ? 11 : "extra";
  }
  if (st === "राजपूत युग" || st === "गुर्जर प्रतिहार वंश" || st === "राजस्थान की मध्यकालीन प्रशासनिक व्यवस्था") {
    return "extra";
  }
  if (st === "राजस्थान के अन्य राजवंश") {
    return /अलाउद्दीन|खिलजी|इल्तुतमिश|सल्तनत|रणथंभौर|रणथम्भौर|जालोर|कान्हड़देव/.test(txt) ? 12 : "extra";
  }
  if (st === "राजस्थान का इतिहास जानने के स्त्रोत") {
    if (/बैराठ|भाब्रू|घोसुंडी|बड़ली|नगरी|कालीबंगा|आहड़|गणेश्वर/.test(txt)) return 11;
    if (/बिजौलिया|चिरवा|कीर्तिस्तम्भ|कीर्ति स्तंभ|रणकपुर प्रशस्ति|कुंभलगढ़ प्रशस्ति|अचलेश्वर|हम्मीर महाकाव्य|कान्हड़दे प्रबंध|पृथ्वीराज विजय|पृथ्वीराज रासो/.test(txt)) return 12;
    if (/राजप्रशस्ति|जगन्नाथराय|अमरसार|आमेर शिलालेख|हल्दीघाटी|अकबर|जहांगीर|औरंगजेब|शाहजहाँ|शाहजहां|बीकानेर प्रशस्ति|जूनागढ़ प्रशस्ति|रायसिंह प्रशस्ति/.test(txt)) return 13;
    return "extra";
  }
  if (st === "चौहान वंश") {
    if (/1821|मांगरोल|जालिम सिंह|1857|अंग्रेज|ईस्ट इंडिया|सहायक संधि|मराठा|जयप्पा|लार्ड|कर्नल|बूंदी के शासक/.test(txt) && !/पृथ्वीराज|विग्रहराज|अर्णोराज|अजयराज|हम्मीर|कान्हड़देव|गोविंदराज/.test(txt)) {
      return "extra";
    }
    if (/मुगल|अकबर|बाबर|जहांगीर|औरंगजेब|शाहजहाँ|सुर्जन हाड़ा|रतन हाड़ा|हाड़ा.*अकबर/.test(txt) && !/अलाउद्दीन|पृथ्वीराज/.test(txt)) {
      return 13;
    }
    return 12;
  }
  if (st === "मेवाड़ का गुहिल वंश") {
    if (/चेतावनी रा चूँगट्या|चेतावनी रा चुंगट्या|केसरी सिंह|केसरीसिंह/.test(txt)) return 15;
    if (/शम्भू सिंह|शंभू सिंह|सज्जन सिंह|फतह सिंह|फतेह सिंह|भूपाल सिंह|भीमसिंह|1818|अंग्रेज|ईस्ट इंडिया|प्रजामंडल|सहायक संधि|हुरड़ा|मराठा|पिंडारी|कृष्णा कुमारी|गिंगोली/.test(txt) && !/सांगा|प्रताप|कुम्भा|कुंभा|राजसिंह|अमरसिंह|उदयसिंह|रतनसिंह|बप्पा|हम्मीर|जैत्रसिंह/.test(txt)) {
      return "extra";
    }
    if (/सांगा|संग्राम सिंह|खानवा|खातौली|बाड़ी|गागरोन|बयाना|बाबर|राणा प्रताप|महाराणा प्रताप|हल्दीघाटी|दिवेर|अकबर|उदयसिंह|पन्नाधाय|बनवीर|अमरसिंह|अमर सिंह|खुर्रम|जहांगीर|राजसिंह|चारुमति|औरंगजेब|देबारी|जगतसिंह|कर्णसिंह|जगत सिंह|मुगल|शाहजहाँ|शाहजहां|राणे जगपत/.test(txt)) {
      return 13;
    }
    return 12;
  }
  if (st === "आमेर का कछवाहा वंश") {
    if (/भारमल|बिहारीमल|भगवंतदास|भगवानदास|मानसिंह|मिर्जा राजा जयसिंह|मिर्ज़ा राजा जयसिंह|जयसिंह प्रथम|पुरंदर|अकबर|जहांगीर|शाहजहाँ|शाहजहां|औरंगजेब|मुगल|हल्दीघाटी|काबुल|बंगाल|बिहार|फर्रुखसियर|धौलपुर समझौते|जीज.?मुहम्मदशाही|मालवा सूबे/.test(txt)) {
      return 13;
    }
    if (/पजवन|पंजनदेव|पृथ्वीराज कछवाहा.*खानवा/.test(txt)) {
      return /खानवा/.test(txt) ? 13 : 12;
    }
    return "extra";
  }
  if (st === "राठौड़ वंश") {
    if (/मालदेव|शेरशाह|गिरी.*सुमेल|सुमेल|पाहेबा|साहेबा|चंद्रसेन|चन्द्रसेन|भद्राजूण|नागौर दरबार|कल्याणमल|रायसिंह|दलपत सिंह|अकबर|जहांगीर|शाहजहाँ|शाहजहां|औरंगजेब|मुगल|जसवंत सिंह|जसवंतसिंह|दुर्गादास|अजीत सिंह|अजीतसिंह|अमर सिंह राठौड़|मतीरे की राड़|गंगवाणा|मुहणोत|सूरसिंह|गजसिंह|करणसिंह|राणीसर|अनूपसिंह|अनूप सिंह|अनूपविवेक|राव गांगा/.test(txt)) {
      return 13;
    }
    return "extra";
  }
  return "extra";
}

function classifyWorldGeo(q: any): 34 | 35 | 36 | "extra" {
  const top = (q.topic || "").toLowerCase();
  const qOnly = (q.question || "").toLowerCase();
  const full = (top + " " + qOnly + " " + optionsAsText(q.options) + " " + (q.explanation || "")).toLowerCase();

  if (/रासायनिक तत्व|इतिहासिक देश|अफगानिस्तान के शहर|semiconductor|करेंसी|राजधानी.*देश|स्थल.*स्मारक|यलोस्टोन|एफिल टावर|agricultural census|display technology|computer fundamentals|1080p|मशीनी भाषा|विद्युत प्रतिरोध/.test(top + " " + qOnly)) {
    return "extra";
  }
  if (/भारत की अंतरराष्ट्रीय सीमा|राज्य गठन.*भारत|भारत का अक्षांशीय|भू‑स्खलन/.test(top + " " + qOnly)) {
    return 36;
  }
  if (/पर्यावरण|प्रदूषण|ओजोन|ओज़ोन|ग्रीनहाउस|ग्लोबल वार्मिंग|वैश्विक तापमान|वनोन्मूलन|जैव विविधता|मानव व्यवसाय|प्राथमिक व्यवसाय|द्वितीयक|तृतीयक|स्थानांतरण कृषि|झूमिंग|तुंग्या|जनसंख्या|प्रवास|मरुस्थलीकरण|जलवायु परिवर्तन|क्योटो|पेरिस समझौता|अम्ल वर्षा|चिपको|बायोस्फीयर|नगरीकरण|औद्योगिक|industrial|उद्योग|रूर|बर्मिंघम|लॉरिन|कोयला|पेट्रोलियम|तेल भंडार|वेनेज़ुएला|बाख़ु|कॉफ़ी|केला उत्पादन|शंकुधारी वन/.test(full)) {
    return 35;
  }
  if (/महाद्वीप|महासागर|गर्त|पर्वत|पठार|मरुस्थल|रेगिस्तान|जलडमरूमध्य|जलडमर|जलसंधि|जल संधि|पवन|व्यापारिक|पछुआ|मानसून|चक्रवात|अक्षांश|अश्व अक्षांश|समुद्री धारा|धारा|समुद्र|सागर|प्रवाल|नदी|नदियाँ|झील|द्वीप|प्रायद्वीप|पैंजिया|पैंथालासा|वलन|प्लेट|भूकंप|भूकम्प|ज्वालामुखी|वायुमंडल|एल नीनो|ला नीना|रोअरिंग|तिथि रेखा|कर्क|मकर|भूमध्य|पृथ्वी|अपरदन|स्थलमंडल|महाद्वीपीय|टेक्टोनिक|अंटार्कटिका|ऑस्ट्रेलिया|एशिया|अफ्रीका|यूरोप|अमेरिका|टेथिस|जलप्रपात|कोपेन/.test(full)) {
    return 34;
  }
  return "extra";
}

function classifyIndianPolity(q: any): 8 | 29 | 39 | 40 | 41 | 42 | 43 | 44 | 55 | "extra" {
  const top = (q.topic || "").toLowerCase();
  const full = (top + " " + (q.question || "") + " " + optionsAsText(q.options) + " " + (q.explanation || "")).toLowerCase();

  if (/tribal.*rajasthan/.test(top)) return 8;
  if (/पंचायती राज|panchayati|ग्राम सभा|जिला परिषद|नगरपालिका/.test(top) && !/संघ सूची|केंद्र/.test(top)) return 29;
  if (/rajasthan|archives management|msme|lok seva guarantee/.test(top)) return "extra";
  if (/five year plan|economic indicator|पंचवर्षीय योजना|विदेशी व्यापार|gdp|मुद्रास्फीति|नीति आयोग/.test(full)) return 39;

  if (/विदेश नीति|नेहरू|पंचशील|गुटनिरपेक्ष|संयुक्त राष्ट्र|दक्षेस|सार्क|brics|पड़ोसी देश|शीत युद्ध|विदेश संबंध|अंतरराष्ट्रीय समझौते|article 51|अनुच्छेद 51/.test(full)) {
    return 44;
  }
  if (/संविधान सभा|संवैधानिक विकास|अंबेडकर|अम्बेडकर|1919|1935|1909|1773|1833|charter act|कैबिनेट मिशन|प्रारूप समिति|उद्देश्य प्रस्ताव|प्रस्तावना|उद्देशिका|भारतीय संविधान निर्माण|अनुसूची|संविधान के स्रोत|nature of indian union|concurrent list|संविधान संशोधन|संवैधानिक संशोधन|राज्य पुनर्गठन|state reorgani/.test(full)) {
    return 40;
  }
  if (/नागरिकता|मौलिक अधिकार|मूल अधिकार|मूलभूत अधिकार|निवारक निरोध|article 23|अनुच्छेद 12|अनुच्छेद 14|अनुच्छेद 15|अनुच्छेद 16|अनुच्छेद 17|अनुच्छेद 18|अनुच्छेद 19|अनुच्छेद 20|अनुच्छेद 21|अनुच्छेद 22|अनुच्छेद 23|अनुच्छेद 24|अनुच्छेद 25|अनुच्छेद 29|अनुच्छेद 32|रिट|बन्दी प्रत्यक्षीकरण|परमादेश|नीति निदेशक|नीति[‑\- ]?निर्देश|निर्देशात्मक|directive principles|dpsp|मौलिक कर्तव्य|मूल कर्तव्य|स्वर्ण सिंह|अनुच्छेद 51a|अनुच्छेद 51क|अनुच्छेद 44|अनुच्छेद 40|अनुच्छेद 39|अनुच्छेद 48|समान नागरिक संहिता|अस्पृश्यता/.test(full)) {
    return 41;
  }
  if (/राष्ट्रपति|उपराष्ट्रपति|प्रधानमंत्री|मंत्रिपरिषद|महान्यायवादी|महाभियोग|अध्यादेश|क्षमादान|सामूहिक उत्तरदायित्व|अनुच्छेद 74|अनुच्छेद 75|अनुच्छेद 76|अनुच्छेद 52|अनुच्छेद 53|अनुच्छेद 54|अनुच्छेद 56|अनुच्छेद 61|अनुच्छेद 63|अनुच्छेद 72|अनुच्छेद 123|मंत्रिमंडल/.test(full)) {
    return 42;
  }
  if (/संसद|लोकसभा|राज्यसभा|स्पीकर|लोकसभा अध्यक्ष|संसदीय समिति|धन विधेयक|वित्त विधेयक|सर्वोच्च न्यायालय|उच्चतम न्यायालय|सुप्रीम कोर्ट|मुख्य न्यायाधीश|कॉलेजियम|न्यायिक पुनरावलोकन|चुनाव आयोग|निर्वाचन आयोग|मुख्य निर्वाचन|अनुच्छेद 324|अनुच्छेद 79|अनुच्छेद 80|अनुच्छेद 81|अनुच्छेद 108|अनुच्छेद 110|अनुच्छेद 124|अनुच्छेद 143|दलबदल/.test(full)) {
    return 43;
  }
  if (/right to education|निःशुल्क और अनिवार्य बाल शिक्षा|rte अधिनियम/.test(full)) {
    return 55;
  }
  return "extra";
}

function run() {
  const topicBuckets = new Map<number, any[]>();
  for (const t of SECOND_GRADE_TOPICS) topicBuckets.set(t.id, []);

  const extraBuckets: Record<string, any[]> = {
    raj_gk_general_extra: [],
    raj_history_extra: [],
    raj_minerals_11_extra: [],
    raj_energy_12_extra: [],
    raj_transport_14_extra: [],
    raj_vocab_idioms_37_38_extra: [],
    raj_research_centers_47_extra: [],
    world_geo_extra: [],
    indian_geo_bonus_extra: [],
    indian_polity_extra: [],
    english_cet_extra: [],
  };

  const pushTopic = (id: number, list: any[], subTopicOverride?: string) => {
    const bucket = topicBuckets.get(id)!;
    for (const q of list) {
      const cloned = { ...q };
      if (subTopicOverride) {
        cloned.meta = { ...(cloned.meta || {}), subTopic: cloned.meta?.subTopic || subTopicOverride };
      }
      bucket.push(cloned);
    }
  };

  // ── 1. RAJASTHAN GEOGRAPHY (1-10) ──
  for (const q of readRaj(1)) {
    const txt = ((q.questionText || q.question || "") + " " + optionsAsText(q.options)).toLowerCase();
    if (/प्रतीक|राज्य पशु|राज्य पक्षी|राज्य वृक्ष|राज्य पुष्प|राज्य खेल|राज्य गीत|राज्य नृत्य|उपनाम|प्रथम राज्यपाल|प्रथम मुख्यमंत्री|प्रथम महिला|मरूकोकिला|शेर-ए-राजस्थान/.test(txt)) {
      extraBuckets.raj_gk_general_extra.push(q);
    } else {
      pushTopic(1, [q], "स्थिति, विस्तार एवं संभाग");
    }
  }
  pushTopic(1, readRaj(2), "भौतिक स्वरूप");
  pushTopic(2, readRaj(3));
  pushTopic(3, readRaj(6), "नदियाँ एवं झीलें");
  pushTopic(3, readRaj(7), "सिंचाई परियोजनाएँ एवं बाँध");
  pushTopic(4, readRaj(8));
  pushTopic(5, readRaj(9), "कृषि एवं फसलें");
  pushTopic(5, readRaj(5), "मृदा संसाधन");
  pushTopic(6, readRaj(10));

  for (const q of readRaj(4)) {
    const qOnly = q.questionText || q.question || "";
    if (TRIBE_REGEX.test(qOnly)) {
      pushTopic(8, [q], "जनजाति जनसांख्यिकी");
    } else {
      pushTopic(7, [q]);
    }
  }
  for (const q of readRaj(26)) {
    const qOnly = q.questionText || q.question || "";
    if (TRIBE_REGEX.test(qOnly)) {
      pushTopic(8, [q], "जनजाति सामाजिक जीवन व प्रथाएँ");
    } else {
      pushTopic(23, [q], "रीति-रिवाज एवं परंपराएँ");
    }
  }
  pushTopic(9, readRaj(13));
  pushTopic(10, readRaj(15));

  // Minerals (11), Energy (12), Transport (14) preserved cleanly in extra/
  extraBuckets.raj_minerals_11_extra.push(...readRaj(11));
  extraBuckets.raj_energy_12_extra.push(...readRaj(12));
  extraBuckets.raj_transport_14_extra.push(...readRaj(14));

  // ── 2. RAJASTHAN HISTORY (11-17) ──
  pushTopic(11, readRaj(16), "प्राचीन सभ्यताएँ");
  for (const q of readRaj(17)) {
    const dest = classifyHistory17(q);
    if (dest === "extra") {
      extraBuckets.raj_history_extra.push(q);
    } else {
      pushTopic(dest, [q]);
    }
  }
  pushTopic(14, readRaj(18));
  pushTopic(15, readRaj(20), "प्रजामंडल आंदोलन");
  pushTopic(15, readRaj(22), "राजनीतिक संगठन व पत्रकारिता");
  pushTopic(16, readRaj(19));
  pushTopic(17, readRaj(21));

  for (const q of readRaj(23)) {
    const st = (q.meta?.subTopic || q.sourceTopic || "").trim();
    if (st.includes("प्रेस") || st.includes("पत्रकारिता")) {
      pushTopic(15, [q], "समाचार पत्र एवं पत्रकारिता");
    } else if (st.includes("1857")) {
      pushTopic(14, [q]);
    } else {
      pushTopic(26, [q]);
    }
  }

  // ── 3. ART & CULTURE (18-26) ──
  pushTopic(18, readRaj(31));
  pushTopic(19, readRaj(32));
  pushTopic(20, readRaj(28));
  pushTopic(21, readRaj(29));
  pushTopic(22, readRaj(24), "राजस्थान के मेले");
  pushTopic(22, readRaj(25), "राजस्थान के त्योहार");
  pushTopic(23, readRaj(27), "वेशभूषा एवं आभूषण");
  pushTopic(23, readRaj(30), "हस्तशिल्प एवं हस्तकलाएँ");
  pushTopic(24, readRaj(33), "लोक संगीत एवं लोकगीत");
  pushTopic(24, readRaj(34), "लोक नृत्य एवं नाट्य");
  pushTopic(25, readRaj(35), "राजस्थानी भाषा एवं बोलियाँ");
  pushTopic(25, readRaj(36), "राजस्थानी साहित्य");
  extraBuckets.raj_vocab_idioms_37_38_extra.push(...readRaj(37), ...readRaj(38));

  // ── 4. RAJASTHAN POLITY (27-31) ──
  pushTopic(27, readRaj(39), "राज्यपाल");
  pushTopic(27, readRaj(40), "मुख्यमंत्री एवं मंत्रिपरिषद");
  pushTopic(28, readRaj(41), "राज्य विधानमंडल");
  pushTopic(28, readRaj(42), "उच्च न्यायालय");
  pushTopic(29, readRaj(44), "पंचायती राज");
  pushTopic(29, readRaj(45), "नगरीय स्वशासन");
  pushTopic(30, readRaj(43));
  pushTopic(31, readRaj(46));
  extraBuckets.raj_research_centers_47_extra.push(...readRaj(47));

  // ── 5. WORLD GEOGRAPHY (34-35) & INDIAN GEOGRAPHY (36-38) ──
  const wgList = readJsonQuestions(WG_FILE);
  wgList.forEach((raw, i) => {
    const dest = classifyWorldGeo(raw);
    const norm = normalizeWorldIndiaQuestion(raw, "wg", i, raw.topic || "");
    if (dest === "extra") extraBuckets.world_geo_extra.push(norm);
    else if (dest === 36) pushTopic(36, [norm], raw.topic || "भारत की सीमाएँ");
    else pushTopic(dest, [norm]);
  });

  pushTopic(36, readJsonQuestions(path.join(IND_DIR, "topic_36.json")));
  pushTopic(37, readJsonQuestions(path.join(IND_DIR, "topic_37.json")));
  pushTopic(38, readJsonQuestions(path.join(IND_DIR, "topic_38.json")));
  extraBuckets.indian_geo_bonus_extra.push(...readJsonQuestions(path.join(IND_DIR, "bonus_indian_geo.json")));

  // ── 6. INDIAN ECONOMY & POLITY (39-44) ──
  const ipList = readJsonQuestions(IP_FILE);
  ipList.forEach((raw, i) => {
    const dest = classifyIndianPolity(raw);
    const norm = normalizeWorldIndiaQuestion(raw, "ip", i, raw.topic || "");
    if (dest === "extra") extraBuckets.indian_polity_extra.push(norm);
    else pushTopic(dest, [norm]);
  });

  // ── 7. ENGLISH PAPER-II (57-100) ──
  const engFileMap: Array<[string, number]> = [
    ["56_Parts_of_Speech_–_Nouns.json", 57],
    ["58_Parts_of_Speech_–_Adjectives.json", 57],
    ["59_Parts_of_Speech_–_Adverbs.json", 57],
    ["60_Articles_and_Determiners.json", 58],
    ["61_Tenses_&_Sequence_of_Tenses.json", 59],
    ["62_Prepositions.json", 60],
    ["63_Modal_Auxiliaries.json", 61],
    ["64_Degrees_of_Adjectives.json", 62],
    ["65_Subordination_and_Coordination.json", 63],
    ["68_Proverbs_and_Idiomatic_Expressions.json", 68],
    ["69_Words_Often_Misspelt_and_Confused.json", 69],
    ["70_One_Word_Substitution.json", 70],
    ["71_Synonyms_and_Antonyms.json", 71],
    ["72_Phonetic_Transcription.json", 72],
    ["73_Basic_Sentence_Patterns.json", 73],
    ["74_Clause_Analysis_(SPOCA___SVOCA).json", 73],
  ];
  for (const [fname, destId] of engFileMap) {
    pushTopic(destId, readJsonQuestions(path.join(ENG_DIR, fname)));
  }

  for (const q of readJsonQuestions(path.join(ENG_DIR, "57_Parts_of_Speech_–_Verbs.json"))) {
    const src = (q.sourceTopic || q.topic || q.meta?.sourceTopic || "").toLowerCase();
    if (src.includes("subject-verb")) pushTopic(57, [q], "Subject-Verb Agreement");
    else pushTopic(57, [q], "Verbs");
  }

  for (const q of readJsonQuestions(path.join(ENG_DIR, "66_Transformation_of_Sentences.json"))) {
    const src = (q.sourceTopic || q.topic || q.meta?.sourceTopic || "").toLowerCase();
    if (src.includes("active")) pushTopic(65, [q]);
    else if (src.includes("direct")) pushTopic(66, [q]);
    else pushTopic(64, [q]);
  }

  for (const q of readJsonQuestions(path.join(ENG_DIR, "75_Reading_Comprehension_and_Vocabulary.json"))) {
    const src = (q.sourceTopic || q.topic || q.meta?.sourceTopic || "").toLowerCase();
    if (src.includes("reading comprehension")) {
      pushTopic(74, [q], "Reading Comprehension");
    } else if (src.includes("correction") || src.includes("error spotting")) {
      extraBuckets.english_cet_extra.push(q);
    } else {
      extraBuckets.english_cet_extra.push(q);
    }
  }

  // ── 8. DEDUPLICATE & WRITE SECOND GRADE 1..100 FILES ──
  fs.mkdirSync(OUT_SG_DIR, { recursive: true });
  fs.mkdirSync(OUT_EXTRA_DIR, { recursive: true });

  const subjectMap = new Map(SECOND_GRADE_SUBJECTS.map((s) => [s.slug, s]));
  let grandTotalTopicsQ = 0;

  console.log("=== SECOND GRADE 1-100 REBUILT TOPIC COUNTS ===");
  for (const topicMeta of SECOND_GRADE_TOPICS) {
    const rawList = topicBuckets.get(topicMeta.id) || [];
    const seenIds = new Set<string>();
    const seenStem = new Set<string>();
    const deduped: any[] = [];

    for (const q of rawList) {
      const qId = String(q.id || q.canonicalId || "").trim();
      const stem = String(q.questionText || q.question || "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      if (qId && seenIds.has(qId.toLowerCase())) continue;
      if (stem.length > 15 && seenStem.has(stem)) continue;
      if (qId) seenIds.add(qId.toLowerCase());
      if (stem.length > 15) seenStem.add(stem);

      const sub = subjectMap.get(topicMeta.subjectSlug)!;
      deduped.push({
        ...q,
        subject: sub.name,
        subjectHindi: sub.nameHindi,
        masterTopicId: topicMeta.id,
        topicId: topicMeta.id,
        masterTopic: topicMeta.nameHindi,
        topic: topicMeta.nameHindi,
      });
    }

    const sorted = deduped.sort(comparePoolQuestions);
    grandTotalTopicsQ += sorted.length;

    const outPath = path.join(OUT_SG_DIR, `topic_${String(topicMeta.id).padStart(3, "0")}.json`);
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          masterTopicId: topicMeta.id,
          masterTopic: topicMeta.nameHindi,
          name: topicMeta.name,
          subjectSlug: topicMeta.subjectSlug,
          paper: topicMeta.paper,
          totalAvailable: sorted.length,
          questions: sorted,
        },
        null,
        2
      ),
      "utf-8"
    );

    if (sorted.length > 0) {
      const setsCount = Math.ceil(sorted.length / 20);
      console.log(
        `Topic ${String(topicMeta.id).padStart(3, "0")}: ${String(sorted.length).padStart(4, " ")} Qs (${String(setsCount).padStart(2, " ")} sets) — ${topicMeta.nameHindi}`
      );
    }
  }

  let grandExtraQ = 0;
  console.log("\n=== EXTRA / QUARANTINE POOLS ===");
  for (const [key, list] of Object.entries(extraBuckets)) {
    const seenIds = new Set<string>();
    const cleanList = list.filter((q) => {
      const id = String(q.id || "").toLowerCase();
      if (id && seenIds.has(id)) return false;
      if (id) seenIds.add(id);
      return true;
    });
    grandExtraQ += cleanList.length;
    fs.writeFileSync(
      path.join(OUT_EXTRA_DIR, `${key}.json`),
      JSON.stringify({ category: key, totalAvailable: cleanList.length, questions: cleanList }, null, 2),
      "utf-8"
    );
    console.log(`  ${key.padEnd(32)}: ${cleanList.length} Qs`);
  }

  console.log(`\nGrand Total in Topics 1-100: ${grandTotalTopicsQ} Qs | Extra Quarry: ${grandExtraQ} Qs`);
}

run();
