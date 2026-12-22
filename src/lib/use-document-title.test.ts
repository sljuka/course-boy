import { describe, expect, it } from "vitest";

import { toPrintFileTitle } from "./use-document-title";

describe("toPrintFileTitle", () => {
  it("puts the title in Pascal case and keeps the code as it is", () => {
    expect(toPrintFileTitle("Adding up to 100", "K7Q2-AB12")).toBe("AddingUpTo100-K7Q2-AB12");
  });

  it("keeps letters of every script", () => {
    expect(toPrintFileTitle("Čitanje i pisanje")).toBe("ČitanjeIPisanje");
    expect(toPrintFileTitle("Читање и писање")).toBe("ЧитањеИПисање");
  });

  it("drops punctuation", () => {
    expect(toPrintFileTitle("What's a noun?", null)).toBe("WhatSANoun");
  });

  it("falls back to the app's name", () => {
    expect(toPrintFileTitle("  ", "")).toBe("Matko");
  });
});
