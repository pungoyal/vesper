/**
 * Purely client-side, zero-IP coarse atmospheric metadata.
 *
 * Never reads an IP address, never calls a GeoIP service, and never exposes a city.
 * Derived solely from the browser's clock (rounded to 15-minute buckets) and IANA
 * timezone mapped to a coarse country/continent — privacy browsers reporting UTC
 * naturally omit any region.
 */

export type SolarVibe = "Late night" | "Dawn" | "Morning" | "Afternoon" | "Evening" | "Night";

export interface StrangerAtmosphere {
  region: string | null;
  localTime: string; // e.g. "~02:15"
  vibe: SolarVibe;
}

const ALLOWED_VIBES = new Set<SolarVibe>([
  "Late night",
  "Dawn",
  "Morning",
  "Afternoon",
  "Evening",
  "Night",
]);

const TIMEZONE_TO_REGION: Record<string, string> = {
  // South & East Asia
  "Asia/Kolkata": "India",
  "Asia/Calcutta": "India",
  "Asia/Tokyo": "Japan",
  "Asia/Seoul": "South Korea",
  "Asia/Singapore": "Singapore",
  "Asia/Shanghai": "China",
  "Asia/Hong_Kong": "Hong Kong",
  "Asia/Taipei": "Taiwan",
  "Asia/Bangkok": "Thailand",
  "Asia/Jakarta": "Indonesia",
  "Asia/Manila": "Philippines",
  "Asia/Ho_Chi_Minh": "Vietnam",
  "Asia/Kuala_Lumpur": "Malaysia",
  "Asia/Dubai": "UAE",
  "Asia/Riyadh": "Saudi Arabia",
  "Asia/Jerusalem": "Israel",
  "Asia/Karachi": "Pakistan",
  "Asia/Dhaka": "Bangladesh",
  "Asia/Kathmandu": "Nepal",
  "Asia/Colombo": "Sri Lanka",
  // Europe
  "Europe/London": "United Kingdom",
  "Europe/Dublin": "Ireland",
  "Europe/Paris": "France",
  "Europe/Berlin": "Germany",
  "Europe/Amsterdam": "Netherlands",
  "Europe/Brussels": "Belgium",
  "Europe/Zurich": "Switzerland",
  "Europe/Vienna": "Austria",
  "Europe/Madrid": "Spain",
  "Europe/Lisbon": "Portugal",
  "Europe/Rome": "Italy",
  "Europe/Stockholm": "Sweden",
  "Europe/Oslo": "Norway",
  "Europe/Copenhagen": "Denmark",
  "Europe/Helsinki": "Finland",
  "Europe/Warsaw": "Poland",
  "Europe/Prague": "Czechia",
  "Europe/Budapest": "Hungary",
  "Europe/Athens": "Greece",
  "Europe/Istanbul": "Turkey",
  "Europe/Bucharest": "Romania",
  "Europe/Kyiv": "Ukraine",
  "Europe/Moscow": "Russia",
  // Americas
  "America/New_York": "United States",
  "America/Chicago": "United States",
  "America/Denver": "United States",
  "America/Los_Angeles": "United States",
  "America/Phoenix": "United States",
  "America/Anchorage": "United States",
  "Pacific/Honolulu": "United States",
  "America/Toronto": "Canada",
  "America/Vancouver": "Canada",
  "America/Montreal": "Canada",
  "America/Edmonton": "Canada",
  "America/Halifax": "Canada",
  "America/Mexico_City": "Mexico",
  "America/Sao_Paulo": "Brazil",
  "America/Argentina/Buenos_Aires": "Argentina",
  "America/Santiago": "Chile",
  "America/Bogota": "Colombia",
  "America/Lima": "Peru",
  // Oceania & Africa
  "Australia/Sydney": "Australia",
  "Australia/Melbourne": "Australia",
  "Australia/Brisbane": "Australia",
  "Australia/Perth": "Australia",
  "Australia/Adelaide": "Australia",
  "Pacific/Auckland": "New Zealand",
  "Africa/Johannesburg": "South Africa",
  "Africa/Cairo": "Egypt",
  "Africa/Lagos": "Nigeria",
  "Africa/Nairobi": "Kenya",
  "Africa/Casablanca": "Morocco",
};

const CONTINENT_FALLBACK: Record<string, string> = {
  Africa: "Africa",
  America: "Americas",
  Asia: "Asia",
  Atlantic: "Atlantic",
  Australia: "Australia",
  Europe: "Europe",
  Indian: "Indian Ocean",
  Pacific: "Pacific",
};

