import fs from "fs";
import path from "path";

const rawText = fs.readFileSync("data/questions/world_india_gk/raw/indian_geography_raw.txt", "utf8");
const f1: any[] = JSON.parse(fs.readFileSync("data/questions/world_india_gk/output/indian_geography.json", "utf8"));
const f2: any[] = JSON.parse(fs.readFileSync("data/questions/world_india_gk/output/new-indian-geo-question.json", "utf8"));

const rawLines = rawText.split(/\r?\n/);
const rawBlocks: { qText: string; examLine: string }[] = [];
for (let i = 0; i < rawLines.length; i++) {
  if (/^Ans\.?\s*\([^)]+\)/i.test(rawLines[i])) {
    const examLine = i > 0 ? rawLines[i - 1].trim() : "";
    let start = i - 2;
    while (start > 0 && i - start < 35) {
      if (/^Ans\.?\s*\(/i.test(rawLines[start])) {
        start++;
        break;
      }
      start--;
    }
    let realStart = start;
    for (let k = i - 2; k >= start; k--) {
      if (/^\d{1,2}\.\s/.test(rawLines[k].trim())) {
        realStart = k;
        break;
      }
    }
    rawBlocks.push({ qText: rawLines.slice(realStart, i - 1).join(" "), examLine });
  }
}

function bigrams(s: string): Set<string> {
  const clean = s.toLowerCase().replace(/[^\u0900-\u097Fa-z0-9]/g, "");
  const set = new Set<string>();
  for (let i = 0; i < clean.length - 2; i++) set.add(clean.slice(i, i + 3));
  return set;
}
const bGrams = rawBlocks.map((b) => bigrams(b.qText));

function findExamInfo(question: string): { exam?: string; year?: number } {
  const qg = bigrams(question);
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < rawBlocks.length; i++) {
    let inter = 0;
    for (const g of qg) if (bGrams[i].has(g)) inter++;
    const score = inter / Math.max(1, qg.size);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best !== -1 && bestScore >= 0.55) {
    const line = rawBlocks[best].examLine;
    if (/RPSC|Asst\. Prof|Sub Inspector|RAS|School Lect|Sr\. Teacher|Stenographer|ACF|Head Master|Archivist|Veterinary|Protection Officer|Clerk|LDC|Jailor|Engineer|Statistical|M\.V\.S\.I|Garden/i.test(line)) {
      const ym = line.match(/(19\d{2}|20\d{2})/);
      const year = ym ? parseInt(ym[1], 10) : undefined;
      const exam = line.replace(/\s+/g, " ").trim();
      return { exam, year };
    }
  }
  return {};
}

const DROP_IDS = new Set([
  // Duplicates (keep cleaner counterpart)
  26, 32, 57, 61, 116, 219,
  // Unfixable / deleted (*) / missing map
  152, 171, 174, 177, 193, 201, 218, 240,
  // Non-Geography / strictly Rajasthan-GK
  3, 9, 12, 27, 31, 41, 63, 64, 82, 90, 170, 185, 186, 187, 194, 205, 207, 216, 256, 261, 267, 269,
]);

