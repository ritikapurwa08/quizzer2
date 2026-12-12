import fs from "fs";
import path from "path";
import { DATA_PATHS } from "@/lib/dataPaths";

function scanDirForQuestionId(dir: string, questionId: string): string | null {
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return null;
  const files = fs.readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => f.endsWith(".json"));
  for (const file of files) {
    const candidate = path.join(dir, file);
    try {
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ candidate, "utf-8");
      if (raw.includes(`"${questionId}"`)) {
        return candidate;
      }
    } catch {
      // Ignore unreadable files
    }
  }
  return null;
}

/**
 * Resolves the authoritative JSON topic file on disk for a masterTopicId (1-100) and/or questionId.
 */
export function resolveTopicFilePath(params: {
  masterTopicId?: number | string | null;
  questionId?: string | null;
}): string | null {
  const numId =
    params.masterTopicId !== undefined && params.masterTopicId !== null
      ? Number(params.masterTopicId)
      : NaN;

  if (!Number.isNaN(numId) && numId >= 1 && numId <= 100) {
    const sgCandidate = path.join(
      DATA_PATHS.secondGradeDir,
      `topic_${String(numId).padStart(3, "0")}.json`
    );
    if (fs.existsSync(/*turbopackIgnore: true*/ sgCandidate)) {
      return sgCandidate;
    }
  }

  const qId = params.questionId ? String(params.questionId).trim() : "";
  if (qId) {
    return (
      scanDirForQuestionId(DATA_PATHS.secondGradeDir, qId) ||
      scanDirForQuestionId(DATA_PATHS.extraDir, qId)
    );
  }

  return null;
}
