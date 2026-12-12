import fs from "fs";
import path from "path";
import { SECOND_GRADE_TOPICS } from "../src/lib/constants/secondGradeMasterSyllabus";
import { sortPoolQuestions } from "../src/lib/pool/sortQuestions";

const CWD = process.cwd();
const SG_DIR = path.join(CWD, "data", "questions", "second-grade");
const EXTRA_DIR = path.join(CWD, "data", "questions", "extra");
const PUBLISHED_PATH = path.join(CWD, "data", "sets", "published-sets.json");

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function dominantSubTopic(questions: any[]): string | undefined {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const st = String(q.meta?.subTopic || "").trim();
    if (st) counts.set(st, (counts.get(st) || 0) + 1);
  }
  let best: string | undefined;
  let max = 0;
  for (const [k, v] of counts.entries()) {
    if (v > max) {
      max = v;
      best = k;
    }
  }
  return best;
}

function stripTopicNumberPrefix(hindiName: string): string {
  return hindiName.replace(/^\d+\.\s*/, "").replace(/\s*\([^)]+\)\s*$/, "").trim();
}

function run() {
  const existingManifests: any[] = fs.existsSync(PUBLISHED_PATH)
    ? JSON.parse(fs.readFileSync(PUBLISHED_PATH, "utf-8"))
    : [];

  // Preserve CET (7 sets) and English Marathon (25 sets)
  const specialSets = existingManifests.filter((s) => {
    const idStr = String(s.id || "");
    const nameStr = String(s.name || "");
    return (
      idStr.startsWith("cet-") ||
      nameStr.includes("CET (10+2)") ||
      Number(s.masterTopicId) === 89 ||
      /^Set \d+ — /i.test(nameStr)
    );
  });

  // Tag CET / Marathon special manifests cleanly as topic 101 / 102 (Exam Packs)
  const normalizedSpecials = specialSets.map((s) => {
    const isMarathon = Number(s.masterTopicId) === 89 || /^Set \d+ — /i.test(String(s.name || ""));
    return {
      ...s,
      legacyId: s.legacyId || s.id,
      masterTopicId: isMarathon ? 102 : 101,
      isExtraPack: true,
    };
  });

  const newManifests: any[] = [];
  let totalSets = 0;
  let totalQuestionsInSets = 0;

  // Generate 20-Q sets for every populated topic 1..100
  for (const topic of SECOND_GRADE_TOPICS) {
    const filePath = path.join(SG_DIR, `topic_${String(topic.id).padStart(3, "0")}.json`);
    if (!fs.existsSync(filePath)) continue;
    const raw = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    const qs: any[] = sortPoolQuestions(raw.questions || []);
    if (qs.length === 0) continue;
    raw.questions = qs;

    // Compact-minify question files slightly (1-line per file cuts ~35% disk weight cleanly)
    fs.writeFileSync(filePath, JSON.stringify(raw), "utf-8");

    const baseTitle = stripTopicNumberPrefix(topic.nameHindi);
    const chunks = chunkArray(qs, 20);
    chunks.forEach((chunk, idx) => {
      const partNum = idx + 1;
      const setSlug = `sg-t${String(topic.id).padStart(3, "0")}-set-${String(partNum).padStart(3, "0")}`;
      const subTopic = dominantSubTopic(chunk);
      newManifests.push({
        id: setSlug,
        legacyId: setSlug,
        topicId: `sg-topic-${String(topic.id).padStart(3, "0")}`,
        masterTopicId: topic.id,
        name: `${baseTitle} — भाग ${partNum}`,
        order: partNum,
        negativeMarking: true,
        questionCount: chunk.length,
        questionIds: chunk.map((q) => String(q.id || q.canonicalId)),
        ...(subTopic ? { subTopicId: subTopic, subTopic } : {}),
      });
      totalSets++;
      totalQuestionsInSets += chunk.length;
    });
  }

  // Generate Bonus Extra Sets for /tests & Extra Exam Packs (Topic ID 103: Indian Geo Bonus)
  const bonusPath = path.join(EXTRA_DIR, "indian_geo_bonus_extra.json");
  if (fs.existsSync(bonusPath)) {
    const bRaw = JSON.parse(fs.readFileSync(bonusPath, "utf-8"));
    const bQs: any[] = bRaw.questions || [];
    const agri = bQs.slice(0, 40);
    const minInd = bQs.slice(40, 73);
    const transPop = bQs.slice(73);
    const bonusGroups = [
      { list: agri, title: "कृषि, फसलें एवं मृदा संसाधन" },
      { list: minInd, title: "खनिज संसाधन एवं प्रमुख उद्योग" },
      { list: transPop, title: "परिवहन, बंदरगाह एवं जनसांख्यिकी" },
    ];
    let bonusOrder = 1;
    let bIdx = 1;
    for (const grp of bonusGroups) {
      const chunks = chunkArray(grp.list, 20);
      chunks.forEach((chunk, cIdx) => {
        const legacySlug = `indian-geo-bonus-${String(bIdx++).padStart(2, "0")}`;
        newManifests.push({
          id: legacySlug,
          legacyId: legacySlug,
          topicId: "sg-extra-indian-geo",
          masterTopicId: 103,
          isExtraPack: true,
          name: `${grp.title} — भाग ${cIdx + 1}`,
          order: bonusOrder++,
          negativeMarking: true,
          questionCount: chunk.length,
          questionIds: chunk.map((q) => String(q.id)),
          subTopic: grp.title,
        });
      });
    }
  }

  // Compact extra files too so data/ stays well under 25 MB
  for (const f of fs.readdirSync(EXTRA_DIR).filter((x) => x.endsWith(".json"))) {
    const p = path.join(EXTRA_DIR, f);
    const data = JSON.parse(fs.readFileSync(p, "utf-8"));
    fs.writeFileSync(p, JSON.stringify(data), "utf-8");
  }

  const combined = [...newManifests, ...normalizedSpecials];
  fs.writeFileSync(PUBLISHED_PATH, JSON.stringify(combined), "utf-8");

  console.log({
    secondGradeSets: totalSets,
    secondGradeQuestions: totalQuestionsInSets,
    specialAndBonusSets: combined.length - totalSets,
    totalPublishedManifests: combined.length,
    publishedSetsSizeKB: Math.round(fs.statSync(PUBLISHED_PATH).size / 1024),
  });
}

run();
