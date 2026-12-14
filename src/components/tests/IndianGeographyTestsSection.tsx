"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MarqueeText } from "@/components/shared/MarqueeText";
import { ChevronRight, Globe, Layers } from "lucide-react";
import { INDIAN_GEO_CONVEX_IDS } from "@/lib/indianGeoSlugMap";

const BONUS_SETS = [
  {
    id: "indian-geo-bonus-01",
    name: "कृषि, फसलें एवं मृदा संसाधन — भाग 1",
    section: "Agriculture, Crops & Soils",
    questions: 20,
  },
  {
    id: "indian-geo-bonus-02",
    name: "कृषि, फसलें एवं मृदा संसाधन — भाग 2",
    section: "Agriculture, Crops & Soils",
    questions: 20,
  },
  {
    id: "indian-geo-bonus-03",
    name: "खनिज संसाधन एवं प्रमुख उद्योग — भाग 1",
    section: "Minerals & Major Industries",
    questions: 20,
  },
  {
    id: "indian-geo-bonus-04",
    name: "खनिज संसाधन एवं प्रमुख उद्योग — भाग 2",
    section: "Minerals & Major Industries",
    questions: 13,
  },
  {
    id: "indian-geo-bonus-05",
    name: "परिवहन, बंदरगाह एवं जनसांख्यिकी — भाग 1",
    section: "Transport, Ports & Census",
    questions: 20,
  },
  {
    id: "indian-geo-bonus-06",
    name: "परिवहन, बंदरगाह एवं जनसांख्यिकी — भाग 2",
    section: "Transport, Ports & Census",
    questions: 6,
  },
];

export function IndianGeographyTestsSection() {
  const hubLinks = useQuery(api.testSets.specialHubLinks);
  const subjectId = hubLinks?.worldIndiaGeoSubjectId || INDIAN_GEO_CONVEX_IDS.subjectId;
  const topic36Id = hubLinks?.topic36Id || INDIAN_GEO_CONVEX_IDS.topic36Id;
  const topic37Id = hubLinks?.topic37Id || INDIAN_GEO_CONVEX_IDS.topic37Id;
  const topic38Id = hubLinks?.topic38Id || INDIAN_GEO_CONVEX_IDS.topic38Id;

  const coreTopics = [
    {
      id: topic36Id,
      num: "36",
      title: "भारत: भौतिक विशेषताएं एवं जलवायुतंत्र (मानसून)",
      meta: "122 Questions · 7 Sets",
      href: `/subjects/${subjectId}/${topic36Id}`,
    },
    {
      id: topic37Id,
      num: "37",
      title: "भारत: अपवाह तंत्र (नदियाँ)",
      meta: "45 Questions · 3 Sets",
      href: `/subjects/${subjectId}/${topic37Id}`,
    },
    {
      id: topic38Id,
      num: "38",
      title: "भारत: प्राकृतिक वनस्पति, जैव विविधता व ऊर्जा संसाधन",
      meta: "51 Questions · 3 Sets",
      href: `/subjects/${subjectId}/${topic38Id}`,
    },
  ];

  return (
    <div className="space-y-5 pt-2 w-full min-w-0">
      {/* ── Core Topics 36, 37, 38 Quick Access ── */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-primary shrink-0" />
            भारत का भूगोल — Core Syllabus Topics (36–38)
          </h2>
          <Link
            href={`/subjects/${subjectId}`}
            className="text-xs font-semibold text-primary hover:underline shrink-0"
          >
            Open Subject →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {coreTopics.map((topic) => (
            <Link key={topic.id} href={topic.href} className="block focus-visible:outline-hidden min-w-0">
              <Card className="p-3.5 border border-border bg-card hover:border-primary/50 hover:shadow-xs transition-all group rounded-md flex flex-col justify-between min-h-[6rem] shadow-xs min-w-0">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="text-[10px] text-primary border-primary/25 bg-primary/5">
                      Topic {topic.num}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground font-medium tabular-nums">
                      {topic.meta}
                    </span>
                  </div>
                  <MarqueeText
                    as="h3"
                    className="font-semibold text-xs sm:text-sm text-foreground group-hover:text-primary transition-colors font-hindi"
                  >
                    {topic.title}
                  </MarqueeText>
                </div>
                <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-border/40 text-[11px] text-primary font-semibold">
                  <span>View Practice Sets</span>
                  <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* ── Bonus Indian Geography Practice Sets ── */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
            Indian Geography Bonus Practice Sets (कृषि, खनिज, उद्योग, परिवहन व जनसंख्या)
          </h2>
          <span className="text-xs text-muted-foreground shrink-0">6 Sets · 99 Qs</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {BONUS_SETS.map((item, idx) => (
            <Link key={item.id} href={`/quiz/${item.id}`} className="block focus-visible:outline-hidden min-w-0">
              <Card className="p-3.5 border border-border bg-card hover:border-primary/50 hover:shadow-xs transition-all group rounded-md flex flex-col justify-between min-h-[5.5rem] select-none shadow-xs min-w-0">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="flex h-5 w-5 items-center justify-center rounded-sm text-[11px] font-bold bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                      {idx + 1}
                    </span>
                    <span className="text-[11px] font-semibold text-muted-foreground/80 tabular-nums">
                      {item.questions} Qs
                    </span>
                  </div>
                  <MarqueeText
                    as="h4"
                    className="font-semibold text-xs sm:text-sm text-foreground group-hover:text-primary transition-colors font-hindi"
                  >
                    {item.name}
                  </MarqueeText>
                  <MarqueeText as="p" className="text-[11px] text-muted-foreground">
                    {item.section}
                  </MarqueeText>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/40 text-[11px] text-primary font-semibold">
                  <span>Start Practice ({item.questions} Qs)</span>
                  <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
