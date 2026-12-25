import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AddSeederDialog } from "@/components/seeders/add-seeder-dialog";
import { RemoveSeederDialog } from "@/components/seeders/remove-seeder-dialog";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { ListRow, ListRowActions, ListRowMeta } from "@/components/ui/list-row";
import { StatusIcon } from "@/components/ui/status-icon";
import { useCoursesQuery } from "@/lib/course-queries";
import { useProgramsQuery } from "@/lib/program-queries";
import type { SeederInfo, SeederIssue } from "@/lib/seeders";
import { useSeedersQuery } from "@/lib/seeders-queries";
import { useAppState } from "@/lib/use-app-state";

// Settings → My seeders (SLJ-188): the teacher's own seeders, each online or
// not, how much of theirs it keeps, and Remove, with what its admin removed
// or it refused listed under it by name; "Add a seeder" takes a pairing code.
export function MySeeders() {
  const { t } = useTranslation();
  const { data: seeders = [] } = useSeedersQuery();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [removing, setRemoving] = useState<SeederInfo | null>(null);

  return (
    <div className="flex flex-col gap-3" data-testid="my-seeders">
      {seeders.length === 0 ? (
        <CardDescription>{t("seeders.empty")}</CardDescription>
      ) : (
        <div className="flex flex-col">
          {seeders.map((seeder) => (
            <SeederRow key={seeder.key} onRemove={() => setRemoving(seeder)} seeder={seeder} />
          ))}
        </div>
      )}
      <div>
        <Button data-testid="add-seeder" onClick={() => setIsAddOpen(true)} size="sm" variant="secondary">
          <Plus aria-hidden="true" />
          {t("seeders.add")}
        </Button>
      </div>
      <AddSeederDialog onClose={() => setIsAddOpen(false)} open={isAddOpen} />
      <RemoveSeederDialog onClose={() => setRemoving(null)} seeder={removing} />
    </div>
  );
}

function SeederRow({ onRemove, seeder }: { onRemove: () => void; seeder: SeederInfo }) {
  const { t } = useTranslation();
  const removedCount = seeder.issues.filter((issue) => issue.reason === REMOVED).length;
  const refusedCount = seeder.issues.length - removedCount;
  const status =
    seeder.pairing === "failed"
      ? "attention"
      : seeder.pairing === "pending"
        ? "pending"
        : seeder.online
          ? "published"
          : "local";
  const state =
    seeder.pairing === "failed"
      ? t("seeders.pairingFailed")
      : seeder.pairing === "pending"
        ? t("seeders.pairing")
        : [
            seeder.online ? t("seeders.online") : t("seeders.offline"),
            t("seeders.kept", { count: seeder.keptCount }),
            seeder.waiting > 0 ? t("seeders.waiting", { count: seeder.waiting }) : null,
            removedCount > 0 ? t("seeders.removedByAdmin", { count: removedCount }) : null,
            refusedCount > 0 ? t("seeders.refused", { count: refusedCount }) : null,
          ]
            .filter(Boolean)
            .join(" · ");

  return (
    <div className="flex flex-col">
      <ListRow data-testid="seeder-row">
        <StatusIcon status={status} />
        <span className="min-w-0 truncate">{seeder.name}</span>
        <ListRowMeta data-testid="seeder-state" fill title={state}>
          {state}
        </ListRowMeta>
        <ListRowActions>
          <Button data-testid="remove-seeder" onClick={onRemove} size="xs" variant="ghost">
            {t("seeders.remove")}
          </Button>
        </ListRowActions>
      </ListRow>
      {seeder.pairing === "paired" && seeder.issues.length > 0 && <SeederIssues issues={seeder.issues} />}
    </div>
  );
}

// The seeder's reason for a code its admin removed.
const REMOVED = "not-allowed";
// The seeder's reasons with words of their own; any other is "refused".
const ISSUE_KEYS: Record<string, string> = {
  [REMOVED]: "seeders.issues.removed",
  "no-space": "seeders.issues.noSpace",
  "not-found": "seeders.issues.notFound",
};

// What a seeder won't keep, one line each: the course or program, and why.
function SeederIssues({ issues }: { issues: SeederIssue[] }) {
  const { t } = useTranslation();
  const { locale } = useAppState();
  const { data: courses = [] } = useCoursesQuery(locale);
  const { data: programs = [] } = useProgramsQuery(locale);
  const titleOf = (issue: SeederIssue) =>
    (issue.courseId ? courses.find((course) => course.id === issue.courseId)?.title : undefined) ??
    (issue.programId ? programs.find((program) => program.id === issue.programId)?.title : undefined) ??
    t("seeders.issues.unknownTitle");

  return (
    <ul className="flex flex-col gap-1 pb-2 pl-10" data-testid="seeder-issues">
      {issues.map((issue) => (
        <li key={`${issue.at}:${issue.courseId ?? issue.programId}:${issue.reason}`}>
          <CardDescription data-testid="seeder-issue">
            {t(ISSUE_KEYS[issue.reason] ?? "seeders.issues.refused", { title: titleOf(issue) })}
          </CardDescription>
        </li>
      ))}
    </ul>
  );
}
