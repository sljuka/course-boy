import { CanvasTexture, SRGBColorSpace } from "three";

// The space scene's textures drawn in code (the landing-scene prototype):
// glows for the sun, the planet's air and the bright stars, and the planet's
// bands, like Jupiter's. Drawn on a canvas, so nothing is fetched.

function canvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// A soft round glow, brightest in the middle, fading to nothing at the edge.
export function glowTexture(color: string) {
  return canvasTexture(256, 256, (context) => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.25, `${color}aa`);
    gradient.addColorStop(0.6, `${color}22`);
    gradient.addColorStop(1, `${color}00`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  });
}

// A ring of light, thin and bright where a sphere's edge would be (at
// `edge` of the radius), fading outwards: the planet's air seen edge on.
export function rimTexture(color: string, edge: number) {
  return canvasTexture(256, 256, (context) => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, `${color}00`);
    gradient.addColorStop(edge * 0.94, `${color}00`);
    gradient.addColorStop(edge, `${color}cc`);
    gradient.addColorStop(Math.min(edge + 0.06, 1), `${color}33`);
    gradient.addColorStop(1, `${color}00`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  });
}

// A bright star: a small glow with four thin rays.
export function starTexture() {
  return canvasTexture(256, 256, (context) => {
    const glow = context.createRadialGradient(128, 128, 0, 128, 128, 60);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.2, "#dbe6ffcc");
    glow.addColorStop(1, "#9fb8ff00");
    context.fillStyle = glow;
    context.fillRect(0, 0, 256, 256);
    for (const [width, height] of [
      [256, 3],
      [3, 256],
    ]) {
      const ray = context.createRadialGradient(128, 128, 0, 128, 128, 128);
      ray.addColorStop(0, "#ffffffdd");
      ray.addColorStop(1, "#bcd0ff00");
      context.fillStyle = ray;
      context.fillRect(128 - width / 2, 128 - height / 2, width, height);
    }
  });
}

// The planet's bands: cream, tan and rust, wavy, with fine streaks, wrapped
// round a sphere (longitude across, latitude down).
type Palette = [number, [number, number, number]][];

export const JUPITER: Palette = [
  [0, [140, 82, 52]],
  [0.2, [199, 153, 107]],
  [0.38, [237, 219, 184]],
  [0.55, [179, 115, 72]],
  [0.7, [242, 230, 204]],
  [0.85, [158, 107, 77]],
  [1, [224, 199, 158]],
];

function paletteColor(palette: Palette, value: number): [number, number, number] {
  const clamped = Math.min(Math.max(value, 0), 1);
  for (let index = 1; index < palette.length; index++) {
    const [position, color] = palette[index];
    if (clamped <= position) {
      const [previous, from] = palette[index - 1];
      const share = (clamped - previous) / (position - previous);
      return [0, 1, 2].map((channel) => from[channel] + (color[channel] - from[channel]) * share) as [number, number, number];
    }
  }
  return palette[palette.length - 1][1];
}

// `calm` (0–1) softens the bands' waves: an ice giant's are quieter.
export function planetTexture(palette: Palette = JUPITER, calm = 0) {
  const width = 768;
  const height = 384;
  return canvasTexture(width, height, (context) => {
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      const latitude = y / height;
      for (let x = 0; x < width; x++) {
        const longitude = (x / width) * Math.PI * 2;
        // Bands by latitude, bent a little by waves that wrap round.
        const wave =
          (1 - calm) *
          (0.03 * Math.sin(longitude * 3 + latitude * 20) +
            0.015 * Math.sin(longitude * 7 - latitude * 41) +
            0.008 * Math.sin(longitude * 13 + latitude * 90));
        const band =
          0.5 +
          0.32 * Math.sin((latitude + wave) * 19) +
          0.14 * Math.sin((latitude + wave * 2) * 47 + 1.3) +
          0.05 * Math.sin((latitude + wave * 3) * 130);
        const [red, green, blue] = paletteColor(palette, band);
        // Darker towards the poles.
        const shade = 0.75 + 0.25 * Math.sin(latitude * Math.PI);
        const offset = (y * width + x) * 4;
        image.data[offset] = red * shade;
        image.data[offset + 1] = green * shade;
        image.data[offset + 2] = blue * shade;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  });
}

// An ice giant's pale blues.
export const ICE: Palette = [
  [0, [120, 170, 200]],
  [0.35, [170, 215, 230]],
  [0.6, [140, 195, 220]],
  [1, [205, 235, 242]],
];

// A small rocky world: rusty plains and darker patches, blotchy rather than
// banded.
export function rockyTexture() {
  const width = 512;
  const height = 256;
  const palette: Palette = [
    [0, [92, 46, 34]],
    [0.4, [150, 78, 52]],
    [0.7, [190, 112, 74]],
    [1, [214, 150, 108]],
  ];
  return canvasTexture(width, height, (context) => {
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      const latitude = (y / height) * Math.PI;
      for (let x = 0; x < width; x++) {
        const longitude = (x / width) * Math.PI * 2;
        // Patches that wrap round: waves over the sphere's own directions.
        const px = Math.sin(latitude) * Math.cos(longitude);
        const py = Math.cos(latitude);
        const pz = Math.sin(latitude) * Math.sin(longitude);
        const value =
          0.5 +
          0.25 * Math.sin(px * 5 + py * 3) * Math.cos(pz * 4 - py * 2) +
          0.15 * Math.sin(px * 11 - pz * 9 + py * 7) +
          0.08 * Math.sin(px * 23 + py * 19 - pz * 17);
        const [red, green, blue] = paletteColor(palette, value);
        const offset = (y * width + x) * 4;
        image.data[offset] = red;
        image.data[offset + 1] = green;
        image.data[offset + 2] = blue;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  });
}

// Rings round a planet, as seen from above: thin bands of dust and ice
// between `inner` and 1 of the radius, with gaps; clear inside and out.
export function ringTexture(inner: number) {
  const size = 512;
  return canvasTexture(size, size, (context) => {
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const radius = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
        const along = (radius - inner) / (1 - inner);
        let alpha = 0;
        if (along >= 0 && along <= 1) {
          const bands = 0.55 + 0.25 * Math.sin(along * 60) + 0.2 * Math.sin(along * 23 + 1);
          const gap = along > 0.62 && along < 0.68 ? 0.1 : 1;
          alpha = Math.max(0, bands) * gap * Math.sin(along * Math.PI) ** 0.4;
        }
        const offset = (y * size + x) * 4;
        image.data[offset] = 226;
        image.data[offset + 1] = 206;
        image.data[offset + 2] = 170;
        image.data[offset + 3] = alpha * 220;
      }
    }
    context.putImageData(image, 0, 0);
  });
}

