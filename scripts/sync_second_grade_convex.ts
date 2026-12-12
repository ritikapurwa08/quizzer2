import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import {
  SECOND_GRADE_SUBJECTS,
  SECOND_GRADE_TOPICS,
} from "../src/lib/constants/secondGradeMasterSyllabus";

dotenv.config({ path: ".env.local" });

const ADMIN_SECRET = "quizzer_admin_pool_init_2026";
const WIPE_TABLES = [
  "wrongQuestions",
  "bookmarks",
  "attempts",
  "userQuestionStates",
  "userStats",
  "dashboardStats",
  "globalCatalogSummary",
  "userDashboardFeed",
  "userFilterCounts",
  "analyticsSnapshots",
  "flaggedQuestions",
  "testSets",
  "topics",
  "subjects",
  "subTopics",
  "topicNotes",
  "quizSets",
  "categories",
];

async function main() {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) {
    throw new Error("Missing NEXT_PUBLIC_CONVEX_URL in .env.local");
  }
  const client = new ConvexHttpClient(convexUrl);
  console.log(`Connecting to Convex deployment: ${convexUrl}`);

  // 1. Batched wipe of all quiz/user-progress tables (NEVER touches users/auth)
  for (const table of WIPE_TABLES) {
    let totalDeleted = 0;
    while (true) {
      const res = await client.mutation(api.migrations.wipeTableBatch, {
        adminSecret: ADMIN_SECRET,
        table,
        limit: 350,
      });
      totalDeleted += res.deleted;
      if (!res.hasMore) break;
    }
    if (totalDeleted > 0) {
      console.log(`Wiped ${totalDeleted} rows from '${table}'`);
    }
  }

  // 2. Seed canonical 9 Subjects + 100 Active Topics + 3 Archived Test-Hub Topics
  const subjectPayload = SECOND_GRADE_SUBJECTS.map((s) => ({
    name: s.name,
    nameHindi: s.nameHindi,
    slug: s.slug,
    description: `RPSC 2nd Grade (${s.paper === "paper_1" ? "Paper-I" : "Paper-II"}) — Topics ${s.topicRange[0]} to ${s.topicRange[1]}`,
    order: s.order,
  }));

  const topicPayload = [
    ...SECOND_GRADE_TOPICS.map((t) => ({
      subjectSlug: t.subjectSlug,
      name: t.name,
      nameHindi: t.nameHindi,
      slug: t.slug,
      order: t.id,
      masterTopicId: t.id,
      isArchived: false,
    })),
    {
      subjectSlug: "world-india-geography",
      name: "CET (10+2) Exam Series",
      nameHindi: "CET (10+2) परीक्षा मॉडल टेस्ट श्रृंखला",
      slug: "cet-10-plus-2-series",
      order: 101,
      masterTopicId: 101,
      isArchived: true,
    },
    {
      subjectSlug: "english",
      name: "CET 2026 English Marathon (500 MCQs)",
      nameHindi: "सीईटी 2026 अंग्रेजी मैराथन (500 MCQs)",
      slug: "cet-2026-english-marathon",
      order: 102,
      masterTopicId: 102,
      isArchived: true,
    },
    {
      subjectSlug: "world-india-geography",
      name: "Indian Geography Bonus Practice",
      nameHindi: "भारत का भूगोल — बोनस अभ्यास (कृषि, खनिज, परिवहन)",
      slug: "indian-geo-bonus",
      order: 103,
      masterTopicId: 103,
      isArchived: true,
    },
  ];

  console.log(`Seeding ${subjectPayload.length} subjects & ${topicPayload.length} topics...`);
  const { subjectIdsBySlug, topicIdsByMasterId } = await client.mutation(
    api.migrations.seedSecondGradeStructure,
    {
      adminSecret: ADMIN_SECRET,
      subjects: subjectPayload,
      topics: topicPayload,
    }
  );
  console.log("Structure seeded:", Object.keys(subjectIdsBySlug).length, "subjects,", Object.keys(topicIdsByMasterId).length, "topics.");

  // 3. Load published-sets.json and seed in batches of 75
  const setsPath = path.join(process.cwd(), "data", "sets", "published-sets.json");
  const manifests: any[] = JSON.parse(fs.readFileSync(setsPath, "utf-8"));
  console.log(`Loaded ${manifests.length} manifests from published-sets.json`);

  const slugToConvexId: Record<string, string> = {};
  const BATCH_SIZE = 75;

  for (let i = 0; i < manifests.length; i += BATCH_SIZE) {
    const chunk = manifests.slice(i, i + BATCH_SIZE);
    const batchPayload = chunk.map((m) => {
      const mId = String(m.masterTopicId);
      const convexTopicId = topicIdsByMasterId[mId];
      if (!convexTopicId) {
        throw new Error(`No Convex topicId mapped for masterTopicId=${mId} (manifest ${m.id})`);
      }
      return {
        slugKey: m.id,
        topicId: convexTopicId as any,
        name: m.name,
        order: Number(m.order ?? 1),
        negativeMarking: m.negativeMarking !== false,
        questionCount: Number(m.questionCount ?? m.questionIds?.length ?? 20),
        durationMinutes: typeof m.durationMinutes === "number" ? m.durationMinutes : undefined,
        subTopicId: typeof m.subTopicId === "string" ? m.subTopicId : undefined,
        subTopic: typeof m.subTopic === "string" ? m.subTopic : undefined,
      };
    });

    const inserted = await client.mutation(api.migrations.seedTestSetsBatch, {
      adminSecret: ADMIN_SECRET,
      sets: batchPayload,
    });
    Object.assign(slugToConvexId, inserted);
    console.log(`Seeded sets ${i + 1}..${Math.min(i + BATCH_SIZE, manifests.length)} / ${manifests.length}`);
  }

  // 4. Patch manifests in data/sets/published-sets.json with real Convex IDs
  const updatedManifests = manifests.map((m) => {
    const convexSetId = slugToConvexId[m.id] || m.id;
    const convexTopicId = topicIdsByMasterId[String(m.masterTopicId)] || m.topicId;
    return {
      ...m,
      legacyId: m.legacyId || m.id,
      id: convexSetId,
      topicId: convexTopicId,
    };
  });
  fs.writeFileSync(setsPath, JSON.stringify(updatedManifests));

  // 5. Write data/sets/topic-id-mapping.json
  const topicMapPath = path.join(process.cwd(), "data", "sets", "topic-id-mapping.json");
  fs.writeFileSync(topicMapPath, JSON.stringify(topicIdsByMasterId, null, 2));

  // 6. Regenerate src/lib/indianGeoSlugMap.ts
  const indianGeoSlugEntries: Record<string, string> = {};
  for (const m of updatedManifests) {
    const leg = String(m.legacyId || "");
    if (leg.startsWith("indian-geo-bonus-")) {
      indianGeoSlugEntries[leg] = m.id;
    } else if (m.masterTopicId === 36 || m.masterTopicId === 37 || m.masterTopicId === 38) {
      const partStr = String(m.order || 1).padStart(2, "0");
      indianGeoSlugEntries[`indian-geo-${m.masterTopicId}-set-${partStr}`] = m.id;
    }
  }
  const indianGeoContent = `// Auto-generated by scripts/sync_second_grade_convex.ts
export const INDIAN_GEO_SLUG_MAP: Record<string, string> = ${JSON.stringify(indianGeoSlugEntries, null, 2)};

export const INDIAN_GEO_CONVEX_IDS = {
  subjectId: "${subjectIdsBySlug["world-india-geography"]}",
  topic36Id: "${topicIdsByMasterId["36"]}",
  topic37Id: "${topicIdsByMasterId["37"]}",
  topic38Id: "${topicIdsByMasterId["38"]}",
  bonusTopicId: "${topicIdsByMasterId["103"]}",
};
`;
  fs.writeFileSync(
    path.join(process.cwd(), "src", "lib", "indianGeoSlugMap.ts"),
    indianGeoContent
  );

  // 7. Regenerate src/lib/marathonSlugMap.ts
  const marathonSlugEntries: Record<string, string> = {};
  const marathonIdToSlug: Record<string, string> = {};
  for (const m of updatedManifests) {
    const leg = String(m.legacyId || "");
    if (leg.startsWith("marathon-set-") || leg.startsWith("cet-")) {
      marathonSlugEntries[leg] = m.id;
      marathonIdToSlug[m.id] = leg;
    }
  }
  if (marathonSlugEntries["cet-final-01"]) {
    marathonSlugEntries["cet-10-plus-2-final-01"] = marathonSlugEntries["cet-final-01"];
    marathonSlugEntries["cet-mock-01"] = marathonSlugEntries["cet-final-01"];
  }
  const marathonContent = `// Auto-generated by scripts/sync_second_grade_convex.ts
export const MARATHON_SLUG_MAP: Record<string, string> = ${JSON.stringify(marathonSlugEntries, null, 2)};

export const MARATHON_ID_TO_SLUG: Record<string, string> = ${JSON.stringify(marathonIdToSlug, null, 2)};

export const EXTRA_CONVEX_IDS = {
  marathonSubjectId: "${subjectIdsBySlug["english"]}",
  marathonTopicId: "${topicIdsByMasterId["102"]}",
  cetSubjectId: "${subjectIdsBySlug["world-india-geography"]}",
  cetTopicId: "${topicIdsByMasterId["101"]}",
};
`;
  fs.writeFileSync(
    path.join(process.cwd(), "src", "lib", "marathonSlugMap.ts"),
    marathonContent
  );

  console.log("ALL DONE! Convex DB & Next.js manifests/slug maps synced cleanly.");
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
