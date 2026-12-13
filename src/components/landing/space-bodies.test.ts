import { describe, expect, it } from "vitest";

import { formatEarths, formatKm, formatLightTime, formatPeriod, SPACE_BODIES } from "@/components/landing/space-bodies";

describe("space bodies' facts", () => {
  it("writes large distances in words, small ones in full", () => {
    expect(formatKm(SPACE_BODIES.jupiter.distanceKm, "en")).toBe("779 million km");
    expect(formatKm(SPACE_BODIES.jupiter.distanceKm, "sr")).toBe("779 miliona km");
    expect(formatKm(SPACE_BODIES.jupiter.distanceKm, "sr-Cyrl")).toBe("779 милиона km");
    expect(formatKm(SPACE_BODIES.io.distanceKm, "en")).toBe("421,700 km");
  });

  it("compares sizes with Earth, but not Earth with itself", () => {
    expect(formatEarths(SPACE_BODIES.jupiter.diameterKm, "en")).toBe("11");
    expect(formatEarths(SPACE_BODIES.mercury.diameterKm, "sr")).toBe("0,38");
    expect(formatEarths(SPACE_BODIES.earth.diameterKm, "en")).toBeUndefined();
  });

  it("says how long light takes, in the unit that fits", () => {
    expect(formatLightTime(SPACE_BODIES.io.distanceKm, "en")).toBe("1.4 seconds");
    expect(formatLightTime(SPACE_BODIES.jupiter.distanceKm, "en")).toBe("43 minutes");
    expect(formatLightTime(SPACE_BODIES.uranus.distanceKm, "sr")).toBe("2,7 sati");
  });

  it("says how long a turn and a trip round take, in the unit that fits", () => {
    expect(formatPeriod(SPACE_BODIES.jupiter.rotationHours, "en")).toBe("9.9 hours");
    expect(formatPeriod(SPACE_BODIES.venus.rotationHours, "sr")).toBe("243 dana");
    expect(formatPeriod(SPACE_BODIES.uranus.revolutionHours, "sr")).toBe("84 godine");
    expect(formatPeriod(SPACE_BODIES.sun.revolutionHours, "en")).toBe("230 million years");
  });
});