const PATCHES: Record<number, Partial<any>> = {
  4: {
    correct_answer: "B",
    explanation: "RPSC ACF 2018 आधिकारिक उत्तर कुंजी के अनुसार भारत का लगभग 25% क्षेत्र गंभीर सूखे की पुनरावृत्ति की स्थिति से प्रभावित है।",
  },
  6: {
    question: "निम्नलिखित में से कौन-कौन से पठार प्रायद्वीपीय पठार प्रदेश में अवस्थित हैं?\n(A) बुंदेलखंड उच्चभूमि\n(B) मेघालय पठार\n(C) मालवा पठार\n(D) दक्कन पठार\n(E) लद्दाख पठार\nसही कूट चुनिए:",
    options: {
      A: "A, B, D एवं E",
      B: "A, C एवं D",
      C: "A, B, C एवं D",
      D: "B, C एवं D",
    },
    correct_answer: "C",
    explanation: "बुंदेलखंड उच्चभूमि, मेघालय पठार, मालवा पठार और दक्कन पठार भारतीय प्रायद्वीपीय पठार प्रदेश के भाग हैं, जबकि लद्दाख पठार हिमालयी (ट्रांस-हिमालय) क्षेत्र में स्थित है।",
  },
  10: {
    options: {
      A: "नल्लमला की पहाड़ी श्रृंखला",
      B: "नीलगिरी की पहाड़ी श्रृंखला",
      C: "अन्नामलाई पहाड़ी श्रृंखला",
      D: "इलायची की पहाड़ी श्रृंखला",
    },
  },
  25: {
    question: "तालिका-I को तालिका-II से सुमेलित करते हुए पर्वतों के शिखरों की ऊँचाई (मीटर में) का सही कूट चयनित कीजिए:\nतालिका-I (शिखर)\nA. नन्दा देवी\nB. गंगोत्री\nC. बद्रीनाथ\nD. केदारनाथ\n\nतालिका-II (ऊँचाई मीटर में)\nI. 6510\nII. 6945\nIII. 7817\nIV. 7138",
    options: {
      A: "i, ii, iii, iv",
      B: "iii, i, iv, ii",
      C: "iv, ii, i, iii",
      D: "ii, i, iv, iii",
    },
    correct_answer: "B",
    explanation: "सही मिलान: नन्दा देवी – 7817 मी., गंगोत्री – 6510 मी., बद्रीनाथ – 7138 मी. तथा केदारनाथ – 6945 मी.। अतः कूट (iii, i, iv, ii) सही है।",
  },
  30: {
    options: {
      A: "A, B, C और D सही हैं।",
      B: "केवल B और C सही हैं।",
      C: "A, C और D सही हैं।",
      D: "A, B और C सही हैं।",
    },
  },
  33: {
    question: "निम्नलिखित में से कौन-सी पर्वतीय चोटी पूर्वी घाट में अवस्थित नहीं है?",
    options: {
      A: "गली कोंडा",
      B: "सलहेर",
      C: "सिंकराम गट्ट",
      D: "मादुगुला कोंडा",
    },
    correct_answer: "B",
    explanation: "सलहेर पर्वत चोटी महाराष्ट्र के नासिक जिले में पश्चिमी घाट पर्वतमाला में स्थित है, जबकि गली कोंडा, सिंकराम गट्ट और मादुगुला कोंडा पूर्वी घाट की पर्वत चोटियाँ हैं।",
  },
  36: {
    correct_answer: "B",
    explanation: "दक्षिण से उत्तर दिशा की ओर हिमालय पर्वत श्रेणियों का सही क्रम पीरपंजाल → जांस्कर → लद्दाख → काराकोरम है।",
  },
  43: {
    correct_answer: "B",
    explanation: "भारतीय राज्यों में अरुणाचल प्रदेश की सीमा म्यांमार के साथ सबसे लंबी (~520 किमी) लगती है; इसके अतिरिक्त नागालैंड, मणिपुर और मिजोरम की सीमा भी म्यांमार को स्पर्श करती है।",
  },
  58: {
    question: "निम्न में से कौन-सी प्रायद्वीपीय भारत की सर्वोच्च पर्वतीय चोटी है?",
    correct_answer: "A",
    explanation: "प्रायद्वीपीय भारत की सर्वोच्च पर्वत चोटी अनामुडी (2695 मी.) है, जो अन्नामलाई पर्वत श्रेणी में स्थित है; डोडाबेट्टा (2637 मी.) नीलगिरी की सर्वोच्च चोटी है।",
  },
  59: {
    question: "पूर्वांचल हिमालय की निम्नलिखित पहाड़ियों को सही उत्तर-दक्षिण क्रम में व्यवस्थित कीजिए:\nA. बैरिल\nB. पटकाई\nC. नागा\nD. मिजो",
    correct_answer: "B",
    explanation: "पूर्वांचल हिमालय की उत्तर से दक्षिण क्रम में पहाड़ियों का सही क्रम पटकाई (B) → नागा (C) → बैरिल (A) → मिजो (D) है।",
  },
  83: {
    options: {
      A: "40-65%",
      B: "50% से अधिक",
      C: "50% से कम",
      D: "25-49%",
    },
    correct_answer: "C",
    explanation: "भारत मौसम विज्ञान विभाग (IMD) की परिभाषा के अनुसार भयंकर सूखा (Severe Drought) तब माना जाता है जब मौसमी वर्षा सामान्य के 50% से कम (अर्थात् 50% से अधिक की कमी) होती है।",
  },
  84: {
    correct_answer: "B",
    explanation: "पश्चिम बंगाल एवं पूर्वी भारत में मानसून-पूर्व कालवैशाखी वर्षा मुख्यतः मध्य मार्च से मध्य अप्रैल की अवधि में सर्वाधिक घटित होती है।",
  },
  93: {
    correct_answer: "B",
    explanation: "मार्च तथा अप्रैल माह में दक्षिण अमेरिका (चिली तथा अर्जेंटीना) में सुविकसित उच्च वायुदाब दक्षिण-पश्चिम मानसून के प्रभाव को प्रबल बनाता है।",
  },
  94: {
    correct_answer: "D",
    explanation: "दक्षिण-पश्चिमी मानसून केरल में प्रवेश के बाद बंगाल की खाड़ी की शाखा के रूप में तीव्र गति से उत्तर-पूर्व की ओर बढ़ता है; दिए गए नगरों में अगरतला सबसे पहले वर्षा प्राप्त करता है।",
  },
  95: {
    question: "भारत के कौन-से क्षेत्र उत्तर-पूर्वी मानसून से वर्षा प्राप्त करते हैं?\nA. तमिलनाडु तट\nB. गुजरात तट\nC. दक्षिणी आंध्र प्रदेश\nD. दक्षिणी-पूर्व कर्नाटक\nसही कूट चुनिए:",
    correct_answer: "B",
    explanation: "अक्टूबर-नवंबर में लौटते मानसून (उत्तर-पूर्वी मानसून) से तमिलनाडु तट, दक्षिणी आंध्र प्रदेश और दक्षिणी-पूर्व कर्नाटक (तथा पुदुचेरी) में वर्षा होती है; गुजरात तट इससे वर्षा प्राप्त नहीं करता।",
  },
  97: {
    question: "अम्ल वर्षा में नीचे दिए गए कौन-से प्रदूषक वर्षा-जल एवं हिम को प्रदूषित करते हैं?\n(a) सल्फर डाइऑक्साइड\n(b) नाइट्रोजन ऑक्साइड\n(c) कार्बन डाइऑक्साइड\n(d) मीथेन\nसही कूट चुनिए:",
    options: {
      A: "(a), (b) और (d)",
      B: "(a), (c) और (d)",
      C: "केवल (b) और (c)",
      D: "केवल (a) और (b)",
    },
    correct_answer: "D",
    explanation: "सल्फर डाइऑक्साइड (SO₂) और नाइट्रोजन ऑक्साइड (NOₓ) वायुमंडल में जल वाष्प से अभिक्रिया कर सल्फ्यूरिक व नाइट्रिक अम्ल बनाते हैं, जिससे अम्ल वर्षा होती है।",
  },
  99: {
    correct_answer: "B",
    explanation: "भारत में शरदकालीन वर्षा मुख्यतः उत्तर-पश्चिमी भारत (पंजाब) में पश्चिमी विक्षोभ से तथा दक्षिण-पूर्वी तट (तमिलनाडु) में लौटते हुए उत्तर-पूर्वी मानसून से होती है।",
  },
  102: {
    question: "नीचे दिए गए दो कथनों के आधार पर सही उत्तर चुनें:\nA. चेन्नई में वर्षा की परिवर्तनशीलता मुंबई से अधिक है।\nB. चेन्नई में लौटते मानसून से अधिक वर्षा होती है।",
  },
  136: {
    question: "सूची-I एवं सूची-II को सुमेलित कीजिए तथा नीचे दिए गए कूट में से सही उत्तर चुनिए:\nसूची-I (नदी)\n(A) गोदावरी\n(B) महानदी\n(C) दामोदर\n(D) कावेरी\n\nसूची-II (सहायक नदी)\n(i) भवानी\n(ii) पेनगंगा\n(iii) शिवनाथ\n(iv) बराकर",
    correct_answer: "B",
    explanation: "सही मिलान: गोदावरी – पेनगंगा (ii), महानदी – शिवनाथ (iii), दामोदर – बराकर (iv), तथा कावेरी – भवानी (i)।",
  },
  148: {
    question: "सूची-I को सूची-II से सुमेलित कीजिए तथा नीचे दिए गए कोड से सही उत्तर का चयन कीजिए:\nसूची-I (नदी)\nA. गोदावरी\nB. नर्मदा\nC. कृष्णा\nD. कावेरी\n\nसूची-II (सहायक नदी)\n(i) घाटप्रभा\n(ii) अमरावती\n(iii) मंजीरा\n(iv) कोलार",
    correct_answer: "C",
    explanation: "सही मिलान: गोदावरी – मंजीरा (iii), नर्मदा – कोलार (iv), कृष्णा – घाटप्रभा (i), तथा कावेरी – अमरावती (ii)।",
  },
  159: {
    options: {
      A: "गेहूँ",
      B: "गन्ना",
      C: "चावल",
      D: "मूंगफली",
    },
    correct_answer: "B",
    explanation: "दिए गए विकल्पों में गन्ना (Sugarcane) की कुल वार्षिक जल-मांग सर्वाधिक (लगभग 1200–2000 मिमी) होती है।",
  },
  163: {
    options: {
      A: "उत्तराखंड",
      B: "सिक्किम",
      C: "त्रिपुरा",
      D: "झारखंड",
    },
  },
  164: {
    correct_answer: "A",
    explanation: "कपास एक 'शुद्ध कच्चा माल' (Pure Raw Material) है जो विनिर्माण प्रक्रिया में अपना भार नहीं खोता; इसी कारण सूती वस्त्र उद्योग कपास उत्पादक क्षेत्रों के अतिरिक्त पूरे देश में बाजार के निकट भी विकसित हुआ है। अतः कथन और कारण दोनों सही हैं।",
  },
  166: {
    correct_answer: "D",
    explanation: "RPSC RAS Pre 2006-07 के समय जारी प्रश्न के अनुसार गुजरात कपास, मूंगफली और नमक के उत्पादन में प्रथम स्थान पर है (नोट: वर्तमान आँकड़ों में दुग्ध उत्पादन में उत्तर प्रदेश और राजस्थान शीर्ष पर रहे हैं)।",
  },
  183: {
    correct_answer: "C",
    explanation: "विश्वेश्वरैया आयरन एंड स्टील लिमिटेड (भद्रावती, कर्नाटक) की स्थापना जर्मनी के सहयोग से नहीं हुई थी (तकनीकी सहयोग ऑस्ट्रिया से लिया गया था)। अतः कथन (C) असत्य है।",
  },
  195: {
    correct_answer: "A",
    explanation: "वर्ष 2013-14 के भारतीय खनन ब्यूरो के आँकड़ों के अनुसार भारत में मैंगनीज उत्पादन में राज्यों का अवरोही क्रम मध्य प्रदेश > ओडिशा > आंध्र प्रदेश > राजस्थान था।",
  },
  204: {
    correct_answer: "A",
    explanation: "भारत में मैंगनीज के सर्वाधिक उत्पादन में मध्य प्रदेश का प्रथम स्थान है, जबकि भंडार की दृष्टि से ओडिशा का प्रमुख स्थान है।",
  },
  206: {
    question: "सूची-I को सूची-II से सुमेलित कीजिए और सही कूट चुनिए:\nसूची-I (सौर पार्क)\nA. पावागढ़ सौर पार्क\nB. चरंका सौर पार्क\nC. भड़ला सौर पार्क\nD. कामुथी सौर पार्क\n\nसूची-II (राज्य)\n(i) गुजरात\n(ii) राजस्थान\n(iii) तमिलनाडु\n(iv) कर्नाटक",
    options: {
      A: "A-(i), B-(iii), C-(iv), D-(ii)",
      B: "A-(ii), B-(iv), C-(iii), D-(i)",
      C: "A-(iii), B-(ii), C-(i), D-(iv)",
      D: "A-(iv), B-(i), C-(ii), D-(iii)",
    },
    correct_answer: "D",
    explanation: "सही मिलान: पावागढ़ सौर पार्क – कर्नाटक (iv), चरंका सौर पार्क – गुजरात (i), भड़ला सौर पार्क – राजस्थान (ii), तथा कामुथी सौर पार्क – तमिलनाडु (iii)।",
  },
  234: {
    correct_answer: "D",
    explanation: "भारत में 'सूती वस्त्रों की राजधानी' (Cottonopolis of India) के रूप में मुंबई को जाना जाता है।",
  },
  243: {
    options: {
      A: "खम्भात की खाड़ी",
      B: "कर्क रेखा",
      C: "कच्छ का रण",
      D: "कच्छ की खाड़ी",
    },
    correct_answer: "D",
  },
  254: {
    question: "सूची-I को सूची-II से सुमेलित कीजिए:\nसूची-I (रेलवे जोन)\n(A) दक्षिण\n(B) मध्य\n(C) उत्तर पश्चिमी\n(D) पूर्वी\n\nसूची-II (मुख्यालय)\n(i) मुंबई\n(ii) चेन्नई\n(iii) कोलकाता\n(iv) जयपुर",
    options: {
      A: "A-(i), B-(ii), C-(iii), D-(iv)",
      B: "A-(iii), B-(iv), C-(i), D-(ii)",
      C: "A-(iv), B-(iii), C-(ii), D-(i)",
      D: "A-(ii), B-(i), C-(iv), D-(iii)",
    },
    correct_answer: "D",
    explanation: "सही मिलान: दक्षिण रेलवे – चेन्नई (ii), मध्य रेलवे – मुंबई (i), उत्तर पश्चिमी रेलवे – जयपुर (iv), तथा पूर्वी रेलवे – कोलकाता (iii)। अतः विकल्प (D) सही है।",
  },
  257: {
    options: {
      A: "इम्फाल को अहमदाबाद से",
      B: "दीमापुर को वडोदरा से",
      C: "सिलचर को पोरबंदर से",
      D: "गुवाहाटी को कांडला बंदरगाह से",
    },
    explanation: "पूर्व-पश्चिम आर्थिक गलियारा असम के सिलचर को गुजरात के पोरबंदर से जोड़ता है।",
  },
  258: {
    question: "उत्तर-दक्षिण गलियारे (North-South Corridor) पर स्थित निम्नलिखित नगरों को उत्तर से दक्षिण के क्रम में व्यवस्थित कीजिए:\nA. नागपुर\nB. आगरा\nC. कृष्णागिरि\nD. ग्वालियर",
    correct_answer: "B",
    explanation: "उत्तर-दक्षिण गलियारे पर नगरों का उत्तर से दक्षिण सही क्रम आगरा (B) → ग्वालियर (D) → नागपुर (A) → कृष्णागिरि (C) है। अतः विकल्प (B) B, D, A और C सही है।",
  },
  266: {
    correct_answer: "C",
    explanation: "पूर्व-पश्चिम कॉरिडोर (NHDP-II) राजस्थान में उदयपुर, चित्तौड़गढ़ और कोटा से होकर गुजरता है, जबकि जयपुर इस कॉरिडोर से जुड़ा नहीं है।",
  },
};

