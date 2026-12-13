import { CanvasTexture, NoColorSpace, SRGBColorSpace } from "three";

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
      return [0, 1, 2].map((channel) => from[channel] + (color[channel] - from[channel]) * share) as [
        number,
        number,
        number,
      ];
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

// Callisto's surface: the most cratered in the solar system. Dark
// grey-brown, crowded with craters of every size, the freshest bright with
// ice, and one huge bullseye basin like Valhalla: a pale middle in faint
// rings. Two pictures from the same craters: its colours (`map`), and its
// heights (`bump`: bowls inside raised rims), so the Sun's light shades
// each crater's walls as it would. Wrapped round a sphere (longitude
// across, latitude down), the same every time.
//
// Drawn once, not at every start: scripts/bake-callisto.mjs saves them as
// callisto.jpg and callisto-heights.png with the scene's other files
// (space-files.ts), which the scene loads. Run it again after changing
// this.
export function callistoTextures() {
  const width = 2048;
  const height = 1024;
  let seed = 7;
  const random = () => {
    const x = Math.sin(seed++ * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  // A crater's shape, not quite round: a little drawn out one way (at an
  // angle), its rim wavering in and out by a few percent.
  type Shape = { angle: number; long: number; waver: [number, number, number, number] };
  const ROUND: Shape = { angle: 0, long: 1, waver: [0, 0, 0, 0] };
  const shape = (): Shape => ({
    angle: random() * Math.PI,
    long: 1 + 0.22 * random() ** 1.5,
    waver: [0.04 + 0.05 * random(), random() * 6.3, 0.02 + 0.04 * random(), random() * 6.3],
  });
  // Sizes are true: the map is 2,048 px round Callisto's 15,100 km, so a
  // pixel is about 7.4 km.
  // The craters: many small, few big (radii in pixels, from a power law,
  // the biggest some 180 km across, like Callisto's largest ordinary
  // ones), spread evenly over the sphere; a few fresh.
  const craters = Array.from({ length: 5200 }, () => ({
    fresh: random() < 0.12,
    radius: Math.min(2 * (1 - random()) ** (-1 / 1.5), 12),
    shape: shape(),
    x: random() * width,
    y: (Math.asin(random() * 2 - 1) / Math.PI + 0.5) * height,
  }));
  // And a peppering of tiny bright specks: small fresh craters, too small
  // to show a bowl, their clean ice catching the light.
  const specks = Array.from({ length: 7000 }, () => ({
    bright: 0.55 + 0.45 * random(),
    radius: 1 + 2.2 * random() ** 2,
    shape: shape(),
    x: random() * width,
    y: (Math.asin(random() * 2 - 1) / Math.PI + 0.5) * height,
  }));
  // Valhalla: a pale middle some 600 km across, faint rings out to about
  // 1,800 km from it.
  const basin = { radius: 40, x: width * 0.3, y: height * 0.42 };

  // Drawn where it is, and again across the seam if it reaches it.
  const wrapped = (x: number, reach: number, draw: (x: number) => void) => {
    draw(x);
    if (x - reach < 0) draw(x + width);
    if (x + reach > width) draw(x - width);
  };
  // A patch on the sphere in that shape, filled with a gradient from its
  // middle out (stops: share of the radius, colour): wider towards the
  // poles, as the map stretches there.
  const patch = (
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    stops: [number, string][],
    { angle, long, waver: [a, phaseA, b, phaseB] }: Shape = ROUND,
  ) => {
    const latitude = (y / height - 0.5) * Math.PI;
    const stretch = 1 / Math.max(Math.cos(latitude), 0.25);
    context.save();
    context.translate(x, y);
    context.scale(stretch, 1);
    context.rotate(angle);
    context.scale(long, 1 / long);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    stops.forEach(([at, colour]) => gradient.addColorStop(at, colour));
    context.fillStyle = gradient;
    context.beginPath();
    for (let step = 0; step <= 32; step++) {
      const turn = (step / 32) * Math.PI * 2;
      const r = radius * (1 + a * Math.sin(3 * turn + phaseA) + b * Math.sin(5 * turn + phaseB));
      context.lineTo(Math.cos(turn) * r, Math.sin(turn) * r);
    }
    context.fill();
    context.restore();
  };
  // Soft value fields over the sphere (about 0 to 1): fine mottling, and
  // broad patches of lighter and darker ground, hundreds of km across.
  const mottle =
    (draw: (value: number, offset: number, data: Uint8ClampedArray, broad: number) => void) =>
    (context: CanvasRenderingContext2D) => {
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
            0.08 * Math.sin(px * 41 + py * 37 - pz * 29) +
            0.05 * Math.sin(px * 97 - py * 83 + pz * 71);
          const broad =
            0.5 +
            0.25 * Math.sin(px * 4.6 + pz * 3.4 + 0.5) * Math.cos(py * 5.8 - px * 2.2) +
            0.2 * Math.sin(pz * 7.4 - py * 4.4 + px * 2.6) +
            0.15 * Math.sin(px * 10.6 + py * 8.2 - pz * 6.6 + 1.2) * Math.cos(pz * 9.1 + px * 3.3);
          draw(value, (y * width + x) * 4, image.data, broad);
        }
      }
      context.putImageData(image, 0, 0);
    };

  const map = canvasTexture(width, height, (context) => {
    mottle((value, offset, data, broad) => {
      // (Lighter patches a touch warmer, darker ones greyer.)
      const light = 0.5 + 1 * broad;
      data[offset] = (52 + 42 * value) * light;
      data[offset + 1] = (48 + 37 * value) * light;
      data[offset + 2] = (43 + 31 * value) * (0.9 + 0.2 * (1 - broad)) * light;
      data[offset + 3] = 255;
    })(context);
    // The basin: a pale middle in faint rings.
    wrapped(basin.x, basin.radius * 6, (x) => {
      for (let ring = 6; ring >= 2; ring--) {
        const width = 0.06 / ring;
        patch(context, x, basin.y, basin.radius * ring, [
          [1 - width * 2, "rgba(190, 180, 165, 0)"],
          [1 - width, `rgba(190, 180, 165, ${0.05 + 0.025 * (6 - ring)})`],
          [1, "rgba(190, 180, 165, 0)"],
        ]);
      }
      patch(context, x, basin.y, basin.radius * 1.3, [
        [0, "rgba(175, 165, 150, 0.5)"],
        [0.75, "rgba(175, 165, 150, 0.35)"],
        [1, "rgba(175, 165, 150, 0)"],
      ]);
    });
    for (const { fresh, radius, shape, x, y } of craters) {
      wrapped(x, radius * 3, (at) => {
        if (fresh) {
          // Fresh: bright ice, with a soft halo of what it threw out.
          patch(
            context,
            at,
            y,
            radius * 2.2,
            [
              [0, "rgba(225, 222, 214, 0.55)"],
              [0.3, "rgba(205, 200, 190, 0.14)"],
              [1, "rgba(205, 200, 190, 0)"],
            ],
            shape,
          );
          return;
        }
        // Older: a slightly darker floor, a faintly frosty rim.
        patch(
          context,
          at,
          y,
          radius * 1.15,
          [
            [0, "rgba(28, 24, 20, 0.16)"],
            [0.7, "rgba(28, 24, 20, 0.1)"],
            [0.85, "rgba(205, 198, 186, 0.12)"],
            [1, "rgba(205, 198, 186, 0)"],
          ],
          shape,
        );
      });
    }
    for (const { bright, radius, shape, x, y } of specks) {
      wrapped(x, radius * 2, (at) => {
        patch(
          context,
          at,
          y,
          radius * 2,
          [
            [0, `rgba(238, 236, 230, ${bright})`],
            [0.35, `rgba(225, 222, 214, ${bright * 0.45})`],
            [1, "rgba(225, 222, 214, 0)"],
          ],
          shape,
        );
      });
    }
  });

  const bump = canvasTexture(width, height, (context) => {
    // Gently rolling ground.
    mottle((value, offset, data) => {
      const level = 110 + 30 * value;
      data[offset] = level;
      data[offset + 1] = level;
      data[offset + 2] = level;
      data[offset + 3] = 255;
    })(context);
    // Each crater: a bowl sunk below a raised rim, which slopes back down
    // to the ground around it. (The basin's rings, low ridges.)
    wrapped(basin.x, basin.radius * 6, (x) => {
      for (let ring = 6; ring >= 2; ring--) {
        patch(context, x, basin.y, basin.radius * ring, [
          [0.9, "rgba(255, 255, 255, 0)"],
          [0.96, "rgba(255, 255, 255, 0.12)"],
          [1, "rgba(255, 255, 255, 0)"],
        ]);
      }
    });
    for (const { radius, shape, x, y } of craters) {
      wrapped(x, radius * 1.5, (at) => {
        patch(
          context,
          at,
          y,
          radius * 1.5,
          [
            [0, "rgba(0, 0, 0, 0.55)"],
            [0.45, "rgba(0, 0, 0, 0.3)"],
            [0.62, "rgba(255, 255, 255, 0.45)"],
            [0.7, "rgba(255, 255, 255, 0.2)"],
            [1, "rgba(255, 255, 255, 0)"],
          ],
          shape,
        );
      });
    }
  });
  // (Heights aren't colours.)
  bump.colorSpace = NoColorSpace;
  return { bump, map };
}
