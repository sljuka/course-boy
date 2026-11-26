import { useEffect, useMemo } from "react";
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from "three";

// A wooden floor's texture (the 3D prototype), drawn in code, so there's no
// image file to ship: rows of boards with staggered joints, each a slightly
// different shade, with grain streaks and dark seams between them.

const SIZE = 1024;
// Boards per texture across, and how long a board is (in texture widths).
const ROWS = 12;
const BOARD_LENGTH = 0.55;
// How many metres one texture covers on the floor.
export const WOOD_METRES = 2.4;

// A repeatable random number from a seed (the same floor every time).
function random(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function useWoodTexture(wood: string, woodDark: string, floorMetres: number) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const base = new Color(wood);
    const dark = new Color(woodDark);
    const rowHeight = SIZE / ROWS;
    const boardWidth = SIZE * BOARD_LENGTH;
    for (let row = 0; row < ROWS; row++) {
      const y = row * rowHeight;
      const shift = random(row + 1) * boardWidth;
      for (let x = -shift, board = 0; x < SIZE; x += boardWidth, board++) {
        const seed = row * 31 + board * 7 + 3;
        const shade = base.clone().lerp(dark, 0.08 + random(seed) * 0.22);
        context.fillStyle = `#${shade.getHexString()}`;
        context.fillRect(x, y, boardWidth, rowHeight);
        // Grain: thin streaks along the board.
        for (let streak = 0; streak < 9; streak++) {
          const sy = y + random(seed + streak * 13) * rowHeight;
          context.strokeStyle = `rgba(${dark.r * 255}, ${dark.g * 255}, ${dark.b * 255}, ${0.08 + random(seed + streak) * 0.12})`;
          context.lineWidth = 1 + random(seed + streak * 5) * 2;
          context.beginPath();
          context.moveTo(x, sy);
          context.bezierCurveTo(x + boardWidth * 0.3, sy + 3, x + boardWidth * 0.7, sy - 3, x + boardWidth, sy);
          context.stroke();
        }
        // The joint at the board's end.
        context.fillStyle = `#${dark.getHexString()}`;
        context.fillRect(x, y, 2, rowHeight);
      }
      // The seam between rows.
      context.fillStyle = `#${dark.getHexString()}`;
      context.fillRect(0, y, SIZE, 2);
    }
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.wrapS = RepeatWrapping;
    result.wrapT = RepeatWrapping;
    result.anisotropy = 8;
    result.repeat.set(floorMetres / WOOD_METRES, floorMetres / WOOD_METRES);
    return result;
  }, [floorMetres, wood, woodDark]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}