function cleanTypos(str: string): string {
  return str
    .replace(/\u2011/g, "-")
    .replace(/\u202f/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/अंमलाई/g, "अन्नामलाई")
    .replace(/कोनकण|केंकण|कौणकन|कोणकण|कंकण तट/g, (m) => (m.includes("तट") ? "कोंकण तट" : "कोंकण"))
    .replace(/कोरमंडल/g, "कोरोमंडल")
    .replace(/पूवाहृचल/g, "पूर्वांचल")
    .replace(/पूवा तथा/g, "पूर्वी तथा")
    .replace(/पूवा श्रृंखला/g, "पूर्वांचल श्रृंखला")
    .replace(/चावातीय/g, "चक्रवातीय")
    .replace(/बॉकैसाइट/g, "बॉक्साइट")
    .replace(/बोक्साइट/g, "बॉक्साइट")
    .replace(/ब्रष्ठापुत्रा/g, "ब्रह्मपुत्र")
    .replace(/जर्हिया/g, "झरिया")
    .replace(/गांधवाना/g, "गोंडवाना")
    .replace(/बहर \(भाबर\)/g, "भाबर")
    .replace(/सेतुसमुंन/g, "सेतुसमुद्रम")
    .replace(/चित्तैड़गढ़/g, "चित्तौड़गढ़")
    .replace(/कच्छ का रून/g, "कच्छ का रण")
    .replace(/चट्टनाएँ/g, "चट्टानें")
    .replace(/अभु्क|अभूक्त/g, "अभ्रक")
    .replace(/पारादिप/g, "पारादीप")
    .replace(/रायलसेमा/g, "रायलसीमा")
    .replace(/सत्पुड़ा/g, "सतपुड़ा")
    .replace(/पूर्‍व /g, "पूर्व ")
    .replace(/ऊषणकटिबंधीय/g, "उष्णकटिबंधीय")
    .replace(/इंधन/g, "ईंधन")
    .replace(/\s+\n/g, "\n")
    .trim();
}

