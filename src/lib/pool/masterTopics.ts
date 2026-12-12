import {
  SECOND_GRADE_TOPICS,
  SECOND_GRADE_SUBJECTS,
} from "@/lib/constants/secondGradeMasterSyllabus";

export interface SubTopicInfo {
  id: string;
  name: string;
}

export interface MasterTopicInfo {
  id: number;
  nameHindi: string;
  nameEnglish: string;
  subjectHindi: string;
  subjectName: string;
  subTopics?: SubTopicInfo[];
}

const SUBJECT_LOOKUP = new Map(SECOND_GRADE_SUBJECTS.map((s) => [s.slug, s]));

export const MASTER_TOPICS_LIST: MasterTopicInfo[] = SECOND_GRADE_TOPICS.map((t) => {
  const sub = SUBJECT_LOOKUP.get(t.subjectSlug);
  return {
    id: t.id,
    nameHindi: t.nameHindi,
    nameEnglish: t.name,
    subjectHindi: sub?.nameHindi || t.subjectSlug,
    subjectName: sub?.name || t.subjectSlug,
  };
});

export function getTopicById(id: number): MasterTopicInfo | undefined {
  return MASTER_TOPICS_LIST.find((t) => t.id === id);
}

export function getTopicByName(name: string): MasterTopicInfo | undefined {
  if (!name) return undefined;
  const clean = name.trim().replace(/_/g, "/").replace(/^\d+\.\s*/, "");
  const lowerClean = clean.toLowerCase();

  return MASTER_TOPICS_LIST.find((t) => {
    const tHindiClean = t.nameHindi.replace(/^\d+\.\s*/, "");
    return (
      t.nameHindi === name.trim() ||
      tHindiClean === clean ||
      t.nameEnglish === clean ||
      t.nameEnglish.toLowerCase() === lowerClean ||
      tHindiClean.includes(clean) ||
      clean.includes(tHindiClean) ||
      t.nameEnglish.toLowerCase().includes(lowerClean) ||
      lowerClean.includes(t.nameEnglish.toLowerCase())
    );
  });
}
