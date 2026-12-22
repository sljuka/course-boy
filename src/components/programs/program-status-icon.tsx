import { useTranslation } from "react-i18next";

import { StatusIcon } from "@/components/ui/status-icon";
import { useProgramSharingQuery } from "@/lib/program-queries";

// One of your programs at a glance on My programs, with the same marks as
// your courses on My courses: filled once it's published, dashed while it's
// only on this computer. A program has no separate versions (students get
// its changes on their own), so there's no "changed" state. Progress through
// a program (ProgramProgressIcon) is the student's, shown on Home instead.
export function ProgramStatusIcon({ programId }: { programId: string }) {
  const { t } = useTranslation();
  const { data: sharing } = useProgramSharingQuery(programId);
  const status = sharing?.publishedAt ? "published" : "local";

  return (
    <StatusIcon
      aria-label={t(`programs.status.${status}`)}
      data-status={status}
      data-testid="program-status-icon"
      status={status}
    />
  );
}
