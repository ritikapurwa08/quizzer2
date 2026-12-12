"use client";

import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SubjectCard } from "@/components/dashboard/SubjectCard";

interface DashboardSubjectItem {
  _id: string;
  name: string;
  slug?: string;
  order?: number;
}

interface DashboardSubjectGroupsProps {
  subjects: DashboardSubjectItem[] | undefined;
  sortedSubjects: DashboardSubjectItem[];
  setCounts: Record<string, number>;
}

const RAJASTHAN_SLUGS = new Set([
  "rajasthan-geography",
  "rajasthan-history",
  "art-culture",
  "rajasthan-polity",
  "current-affairs",
]);

const INDIA_WORLD_SLUGS = new Set([
  "world-india-geography",
  "indian-economy-polity",
]);

export function DashboardSubjectGroups({
  subjects,
  sortedSubjects,
  setCounts,
}: DashboardSubjectGroupsProps) {
  const groups = useMemo(() => {
    const rajasthan = sortedSubjects.filter((s) => RAJASTHAN_SLUGS.has(s.slug || ""));
    const indiaWorld = sortedSubjects.filter((s) => INDIA_WORLD_SLUGS.has(s.slug || ""));
    const psyEnglish = sortedSubjects.filter(
      (s) => !RAJASTHAN_SLUGS.has(s.slug || "") && !INDIA_WORLD_SLUGS.has(s.slug || "")
    );
    return [
      { id: "raj", label: "राजस्थान GK एवं समसामयिक (1–33)", items: rajasthan, cols: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" },
      { id: "ind-world", label: "विश्व एवं भारत — भूगोल, अर्थव्यवस्था व राजव्यवस्था (34–44)", items: indiaWorld, cols: "grid-cols-1 sm:grid-cols-2" },
      { id: "psy-eng", label: "शैक्षिक मनोविज्ञान एवं English Paper-II (45–100)", items: psyEnglish, cols: "grid-cols-1 sm:grid-cols-2" },
    ].filter((g) => g.items.length > 0);
  }, [sortedSubjects]);

  if (subjects === undefined) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Card key={i} className="rounded-md border border-border bg-card p-4 sm:p-4.5 min-h-[105px] flex flex-col justify-between shadow-xs">
            <div className="flex items-start justify-between">
              <Skeleton className="h-8 w-20 rounded" />
              <Skeleton className="h-4 w-14 rounded" />
            </div>
            <Skeleton className="h-3 w-24 rounded" />
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((grp) => (
        <div key={grp.id} className="space-y-2 min-w-0">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-hindi">
            {grp.label}
          </h3>
          <div className={`grid ${grp.cols} gap-3`}>
            {grp.items.map((s) => (
              <SubjectCard
                key={s._id}
                id={s._id}
                name={s.name}
                slug={s.slug}
                setCount={setCounts[s._id] ?? 0}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
