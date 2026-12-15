import type { ReactNode } from "react";
import { View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { copy } from "@/copy";
import type { PeekedCode } from "@/lib/worker";
import { space } from "@/theme/theme";

// A download over this is called out before importing, like the desktop's
// Import (SLJ-153).
const LARGE_DOWNLOAD_BYTES = 200 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  if (megabytes < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`;
}

// What a scanned or pasted code is, before importing it: the course's title,
// who published it (the name it claims with its Publisher ID, since a name
// alone proves nothing), its description, and what importing it brings.
// `actions`: Import and Scan again, below.
export function FoundCourse({ found, actions }: { found: PeekedCode; actions: ReactNode }) {
  const locale = found.manifest?.defaultLocale ?? "en";
  const text = found.manifest?.locales?.[locale];
  const contents = found.contents;
  const publisher = found.publisherId
    ? copy.import.publisher(found.publisherName ?? null, found.publisherId.slice(0, 8))
    : copy.import.noPublisher;

  return (
    <Card>
      <Badge variant="success">{copy.import.kindCourse}</Badge>
      <View style={{ gap: space[1] }}>
        <Text variant="heading">{text?.title || copy.import.untitled}</Text>
        <Text variant="caption">
          {copy.import.publishedBy} {publisher}
        </Text>
      </View>
      {text?.description ? <Text tone="muted">{text.description}</Text> : null}
      {contents && (
        <View style={{ gap: space[0.5] }}>
          <Text variant="caption">{copy.import.contents(contents.sections, contents.lessons, contents.tests)}</Text>
          {contents.bytes !== null && <Text variant="caption">{copy.import.size(formatBytes(contents.bytes))}</Text>}
          {typeof found.peers === "number" && found.peers > 0 && <Text variant="caption">{copy.import.sharing(found.peers)}</Text>}
        </View>
      )}
      {contents?.limit && <Alert variant="destructive">{copy.import.tooBig}</Alert>}
      {contents?.bytes != null && contents.bytes > LARGE_DOWNLOAD_BYTES && (
        <Alert variant="warning">{copy.import.large(formatBytes(contents.bytes))}</Alert>
      )}
      {actions}
    </Card>
  );
}
