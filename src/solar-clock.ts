export const solarPresets = [
  { label: "Dawn", hour: 6 },
  { label: "Morning", hour: 9 },
  { label: "Noon", hour: 12 },
  { label: "Afternoon", hour: 15 },
  { label: "Dusk", hour: 18 },
  { label: "Night", hour: 22 },
] as const;

export const solarHoursPerSecond = .2;

export function dayHour(time?: "Day" | "Night") {
  return time === "Night" ? 22 : 12;
}

export function normalizeHour(hour: number) {
  return Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
}

export function formatSolarHour(hour: number) {
  const minutes = Math.round(normalizeHour(hour) * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

export function solarPosition(hour: number) {
  // East is +X and North is -Z. The standard equinox track crosses the east and west horizons.
  const angle = (normalizeHour(hour) - 6) * Math.PI / 12;
  const altitude = Math.sin(angle);
  const x = Math.cos(angle);
  const day = smooth((altitude + .12) / .32);
  const sunlight = smooth(altitude / .72);
  const moonlight = smooth(-altitude / .72);
  const twilight = (1 - smooth(Math.abs(altitude) / .38)) * smooth((altitude + .18) / .18);
  return {
    sun: [x, altitude, 0] as [number, number, number],
    moon: [-x, -altitude, 0] as [number, number, number],
    day, sunlight, moonlight, twilight,
    night: altitude < -.08,
  };
}

