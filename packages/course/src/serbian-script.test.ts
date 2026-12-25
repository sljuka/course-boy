import { describe, expect, it } from "vitest";

import {
  detectSerbianScript,
  syncSerbianLocales,
  transliterateSerbianMarkdown,
  transliterateSerbianText,
} from "./serbian-script";

describe("transliterateSerbianText", () => {
  it("converts Latin to Cyrillic, digraphs included", () => {
    expect(transliterateSerbianText("Ljubav, njiva i džep", "sr")).toBe("Љубав, њива и џеп");
  });

  it("converts Cyrillic to Latin exactly, keeping all-caps words all caps", () => {
    expect(transliterateSerbianText("Љубав, њива и џеп", "sr-Cyrl")).toBe("Ljubav, njiva i džep");
    expect(transliterateSerbianText("ЉУБАВ и Џ", "sr-Cyrl")).toBe("LJUBAV i Dž");
  });

  it("splits digraphs that are really two letters (exceptions list)", () => {
    expect(transliterateSerbianText("nadživeti konjunkcija injekcija", "sr")).toBe(
      "надживети конјункција инјекција",
    );
    // Not an exception just because it contains one: "kanjon" is кањон.
    expect(transliterateSerbianText("kanjon", "sr")).toBe("кањон");
  });

  it("leaves foreign words (q, w, x, y) and the course's keep-as-is words alone", () => {
    expect(transliterateSerbianText("Python i Excel", "sr")).toBe("Python и Excel");
    expect(transliterateSerbianText("Znamo i Linux", "sr", { keepAsIs: ["znamo"] })).toBe(
      "Znamo и Linux",
    );
  });

  it("keeps placeholders, code, links, URLs and file names as written", () => {
    expect(transliterateSerbianText("Koliko je {{ x }} + {{y}}?", "sr")).toBe("Колико је {{ x }} + {{y}}?");
    expect(transliterateSerbianText("Pokreni `npm run dev` sada", "sr")).toBe("Покрени `npm run dev` сада");
    expect(transliterateSerbianText("Vidi [sajt](https://primer.rs/strana) i www.primer.rs", "sr")).toBe(
      "Види [сајт](https://primer.rs/strana) и www.primer.rs",
    );
    expect(transliterateSerbianText("Slika dijagram-0123456789abcdef.svg", "sr")).toBe(
      "Слика dijagram-0123456789abcdef.svg",
    );
    expect(transliterateSerbianText("Piši na ana@skola.rs", "sr")).toBe("Пиши на ana@skola.rs");
  });

  it("keeps word-type markup symbols", () => {
    expect(transliterateSerbianText("Pas{{n}} trči{{g}}", "sr")).toBe("Пас{{n}} трчи{{g}}");
  });
});

// Roman numerals stay Latin in Cyrillic text: "Константин VII", not "ВИИ".
describe("Roman numerals", () => {
  it("keeps numerals after names and on their own", () => {
    expect(transliterateSerbianText("Konstantin VII Porfirogenit", "sr")).toBe("Константин VII Порфирогенит");
    expect(transliterateSerbianText("Uroš I i Uroš II", "sr")).toBe("Урош I и Урош II");
    expect(transliterateSerbianText("u XIV i XV veku, papa Grgur VII", "sr")).toBe("у XIV и XV веку, папа Гргур VII");
    expect(transliterateSerbianText("Stefan Uroš IV Dušan", "sr")).toBe("Стефан Урош IV Душан");
  });

  it("still converts the word „i“, also capitalized", () => {
    expect(transliterateSerbianText("I tada je Lazar krenuo.", "sr")).toBe("И тада је Лазар кренуо.");
    expect(transliterateSerbianText("Pobedio je. I onda", "sr")).toBe("Победио је. И онда");
    expect(transliterateSerbianText("Vi ste", "sr")).toBe("Ви сте");
  });
});

