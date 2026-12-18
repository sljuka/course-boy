import { useTranslation } from "react-i18next";

import { CardDescription } from "@/components/ui/card";
import type { KeptOnlineBy as KeptBy } from "@/lib/seeders";
import { useKeptOnlineByQuery } from "@/lib/seeders-queries";

// "Kept online by: Home server has 0.4" (SLJ-188), under a course's or
// program's share status: the teacher's own seeders that keep it while this
// computer is off. Nothing when there are none.
export function KeptOnlineBy({ target }: { target: { courseId: string } | { programId: string } }) {
  const { t } = useTranslation();
  const { data: keptBy = [] } = useKeptOnlineByQuery(target);
  if (keptBy.length === 0) return null;

  const describe = (seeder: KeptBy) => {
    const state =
      seeder.state === "kept"
        ? seeder.version
          ? t("seeders.state.kept", { name: seeder.name, version: seeder.version })
          : t("seeders.state.keptNoVersion", { name: seeder.name })
        : t(`seeders.state.${seeder.state}`, { name: seeder.name });
    return seeder.online ? state : t("seeders.state.offline", { state });
  };

  return (
    <CardDescription data-testid="kept-online-by">
      {t("seeders.keptOnlineBy")} {keptBy.map(describe).join(" · ")}
    </CardDescription>
  );
}
