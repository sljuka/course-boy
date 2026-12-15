import crypto from "node:crypto";

import { slugifyCourseName } from "@matko/course/course-slug";

// Creating the ids of new sections, lessons and tests. What an id is, and how
// the order is kept, is in packages/course/src/course-order.ts.

// Long titles would make long file names; the random part keeps ids apart.
const MAX_SLUG_LENGTH = 40;
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ID_SUFFIX_LENGTH = 4;

function randomSuffix(): string {
  return Array.from(crypto.randomBytes(ID_SUFFIX_LENGTH), (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("");
}

export function slugForTitle(title: string, fallback: string): string {
  return slugifyCourseName(title).slice(0, MAX_SLUG_LENGTH).replace(/-+$/, "") || fallback;
}

// A new id for a section ("section"), lesson ("lesson") or standalone test
// ("section-test"); `isTaken` checks the whole course.
export async function createStructureId(
  kind: "section" | "lesson" | "section-test",
  slug: string,
  isTaken: (id: string) => Promise<boolean>,
): Promise<string> {
  for (;;) {
    const id = `${kind}-${slug}-${randomSuffix()}`;

    if (!(await isTaken(id))) {
      return id;
    }
  }
}
