import { useState } from "react";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { seederErrorCode } from "@/lib/seeders";
import { useAddSeederMutation } from "@/lib/seeders-queries";

// Adding a seeder (SLJ-188): its one-time pairing code, from the seeder's
// Teachers section or `node seeder/cli.mjs pair`, and a name to know it by.
// The pairing is signed with the publishing identity, so it must be unlocked.
export function AddSeederDialog({ onClose, open }: { onClose: () => void; open: boolean }) {
  const { t } = useTranslation();
  const add = useAddSeederMutation();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  function close() {
    setCode("");
    setName("");
    add.reset();
    onClose();
  }

  const errorCode = add.error ? seederErrorCode(add.error) : null;
  const error = add.error
    ? errorCode
      ? t(`seeders.errors.${errorCode}`)
      : t("seeders.errors.failed", { message: add.error.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") })
    : null;

  return (
    <Dialog onOpenChange={(nextOpen) => !nextOpen && close()} open={open}>
      <DialogContent className="w-[min(32rem,calc(100vw-2rem))] sm:max-w-[32rem]">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate({ name: name.trim() || t("seeders.namePlaceholder"), pairingCode: code }, { onSuccess: close });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("seeders.add")}</DialogTitle>
            <DialogDescription>{t("seeders.addDescription")}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="add-seeder-code">{t("seeders.codeLabel")}</FieldLabel>
            <Input
              autoComplete="off"
              data-testid="add-seeder-code"
              id="add-seeder-code"
              onChange={(event) => setCode(event.target.value)}
              required
              spellCheck={false}
              value={code}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="add-seeder-name">{t("seeders.nameLabel")}</FieldLabel>
            <Input
              data-testid="add-seeder-name"
              id="add-seeder-name"
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("seeders.namePlaceholder")}
              value={name}
            />
          </Field>
          {error && <FieldError data-testid="add-seeder-error">{error}</FieldError>}
          <DialogFooter>
            <Button onClick={close} type="button" variant="secondary">
              {t("seeders.cancel")}
            </Button>
            <Button data-testid="add-seeder-submit" disabled={!code.trim() || add.isPending} type="submit">
              {t("seeders.addButton")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