const TOPIC_TITLES: Record<string, string> = {
  "36": "भारत: भौतिक विशेषताएं एवं जलवायुतंत्र (मानसून)",
  "37": "भारत: अपवाह तंत्र (नदियाँ)",
  "38": "भारत: प्राकृतिक वनस्पति, जैव विविधता व ऊर्जा संसाधन",
  BONUS_AGRI_SOIL: "भारत: कृषि, फसलें एवं मृदा संसाधन",
  BONUS_MIN_IND: "भारत: खनिज संसाधन एवं प्रमुख उद्योग",
  BONUS_TRANS_POP: "भारत: परिवहन, बंदरगाह एवं जनसांख्यिकी",
};

const TOPIC_OVERRIDE: Record<number, string> = {
  1: "36",
  5: "36",
  8: "36",
  13: "38",
  16: "36",
  19: "36",
  40: "38",
  45: "BONUS_AGRI_SOIL",
  46: "36",
  61: "36",
  67: "36",
  68: "38",
  74: "36",
  96: "36",
  97: "36",
  98: "37",
  100: "36",
  103: "BONUS_TRANS_POP",
  105: "36",
  106: "36",
  111: "BONUS_AGRI_SOIL",
  117: "38",
  119: "37",
  127: "36",
  141: "37",
  163: "BONUS_AGRI_SOIL",
  190: "BONUS_MIN_IND",
  198: "BONUS_AGRI_SOIL",
  203: "BONUS_MIN_IND",
  208: "38",
  213: "38",
  224: "38",
  227: "38",
  228: "38",
  234: "BONUS_MIN_IND",
  249: "BONUS_MIN_IND",
  255: "BONUS_TRANS_POP",
  258: "BONUS_TRANS_POP",
  259: "BONUS_TRANS_POP",
  268: "BONUS_TRANS_POP",
  273: "37",
  274: "BONUS_AGRI_SOIL",
  290: "38",
  298: "BONUS_MIN_IND",
  310: "36",
  311: "36",
  318: "36",
  323: "38",
  324: "BONUS_AGRI_SOIL",
  336: "BONUS_MIN_IND",
  349: "36",
};

