import path from "path";

const cwd = process.cwd();

export const DATA_PATHS = {
  // Authoritative 1-100 Second Grade Pools & Quarantined Extras
  secondGradeDir: path.join(cwd, "data", "questions", "second-grade"),
  extraDir: path.join(cwd, "data", "questions", "extra"),
  englishDir: path.join(cwd, "data", "questions", "english"),

  // Published Practice Sets & Topic ID Mappings
  setsDir: path.join(cwd, "data", "sets"),
  publishedSets: path.join(cwd, "data", "sets", "published-sets.json"),
  topicIdMapping: path.join(cwd, "data", "sets", "topic-id-mapping.json"),

  // Audit, Flags & Phase-1 Prep Archive
  auditDir: path.join(cwd, "data", "audit"),
  flaggedQuestions: path.join(cwd, "data", "audit", "flagged-questions.json"),
  phase1Archive: path.join(cwd, "data", "archive", "phase1-prep-archive.json"),
};
