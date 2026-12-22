import { File } from "expo-file-system";

// A course's SVG picture, read to be drawn by react-native-svg. A course
// comes from whoever published it, so like the desktop (DOMPurify's hook in
// region-picker-canvas.tsx) only links inside the file stay: `href`s to
// `data:` or `#fragment`; one that points anywhere else (the internet, other
// files on the phone) is removed. react-native-svg runs no scripts.
const LINK = /\s(?:xlink:)?href\s*=\s*("([^"]*)"|'([^']*)')/g;

export function keepInsideLinks(svg: string): string {
  return svg.replace(LINK, (whole, _quoted, double: string | undefined, single: string | undefined) => {
    const value = (double ?? single ?? "").trim();
    return value.startsWith("#") || value.startsWith("data:") ? whole : "";
  });
}

// Width ÷ height from the svg element's viewBox, else its width and height;
// null when it has neither.
export function svgAspectRatio(svg: string): number | null {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  const attribute = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(root)?.[1];
  const box = attribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (box && box.length === 4 && box[2] > 0 && box[3] > 0) return box[2] / box[3];
  const width = Number.parseFloat(attribute("width") ?? "");
  const height = Number.parseFloat(attribute("height") ?? "");
  return width > 0 && height > 0 ? width / height : null;
}

export async function readSvgPicture(uri: string): Promise<{ xml: string; aspectRatio: number | null }> {
  const xml = keepInsideLinks(await new File(uri).text());
  return { xml, aspectRatio: svgAspectRatio(xml) };
}
