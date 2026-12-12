"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, CheckCircle2, XCircle, Archive, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { Pagination } from "@/components/shared/Pagination";

interface ArchiveSummary {
  totalTests: number;
  totalQuestionSlots: number;
  totalAnswered: number;
  totalCorrect: number;
  totalWrong: number;
  accuracyPercent: number;
  activeDays: number;
}

interface ArchiveDaily {
  date: string;
  tests: number;
  answered: number;
  correct: number;
  wrong: number;
}

interface ArchiveAttempt {
  date: string;
  submittedAt: number;
  testSetName: string;
  subjectName: string;
  topicName: string;
  score: number;
  totalQuestions: number;
  answered: number;
  correct: number;
  wrong: number;
}

interface ArchiveData {
  archivedAt: string;
  label: string;
  summary: ArchiveSummary;
  dailyBreakdown: ArchiveDaily[];
  attempts: ArchiveAttempt[];
}

const PAGE_SIZE = 15;

export function Phase1ArchiveView() {
  const [archive, setArchive] = useState<ArchiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<"attempts" | "daily">("attempts");
  const [page, setPage] = useState(0);

  useEffect(() => {
    fetch("/api/history/archive")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.archive) {
          setArchive(json.archive);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card className="p-5 rounded-md border border-border bg-card space-y-3">
        <Skeleton className="h-20 w-full rounded-md" />
        <Skeleton className="h-64 w-full rounded-md" />
      </Card>
    );
  }

  if (!archive) {
    return (
      <Card className="p-8 text-center rounded-md border border-border bg-card space-y-2">
        <Archive className="h-8 w-8 text-muted-foreground/50 mx-auto" />
        <p className="text-sm font-semibold text-foreground">No Phase-1 Archive Found</p>
      </Card>
    );
  }

  const { summary, dailyBreakdown, attempts } = archive;
  const activeList = subView === "attempts" ? attempts : dailyBreakdown;
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const slice = activeList.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5 rounded-md border border-border bg-card shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Archive className="h-4 w-4 text-primary shrink-0" />
              {archive.label}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Read-only snapshot preserved prior to the RPSC 2nd Grade 100-Topic Reboot.
            </p>
          </div>
          <Badge variant="outline" className="text-[11px] shrink-0 self-start sm:self-auto">
            {summary.activeDays} Active Days
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-md bg-muted/40 border border-border/60">
            <p className="text-[11px] text-muted-foreground font-semibold uppercase">Tests Taken</p>
            <p className="text-xl font-black text-foreground tabular-nums">{summary.totalTests}</p>
          </div>
          <div className="p-3 rounded-md bg-muted/40 border border-border/60">
            <p className="text-[11px] text-muted-foreground font-semibold uppercase">Qs Answered</p>
            <p className="text-xl font-black text-foreground tabular-nums">{summary.totalAnswered.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-md bg-muted/40 border border-border/60">
            <p className="text-[11px] text-muted-foreground font-semibold uppercase">Correct / Wrong</p>
            <p className="text-xl font-black tabular-nums">
              <span className="text-emerald-500">{summary.totalCorrect.toLocaleString()}</span>
              <span className="text-muted-foreground mx-1">/</span>
              <span className="text-rose-500">{summary.totalWrong.toLocaleString()}</span>
            </p>
          </div>
          <div className="p-3 rounded-md bg-muted/40 border border-border/60">
            <p className="text-[11px] text-muted-foreground font-semibold uppercase">Accuracy</p>
            <p className="text-xl font-black text-primary tabular-nums">{summary.accuracyPercent}%</p>
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={subView === "attempts" ? "default" : "outline"}
          onClick={() => { setSubView("attempts"); setPage(0); }}
          className="h-8 text-xs font-semibold cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5 mr-1.5" />
          Attempts Log ({attempts.length})
        </Button>
        <Button
          size="sm"
          variant={subView === "daily" ? "default" : "outline"}
          onClick={() => { setSubView("daily"); setPage(0); }}
          className="h-8 text-xs font-semibold cursor-pointer"
        >
          <Calendar className="h-3.5 w-3.5 mr-1.5" />
          Date-wise Breakdown ({dailyBreakdown.length})
        </Button>
      </div>

      <Card className="p-4 sm:p-5 rounded-md border border-border bg-card shadow-xs space-y-3">
        {subView === "attempts" ? (
          <ul className="space-y-2">
            {(slice as ArchiveAttempt[]).map((a, idx) => (
              <li
                key={`${a.submittedAt}-${idx}`}
                className="p-3 rounded-md border border-border/60 bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-foreground truncate font-hindi">
                    {a.testSetName}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {a.date} · {a.subjectName}{a.topicName ? ` · ${a.topicName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs shrink-0 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {a.correct}
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                    <XCircle className="h-3.5 w-3.5" /> {a.wrong}
                  </span>
                  <Badge variant="outline" className="text-[11px]">
                    {a.answered}/{a.totalQuestions} Qs
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2">
            {(slice as ArchiveDaily[]).map((d) => {
              const acc = d.answered > 0 ? Math.round((d.correct / d.answered) * 100) : 0;
              return (
                <li
                  key={d.date}
                  className="p-3 rounded-md border border-border/60 bg-background/60 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Calendar className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-foreground tabular-nums">{d.date}</p>
                      <p className="text-[11px] text-muted-foreground">{d.tests} Tests · {d.answered} Answered</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs tabular-nums">
                    <span className="text-emerald-500 font-semibold">{d.correct}✓</span>
                    <span className="text-rose-500 font-semibold">{d.wrong}✕</span>
                    <Badge className={cn("text-[11px]", acc >= 75 ? "bg-emerald-500/15 text-emerald-500 border-0" : "")} variant="outline">
                      {acc}%
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="pt-3 border-t border-border/60">
            <Pagination
              page={safePage}
              onPrev={() => setPage((p) => Math.max(0, p - 1))}
              onNext={() => setPage((p) => p + 1)}
              isLastPage={safePage >= totalPages - 1}
              label={`Page ${safePage + 1} of ${totalPages}`}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