// Callisto's surface: the most cratered in the solar system. Dark
// grey-brown, crowded with craters of every size, their rims and the
// freshest ones bright with ice, and one huge bullseye basin like
// Valhalla: a pale middle in faint rings. Wrapped round a sphere (longitude
// across, latitude down), the same every time.
export function callistoTexture() {
  const width = 1024;
  const height = 512;
  let seed = 7;
  const random = () => {
    const x = Math.sin(seed++ * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  return canvasTexture(width, height, (context) => {
    // The ground: dark, a little mottled.
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      const latitude = (y / height) * Math.PI;
      for (let x = 0; x < width; x++) {
        const longitude = (x / width) * Math.PI * 2;
        const px = Math.sin(latitude) * Math.cos(longitude);
        const py = Math.cos(latitude);
        const pz = Math.sin(latitude) * Math.sin(longitude);
        const value =
          0.5 +
          0.2 * Math.sin(px * 6 + py * 4) * Math.cos(pz * 5 - py * 3) +
          0.12 * Math.sin(px * 17 - pz * 13 + py * 11) +
          0.08 * Math.sin(px * 41 + py * 37 - pz * 29);
        const offset = (y * width + x) * 4;
        image.data[offset] = 58 + 40 * value;
        image.data[offset + 1] = 51 + 36 * value;
        image.data[offset + 2] = 44 + 30 * value;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);

    // Drawn where it is, and again across the seam if it reaches it.
    const wrapped = (x: number, reach: number, draw: (x: number) => void) => {
      draw(x);
      if (x - reach < 0) draw(x + width);
      if (x + reach > width) draw(x - width);
    };
    // A round thing on the sphere, at a latitude: wider towards the poles,
    // as the map stretches there.
    const ellipse = (x: number, y: number, radius: number) => {
      const latitude = (y / height - 0.5) * Math.PI;
      const stretch = 1 / Math.max(Math.cos(latitude), 0.25);
      context.beginPath();
      context.ellipse(x, y, radius * stretch, radius, 0, 0, Math.PI * 2);
    };

    // The bullseye basin: a pale middle in faint rings.
    const basin = { radius: 34, x: width * 0.3, y: height * 0.42 };
    wrapped(basin.x, basin.radius * 5, (x) => {
      for (let ring = 5; ring >= 1; ring--) {
        ellipse(x, basin.y, basin.radius * ring);
        context.strokeStyle = `rgba(190, 180, 165, ${0.05 + 0.03 * (5 - ring)})`;
        context.lineWidth = 3;
        context.stroke();
      }
      ellipse(x, basin.y, basin.radius);
      context.fillStyle = "rgba(170, 160, 146, 0.45)";
      context.fill();
    });

    // The craters: many small, few big (sizes in pixels, from a power law).
    for (let index = 0; index < 2600; index++) {
      const radius = Math.min(1.2 * (1 - random()) ** (-1 / 1.6), 26);
      const x = random() * width;
      const y = ((Math.asin(random() * 2 - 1) / Math.PI) + 0.5) * height;
      const fresh = random() < 0.16;
      wrapped(x, radius * 4, (at) => {
        if (fresh) {
          // Fresh: bright ice, with a soft halo of what it threw out.
          const halo = context.createRadialGradient(at, y, 0, at, y, radius * 3);
          halo.addColorStop(0, "rgba(235, 232, 225, 0.9)");
          halo.addColorStop(0.3, "rgba(210, 205, 196, 0.35)");
          halo.addColorStop(1, "rgba(210, 205, 196, 0)");
          ellipse(at, y, radius * 3);
          context.fillStyle = halo;
          context.fill();
          return;
        }
        // Older: a darker floor inside a pale, frosty rim.
        ellipse(at, y, radius);
        context.fillStyle = "rgba(30, 26, 22, 0.2)";
        context.fill();
        context.strokeStyle = "rgba(200, 192, 180, 0.3)";
        context.lineWidth = Math.max(radius * 0.2, 0.6);
        context.stroke();
      });
    }
  });
}
