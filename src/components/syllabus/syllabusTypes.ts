import { SECOND_GRADE_SUBJECTS } from "@/lib/constants/secondGradeMasterSyllabus";

export type StatusFilter = "all" | "completed" | "pending";
export type SyllabusScope = "all" | "paper_1" | "paper_2";

export const STORAGE_KEY = "quizzer_syllabus_completed_v3";

export interface SyllabusSectionFilter {
  id: string;
  title: string;
  count: number;
  minId?: number;
  maxId?: number;
}

export const PAPER_1_SECTIONS: SyllabusSectionFilter[] = [
  { id: "all", title: "All Paper-I", count: 56, minId: 1, maxId: 56 },
  ...SECOND_GRADE_SUBJECTS.filter((s) => s.paper === "paper_1").map((s) => ({
    id: s.slug,
    title: s.shortLabel,
    count: s.topicRange[1] - s.topicRange[0] + 1,
    minId: s.topicRange[0],
    maxId: s.topicRange[1],
  })),
];

export const PAPER_2_SECTIONS: SyllabusSectionFilter[] = [
  { id: "all", title: "All English", count: 44, minId: 57, maxId: 100 },
  { id: "grammar", title: "Part-I: Grammar (Sec./Sr.)", count: 16, minId: 57, maxId: 72 },
  { id: "graduation", title: "Part-II: Grad & Devices", count: 6, minId: 73, maxId: 78 },
  { id: "poetry", title: "Poetry (79–86)", count: 8, minId: 79, maxId: 86 },
  { id: "prose-drama", title: "Prose, Fiction & Drama", count: 7, minId: 87, maxId: 93 },
  { id: "pedagogy", title: "Part-III: Teaching Methods", count: 7, minId: 94, maxId: 100 },
];
