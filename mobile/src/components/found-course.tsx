import type { ReactNode } from "react";
import { useState } from "react";
import { View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Text } from "@/components/ui/text";
import { copy } from "@/copy";
import type { FoundCourse as Found } from "@/lib/worker";
import { space } from "@/theme/theme";

// A download over this is called out before importing, like the desktop's
// Import (SLJ-153).
const LARGE_DOWNLOAD_BYTES = 200 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  if (megabytes < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`;
}

type Titles = Partial<Record<string, string>> | null;

// A title in the course's own language, else any it has, else the id. (The
// phone has no language setting yet: the course's first language is used.)
function titleIn(titles: Titles, locale: string | undefined, fallback: string): string {
  if (!titles) return fallback;
  return (locale && titles[locale]) || Object.values(titles).find((title) => title) || fallback;
}

// What a scanned or pasted code is, before importing it: the course's title,
// who published it (the name it claims with its Publisher ID, since a name
// alone proves nothing), its description, what importing it brings and its
// outline. `actions`: Import and Scan again, below.
export function FoundCourse({ found, actions }: { found: Found; actions: ReactNode }) {
  const locale = found.supportedLocales[0] ?? Object.keys(found.locales)[0];
  const text = locale ? found.locales[locale] : undefined;
  const contents = found.contents;
  const publisher = found.publisherId
    ? copy.import.publisher(found.publisherName, found.publisherId.slice(0, 8))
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
          {found.peers !== null && found.peers > 0 && <Text variant="caption">{copy.import.sharing(found.peers)}</Text>}
        </View>
      )}
      {found.outline && found.outline.length > 0 && <Outline locale={locale} outline={found.outline} />}
      {contents?.limit && <Alert variant="destructive">{copy.import.tooBig}</Alert>}
      {contents?.bytes != null && contents.bytes > LARGE_DOWNLOAD_BYTES && (
        <Alert variant="warning">{copy.import.large(formatBytes(contents.bytes))}</Alert>
      )}
      {actions}
    </Card>
  );
}

// The course's sections, each with how many lessons it has; tapping one
// shows its lessons. The look-up reads titles for the first lessons only
// (packages/p2p/src/course-outline.cjs), so later ones are counted, not named.
function Outline({ outline, locale }: { outline: NonNullable<Found["outline"]>; locale: string | undefined }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="eyebrow">{copy.import.outline}</Text>
      <ListGroup>
        {outline.flatMap((section) => {
          const isOpen = open === section.id;
          const named = section.lessons.filter((lesson) => lesson.titles !== null);
          const unnamed = section.lessons.length - named.length;
          const rows = [
            <ListRow
              description={copy.course.lessons(section.lessons.length)}
              key={section.id}
              onPress={() => setOpen(isOpen ? null : section.id)}
              selected={isOpen}
              title={titleIn(section.titles, locale, section.id)}
            />,
          ];
          if (isOpen) {
            rows.push(
              <View key={`${section.id}-lessons`} style={{ gap: space[1.5], paddingHorizontal: space[4], paddingVertical: space[3] }}>
                {named.map((lesson) => (
                  <Text key={lesson.id} variant="caption">
                    {`• ${titleIn(lesson.titles, locale, lesson.id)}`}
                  </Text>
                ))}
                {unnamed > 0 && <Text variant="caption">{copy.import.moreLessons(unnamed)}</Text>}
              </View>,
            );
          }
          return rows;
        })}
      </ListGroup>
    </View>
  );
}
