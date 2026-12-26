import { useTranslation } from "react-i18next";

import { CardDescription } from "@/components/ui/card";
import { StatusIcon } from "@/components/ui/status-icon";
import type { TransferStep } from "@znamo/course/sharing";

const STATUS = {
  done: "done",
  running: "downloading",
  unconfirmed: "local",
  waiting: "local",
} as const;

// What an import, an update or a Publish goes through (SLJ-18), each step
// ticked when the worker has really done it. A step that couldn't be proven
// (the course isn't signed) says so instead of getting a tick.
export function TransferSteps({ steps }: { steps: TransferStep[] }) {
  const { t } = useTranslation();
  if (steps.length === 0) return null;

  return (
    <ol className="flex flex-col gap-1" data-testid="transfer-steps">
      {steps.map(({ id, state }) => (
        <li className="flex items-center gap-2" data-state={state} data-step={id} key={id}>
          <StatusIcon
            aria-label={t(`transfer.stepStates.${state}`)}
            status={STATUS[state]}
          />
          <CardDescription>
            {t(state === "unconfirmed" ? `transfer.stepsUnconfirmed.${id}` : `transfer.steps.${id}`)}
          </CardDescription>
        </li>
      ))}
    </ol>
  );
}
