import fs from "fs";
import path from "path";
import { DATA_PATHS } from "@/lib/dataPaths";
import { MARATHON_SLUG_MAP } from "@/lib/marathonSlugMap";
import { enrichQuestionStructure } from "@/lib/matchQuestionParser";
import { healOptionText } from "@/lib/optionTextHealer";

export interface NormalizedOption {
  id: string;
  text: string;
}

export interface HydratedQuestion {
  _id: string;
  id: string;
  order?: number;
  canonicalId?: string;
  convexId?: string;
  type: string;
  questionText: string;
  question?: string;
  options: NormalizedOption[];
  correctAnswer: string;
  explanation: string;
  difficulty: string;
  reference?: string;
  meta?: Record<string, any>;
  [key: string]: any;
}

export interface SetManifest {
  id: string;
  name: string;
  topicId: string;
  masterTopicId?: number;
  negativeMarking?: boolean;
  order?: number;
  questionCount?: number;
  questionIds: string[];
  [key: string]: any;
}

export interface HydratedSet extends Omit<SetManifest, "questionIds"> {
  questions: HydratedQuestion[];
}

// In-memory singletons for zero-latency retrieval
let _questionIndex: Map<string, any> | null = null;
let _gkQuestionsCache: any[] | null = null;
let _allQuestionsCache: any[] | null = null;
let _idMappingCache: Record<string, string> | null = null;
let _publishedManifestsCache: SetManifest[] | null = null;
let _publishedManifestsMtime = 0;
let _variantsMapCache: Map<string, any[]> | null = null;

function getIdMapping(): Record<string, string> {
  if (_idMappingCache) return _idMappingCache;
  if (fs.existsSync(DATA_PATHS.idMapping)) {
    try {
      _idMappingCache = JSON.parse(fs.readFileSync(DATA_PATHS.idMapping, "utf-8"));
    } catch {
      _idMappingCache = {};
    }
  } else {
    _idMappingCache = {};
  }
  return _idMappingCache || {};
}

function getVariantsMap(): Map<string, any[]> {
  if (_variantsMapCache) return _variantsMapCache;
  const map = new Map<string, any[]>();
  const variantsDir = path.join(process.cwd(), "data", "questions", "variants");
  if (fs.existsSync(variantsDir)) {
    try {
      const files = fs.readdirSync(variantsDir).filter((f) => f.endsWith("_clusters.json"));
      for (const f of files) {
        try {
          const clusters = JSON.parse(fs.readFileSync(path.join(variantsDir, f), "utf-8"));
          if (Array.isArray(clusters)) {
            for (const c of clusters) {
              const anchorId = c.anchor_id || (c.anchor?.id);
              if (anchorId && Array.isArray(c.variants) && c.variants.length > 0) {
                const formattedVariants = c.variants
                  .filter((v: any) => (v.id || v.canonicalId) !== anchorId)
                  .map((v: any) => ({
                    id: v.id || v.canonicalId,
                    question: v.question || v.questionText || "",
                    options: Array.isArray(v.options) ? v.options.map((opt: any) => typeof opt === "string" ? opt : opt?.text || "") : [],
                    answer: v.answer || v.correctAnswer || "",
                    explanation: v.explanation || "",
                    exam: v.exam,
                    year: v.year,
                    similarity: v.similarity,
                  }));
                if (formattedVariants.length > 0) {
                  map.set(String(anchorId), formattedVariants);
                  map.set(String(anchorId).toLowerCase(), formattedVariants);
                }
              }
            }
          }
        } catch (err) {
          console.error(`Error loading cluster file ${f}:`, err);
        }
      }
    } catch (err) {
      console.error("Error reading variants directory:", err);
    }
  }
  _variantsMapCache = map;
  return map;
}

const ANSWER_LETTER_TO_OPT: Record<string, string> = {
  A: "opt1",
  B: "opt2",
  C: "opt3",
  D: "opt4",
  "1": "opt1",
  "2": "opt2",
  "3": "opt3",
  "4": "opt4",
};

