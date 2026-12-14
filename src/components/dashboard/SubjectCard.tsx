"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { MarqueeText } from "@/components/shared/MarqueeText";
import { SECOND_GRADE_SUBJECTS } from "@/lib/constants/secondGradeMasterSyllabus";

interface SubjectCardProps {
  id: string;
  name: string;
  slug?: string;
  setCount?: number;
}

const ACCENT_MAP: Record<
  string,
  { text: string; badge: string; glow: string }
> = {
  cyan: {
    text: "text-cyan-400",
    badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    glow: "bg-cyan-500",
  },
  blue: {
    text: "text-blue-400",
    badge: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    glow: "bg-blue-500",
  },
  indigo: {
    text: "text-indigo-400",
    badge: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    glow: "bg-indigo-500",
  },
  emerald: {
    text: "text-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    glow: "bg-emerald-500",
  },
  amber: {
    text: "text-amber-400",
    badge: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    glow: "bg-amber-500",
  },
  teal: {
    text: "text-teal-400",
    badge: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    glow: "bg-teal-500",
  },
  sky: {
    text: "text-sky-400",
    badge: "bg-sky-500/10 text-sky-400 border-sky-500/20",
    glow: "bg-sky-500",
  },
  purple: {
    text: "text-purple-400",
    badge: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    glow: "bg-purple-500",
  },
  rose: {
    text: "text-rose-400",
    badge: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    glow: "bg-rose-500",
  },
};

function findSubjectDef(slug: string, name: string) {
  const s = (slug || name).toLowerCase();
  return (
    SECOND_GRADE_SUBJECTS.find(
      (def) =>
        def.slug === slug ||
        def.name.toLowerCase() === name.toLowerCase() ||
        def.nameHindi === name
    ) ||
    SECOND_GRADE_SUBJECTS.find((def) => s.includes(def.slug.split("-")[0])) ||
    null
  );
}

export function SubjectCard({ id, name, slug = "", setCount = 0 }: SubjectCardProps) {
  const def = findSubjectDef(slug, name);
  const topicCount = def
    ? def.topicRange[1] - def.topicRange[0] + 1
    : 10;
  const accent = ACCENT_MAP[def?.accentColor || "cyan"] || ACCENT_MAP.cyan;

  const subjectStyle = {
    fontFamily: "var(--font-subject), Poppins, 'Google Sans', 'Noto Sans Devanagari', sans-serif",
  };

  return (
    <Link href={`/subjects/${id}`} className="block focus-visible:outline-hidden group h-full">
      <Card className="rounded-md border border-border bg-card hover:border-border/80 p-4 sm:p-4.5 transition-all duration-200 cursor-pointer flex flex-col justify-between h-full min-h-[108px] relative overflow-hidden select-none shadow-xs">
        <div
          className={`absolute -top-12 -right-12 w-28 h-28 rounded-full blur-2xl opacity-0 group-hover:opacity-15 transition-opacity duration-300 pointer-events-none ${accent.glow}`}
        />

        <div className="flex items-start justify-between gap-2 min-w-0">
          {def ? (
            <div className="flex flex-col justify-center font-subject min-w-0 flex-1" style={subjectStyle}>
              <div className="flex items-baseline min-w-0 w-full overflow-visible">
                <span className={`${accent.text} text-2xl sm:text-3xl font-extrabold leading-[1.18] pl-0.5 shrink-0`}>
                  {def.dropCapPrefix}
                </span>
                <MarqueeText
                  as="span"
                  className="text-sm sm:text-base font-bold text-foreground tracking-tight ml-0.5 min-w-0 flex-1 leading-snug"
                >
                  {def.dropCapRest}
                </MarqueeText>
              </div>
              <MarqueeText
                as="span"
                className="text-[11px] font-medium text-muted-foreground leading-snug mt-0.5 tracking-tight pl-0.5"
              >
                {def.dropCapSub}
              </MarqueeText>
            </div>
          ) : (
            <MarqueeText
              as="span"
              className="text-base font-bold text-foreground font-subject tracking-tight min-w-0 flex-1 leading-snug"
              style={subjectStyle}
            >
              {name}
            </MarqueeText>
          )}

          <span className={`text-[10px] font-semibold font-subject px-1.5 py-0.5 rounded-md border shrink-0 ${accent.badge}`}>
            {topicCount} Topics
          </span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-muted-foreground font-subject mt-2">
          <span className="text-[11px] font-medium tracking-tight text-muted-foreground group-hover:text-foreground/90 transition-colors">
            {setCount > 0 ? `${setCount} Practice Sets` : "Ready for Import"}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150" />
        </div>
      </Card>
    </Link>
  );
}
