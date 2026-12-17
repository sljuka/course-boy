import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SeederInfo } from "@/lib/seeders";
import { useRemoveSeederMutation } from "@/lib/seeders-queries";

// Removing a seeder (SLJ-188): it's asked to drop what only this teacher
// asked it to keep, now or the next time it's online.
export function RemoveSeederDialog({ onClose, seeder }: { onClose: () => void; seeder: SeederInfo | null }) {
  const { t } = useTranslation();
  const remove = useRemoveSeederMutation();

  return (
    <Dialog onOpenChange={(nextOpen) => !nextOpen && onClose()} open={seeder !== null}>
      <DialogContent className="w-[min(28rem,calc(100vw-2rem))]">
        <DialogHeader>
          <DialogTitle>{t("seeders.removeTitle", { name: seeder?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t("seeders.removeDescription")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose} variant="secondary">
            {t("seeders.cancel")}
          </Button>
          <Button
            data-testid="remove-seeder-confirm"
            disabled={remove.isPending}
            onClick={() => seeder && remove.mutate(seeder.key, { onSuccess: onClose })}
            variant="destructive"
          >
            {t("seeders.remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
