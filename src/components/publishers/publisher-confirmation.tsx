import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";

// Beside a course's publisher (SLJ-18): whether the Publisher ID is proven, or
// only what the course says. Unconfirmed isn't a warning: courses published
// before Znamo signed them, and courses with several maintainers, are too.
export function PublisherConfirmation({ isConfirmed }: { isConfirmed: boolean }) {
  const { t } = useTranslation();
  const state = isConfirmed ? "confirmed" : "unconfirmed";

  return (
    <Badge
      data-testid="publisher-confirmation"
      data-state={state}
      title={t(`publishers.confirmation.${state}Hint`)}
      variant={isConfirmed ? "secondary" : "outline"}
    >
      {t(`publishers.confirmation.${state}`)}
    </Badge>
  );
}
