export type WordTypeToken =
  | { kind: "text"; value: string }
  | { kind: "word"; value: string; wordTypeId: string };

// `(house-warming gift){{n}}` marks a whole run of sequential words — e.g. a
// multi-word phrase — as a single unit; `word{{n}}` (no spaces, so no
// parentheses needed) marks just one word. Parentheses don't nest, so a
// phrase can't itself contain "(" or ")".
const MARKUP_PATTERN = /(?:\(([^()]+)\)|(\S+))\{\{([^{}\s]+)\}\}/g;

// A word in running text: letters and digits, with a hyphen or apostrophe
// inside ("crveno-beli"); the punctuation and spaces around it stay text.
const PLAIN_WORD_PATTERN = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

// `everyWord`: the words without a type can be clicked too, and are right
// when left unmarked (a `wordTypeId` of ""), so the student has to find the
// marked ones instead of seeing which words can be clicked.
export function parseWordTypeMarkup(
  text: string,
  symbolToId: Map<string, string>,
  everyWord = false,
): WordTypeToken[] {
  const tokens: WordTypeToken[] = [];
  let lastIndex = 0;
  const pushText = (value: string) => {
    if (!everyWord) {
      tokens.push({ kind: "text", value });
      return;
    }
    let textIndex = 0;
    for (const match of value.matchAll(PLAIN_WORD_PATTERN)) {
      const wordIndex = match.index ?? 0;
      if (wordIndex > textIndex) tokens.push({ kind: "text", value: value.slice(textIndex, wordIndex) });
      tokens.push({ kind: "word", value: match[0], wordTypeId: "" });
      textIndex = wordIndex + match[0].length;
    }
    if (textIndex < value.length) tokens.push({ kind: "text", value: value.slice(textIndex) });
  };

  for (const match of text.matchAll(MARKUP_PATTERN)) {
    const [fullMatch, phrase, word, symbol] = match;
    const matchIndex = match.index ?? 0;
    const wordTypeId = symbolToId.get(symbol);

    if (!wordTypeId) {
      continue;
    }

    if (matchIndex > lastIndex) {
      pushText(text.slice(lastIndex, matchIndex));
    }

    tokens.push({ kind: "word", value: phrase ?? word, wordTypeId });
    lastIndex = matchIndex + fullMatch.length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return tokens;
}

export function extractWordTypeSymbols(text: string): string[] {
  const symbols = new Set<string>();

  for (const match of text.matchAll(MARKUP_PATTERN)) {
    symbols.add(match[3]);
  }

  return [...symbols];
}

/**
 * The correct wordTypeId for each *marked word*, in document order, skipping
 * "text" tokens entirely. This is the shape both the player's selection
 * array (`decodeWordTypeSelections`, sized to marked-word count) and the
 * editor's answer-key preview must align to — indexing by raw token
 * position instead (i.e. including a slot for every "text" token) silently
 * shifts every selection after the first text gap onto the wrong word.
 */
export function extractMarkedWordTypeIds(tokens: WordTypeToken[]): string[] {
  return tokens
    .filter((token): token is Extract<WordTypeToken, { kind: "word" }> => token.kind === "word")
    .map((token) => token.wordTypeId);
}
