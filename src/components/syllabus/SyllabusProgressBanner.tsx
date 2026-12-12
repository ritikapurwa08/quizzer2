"use client";

import { Card } from "@/components/ui/card";
import type { SyllabusScope } from "./syllabusTypes";

interface SyllabusProgressBannerProps {
  scope: SyllabusScope;
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  progressPercent: number;
  isClient: boolean;
}

export function SyllabusProgressBanner({
  scope,
  totalCount,
  completedCount,
  pendingCount,
  progressPercent,
  isClient,
}: SyllabusProgressBannerProps) {
  const scopeLabel =
    scope === "paper_1"
      ? "Paper-I (Topics 1–56)"
      : scope === "paper_2"
      ? "Paper-II (Topics 57–100)"
      : "2nd Grade Combined";

  const progressTitle =
    scope === "paper_1"
      ? "Paper-I (GK & Educational Psychology) Progress"
      : scope === "paper_2"
      ? "Paper-II (English Literature, Grammar & ELT) Progress"
      : "Complete RPSC 2nd Grade Syllabus Completion";

  return (
    <Card className="p-4 sm:p-5 rounded-md border border-border shadow-xs bg-card space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {scopeLabel}
          </span>
          <p className="text-xl sm:text-2xl font-black text-foreground tabular-nums">
            {totalCount} Topics
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Completed
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-500 tabular-nums">
            {isClient ? completedCount : "—"}
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Remaining
          </span>
          <p className="text-xl sm:text-2xl font-black text-amber-500 tabular-nums">
            {isClient ? pendingCount : "—"}
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Prepared
          </span>
          <p className="text-xl sm:text-2xl font-black text-primary tabular-nums">
            {isClient ? `${progressPercent}%` : "—"}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
          <span>{progressTitle}</span>
          <span className="font-bold text-foreground tabular-nums">
            {isClient ? `${completedCount} / ${totalCount} (${progressPercent}%)` : "0%"}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
            style={{ width: `${isClient ? progressPercent : 0}%` }}
          />
        </div>
      </div>
    </Card>
  );
}

