import fs from "fs";
import path from "path";
import { DATA_PATHS } from "@/lib/dataPaths";

export const INDIAN_GEO_TOPIC_FILES: Record<number, string> = {
  101: "topic_36.json",
  102: "topic_37.json",
  103: "topic_38.json",
  104: "bonus_indian_geo.json",
};

function findTopicFileInDir(dir: string, topicId: number): string | null {
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return null;
  const pad = String(topicId).padStart(2, "0");
  const exact = path.join(dir, `topic_${pad}.json`);
  if (fs.existsSync(/*turbopackIgnore: true*/ exact)) return exact;

  const files = fs.readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => f.endsWith(".json"));
  const prefix = `${pad}_`;
  const match = files.find((f) => f === `topic_${pad}.json` || f.startsWith(prefix) || f.startsWith(`topic_${topicId}.json`));
  return match ? path.join(dir, match) : null;
}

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
      // Ignore unreadable files during fallback scan
    }
  }
  return null;
}

/**
 * Resolves the authoritative JSON topic file on disk for a masterTopicId and/or questionId.
 * Supports Rajasthan GK (1-55), English (56-88), and Indian Geography (101-104).
 */
export function resolveTopicFilePath(params: {
  masterTopicId?: number | string | null;
  questionId?: string | null;
}): string | null {
  const numId = params.masterTopicId !== undefined && params.masterTopicId !== null
    ? Number(params.masterTopicId)
    : NaN;

  if (!Number.isNaN(numId) && numId > 0) {
    if (numId >= 101 && numId <= 104) {
      const file = INDIAN_GEO_TOPIC_FILES[numId];
      if (file) {
        const candidate = path.join(DATA_PATHS.indianGkDir, file);
        if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
      }
    } else if (numId >= 1 && numId <= 55) {
      const found = findTopicFileInDir(DATA_PATHS.gkTopicsDir, numId);
      if (found) return found;
    } else if (numId >= 56 && numId <= 88) {
      const found = findTopicFileInDir(DATA_PATHS.englishTopicsDir, numId);
      if (found) return found;
    }
  }

  const qId = params.questionId ? String(params.questionId).trim() : "";
  if (qId) {
    return (
      scanDirForQuestionId(DATA_PATHS.indianGkDir, qId) ||
      scanDirForQuestionId(DATA_PATHS.gkTopicsDir, qId) ||
      scanDirForQuestionId(DATA_PATHS.englishTopicsDir, qId)
    );
  }

  return null;
}