function classifyTopic(q: any): string {
  if (TOPIC_OVERRIDE[q.id]) return TOPIC_OVERRIDE[q.id];
  const t = `${q.topic} ${q.question}`.toLowerCase();

  if (/(?:वनस्पति|मैंग्रोव|सदाबहार|पतझड़|पर्णपाती|शोला|चंदन|महोगनी|हिमालयन यव|जैव विविधता|बायोस्फीयर|जैवमंडल|हॉटस्पॉट|राष्ट्रीय उद्यान|अभयारण्य|वन्यजीव|बाघ परियोजना|ऊर्जा|सौर|पवन ऊर्जा|परमाणु|नाभिकीय|यूरेनियम|कोयला|पेट्रोलियम|तेल शोधन|ऑफ़शोर|अपतटीय|जीवाश्म|भूतापीय|भूगर्भीय|जलविद्युत|विद्युत|हाइड्रो|नाहरकटिया|झरिया|तालचर|डिगबोई|solar|energy|coal|hydroelectric|uranium|biosphere|forest|refiner)/i.test(t)) {
    return "38";
  }
  if (/(?:नदी|नदिय|अपवाह|संगम|प्रयाग|झील|जलप्रपात|बाँध|बांध|सिंधु|गंगा|ब्रह्मपुत्र|गोदावरी|कृष्णा|कावेरी|नर्मदा|तापी|ताप्ती|महानदी|बेतवा|सोन नदी|पेन्नार|यमुना|कपिली|लूनी|चंबल|सरयू|राप्ती|तीस्ता|river|tributar|drainage)/i.test(t)) {
    return "37";
  }
  if (/(?:जनगणना|जनसंख्या|लिंगानुपात|साक्षरता|घनत्व|परिवहन|राजमार्ग|गलियारा|कॉरिडोर|एक्सप्रेसवे|बंदरगाह|रेलवे|जलमार्ग|शिपयार्ड|highway|port|railway|corridor|स्वर्णिम चतुर्भुज|सागरमाला)/i.test(t)) {
    return "BONUS_TRANS_POP";
  }
  if (/(?:कृषि|फसल|चावल|धान|गेहूँ|गेहूं|कपास|जूट|चाय|कॉफ़ी|कॉफी|कहवा|गन्ना|मकई|मक्का|रबड़|रबर|तम्बाकू|तंबाकू|हरित क्रांति|जैविक|मिट्टी|मृदा|पेडोलॉजी|लैटेराइट|रेगुर|पीली क्रांति|क्रांतियाँ|तिलहन|सरसों|बोए गए|मिश्रित खेती|crop|green revolution|farming|cotton|sugarcane|wheat|coffee|rubber)/i.test(t)) {
    return "BONUS_AGRI_SOIL";
  }
  if (/(?:खनिज|अयस्क|लौह|इस्पात|स्टील|बॉक्साइट|तांबा|क्रोमाइट|सोना|मैंगनीज|मैगनीज|उद्योग|सीमेंट|कागज|कपड़ा|वस्त्र|उर्वरक|एल्युमिनियम|mineral|steel|paper|industry|industrial|cottonopolis)/i.test(t)) {
    return "BONUS_MIN_IND";
  }
  return "36";
}

