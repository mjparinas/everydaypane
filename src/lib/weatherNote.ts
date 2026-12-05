// First snow and weather extremes (Melvin, 2026-12-05: "add First snow and weather extremes"). One short note on the
// Weather widget and in the Morning brief when today stands out against the last three months. Claude's calls: the
// window is Open-Meteo's 92 past days (no storage of our own), snow leads, and an extreme has to beat the window's
// record by a clear margin so a steady spring warm-up or autumn slide doesn't say it every day. Today's numbers are
// the forecast's, so the words name the day without claiming a measurement.

export type WeatherNote = "firstSnow" | "warmest" | "coldest";

export const WEATHER_NOTE_LABELS: Record<WeatherNote, string> = {
  firstSnow: "First snow of the season",
  warmest: "Warmest day in three months",
  coldest: "Coldest night in three months",
};

/** One local day, always metric: high and low in °C, snowfall in cm. Null where the model had nothing. */
export interface NoteDay {
  date: string;
  max: number | null;
  min: number | null;
  snow: number | null;
}

/** Snow under this is a trace the model rounds into flurries nobody sees (cm). */
export const SNOW_CM = 0.5;
/** How far today has to pass the window's record (°C). */
export const EXTREME_MARGIN = 2;
/** Earlier days needed before anything is said; a short history can't speak for a season. */
export const NOTE_MIN_DAYS = 85;

/** The note for `today`, from its own row and the days before it; none when nothing stands out or history is thin. */
export function weatherNote(days: readonly NoteDay[], today: string): WeatherNote | undefined {
  const now = days.find((d) => d.date === today);
  const past = days.filter((d) => d.date < today);
  if (!now || past.length < NOTE_MIN_DAYS) return undefined;

  const snows = past.flatMap((d) => (d.snow === null ? [] : [d.snow]));
  if (now.snow !== null && now.snow >= SNOW_CM && snows.length >= NOTE_MIN_DAYS && snows.every((s) => s < SNOW_CM)) return "firstSnow";

  const highs = past.flatMap((d) => (d.max === null ? [] : [d.max]));
  if (now.max !== null && highs.length >= NOTE_MIN_DAYS && now.max >= Math.max(...highs) + EXTREME_MARGIN) return "warmest";

  const lows = past.flatMap((d) => (d.min === null ? [] : [d.min]));
  if (now.min !== null && lows.length >= NOTE_MIN_DAYS && now.min <= Math.min(...lows) - EXTREME_MARGIN) return "coldest";

  return undefined;
}