export function resolveCoarseRegion(timeZone?: string): string | null {
  if (!timeZone || timeZone === "UTC" || timeZone === "GMT" || timeZone.startsWith("Etc/")) {
    return null;
  }
  const exact = TIMEZONE_TO_REGION[timeZone];
  if (exact) return exact;
  const prefix = timeZone.split("/")[0] ?? "";
  return CONTINENT_FALLBACK[prefix] ?? null;
}

export function getSolarVibe(hour: number): SolarVibe {
  if (hour >= 0 && hour < 5) return "Late night";
  if (hour >= 5 && hour < 7) return "Dawn";
  if (hour >= 7 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 21) return "Evening";
  return "Night";
}

export function buildLocalAtmosphere(
  now: Date = new Date(),
  timeZone?: string,
): StrangerAtmosphere {
  const tz = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  const rounded = (Math.round(totalMinutes / 15) * 15) % (24 * 60);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;

  return {
    region: resolveCoarseRegion(tz),
    localTime: `~${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    vibe: getSolarVibe(now.getHours()),
  };
}

/** Strict sanitizer for peer-supplied atmosphere so hostile peers cannot inject UI text. */
export function sanitizeAtmosphere(raw: unknown): StrangerAtmosphere | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.localTime !== "string" || !/^~\d{2}:\d{2}$/.test(obj.localTime)) return null;
  if (typeof obj.vibe !== "string" || !ALLOWED_VIBES.has(obj.vibe as SolarVibe)) return null;

  let region: string | null = null;
  if (typeof obj.region === "string") {
    const trimmed = obj.region.trim();
    if (trimmed.length > 0 && trimmed.length <= 32 && /^[A-Za-z ]+$/.test(trimmed)) {
      region = trimmed;
    }
  }

  return {
    region,
    localTime: obj.localTime,
    vibe: obj.vibe as SolarVibe,
  };
}

const REGION_TO_ISO: Record<string, string> = {
  India: "IN",
  Japan: "JP",
  "South Korea": "KR",
  Singapore: "SG",
  China: "CN",
  "Hong Kong": "HK",
  Taiwan: "TW",
  Thailand: "TH",
  Indonesia: "ID",
  Philippines: "PH",
  Vietnam: "VN",
  Malaysia: "MY",
  UAE: "AE",
  "Saudi Arabia": "SA",
  Israel: "IL",
  Pakistan: "PK",
  Bangladesh: "BD",
  Nepal: "NP",
  "Sri Lanka": "LK",
  "United Kingdom": "GB",
  Ireland: "IE",
  France: "FR",
  Germany: "DE",
  Netherlands: "NL",
  Belgium: "BE",
  Switzerland: "CH",
  Austria: "AT",
  Spain: "ES",
  Portugal: "PT",
  Italy: "IT",
  Sweden: "SE",
  Norway: "NO",
  Denmark: "DK",
  Finland: "FI",
  Poland: "PL",
  Czechia: "CZ",
  Hungary: "HU",
  Greece: "GR",
  Turkey: "TR",
  Romania: "RO",
  Ukraine: "UA",
  Russia: "RU",
  "United States": "US",
  Canada: "CA",
  Mexico: "MX",
  Brazil: "BR",
  Argentina: "AR",
  Chile: "CL",
  Colombia: "CO",
  Peru: "PE",
  Australia: "AU",
  "New Zealand": "NZ",
  "South Africa": "ZA",
  Egypt: "EG",
  Nigeria: "NG",
  Kenya: "KE",
  Morocco: "MA",
};

function localizeRegion(region: string, locale?: string): string {
  if (!locale || locale === "en") return region;
  const iso = REGION_TO_ISO[region];
  if (!iso) return region;
  try {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return names.of(iso) ?? region;
  } catch {
    return region;
  }
}

export function formatAtmosphere(
  atmo: StrangerAtmosphere,
  locale?: string,
  translateVibe?: (vibe: SolarVibe) => string,
): string {
  const vibeText = translateVibe ? translateVibe(atmo.vibe) : atmo.vibe;
  const regionText = atmo.region ? localizeRegion(atmo.region, locale) : null;
  return regionText
    ? `${regionText} · ${vibeText} (${atmo.localTime})`
    : `${vibeText} (${atmo.localTime})`;
}