describe("transliterateSerbianMarkdown", () => {
  it("copies a block type it doesn't know unchanged", () => {
    const markdown = [
      "[znamo-block]: <> (timeline-milestone)",
      '{"label":"Bitka kod Kosova"}',
      "",
      "[znamo-block]: <> (markdown)",
      "Tekst.",
    ].join("\n");

    expect(transliterateSerbianMarkdown(markdown, { source: "sr" })).toBe(
      [
        "[znamo-block]: <> (timeline-milestone)",
        '{"label":"Bitka kod Kosova"}',
        "",
        "[znamo-block]: <> (markdown)",
        "Текст.",
      ].join("\n"),
    );
  });

  // SLJ-35: a timeline point's text is converted, its picture's filename isn't.
  it("converts a timeline point's text and keeps its picture and years", () => {
    const markdown = [
      "[znamo-block]: <> (timeline)",
      '{"label":"Kosovska bitka","year":1389,"dateText":"14. vek","image":"lazar-0123456789abcdef.png","imageAlt":"Knez Lazar"}',
    ].join("\n");

    expect(transliterateSerbianMarkdown(markdown, { source: "sr" })).toBe(
      [
        "[znamo-block]: <> (timeline)",
        '{"label":"Косовска битка","year":1389,"dateText":"14. век","image":"lazar-0123456789abcdef.png","imageAlt":"Кнез Лазар"}',
      ].join("\n"),
    );
  });

  // SLJ-259: an event's type is converted, its icon's name isn't.
  it("converts a timeline point's type and keeps its icon", () => {
    const markdown = ["[znamo-block]: <> (timeline)", '{"label":"Rasa","year":1166,"type":"Veliki župan","icon":"flask-conical"}'].join("\n");

    expect(transliterateSerbianMarkdown(markdown, { source: "sr" })).toBe(
      ["[znamo-block]: <> (timeline)", '{"label":"Раса","year":1166,"type":"Велики жупан","icon":"flask-conical"}'].join("\n"),
    );
  });

  // SLJ-252: the timeline settings' period names are converted, colors and years aren't.
  it("converts a timeline bar's period names and keeps its colors and years", () => {
    const markdown = [
      "[znamo-block]: <> (timeline-bar)",
      '{"from":1100,"periods":[{"label":"Srpsko carstvo","year":1346,"endYear":1371,"color":"violet"}]}',
    ].join("\n");

    expect(transliterateSerbianMarkdown(markdown, { source: "sr" })).toBe(
      [
        "[znamo-block]: <> (timeline-bar)",
        '{"from":1100,"periods":[{"label":"Српско царство","year":1346,"endYear":1371,"color":"violet"}]}',
      ].join("\n"),
    );
  });

  it("keeps block markers and fenced code, and converts the prose", () => {
    const markdown = [
      "[znamo-block]: <> (heading)",
      "## Uvod",
      "",
      "[znamo-block]: <> (markdown)",
      "Tekst sa `kodom`.",
      "```",
      "const broj = 1",
      "```",
      "",
      "[znamo-block]: <> (image)",
      '![Dijagram](dijagram-0123456789abcdef.svg "Opis")',
    ].join("\n");

    expect(transliterateSerbianMarkdown(markdown, { source: "sr" })).toBe(
      [
        "[znamo-block]: <> (heading)",
        "## Увод",
        "",
        "[znamo-block]: <> (markdown)",
        "Текст са `kodom`.",
        "```",
        "const broj = 1",
        "```",
        "",
        "[znamo-block]: <> (image)",
        '![Дијаграм](dijagram-0123456789abcdef.svg "Опис")',
      ].join("\n"),
    );
  });

  it("keeps Creative Commons licences as written, and still converts the word sa", () => {
    const setting = { keepAsIs: ["Pudelek", "Marcin", "Szala", "RunnerTrees", "Commons"], source: "sr" as const };
    const credit = (text: string) => transliterateSerbianMarkdown(`[znamo-block]: <> (markdown)\n${text}`, setting).split("\n")[1];

    expect(credit("Foto: Pudelek (Marcin Szala), CC BY-SA 3.0 RS, Wikimedia Commons.")).toBe(
      "Фото: Pudelek (Marcin Szala), CC BY-SA 3.0 RS, Wikimedia Commons.",
    );
    expect(credit("Foto: RunnerTrees, CC0, Wikimedia Commons.")).toBe("Фото: RunnerTrees, CC0, Wikimedia Commons.");
    expect(credit("Rad sa decom (CC BY-NC-ND 4.0).")).toBe("Рад са децом (CC BY-NC-ND 4.0).");
    expect(credit("Slika CC BY 3.0 na sajtu.")).toBe("Слика CC BY 3.0 на сајту.");
  });

  it("transliterates a picture's whole caption, also with parentheses in it, and keeps its file", () => {
    const line = '![Kralj Mihailo na fresci](02-6437783f64f430b1.jpg "Kralj Mihailo, freska u Stonu (11. vek). Izvor: Wikimedia.")';

    expect(transliterateSerbianMarkdown(`[znamo-block]: <> (image)\n${line}`, { source: "sr" })).toBe(
      '[znamo-block]: <> (image)\n![Краљ Михаило на фресци](02-6437783f64f430b1.jpg "Краљ Михаило, фреска у Стону (11. век). Извор: Wikimedia.")',
    );
    expect(transliterateSerbianText("[sajt](https://primer.rs/strana_(o_nama))", "sr")).toBe(
      "[сајт](https://primer.rs/strana_(o_nama))",
    );
  });

  it("keeps a picture's side line as written (SLJ-257)", () => {
    const body = '[znamo-block]: <> (image)\n![Stefan](stefan.jpg "Freska")\n{"side":"right"}';

    expect(transliterateSerbianMarkdown(body, { source: "sr" })).toBe(
      '[znamo-block]: <> (image)\n![Стефан](stefan.jpg "Фреска")\n{"side":"right"}',
    );
  });

  it("fills an embedded exercise's generated locale and keeps its structure", () => {
    const exercise = {
      kind: "multiple-choice",
      locales: { sr: { options: ["Da", "Ne"], prompt: "Da li je {{x}} paran?" } },
      correctOptionIndexes: [0],
      selectionMode: "single",
      tags: ["osnove"],
    };
    const markdown = `[znamo-block]: <> (exercise)\n${JSON.stringify(exercise)}`;
    const [, json] = transliterateSerbianMarkdown(markdown, { source: "sr" }).split("\n");

    expect(JSON.parse(json)).toEqual({
      ...exercise,
      locales: {
        sr: exercise.locales.sr,
        "sr-Cyrl": { options: ["Да", "Не"], prompt: "Да ли је {{x}} паран?" },
      },
    });
  });
});