export function normalizeQuestion(rawQ: any, index: number = 0): HydratedQuestion {
  const q = enrichQuestionStructure(rawQ);
  const qId = q._id || q.id || q.convexId || q.canonicalId || `q_${index + 1}`;

  const options: NormalizedOption[] = (q.options || []).map((opt: any, optIdx: number) => {
    const rawText = typeof opt === "string" ? opt : opt?.text || "";
    const healed = healOptionText(rawText);
    return {
      id: opt?.id || `opt${optIdx + 1}`,
      text: healed,
    };
  });

  const rawQText = q.questionText || q.question || "";
  const healedQText = healOptionText(rawQText);

  let correctAnswer = q.correctAnswer;
  if (!correctAnswer) {
    if (q.answerIndex !== undefined && q.answerIndex >= 0) {
      correctAnswer = `opt${q.answerIndex + 1}`;
    } else if (q.answer) {
      const a = String(q.answer).toUpperCase().trim();
      correctAnswer = ANSWER_LETTER_TO_OPT[a] || "opt1";
    } else {
      correctAnswer = "opt1";
    }
  }

  const meta = {
    exam: q.exam,
    year: q.year,
    sourceTopic: q.sourceTopic || q.topic,
    masterTopicId: q.masterTopicId,
    ...(q.meta || {}),
  };

  const reference = q.reference || (q.exam ? `📌 PYQ — ${q.exam}${q.year ? ` ${q.year}` : ""}` : undefined);

  const variantsMap = getVariantsMap();
  const similarQuestions =
    q.similarQuestions ||
    variantsMap.get(String(qId)) ||
    variantsMap.get(String(qId).toLowerCase()) ||
    [];

  return {
    ...q,
    _id: qId,
    id: qId,
    order: index,
    type: q.type || "mcq",
    questionText: healedQText,
    question: healedQText,
    options,
    correctAnswer,
    explanation: q.explanation || "",
    difficulty: q.difficulty || "medium",
    reference,
    meta,
    similarQuestions,
  };
}

