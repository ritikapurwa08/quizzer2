"use client";

import { Suspense } from "react";
import { TopicDetailView } from "@/components/syllabus/TopicDetailView";

export default function TopicDetailPage() {
  return (
    <Suspense fallback={<div className="p-4 text-muted-foreground">Loading practice sets...</div>}>
      <TopicDetailView />
    </Suspense>
  );
}