describe("syncSerbianLocales", () => {
  it("generates a course's mnemonics in the other script, emoji untouched (SLJ-37)", () => {
    const locales = {
      sr: {
        description: "",
        mnemonics: [{ aliases: ["Njuberija"], mnemonic: "Džon 📰🍓", showFirst: 2, term: "Džon Njuberi" }],
        title: "Kurs",
      },
      "sr-Cyrl": { description: "", title: "" },
    };

    expect(syncSerbianLocales(locales, { source: "sr" })["sr-Cyrl"]).toEqual({
      description: "",
      mnemonics: [{ aliases: ["Њуберија"], mnemonic: "Џон 📰🍓", showFirst: 2, term: "Џон Њубери" }],
      title: "Курс",
    });
  });

  it("does nothing without a setting", () => {
    const value = { locales: { sr: { title: "Brojevi" } } };

    expect(syncSerbianLocales(value, null)).toBe(value);
  });

  it("fills every per-locale map from the source, overwriting the generated side", () => {
    const test = {
      exercises: [
        {
          kind: "missing-word",
          locales: {
            en: { prompt: "Fill in", text: "The {{a}}", variables: [] },
            sr: {
              prompt: "Popuni",
              text: "Glavni grad je {{grad}}",
              variables: [{ answers: ["Beograd"], matchCase: false, name: "grad" }],
            },
            "sr-Cyrl": { prompt: "старо", text: "старо", variables: [] },
          },
          tags: [],
        },
        {
          kind: "region-marker",
          locales: { sr: { prompt: "Označi" } },
          regions: [{ color: "#fff", id: "r1", labels: { en: "Lake", sr: "Jezero" } }],
        },
      ],
      template: "",
    };

    const synced = syncSerbianLocales(test, { source: "sr" });

    expect(synced.exercises[0].locales["sr-Cyrl"]).toEqual({
      prompt: "Попуни",
      text: "Главни град је {{grad}}",
      variables: [{ answers: ["Београд"], matchCase: false, name: "grad" }],
    });
    expect(synced.exercises[0].locales.en).toEqual(test.exercises[0].locales.en);
    expect(synced.exercises[1].regions?.[0].labels).toEqual({ en: "Lake", sr: "Jezero", "sr-Cyrl": "Језеро" });
  });

  it("generates Latin from Cyrillic", () => {
    expect(syncSerbianLocales({ locales: { "sr-Cyrl": { title: "Бројеви" } } }, { source: "sr-Cyrl" })).toEqual({
      locales: { sr: { title: "Brojevi" }, "sr-Cyrl": { title: "Бројеви" } },
    });
  });
});

describe("detectSerbianScript", () => {
  it("picks the script with more letters, or null with none", () => {
    expect(detectSerbianScript(["Бројеви", "Brojevi i još"])).toBe("sr");
    expect(detectSerbianScript(["Бројеви и разломци", "ok"])).toBe("sr-Cyrl");
    expect(detectSerbianScript(["", "123"])).toBeNull();
  });
});