export function buildQuestionIndex(): Map<string, any> {
  if (_questionIndex) return _questionIndex;

  const index = new Map<string, any>();
  const allGk: any[] = [];
  const allList: any[] = [];

  // 1. Index 55 Rajasthan GK topic files
  const gkDir = DATA_PATHS.gkTopicsDir;
  if (fs.existsSync(gkDir)) {
    const files = fs.readdirSync(gkDir).filter((f) => f.endsWith(".json"));
    // Sort topic_01 to topic_55 numerically
    files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    for (const file of files) {
      try {
        const filePath = path.join(gkDir, file);
        const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        const list: any[] = Array.isArray(data) ? data : data.questions || [];
        for (const q of list) {
          allGk.push(q);
          allList.push(q);
          const qId = q.id || q.canonicalId;
          if (qId) {
            index.set(String(qId), q);
            index.set(String(qId).toLowerCase(), q);
          }
          if (q.convexId) {
            index.set(String(q.convexId), q);
          }
        }

        // Also index archived variants for historical attempt resolution without bloating active pool
        const archived: any[] = Array.isArray(data.archivedVariants) ? data.archivedVariants : [];
        for (const q of archived) {
          const qId = q.id || q.canonicalId;
          if (qId) {
            index.set(String(qId), q);
            index.set(String(qId).toLowerCase(), q);
          }
          if (q.convexId) {
            index.set(String(q.convexId), q);
          }
        }
      } catch (err) {
        console.error(`Failed to load ${file}:`, err);
      }
    }
  }

  // 1.5 Index Indian Geography topic files
  const indianGkDir = DATA_PATHS.indianGkDir;
  if (fs.existsSync(indianGkDir)) {
    const indianFiles = fs.readdirSync(indianGkDir).filter((f) => f.endsWith(".json"));
    indianFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    for (const file of indianFiles) {
      try {
        const filePath = path.join(indianGkDir, file);
        const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        const list: any[] = Array.isArray(data) ? data : data.questions || [];
        for (const q of list) {
          allList.push(q);
          const qId = q.id || q.canonicalId;
          if (qId) {
            index.set(String(qId), q);
            index.set(String(qId).toLowerCase(), q);
          }
          if (q.convexId) {
            index.set(String(q.convexId), q);
          }
        }
      } catch (err) {
        console.error(`Failed to load Indian GK file ${file}:`, err);
      }
    }
  }

  // 2. Index English topic files
  const engTopicsDir = path.join(DATA_PATHS.englishDir, "topics");
  if (fs.existsSync(engTopicsDir)) {
    const engFiles = fs.readdirSync(engTopicsDir).filter((f) => f.endsWith(".json"));
    for (const file of engFiles) {
      try {
        const filePath = path.join(engTopicsDir, file);
        const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        const list: any[] = Array.isArray(data) ? data : data.questions || [];
        for (const q of list) {
          allList.push(q);
          const qId = q.id || q.canonicalId;
          if (qId) {
            index.set(String(qId), q);
            index.set(String(qId).toLowerCase(), q);
          }
          if (q.convexId) {
            index.set(String(q.convexId), q);
          }
        }
      } catch (err) {
        console.error(`Failed to load English file ${file}:`, err);
      }
    }
  }

  // 3. Index English Marathon 500 questions
  const marathonFile = path.join(DATA_PATHS.englishDir, "marathon_500_questions.json");
  if (fs.existsSync(marathonFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(marathonFile, "utf-8"));
      const sets: any[] = data.sets || [];
      for (const s of sets) {
        for (const q of s.questions || []) {
          allList.push(q);
          const qId = q.id || q.canonicalId;
          if (qId) {
            index.set(String(qId), q);
            index.set(String(qId).toLowerCase(), q);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load marathon questions:", err);
    }
  }

  // 4. Index Mock Tests & CET questions
  const mockDir = path.join(process.cwd(), "data", "mock-tests");
  if (fs.existsSync(mockDir)) {
    try {
      const subdirs = fs.readdirSync(mockDir, { withFileTypes: true });
      for (const dirent of subdirs) {
        if (dirent.isDirectory()) {
          const subDirPath = path.join(mockDir, dirent.name);
          const files = fs.readdirSync(subDirPath).filter((f) => f.endsWith(".json"));
          for (const file of files) {
            try {
              const data = JSON.parse(fs.readFileSync(path.join(subDirPath, file), "utf-8"));
              const list: any[] = data.questions || [];
              for (const q of list) {
                allList.push(q);
                const qId = q.id || q.canonicalId || q._id;
                if (qId) {
                  index.set(String(qId), q);
                  index.set(String(qId).toLowerCase(), q);
                }
              }
            } catch (err) {
              console.error(`Failed to load mock questions from ${file}:`, err);
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to load mock-tests:", err);
    }
  }

  _gkQuestionsCache = allGk;
  _allQuestionsCache = allList;
  _questionIndex = index;
  return index;
}

export function getAuthoritativeQuestion(idOrKey: string): any | null {
  if (!idOrKey) return null;
  const index = buildQuestionIndex();
  const direct = index.get(idOrKey) || index.get(idOrKey.toLowerCase());
  if (direct) return direct;

  const idMap = getIdMapping();
  const mapped = idMap[idOrKey];
  if (mapped) {
    return index.get(mapped) || index.get(mapped.toLowerCase()) || null;
  }

  return null;
}

export function getAllGkQuestions(): any[] {
  if (_gkQuestionsCache) return _gkQuestionsCache;
  buildQuestionIndex();
  return _gkQuestionsCache || [];
}

export function getAllQuestions(): any[] {
  if (_allQuestionsCache) return _allQuestionsCache;
  buildQuestionIndex();
  return _allQuestionsCache || [];
}

export function getPublishedManifests(): SetManifest[] {
  const setsFilePath = DATA_PATHS.publishedSets;
  if (!fs.existsSync(setsFilePath)) {
    _publishedManifestsCache = [];
    return [];
  }

  try {
    const stat = fs.statSync(setsFilePath);
    if (!_publishedManifestsCache || stat.mtimeMs !== _publishedManifestsMtime) {
      const raw = fs.readFileSync(setsFilePath, "utf-8");
      const parsed = JSON.parse(raw);
      _publishedManifestsCache = Array.isArray(parsed) ? parsed : [];
      _publishedManifestsMtime = stat.mtimeMs;
    }
  } catch (err) {
    console.error("Error reading published sets:", err);
    _publishedManifestsCache = [];
  }

  return _publishedManifestsCache || [];
}

export function invalidateQuestionPoolCache(): void {
  _questionIndex = null;
  _gkQuestionsCache = null;
  _allQuestionsCache = null;
  _idMappingCache = null;
  _publishedManifestsCache = null;
  _variantsMapCache = null;
}

export function hydrateSet(manifest: SetManifest): HydratedSet {
  const index = buildQuestionIndex();
  const idMap = getIdMapping();

  const qIds = manifest.questionIds || [];
  const hydratedQuestions: HydratedQuestion[] = [];

  qIds.forEach((rawId, i) => {
    let rawQ = index.get(rawId) || index.get(rawId.toLowerCase());
    if (!rawQ && idMap[rawId]) {
      const canonical = idMap[rawId];
      rawQ = index.get(canonical) || index.get(canonical.toLowerCase());
    }

    if (rawQ) {
      hydratedQuestions.push(normalizeQuestion(rawQ, i));
    }
  });

  return {
    ...manifest,
    questions: hydratedQuestions,
  };
}

let _mockTestsCache: Map<string, any> | null = null;
let _mockTestsSummaryCache: any[] | null = null;

export function getMockTestById(testId: string): HydratedSet | null {
  if (!_mockTestsCache) {
    _mockTestsCache = new Map();
    const summaries: any[] = [];
    const mockDir = path.join(process.cwd(), "data", "mock-tests");

    if (fs.existsSync(mockDir)) {
      const subdirs = fs.readdirSync(mockDir, { withFileTypes: true });
      for (const dirent of subdirs) {
        if (dirent.isDirectory()) {
          const subDirPath = path.join(mockDir, dirent.name);
          const files = fs.readdirSync(subDirPath).filter((f) => f.endsWith(".json"));
          for (const file of files) {
            try {
              const content = JSON.parse(fs.readFileSync(path.join(subDirPath, file), "utf-8"));
              const id = content.testId || file.replace(".json", "");
              _mockTestsCache.set(id, content);
              _mockTestsCache.set(file.replace(".json", ""), content);

              summaries.push({
                testId: id,
                title: content.title || "Full Mock Test",
                exam: content.exam || "Model Exam",
                provider: content.provider || "Exam Prep",
                totalQuestions: content.totalQuestions || content.questions?.length || 120,
                maxMarks: content.maxMarks || 240,
                durationMinutes: content.durationMinutes || 150,
                sections: content.sections || [],
              });
            } catch (err) {
              console.error(`Error loading mock test ${file}:`, err);
            }
          }
        }
      }
    }
    _mockTestsSummaryCache = summaries;
  }

  const raw = _mockTestsCache.get(testId);
  if (!raw) return null;

  return {
    id: raw.testId || testId,
    name: raw.title || raw.name || "Full Mock Test",
    topicId: raw.exam || "mock_exam",
    negativeMarking: true,
    questionCount: raw.totalQuestions || raw.questions?.length || 120,
    durationMinutes: raw.durationMinutes || 150,
    questions: (raw.questions || []).map((q: any, i: number) => ({
      _id: q.id || `mock_${i + 1}`,
      id: q.id || `mock_${i + 1}`,
      order: q.number || i + 1,
      type: q.type || "mcq",
      questionText: q.questionText || q.question || "",
      options: (q.options || []).map((opt: any, optIdx: number) => ({
        id: typeof opt === "string" ? `opt${optIdx + 1}` : opt.id || `opt${optIdx + 1}`,
        text: typeof opt === "string" ? opt : opt.text || "",
      })),
      correctAnswer: q.correctAnswer || "opt1",
      explanation: q.explanation || "",
      difficulty: q.difficulty || "medium",
      reference: q.reference || `Q.${i + 1}`,
      meta: q.meta || {},
    })),
  };
}

export function listMockTestSummaries(): any[] {
  if (_mockTestsSummaryCache) return _mockTestsSummaryCache;
  getMockTestById("__warmup__");
  return _mockTestsSummaryCache || [];
}

export function getHydratedPublishedSet(setId: string, fallbackName?: string): HydratedSet | null {
  const targetId = MARATHON_SLUG_MAP[setId] || setId;
  const manifests = getPublishedManifests();
  let match = manifests.find(
    (s) => s.id === targetId || s.id === setId || (s as any).setId === targetId || (s as any)._id === targetId
  );

  if (!match && fallbackName) {
    const cleanTarget = fallbackName.replace(/\s+/g, " ").trim().toLowerCase();
    if (cleanTarget) {
      match = manifests.find(
        (s) =>
          s.status !== "archived" &&
          !(s as any).isArchived &&
          (s.name || "").replace(/\s+/g, " ").trim().toLowerCase() === cleanTarget
      );
    }
  }

  if (match) {
    return hydrateSet(match);
  }

  const mock = getMockTestById(targetId) || getMockTestById(setId);
  if (mock) {
    return mock;
  }

  return null;
}