const rawCombined = [...f1.map((q) => ({ ...q, _src: "f1" })), ...f2.map((q) => ({ ...q, _src: "f2" }))];
const buckets: Record<string, any[]> = {
  "36": [],
  "37": [],
  "38": [],
  BONUS_AGRI_SOIL: [],
  BONUS_MIN_IND: [],
  BONUS_TRANS_POP: [],
};

const LETTER_TO_IDX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

for (const orig of rawCombined) {
  if (DROP_IDS.has(orig.id)) continue;
  const patched = { ...orig, ...(PATCHES[orig.id] || {}) };
  const bucket = classifyTopic(patched);
  const examInfo = orig._src === "f1" ? findExamInfo(orig.question) : {};

  const optObj = patched.options || {};
  const optArr = ["A", "B", "C", "D"].map((k) => cleanTypos(String(optObj[k] || "")));
  const ansLetter = String(patched.correct_answer || "").trim().toUpperCase();
  const ansIdx = LETTER_TO_IDX[ansLetter];
  const cleanQ = cleanTypos(patched.question);
  const cleanExp = cleanTypos(patched.explanation || "");
  const isMatch =
    /सुमेलित कीजिए|मिलान कीजिए|सूची-I|तालिका-I/.test(cleanQ) &&
    !/निम्नलिखित में से कौन-सा (?:युग्म|जोड़ा|मिलान)/.test(cleanQ);

  const canonicalId = `ig_${String(patched.id).padStart(4, "0")}`;
  const INTERNAL_TOPIC_ID_MAP: Record<string, number> = {
    "36": 101,
    "37": 102,
    "38": 103,
    BONUS_AGRI_SOIL: 104,
    BONUS_MIN_IND: 104,
    BONUS_TRANS_POP: 104,
  };
  const masterTopicId = INTERNAL_TOPIC_ID_MAP[bucket] ?? 104;

  buckets[bucket].push({
    id: canonicalId,
    source: orig._src === "f1" ? "RPSC_PYQ" : "Curated_Indian_Geo",
    sourceId: patched.id,
    subject: "Indian Geography",
    subjectHindi: "भारत का भूगोल",
    masterTopicId,
    masterTopic: TOPIC_TITLES[bucket],
    topic: TOPIC_TITLES[bucket],
    topicId: masterTopicId,
    type: isMatch ? "match_following" : "mcq",
    question: cleanQ,
    questionText: cleanQ,
    options: optArr,
    answer: ansLetter,
    correctAnswer: `opt${ansIdx + 1}`,
    explanation: cleanExp,
    ...(examInfo.exam ? { exam: examInfo.exam } : {}),
    ...(examInfo.year ? { year: examInfo.year } : {}),
    difficulty: "medium",
    meta: {
      subTopic: cleanTypos(patched.topic || ""),
      sourceTopic: cleanTypos(patched.topic || ""),
      category: bucket,
    },
  });
}

