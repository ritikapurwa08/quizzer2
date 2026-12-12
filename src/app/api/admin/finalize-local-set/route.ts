import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { MASTER_TOPICS_LIST } from "@/lib/pool/masterTopics";
import { DATA_PATHS } from "@/lib/dataPaths";
import { extractBaseTopicName } from "@/lib/setNumbering";
import { invalidateQuestionPoolCache } from "@/lib/questionPool";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { masterTopicId, setNumber, selectedQuestionIds, questions } = body;

    if (!masterTopicId || isNaN(masterTopicId) || masterTopicId < 1 || masterTopicId > MASTER_TOPICS_LIST.length) {
      return NextResponse.json(
        { success: false, message: `Invalid masterTopicId (must be 1-${MASTER_TOPICS_LIST.length})` },
        { status: 400 }
      );
    }

    if (!setNumber || isNaN(setNumber) || setNumber < 1) {
      return NextResponse.json(
        { success: false, message: "Invalid setNumber" },
        { status: 400 }
      );
    }

    const topicInfo = MASTER_TOPICS_LIST.find((t) => t.id === Number(masterTopicId));
    const topicLabel = topicInfo?.nameHindi.replace(/^\d+\.\s*/, "") || `Topic ${masterTopicId}`;
    const padSet = String(setNumber).padStart(3, "0");
    const setId = `sg-t${String(masterTopicId).padStart(3, "0")}-set-${padSet}`;

    const selectedIds: string[] = [];
    if (Array.isArray(selectedQuestionIds) && selectedQuestionIds.length > 0) {
      for (const sid of selectedQuestionIds) {
        if (sid) selectedIds.push(String(sid).trim());
      }
    } else if (Array.isArray(questions)) {
      for (const q of questions) {
        const sid = q.meta?.sourceQuestionId || q.sourceQuestionId || q.id;
        if (sid) selectedIds.push(String(sid).trim());
      }
    }

    const startSet = body.startSetNumber || setNumber;
    const setCount = body.setCount || 1;
    const pubPath = DATA_PATHS.publishedSets;

    if (fs.existsSync(pubPath)) {
      const publishedSets = JSON.parse(fs.readFileSync(pubPath, "utf-8"));
      let convexTopicId = String(masterTopicId);
      try {
        if (fs.existsSync(DATA_PATHS.topicIdMapping)) {
          const tmap = JSON.parse(fs.readFileSync(DATA_PATHS.topicIdMapping, "utf-8"));
          if (tmap[String(masterTopicId)]) {
            convexTopicId = tmap[String(masterTopicId)];
          }
        }
      } catch {}

      const convexSetIds: string[] = Array.isArray(body.convexSetIds) ? body.convexSetIds : [];

      if (setCount > 1 && Array.isArray(questions) && questions.length > 20) {
        for (let sIdx = 0; sIdx < setCount; sIdx++) {
          const curSetNum = startSet + sIdx;
          const curPadSet = String(curSetNum).padStart(3, "0");
          const curSetId = convexSetIds[sIdx] || `sg-t${String(masterTopicId).padStart(3, "0")}-set-${curPadSet}`;
          const chunkQs = questions.slice(sIdx * 20, (sIdx + 1) * 20);
          const chunkIds = chunkQs
            .map((q: any) => q.meta?.sourceQuestionId || q.sourceQuestionId || q.id)
            .filter(Boolean);

          const baseName = extractBaseTopicName(body.setName || "") || body.subTopic || topicLabel;
          const chunkName = body.plannedNames?.[sIdx] || `${baseName} भाग ${curSetNum}`;

          const sEntry = {
            id: curSetId,
            name: chunkName,
            topicId: convexTopicId,
            masterTopicId,
            subTopicId: body.subTopicId || undefined,
            subTopic: body.subTopic || undefined,
            negativeMarking: true,
            order: Number(curSetNum),
            questionCount: chunkQs.length,
            status: "active",
            questionIds: chunkIds,
          };
          const idx = publishedSets.findIndex((s: any) => s.id === curSetId || s.setId === curSetId);
          if (idx >= 0) publishedSets[idx] = sEntry;
          else publishedSets.push(sEntry);
        }
      } else {
        const resolvedSingleId = convexSetIds[0] || setId;
        const setEntry = {
          id: resolvedSingleId,
          name: body.setName || `${body.subTopic || topicLabel} भाग ${setNumber}`,
          topicId: convexTopicId,
          masterTopicId,
          subTopicId: body.subTopicId || undefined,
          subTopic: body.subTopic || undefined,
          negativeMarking: true,
          order: Number(setNumber),
          questionCount: selectedIds.length,
          status: "active",
          questionIds: selectedIds,
        };
        const singleIdx = publishedSets.findIndex(
          (s: any) => s.id === resolvedSingleId || s.id === setId || s.setId === setId
        );
        if (singleIdx >= 0) publishedSets[singleIdx] = setEntry;
        else publishedSets.push(setEntry);
      }

      fs.writeFileSync(pubPath, JSON.stringify(publishedSets));
      invalidateQuestionPoolCache();
    }

    return NextResponse.json({
      success: true,
      message: `Topic ${masterTopicId} Set ${setNumber} published cleanly (${selectedIds.length} questions).`,
      setId,
    });
  } catch (error: any) {
    console.error("Error finalizing local set:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Failed to finalize local set" },
      { status: 500 }
    );
  }
}
