import type { SolarVibe } from "../p2p/atmosphere";
import type { TranslationKey } from "./en";

type TranslateFn = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const VIBE_KEYS: Record<SolarVibe, TranslationKey> = {
  "Late night": "vibeLateNight",
  Dawn: "vibeDawn",
  Morning: "vibeMorning",
  Afternoon: "vibeAfternoon",
  Evening: "vibeEvening",
  Night: "vibeNight",
};

export function translateVibe(vibe: SolarVibe, t: TranslateFn): string {
  return t(VIBE_KEYS[vibe]);
}

const COARSE_AGE_KEYS: Record<string, TranslationKey> = {
  "left moments ago": "ageMoments",
  "left within the hour": "ageWithinHour",
  "left a few hours ago": "ageFewHours",
  "left earlier": "ageEarlier",
};

export function translateCoarseAge(rawAge: string, t: TranslateFn): string {
  const key = COARSE_AGE_KEYS[rawAge];
  return key ? t(key) : rawAge;
}