// Sort Topic 36 so Physical Features come first and Climate/Monsoon come cleanly in later sets
const isClimate36 = (q: any) =>
  /(?:मानसून|जलवायु|वर्षा|सूखा|बाढ़|जेट स्ट्रीम|कोपेन|अल-नीनो|अल नीनो|itcz|enso|अम्ल वर्षा|कालवैशाखी|पश्चिमी विक्षोभ|monsoon|climate|rainfall|drought|acid rain)/i.test(
    `${q.meta?.subTopic} ${q.question}`
  );
const t36Phys = buckets["36"].filter((q) => !isClimate36(q));
const t36Clim = buckets["36"].filter((q) => isClimate36(q));
buckets["36"] = [...t36Phys, ...t36Clim];

// Sort Topic 38 so Natural Vegetation/Biodiversity come first and Energy Resources come together
const isEnergy38 = (q: any) =>
  /(?:ऊर्जा|सौर|पवन|परमाणु|नाभिकीय|यूरेनियम|कोयला|पेट्रोलियम|तेल|ऑफ़शोर|अपतटीय|जीवाश्म|भूतापीय|भूगर्भीय|जलविद्युत|विद्युत|हाइड्रो|नाहरकटिया|झरिया|तालचर|डिगबोई|solar|energy|coal|hydroelectric|uranium|refiner)/i.test(
    `${q.meta?.subTopic} ${q.question}`
  );
const t38Veg = buckets["38"].filter((q) => !isEnergy38(q));
const t38Energy = buckets["38"].filter((q) => isEnergy38(q));
buckets["38"] = [...t38Veg, ...t38Energy];

console.log(`Topic 36 split: Physical=${t36Phys.length}, Climate=${t36Clim.length}`);
console.log(`Topic 38 split: Veg/Biodiv=${t38Veg.length}, Energy=${t38Energy.length}`);

const INTERNAL_KEY_TO_MASTER: Record<string, number> = {
  "36": 101,
  "37": 102,
  "38": 103,
};

