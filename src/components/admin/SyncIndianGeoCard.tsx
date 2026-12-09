"use client";

import { useState, useMemo } from "react";
import { useMutation, useQuery, useConvex } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Globe, CheckCircle2, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import {
  INDIAN_GEOGRAPHY_SUBJECT,
  INDIAN_GEOGRAPHY_TOPICS,
} from "@/lib/constants/indianGeographyTopics";

const SYNC_TOPICS = [
  ...INDIAN_GEOGRAPHY_TOPICS.map((t) => ({
    localId: t.id,
    name: t.name,
    nameHindi: t.nameHindi,
    slug: t.slug,
  })),
  {
    localId: "indian-geo-bonus",
    name: "Indian Geography Bonus (Agriculture, Minerals, Industries, Transport & Census)",
    nameHindi: "भारत का भूगोल: कृषि, खनिज, उद्योग, परिवहन व जनसंख्या",
    slug: "indian-geography-bonus-practice",
  },
];

export function SyncIndianGeoCard() {
  const convex = useConvex();
  const subjects = useQuery(api.subjects.list);
  const createSubject = useMutation(api.subjects.create);
  const createTopic = useMutation(api.topics.create);
  const createTestSet = useMutation(api.testSets.create);
  const { showToast } = useToast();

  const [syncing, setSyncing] = useState(false);
  const [statusLog, setStatusLog] = useState<string | null>(null);

  const existingSubject = useMemo(() => {
    return subjects?.find((s) => s.slug === INDIAN_GEOGRAPHY_SUBJECT.slug) || null;
  }, [subjects]);

  const existingTopics = useQuery(
    api.topics.listBySubject,
    existingSubject ? { subjectId: existingSubject._id } : "skip"
  );

  const isAlreadySynced = Boolean(existingSubject && existingTopics && existingTopics.length >= 4);

  async function handleSync() {
    setSyncing(true);
    setStatusLog("Starting Convex sync for Indian Geography...");
    try {
      let subjectId = existingSubject?._id;
      if (!subjectId) {
        subjectId = await createSubject({
          name: INDIAN_GEOGRAPHY_SUBJECT.name,
          nameHindi: INDIAN_GEOGRAPHY_SUBJECT.nameHindi,
          slug: INDIAN_GEOGRAPHY_SUBJECT.slug,
          description: INDIAN_GEOGRAPHY_SUBJECT.description,
        });
      }

      const currentTopics = await convex.query(api.topics.listBySubject, { subjectId });
      const topicBySlug = new Map(currentTopics.map((t) => [t.slug, t]));

      let topicsCreated = 0;
      let setsCreated = 0;

      for (const spec of SYNC_TOPICS) {
        let topicDoc = topicBySlug.get(spec.slug);
        if (!topicDoc) {
          const newTopicId = await createTopic({
            subjectId,
            name: spec.name,
            nameHindi: spec.nameHindi,
            slug: spec.slug,
          });
          topicsCreated++;
          topicDoc = (await convex.query(api.topics.get, { id: newTopicId })) || undefined;
        }
        if (!topicDoc) continue;

        const res = await fetch(`/api/sets/by-topic/${spec.localId}`);
        const json = await res.json();
        const localSets: any[] = json?.success && Array.isArray(json.sets) ? json.sets : [];

        const existingSets = await convex.query(api.testSets.listByTopic, { topicId: topicDoc._id });
        const existingNames = new Set(existingSets.map((s) => s.name.trim()));

        for (const ls of localSets) {
          if (!existingNames.has(ls.name.trim())) {
            await createTestSet({
              topicId: topicDoc._id,
              name: ls.name,
              negativeMarking: ls.negativeMarking !== false,
              questionCount: ls.questionCount || 20,
            });
            setsCreated++;
          }
        }
      }

      const msg = `Synced Indian Geography to Convex (${topicsCreated} topics, ${setsCreated} sets added).`;
      setStatusLog(msg);
      showToast(msg, "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to sync Indian Geography to Convex";
      setStatusLog(msg);
      showToast(msg, "warning");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <Card className="p-4 bg-card border border-border rounded-xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0 mt-0.5">
          <Globe className="h-4 w-4" />
        </div>
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-sm text-foreground font-hindi">
              भारत का भूगोल (Indian Geography) — Convex Sync
            </p>
            {isAlreadySynced ? (
              <Badge variant="outline" className="text-[10px] text-success border-success/30 bg-success/10">
                <CheckCircle2 className="h-3 w-3 mr-1" /> Synced in Convex
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] text-primary border-primary/30 bg-primary/5">
                314 Qs · 18 Sets Ready
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Register Subject, Topics (36, 37, 38 &amp; Bonus), and all 18 practice sets in Convex for full cloud attempt history, analytics &amp; bookmarks.
          </p>
          {statusLog && <p className="text-[11px] text-primary font-medium">{statusLog}</p>}
        </div>
      </div>

      <Button
        onClick={handleSync}
        disabled={syncing || subjects === undefined}
        size="sm"
        variant={isAlreadySynced ? "outline" : "default"}
        className="shrink-0 cursor-pointer gap-1.5"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
        <span>{syncing ? "Syncing..." : isAlreadySynced ? "Re-sync Sets" : "Sync to Convex"}</span>
      </Button>
    </Card>
  );
}
