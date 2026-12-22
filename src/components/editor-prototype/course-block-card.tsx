import type { ComponentType, ReactNode } from "react";

import { FieldDescription } from "@/components/ui/field";

// The editor's frame for a block that isn't shown as it's written: a timeline
// point, the timeline's settings, an exercise. Its icon and name at the top
// tell it apart from the lesson's text and pictures at a glance (SLJ-252).
export function CourseBlockCard({
  children,
  hint,
  icon: Icon,
  testId,
  title,
}: {
  children: ReactNode;
  hint?: ReactNode;
  icon: ComponentType<{ "aria-hidden"?: boolean; className?: string }>;
  testId?: string;
  title: ReactNode;
}) {
  return (
    <div
      className="my-2 flex w-full flex-col gap-4 rounded-lg border border-dashed border-border p-6"
      contentEditable={false}
      data-testid={testId}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-sm font-semibold" data-testid="course-block-title">
          <Icon aria-hidden className="size-4 shrink-0" />
          {title}
        </div>
        {hint && <FieldDescription>{hint}</FieldDescription>}
      </div>
      {children}
    </div>
  );
}
