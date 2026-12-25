import { useEffect } from "react";

// The window's title, which the print dialog uses as each page's header and
// as the suggested file name when saving as PDF. Without one it showed the
// page's default.
export const appTitle = "Znamo";

// "Sabiranje do 100" + "K7Q2-AB12" → "SabiranjeDo100-K7Q2-AB12": the title
// in Pascal case, so the saved file's name has no spaces, then the test's
// code as the app shows it. Letters of every script are kept.
export function toPrintFileTitle(title: string, code?: string | null): string {
  const name = title
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word[0].toLocaleUpperCase() + word.slice(1))
    .join("");
  const parts = [name, code?.trim()].filter(Boolean);

  return parts.length > 0 ? parts.join("-") : appTitle;
}

// Sets the window's title while the component is shown, and puts the app's
// name back when it goes.
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(
    () => () => {
      document.title = appTitle;
    },
    [],
  );
}
