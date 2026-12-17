import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AddSeederDialog } from "@/components/seeders/add-seeder-dialog";
import { RemoveSeederDialog } from "@/components/seeders/remove-seeder-dialog";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { ListRow, ListRowActions, ListRowMeta } from "@/components/ui/list-row";
import { StatusIcon } from "@/components/ui/status-icon";
import type { SeederInfo } from "@/lib/seeders";
import { useSeedersQuery } from "@/lib/seeders-queries";

// Settings → My seeders (SLJ-188): the teacher's own seeders, each online or
// not, how much of theirs it keeps, what it refused or its admin removed, and
// Remove; "Add a seeder" takes a pairing code.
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
            seeder.removedCount > 0 ? t("seeders.removedByAdmin", { count: seeder.removedCount }) : null,
            seeder.refused.length > 0 ? t("seeders.refused", { count: seeder.refused.length }) : null,
          ]
            .filter(Boolean)
            .join(" · ");

  return (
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
  );
}
