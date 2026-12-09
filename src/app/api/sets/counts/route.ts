import { NextResponse } from "next/server";
import { getPublishedManifests } from "@/lib/questionPool";
import {
  INDIAN_GEOGRAPHY_SUBJECT_ID,
  INDIAN_GEOGRAPHY_TOPICS,
} from "@/lib/constants/indianGeographyTopics";

export const dynamic = "force-dynamic";

const INDIAN_GEO_TOPIC_SET = new Set(INDIAN_GEOGRAPHY_TOPICS.map((t) => t.id));

export async function GET() {
  try {
    const manifests = getPublishedManifests();
    const topicCounts: Record<string, number> = {};
    let activeSetsCount = 0;
    let indianGeoSubjectSets = 0;
    let indianGeoQuestions = 0;
    let indianGeoBonusSets = 0;
    let indianGeoBonusQuestions = 0;

    for (const s of manifests) {
      if (s.status === "archived" || (s as any).isArchived) continue;
      activeSetsCount++;
      if (s.topicId) {
        topicCounts[s.topicId] = (topicCounts[s.topicId] || 0) + 1;
        if (INDIAN_GEO_TOPIC_SET.has(s.topicId)) {
          indianGeoSubjectSets++;
          indianGeoQuestions += s.questionCount ?? s.questionIds?.length ?? 20;
        } else if (s.topicId === "indian-geo-bonus") {
          indianGeoBonusSets++;
          indianGeoBonusQuestions += s.questionCount ?? s.questionIds?.length ?? 20;
        }
      }
    }

    return NextResponse.json({
      success: true,
      topicCounts,
      totalSets: activeSetsCount,
      subjectCounts: {
        [INDIAN_GEOGRAPHY_SUBJECT_ID]: indianGeoSubjectSets,
      },
      indianGeoStats: {
        subjectSets: indianGeoSubjectSets,
        subjectQuestions: indianGeoQuestions,
        bonusSets: indianGeoBonusSets,
        bonusQuestions: indianGeoBonusQuestions,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
