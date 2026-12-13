import type { SpaceLabel } from "@/components/landing/space-labels";
import type { Locale } from "@/lib/i18n";

// What the hover card tells about each thing out in space (space-hover.tsx):
// its diameter, and how far it is from what it goes round (the planets from
// the Sun, the moons from Jupiter; the Sun from Earth), in km and, for a
// planet, in the time the Sun's light takes to cross it; how long it takes to turn once on its axis
// (rotation, `backwards` when it turns the other way from most) and to go
// once round what it goes round (revolution; the Sun round the galaxy's
// centre). For a star, its surface temperature (°C, `surfaceC`) takes the
// place of the atmosphere. Mean figures, from NASA's fact sheets. Its name,
// type, atmosphere and a sentence about it are in the locale files
// (spaceScene.bodies).
export type SpaceBody = {
  backwards?: boolean;
  diameterKm: number;
  distanceKm: number;
  from: "earth" | "jupiter" | "sun";
  revolutionHours: number;
  rotationHours: number;
  surfaceC?: number;
};

const DAY = 24;
const YEAR = 365.25 * DAY;

export const SPACE_BODIES: Record<SpaceLabel, SpaceBody> = {
  sun: {
    diameterKm: 1_392_700,
    distanceKm: 149_600_000,
    from: "earth",
    revolutionHours: 230_000_000 * YEAR,
    rotationHours: 25.4 * DAY,
    surfaceC: 5_500,
  },
  mercury: {
    diameterKm: 4_879,
    distanceKm: 57_900_000,
    from: "sun",
    revolutionHours: 88 * DAY,
    rotationHours: 58.6 * DAY,
  },
  venus: {
    backwards: true,
    diameterKm: 12_104,
    distanceKm: 108_200_000,
    from: "sun",
    revolutionHours: 224.7 * DAY,
    rotationHours: 243 * DAY,
  },
  earth: {
    diameterKm: 12_742,
    distanceKm: 149_600_000,
    from: "sun",
    revolutionHours: 365.25 * DAY,
    rotationHours: 23.9,
  },
  mars: {
    diameterKm: 6_779,
    distanceKm: 227_900_000,
    from: "sun",
    revolutionHours: 687 * DAY,
    rotationHours: 24.6,
  },
  jupiter: {
    diameterKm: 139_820,
    distanceKm: 778_500_000,
    from: "sun",
    revolutionHours: 11.86 * YEAR,
    rotationHours: 9.9,
  },
  saturn: {
    diameterKm: 116_460,
    distanceKm: 1_432_000_000,
    from: "sun",
    revolutionHours: 29.4 * YEAR,
    rotationHours: 10.7,
  },
  uranus: {
    backwards: true,
    diameterKm: 50_724,
    distanceKm: 2_867_000_000,
    from: "sun",
    revolutionHours: 84 * YEAR,
    rotationHours: 17.2,
  },
  io: {
    diameterKm: 3_643,
    distanceKm: 421_700,
    from: "jupiter",
    revolutionHours: 1.77 * DAY,
    rotationHours: 1.77 * DAY,
  },
  europa: {
    diameterKm: 3_122,
    distanceKm: 671_034,
    from: "jupiter",
    revolutionHours: 3.55 * DAY,
    rotationHours: 3.55 * DAY,
  },
  ganymede: {
    diameterKm: 5_268,
    distanceKm: 1_070_412,
    from: "jupiter",
    revolutionHours: 7.15 * DAY,
    rotationHours: 7.15 * DAY,
  },
  callisto: {
    diameterKm: 4_821,
    distanceKm: 1_882_709,
    from: "jupiter",
    revolutionHours: 16.7 * DAY,
    rotationHours: 16.7 * DAY,
  },
};

const EARTH_DIAMETER_KM = 12_742;
const LIGHT_KM_PER_SECOND = 299_792.458;

// The app's locales as Intl knows them: plain "sr" is Cyrillic there.
const intlLocale = (locale: Locale) => (locale === "sr" ? "sr-Latn" : locale);

// "139,820 km"; a large distance in words ("779 million km").
export function formatKm(km: number, locale: Locale): string {
  const number =
    km >= 1_000_000
      ? new Intl.NumberFormat(intlLocale(locale), {
          compactDisplay: "long",
          maximumSignificantDigits: 3,
          notation: "compact",
        }).format(km)
      : new Intl.NumberFormat(intlLocale(locale)).format(km);
  return `${number} km`;
}

// How many Earths across it is ("11", "0.38"), or undefined for Earth.
export function formatEarths(diameterKm: number, locale: Locale): string | undefined {
  if (diameterKm === EARTH_DIAMETER_KM) return undefined;
  const earths = diameterKm / EARTH_DIAMETER_KM;
  return new Intl.NumberFormat(intlLocale(locale), {
    maximumSignificantDigits: earths >= 1 ? 3 : 2,
  }).format(earths >= 10 ? Math.round(earths) : earths);
}

// How long light takes to cross a distance, in the largest unit that fits:
// "1.4 seconds", "43 minutes", "2.7 hours" (spelled out, in the locale's
// plural).
export function formatLightTime(km: number, locale: Locale): string {
  const seconds = km / LIGHT_KM_PER_SECOND;
  const [value, unit] =
    seconds < 60 ? [seconds, "second"] : seconds < 2 * 3600 ? [seconds / 60, "minute"] : [seconds / 3600, "hour"];
  return new Intl.NumberFormat(intlLocale(locale), {
    maximumFractionDigits: value < 10 ? 1 : 0,
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(value);
}

// A temperature: "5,500°C".
export function formatCelsius(celsius: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale(locale), { style: "unit", unit: "celsius" }).format(celsius);
}

// How long a turn or a trip round takes, in the unit that fits: "9.9 hours",
// "243 days", "84 years", "230 million years".
export function formatPeriod(hours: number, locale: Locale): string {
  const [value, unit] =
    hours < 2 * DAY ? [hours, "hour"] : hours < 2 * YEAR ? [hours / DAY, "day"] : [hours / YEAR, "year"];
  return new Intl.NumberFormat(intlLocale(locale), {
    maximumFractionDigits: value < 10 ? 1 : 0,
    style: "unit",
    unit,
    unitDisplay: "long",
    ...(value >= 1_000_000 ? { compactDisplay: "long", notation: "compact" } : {}),
  }).format(value);
}
