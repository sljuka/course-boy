import { Check, Copy, Maximize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QrCode } from "@/components/ui/qr-code";
import { Textarea } from "@/components/ui/textarea";
import { importAppLink } from "@matko/course/app-links";

// One thing to copy: its label, the read-only text and a copy button that
// shows a check mark for a moment.
function CopyRow({ label, multiline = false, testId, value }: { label: string; multiline?: boolean; testId: string; value: string }) {
  const { t } = useTranslation();
  const [hasCopied, setHasCopied] = useState(false);
  const id = `share-${testId}`;

  useEffect(() => {
    if (!hasCopied) return;
    const timer = window.setTimeout(() => setHasCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [hasCopied]);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex min-w-0 items-start gap-2">
        {multiline ? (
          // A fixed size, not grown to the text: the link has no spaces, and
          // grown to it the box would widen the whole dialog. It wraps instead.
          <Textarea
            className="field-sizing-fixed min-w-0 flex-1 resize-none"
            data-testid={testId}
            id={id}
            readOnly
            rows={4}
            value={value}
          />
        ) : (
          <Input className="min-w-0 flex-1" data-testid={testId} id={id} readOnly value={value} />
        )}
        <Button
          aria-label={t("shareCode.copy", { what: label })}
          data-testid={`${testId}-copy`}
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

// The link as a QR code, for students to scan with Znamo on a phone (SLJ-20),
// and the same code shown large, to scan from across a classroom when the
// teacher's screen is on a projector.
function ShareQrCode({ link }: { link: string }) {
  const { t } = useTranslation();
  const [isLarge, setIsLarge] = useState(false);

  return (
    <div className="flex items-center gap-4">
      <QrCode data-testid="share-qr" label={t("shareCode.qrLabel")} value={link} />
      <div className="flex min-w-0 flex-col items-start gap-2">
        <CardDescription>{t("shareCode.qrHint")}</CardDescription>
        <Button data-testid="share-qr-large" onClick={() => setIsLarge(true)} size="sm" variant="secondary">
          <Maximize2 aria-hidden="true" />
          {t("shareCode.showLarge")}
        </Button>
      </div>
      <Dialog onOpenChange={setIsLarge} open={isLarge}>
        <DialogContent className="w-[min(32rem,calc(100vw-2rem),calc(100vh-12rem))] sm:max-w-[32rem]">
          <DialogHeader>
            <DialogTitle>{t("shareCode.largeTitle")}</DialogTitle>
            <DialogDescription>{t("shareCode.largeDescription")}</DialogDescription>
          </DialogHeader>
          <QrCode label={t("shareCode.qrLabel")} size="lg" value={link} />
          <DialogFooter>
            <Button onClick={() => setIsLarge(false)} variant="secondary">
              {t("shareCode.done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// What a teacher hands out for a course or program (SLJ-8): a QR code of the
// link for phones, its code, a `znamo://import/…` link that opens Import with
// it filled in, and a message with both, since many chat apps don't make a
// `znamo://` link clickable. `testId`: the code field's (course-code,
// program-code).
export function ShareCodeFields({ code, codeLabel, testId }: { code: string; codeLabel: string; testId: string }) {
  const { t } = useTranslation();
  const link = importAppLink(code);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ShareQrCode link={link} />
      <CopyRow label={t("shareCode.link")} testId="share-link" value={link} />
      <CopyRow label={codeLabel} testId={testId} value={code} />
      <CopyRow label={t("shareCode.message")} multiline testId="share-message" value={t("shareCode.messageText", { code, link })} />
    </div>
  );
}
