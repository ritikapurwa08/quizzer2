"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { BreadcrumbNav } from "@/components/shared/BreadcrumbNav";
import { EmptyState } from "@/components/shared/EmptyState";
import { MarqueeText } from "@/components/shared/MarqueeText";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, ChevronRight, Layers, FileText } from "lucide-react";
import { getSubjectDisplayName } from "@/lib/utils";
import { SubjectSectionIcon } from "@/components/icons/QuizzerIcons";
import { SECOND_GRADE_SUBJECTS } from "@/lib/constants/secondGradeMasterSyllabus";

const ORDER_MAP = new Map(SECOND_GRADE_SUBJECTS.map((s) => [s.slug, s]));

export default function SubjectsPage() {
  const subjects = useQuery(api.subjects.list);
  const setCounts = useQuery(api.subjects.setCountsAllSubjects) ?? {};
  const stats = useQuery(api.testSets.siteStats);

  const { paper1Subjects, paper2Subjects } = useMemo(() => {
    if (!subjects) return { paper1Subjects: undefined, paper2Subjects: [] };
    const sorted = [...subjects].sort((a, b) => {
      const oA = ORDER_MAP.get(a.slug || "")?.order ?? a.order ?? 99;
      const oB = ORDER_MAP.get(b.slug || "")?.order ?? b.order ?? 99;
      return oA - oB;
    });
    return {
      paper1Subjects: sorted.filter((s) => (ORDER_MAP.get(s.slug || "")?.paper ?? "paper_1") === "paper_1"),
      paper2Subjects: sorted.filter((s) => ORDER_MAP.get(s.slug || "")?.paper === "paper_2"),
    };
  }, [subjects]);

  const totalSetsDisplay = stats?.totalSets ?? 0;
  const totalQuestionsDisplay = stats?.totalQuestions ?? 0;

  return (
    <div className="space-y-5">
      <BreadcrumbNav items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Subjects" }]} />

      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">All Subjects</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Select a subject to access quiz-based practice test sets and master topics.
        </p>
      </div>

      {/* Site-wide stats banner */}
      {stats && (
        <Card className="flex items-center gap-4 px-4 py-2.5 rounded-md border border-border text-sm text-muted-foreground shadow-xs">
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 shrink-0 text-foreground" />
            <strong className="text-foreground font-bold">{totalSetsDisplay}</strong> Practice Sets
          </span>
          <span className="w-px h-4 bg-border" />
          <span className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 shrink-0 text-foreground" />
            <strong className="text-foreground font-bold">{totalQuestionsDisplay}</strong> Total Questions
          </span>
        </Card>
      )}

      {paper1Subjects === undefined ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Card
              key={i}
              className="flex flex-row items-center justify-between p-3.5 border border-border bg-card min-h-[3.5rem] rounded-md shadow-xs"
            >
              <div className="flex flex-row items-center gap-3 min-w-0 flex-1">
                <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-32 sm:w-40 rounded" />
                  <Skeleton className="h-3 w-20 rounded" />
                </div>
              </div>
              <Skeleton className="h-4 w-4 rounded-full shrink-0 ml-2" />
            </Card>
          ))}
        </div>
      ) : paper1Subjects.length === 0 && paper2Subjects.length === 0 ? (
        <EmptyState icon={BookOpen} title="No subjects available" description="No subjects have been created yet." />
      ) : (
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Paper-I · सामान्य ज्ञान एवं शैक्षिक मनोविज्ञान (Topics 1–56)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {paper1Subjects.map((s) => {
                const setCount = setCounts[s._id] ?? 0;
                return (
                  <Link key={s._id} href={`/subjects/${s._id}`} className="block focus-visible:outline-hidden min-w-0">
                    <Card className="flex flex-row items-center justify-between p-3.5 border border-border bg-card hover:border-foreground/30 hover:shadow-xs transition-all group min-h-[3.5rem] rounded-md select-none shadow-xs min-w-0">
                      <div className="flex flex-row items-center gap-3 min-w-0 flex-1">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground shrink-0 group-hover:bg-foreground group-hover:text-background transition-colors duration-200">
                          <SubjectSectionIcon codeOrSlug={s.slug || s.name} className="h-4.5 w-4.5 transition-colors" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <MarqueeText as="h3" className="font-semibold text-xs sm:text-sm text-foreground transition-colors font-hindi">
                            {getSubjectDisplayName(s)}
                          </MarqueeText>
                          {setCount === 0 ? (
                            <p className="text-xs text-muted-foreground/60 mt-0.5">No sets yet</p>
                          ) : (
                            <p className="text-xs text-muted-foreground mt-0.5">{setCount} Practice Sets</p>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all duration-200 shrink-0 ml-2" />
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>

          {paper2Subjects.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Paper-II · English (Topics 57–100)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {paper2Subjects.map((s) => {
                  const setCount = setCounts[s._id] ?? 0;
                  return (
                    <Link key={s._id} href={`/subjects/${s._id}`} className="block focus-visible:outline-hidden min-w-0">
                      <Card className="flex flex-row items-center justify-between p-3.5 border border-border bg-card hover:border-foreground/30 hover:shadow-xs transition-all group min-h-[3.5rem] rounded-md select-none shadow-xs min-w-0">
                        <div className="flex flex-row items-center gap-3 min-w-0 flex-1">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground shrink-0 group-hover:bg-foreground group-hover:text-background transition-colors duration-200">
                            <SubjectSectionIcon codeOrSlug={s.slug || s.name} className="h-4.5 w-4.5 transition-colors" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <MarqueeText as="h3" className="font-semibold text-xs sm:text-sm text-foreground transition-colors">
                              {getSubjectDisplayName(s)}
                            </MarqueeText>
                            {setCount === 0 ? (
                              <p className="text-xs text-muted-foreground/60 mt-0.5">No sets yet</p>
                            ) : (
                              <p className="text-xs text-muted-foreground mt-0.5">{setCount} Practice Sets</p>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all duration-200 shrink-0 ml-2" />
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
