import { Check, Copy } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// A code to hand to someone (an invite, a publisher id): read-only, with a
// copy button. `multiline` for text kept on its lines (a settings entry, a
// message).
export function CopyableCode({
  label,
  multiline = false,
  testId,
  value,
}: {
  label: string;
  multiline?: boolean;
  testId?: string;
  value: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [hasCopied, setHasCopied] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-start gap-2">
        {multiline ? (
          <Textarea data-testid={testId} id={id} readOnly value={value} variant="code" />
        ) : (
          <Input data-testid={testId} id={id} readOnly value={value} />
        )}
        <Button
          aria-label={t("maintainers.copyCode")}
          onClick={() => void navigator.clipboard.writeText(value).then(() => setHasCopied(true))}
          size="icon"
          variant="secondary"
        >
          {hasCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
