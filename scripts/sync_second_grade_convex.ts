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
  "publishedQuestions",
  "unusedQuestionsPool",
];

const isProd = process.argv.includes("--prod");
const isCatalogOnly = process.argv.includes("--catalog-only");

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const devClient = !isProd && convexUrl ? new ConvexHttpClient(convexUrl) : null;

async function callMutation<T = any>(fnName: keyof typeof api.migrations, args: Record<string, any>): Promise<T> {
  if (!isProd) {
    if (!devClient) throw new Error("Missing NEXT_PUBLIC_CONVEX_URL in .env.local");
    return await devClient.mutation((api.migrations as any)[fnName], args);
  }
  const proc = Bun.spawnSync(
    [
      "bunx",
      "--bun",
      "convex",
      "run",
      `migrations:${String(fnName)}`,
      JSON.stringify(args),
      "--prod",
      "--codegen=disable",
      "--typecheck=disable",
    ],
    { stdout: "pipe", stderr: "pipe" }
  );
  if (proc.exitCode !== 0) {
    const errText = new TextDecoder().decode(proc.stderr);
    const outText = new TextDecoder().decode(proc.stdout);
    throw new Error(`convex run migrations:${String(fnName)} --prod failed (${proc.exitCode}): ${errText}\n${outText}`);
  }
  const out = new TextDecoder().decode(proc.stdout).trim();
  const lines = out.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const jsonStart = lines.findIndex((l) => l.trim().startsWith("{"));
  const jsonText = jsonStart >= 0 ? lines.slice(jsonStart).join("\n") : out;
  return JSON.parse(jsonText) as T;
}

async function main() {
  const targetLabel = isProd ? "PRODUCTION (--prod)" : `DEV (${convexUrl})`;
  console.log(`Target Convex deployment: ${targetLabel}`);

  if (isCatalogOnly) {
    const summary = await callMutation("rebuildCatalogSummary", { adminSecret: ADMIN_SECRET });
    console.log("Rebuilt globalCatalogSummary:", {
      totalSets: summary.totalSets,
      totalQuestions: summary.totalQuestions,
      subjects: summary.subjectBreakdown?.length,
    });
    return;
  }

  // 1. Batched wipe of all quiz/user-progress tables (NEVER touches users/auth)
  for (const table of WIPE_TABLES) {
    let totalDeleted = 0;
    while (true) {
      const res = await callMutation<{ deleted: number; hasMore: boolean }>("wipeTableBatch", {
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
  const { subjectIdsBySlug, topicIdsByMasterId } = await callMutation<{
    subjectIdsBySlug: Record<string, string>;
    topicIdsByMasterId: Record<string, string>;
  }>("seedSecondGradeStructure", {
    adminSecret: ADMIN_SECRET,
    subjects: subjectPayload,
    topics: topicPayload,
  });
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

    const inserted = await callMutation<Record<string, string>>("seedTestSetsBatch", {
      adminSecret: ADMIN_SECRET,
      sets: batchPayload,
    });
    Object.assign(slugToConvexId, inserted);
    console.log(`Seeded sets ${i + 1}..${Math.min(i + BATCH_SIZE, manifests.length)} / ${manifests.length}`);
  }

  // 4. Rebuild 1-doc globalCatalogSummary singleton
  const summary = await callMutation("rebuildCatalogSummary", { adminSecret: ADMIN_SECRET });
  console.log("Built globalCatalogSummary:", { totalSets: summary.totalSets, totalQuestions: summary.totalQuestions });

  // 5. Patch manifests in data/sets/published-sets.json
  const updatedManifests = manifests.map((m) => {
    const newSetId = slugToConvexId[m.id] || m.id;
    const newTopicId = topicIdsByMasterId[String(m.masterTopicId)] || m.topicId;
    if (isProd) {
      return {
        ...m,
        prodId: newSetId,
        prodTopicId: newTopicId,
      };
    }
    return {
      ...m,
      legacyId: m.legacyId || m.id,
      id: newSetId,
      topicId: newTopicId,
    };
  });
  fs.writeFileSync(setsPath, JSON.stringify(updatedManifests));

  if (!isProd) {
    fs.writeFileSync(
      path.join(process.cwd(), "data", "sets", "topic-id-mapping.json"),
      JSON.stringify(topicIdsByMasterId, null, 2)
    );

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
    fs.writeFileSync(
      path.join(process.cwd(), "src", "lib", "indianGeoSlugMap.ts"),
      `// Auto-generated by scripts/sync_second_grade_convex.ts\nexport const INDIAN_GEO_SLUG_MAP: Record<string, string> = ${JSON.stringify(indianGeoSlugEntries, null, 2)};\n\nexport const INDIAN_GEO_CONVEX_IDS = {\n  subjectId: "${subjectIdsBySlug["world-india-geography"]}",\n  topic36Id: "${topicIdsByMasterId["36"]}",\n  topic37Id: "${topicIdsByMasterId["37"]}",\n  topic38Id: "${topicIdsByMasterId["38"]}",\n  bonusTopicId: "${topicIdsByMasterId["103"]}",\n};\n`
    );

    const marathonSlugEntries: Record<string, string> = {};
    const marathonIdToSlug: Record<string, string> = {};
    for (const m of updatedManifests) {
      if (m.masterTopicId === 101) {
        const mPart = String(m.name || "").match(/Part\s+(\d+)/i);
        if (/Final\s*Mock/i.test(String(m.name || ""))) {
          marathonSlugEntries["cet-final-01"] = m.id;
          marathonSlugEntries["cet-10-plus-2-final-01"] = m.id;
          marathonSlugEntries["cet-mock-01"] = m.id;
          marathonIdToSlug[m.id] = "cet-final-01";
        } else if (mPart) {
          const p = mPart[1].padStart(2, "0");
          marathonSlugEntries[`cet-set-${p}`] = m.id;
          marathonSlugEntries[`cet-part-${p}`] = m.id;
          marathonIdToSlug[m.id] = `cet-set-${p}`;
        }
      } else if (m.masterTopicId === 102) {
        const mSet = String(m.name || "").match(/Set\s+(\d+)/i);
        const num = mSet ? mSet[1].padStart(2, "0") : String(m.order).padStart(2, "0");
        const slug = `marathon-set-${num}`;
        marathonSlugEntries[slug] = m.id;
        marathonIdToSlug[m.id] = slug;
      }
    }
    fs.writeFileSync(
      path.join(process.cwd(), "src", "lib", "marathonSlugMap.ts"),
      `// Auto-generated by scripts/sync_second_grade_convex.ts\nexport const MARATHON_SLUG_MAP: Record<string, string> = ${JSON.stringify(marathonSlugEntries, null, 2)};\n\nexport const MARATHON_ID_TO_SLUG: Record<string, string> = ${JSON.stringify(marathonIdToSlug, null, 2)};\n\nexport const EXTRA_CONVEX_IDS = {\n  marathonSubjectId: "${subjectIdsBySlug["english"]}",\n  marathonTopicId: "${topicIdsByMasterId["102"]}",\n  cetSubjectId: "${subjectIdsBySlug["world-india-geography"]}",\n  cetTopicId: "${topicIdsByMasterId["101"]}",\n};\n`
    );
  }

  console.log(`ALL DONE (${isProd ? "PROD" : "DEV"})!`);
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