fs.mkdirSync("data/questions/indian-gk", { recursive: true });
for (const key of ["36", "37", "38"]) {
  const qs = buckets[key];
  const outPath = path.join("data", "questions", "indian-gk", `topic_${key}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify({ masterTopicId: INTERNAL_KEY_TO_MASTER[key], displayNumber: Number(key), masterTopic: TOPIC_TITLES[key], totalAvailable: qs.length, questions: qs }, null, 2),
    "utf8"
  );
}

const bonusAll = [...buckets.BONUS_AGRI_SOIL, ...buckets.BONUS_MIN_IND, ...buckets.BONUS_TRANS_POP];
fs.writeFileSync(
  path.join("data", "questions", "indian-gk", "bonus_indian_geo.json"),
  JSON.stringify(
    {
      subject: "Indian Geography (Bonus Sections)",
      totalAvailable: bonusAll.length,
      breakdown: {
        agriculture_soils: buckets.BONUS_AGRI_SOIL.length,
        minerals_industries: buckets.BONUS_MIN_IND.length,
        transport_population: buckets.BONUS_TRANS_POP.length,
      },
      questions: bonusAll,
    },
    null,
    2
  ),
  "utf8"
);

// Build 20-question set manifests into data/sets/published-sets.json
function chunk20(arr: any[]): any[][] {
  const chunks: any[][] = [];
  for (let i = 0; i < arr.length; i += 20) chunks.push(arr.slice(i, i + 20));
  return chunks;
}

const newManifests: any[] = [];

// Topic 36 sets
chunk20(buckets["36"]).forEach((chunk, idx) => {
  const climCount = chunk.filter(isClimate36).length;
  const subLabel =
    climCount === chunk.length
      ? "जलवायु एवं मानसून तंत्र"
      : climCount === 0
      ? "भौतिक विशेषताएं एवं पर्वत-पठार"
      : "भौतिक विशेषताएं एवं जलवायु तंत्र";
  const subId = climCount === chunk.length ? "sub-36-climate" : "sub-36-physical";
  newManifests.push({
    id: `indian-geo-36-set-${String(idx + 1).padStart(2, "0")}`,
    name: `भारत: भौतिक विशेषताएं एवं जलवायुतंत्र — भाग ${idx + 1}`,
    topicId: "indian-geo-36",
    masterTopicId: 101,
    subTopicId: subId,
    subTopic: subLabel,
    negativeMarking: true,
    order: idx + 1,
    questionCount: chunk.length,
    questionIds: chunk.map((q) => q.id),
    status: "active",
  });
});

// Topic 37 sets
chunk20(buckets["37"]).forEach((chunk, idx) => {
  newManifests.push({
    id: `indian-geo-37-set-${String(idx + 1).padStart(2, "0")}`,
    name: `भारत: अपवाह तंत्र (नदियाँ व झीलें) — भाग ${idx + 1}`,
    topicId: "indian-geo-37",
    masterTopicId: 102,
    subTopicId: "sub-37-rivers",
    subTopic: "नदी तंत्र, झीलें एवं जलप्रपात",
    negativeMarking: true,
    order: idx + 1,
    questionCount: chunk.length,
    questionIds: chunk.map((q) => q.id),
    status: "active",
  });
});

// Topic 38 sets
chunk20(buckets["38"]).forEach((chunk, idx) => {
  const enCount = chunk.filter(isEnergy38).length;
  const subLabel =
    enCount === chunk.length
      ? "ऊर्जा संसाधन"
      : enCount === 0
      ? "प्राकृतिक वनस्पति एवं जैव विविधता"
      : "वनस्पति, जैव विविधता व ऊर्जा";
  const subId = enCount === chunk.length ? "sub-38-energy" : "sub-38-vegetation";
  newManifests.push({
    id: `indian-geo-38-set-${String(idx + 1).padStart(2, "0")}`,
    name: `भारत: प्राकृतिक वनस्पति, जैव विविधता व ऊर्जा — भाग ${idx + 1}`,
    topicId: "indian-geo-38",
    masterTopicId: 103,
    subTopicId: subId,
    subTopic: subLabel,
    negativeMarking: true,
    order: idx + 1,
    questionCount: chunk.length,
    questionIds: chunk.map((q) => q.id),
    status: "active",
  });
});

// Bonus Indian Geography sets for /tests
const bonusGroups = [
  { key: "BONUS_AGRI_SOIL", label: "कृषि, फसलें एवं मृदा संसाधन", subId: "bonus-agri" },
  { key: "BONUS_MIN_IND", label: "खनिज संसाधन एवं प्रमुख उद्योग", subId: "bonus-minerals" },
  { key: "BONUS_TRANS_POP", label: "परिवहन, बंदरगाह एवं जनसांख्यिकी", subId: "bonus-transport" },
];

let bonusSetNum = 1;
for (const grp of bonusGroups) {
  const chunks = chunk20(buckets[grp.key]);
  chunks.forEach((chunk, idx) => {
    newManifests.push({
      id: `indian-geo-bonus-${String(bonusSetNum).padStart(2, "0")}`,
      name: `${grp.label} — भाग ${idx + 1}`,
      topicId: "indian-geo-bonus",
      masterTopicId: 104,
      subTopicId: grp.subId,
      subTopic: grp.label,
      negativeMarking: true,
      order: bonusSetNum,
      questionCount: chunk.length,
      questionIds: chunk.map((q) => q.id),
      status: "active",
    });
    bonusSetNum++;
  });
}

const pubPath = path.join("data", "sets", "published-sets.json");
const existingPub: any[] = JSON.parse(fs.readFileSync(pubPath, "utf8"));
const filteredPub = existingPub.filter((s) => !String(s.id || "").startsWith("indian-geo-"));
const finalPub = [...filteredPub, ...newManifests];
fs.writeFileSync(pubPath, JSON.stringify(finalPub, null, 2), "utf8");

console.log(`Added ${newManifests.length} Indian Geography manifests to published-sets.json (Total: ${finalPub.length})`);
for (const m of newManifests) {
  console.log(`  ${m.id} | ${m.questionCount} Qs | ${m.name}`);
}
