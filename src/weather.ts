// Weather forecast from Open-Meteo: https://open-meteo.com/en/docs
// The public API needs no key, it is free for non-commercial use (about 10 000 calls per day).
import type { LonLat } from "./types";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const CURRENT = ["temperature_2m", "apparent_temperature", "precipitation", "weather_code", "wind_speed_10m", "wind_gusts_10m"];
const DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "wind_gusts_10m_max",
  "sunrise",
  "sunset",
];

/** WMO weather interpretation codes used by Open-Meteo. */
const WEATHER_CODES: Record<number, string> = {
  0: "clear sky",
  1: "mainly clear",
  2: "partly cloudy",
  3: "overcast",
  45: "fog",
  48: "freezing fog",
  51: "light drizzle",
  53: "drizzle",
  55: "dense drizzle",
  56: "light freezing drizzle",
  57: "freezing drizzle",
  61: "light rain",
  63: "rain",
  65: "heavy rain",
  66: "light freezing rain",
  67: "freezing rain",
  71: "light snow",
  73: "snow",
  75: "heavy snow",
  77: "snow grains",
  80: "light rain showers",
  81: "rain showers",
  82: "violent rain showers",
  85: "light snow showers",
  86: "snow showers",
  95: "thunderstorm",
  96: "thunderstorm with hail",
  99: "thunderstorm with heavy hail",
};
const describeCode = (code: number | undefined) => (code === undefined ? undefined : (WEATHER_CODES[code] ?? `code ${code}`));

export interface DayForecast {
  date: string;
  weather?: string;
  /** degrees Celsius */
  temperature_min?: number;
  temperature_max?: number;
  /** millimetres over the day */
  precipitation?: number;
  /** percent */
  precipitation_probability?: number;
  /** km/h */
  wind_gusts?: number;
  /** Local time */
  sunrise?: string;
  sunset?: string;
}

export interface LocationWeather {
  coordinates: LonLat;
  /** Elevation of the forecast grid cell, in metres */
  elevation?: number;
  timezone?: string;
  current?: {
    time?: string;
    weather?: string;
    /** degrees Celsius */
    temperature?: number;
    feels_like?: number;
    /** millimetres */
    precipitation?: number;
    /** km/h */
    wind_speed?: number;
    wind_gusts?: number;
  };
  days: DayForecast[];
}

interface ForecastResponse {
  elevation?: number;
  timezone?: string;
  current?: Record<string, number | string | undefined>;
  daily?: Record<string, (number | string | null)[] | undefined>;
}

/** Current conditions and daily forecast at each location, with times in the local timezone of the location. */
export async function getWeather(locations: LonLat[], days = 3, fetcher: typeof fetch = fetch): Promise<LocationWeather[]> {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", locations.map(([, lat]) => lat).join(","));
  url.searchParams.set("longitude", locations.map(([lon]) => lon).join(","));
  url.searchParams.set("current", CURRENT.join(","));
  url.searchParams.set("daily", DAILY.join(","));
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", String(days));

  let response: Response;
  try {
    response = await fetcher(url);
  } catch (e) {
    throw new Error(`Could not reach Open-Meteo: ${String(e)}`, { cause: e });
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok || !body) {
    const reason = (body as { reason?: string } | undefined)?.reason;
    throw new Error(`Open-Meteo error ${response.status}${reason ? `: ${reason}` : ""}`);
  }
  // A single location is answered with an object, several with an array in the same order
  const forecasts = (Array.isArray(body) ? body : [body]) as ForecastResponse[];

  return forecasts.map((forecast, i) => {
    const current = forecast.current;
    const daily = forecast.daily ?? {};
    const num = (key: string, day: number) => (typeof daily[key]?.[day] === "number" ? daily[key][day] : undefined);
    // Sunrise and sunset come as local ISO date-times, only the time is kept
    const time = (key: string, day: number) => (typeof daily[key]?.[day] === "string" ? daily[key][day].split("T")[1] : undefined);
    return {
      coordinates: locations[i]!,
      elevation: forecast.elevation,
      timezone: forecast.timezone,
      current: current && {
        time: current.time as string | undefined,
        weather: describeCode(current.weather_code as number | undefined),
        temperature: current.temperature_2m as number | undefined,
        feels_like: current.apparent_temperature as number | undefined,
        precipitation: current.precipitation as number | undefined,
        wind_speed: current.wind_speed_10m as number | undefined,
        wind_gusts: current.wind_gusts_10m as number | undefined,
      },
      days: (daily.time ?? []).map((date, day) => ({
        date: String(date),
        weather: describeCode(num("weather_code", day)),
        temperature_min: num("temperature_2m_min", day),
        temperature_max: num("temperature_2m_max", day),
        precipitation: num("precipitation_sum", day),
        precipitation_probability: num("precipitation_probability_max", day),
        wind_gusts: num("wind_gusts_10m_max", day),
        sunrise: time("sunrise", day),
        sunset: time("sunset", day),
      })),
    };
  });
}
