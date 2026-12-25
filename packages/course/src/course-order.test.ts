import { describe, expect, it } from "vitest";

import { orderIds } from "./course-order";

describe("orderIds", () => {
  it("follows the list, skips listed ids that are gone, and puts unlisted ones after by their number", () => {
    expect(
      orderIds(["section-b-aaaa", "section-gone-zzzz", "section-a-bbbb"], [
        "section-02-old",
        "section-a-bbbb",
        "section-b-aaaa",
        "section-10-old",
      ]),
    ).toEqual(["section-b-aaaa", "section-a-bbbb", "section-02-old", "section-10-old"]);
  });

  it("orders a package without a list by the number in its ids", () => {
    expect(orderIds(undefined, ["lesson-10-c", "lesson-02-b", "lesson-01-a"])).toEqual([
      "lesson-01-a",
      "lesson-02-b",
      "lesson-10-c",
    ]);
  });
});
