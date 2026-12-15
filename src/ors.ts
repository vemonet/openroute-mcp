// Minimal OpenRouteService API client: https://openrouteservice.org/dev/#/api-docs
// The public services are hosted by HeiGIT under https://api.heigit.org/<service name>/<API version>
import type {
  LocationResult,
  LonLat,
  LonLatEle,
  Poi,
  PoisData,
  RangeType,
  ReachableAreaData,
  RouteData,
  RouteStep,
  RouteType,
} from "./types";

/** Routing service (directions, isochrones), can be replaced by a self-hosted instance */
export const DEFAULT_API_URL = "https://api.heigit.org/openrouteservice";
// Geocoding and points of interest are separate public services, not part of a self-hosted instance
const GEOCODE_API_URL = "https://api.heigit.org/pelias/v1";
const POIS_API_URL = "https://api.heigit.org/openpoiservice/v0";

export interface OrsConfig {
  /** Base URL of the OpenRouteService routing API, without trailing slash */
  apiUrl: string;
  /** API key, optional for self-hosted instances */
  apiKey?: string;
  /** True when the key was provided by the MCP client instead of the shared server key */
  userKey?: boolean;
  /** Override fetch (used in tests) */
  fetch?: typeof fetch;
}

/** Read the config from Worker secrets/vars. */
export function orsConfigFromEnv(env: { OPENROUTESERVICE_API_URL?: string; OPENROUTESERVICE_API_KEY?: string }): OrsConfig {
  return {
    apiUrl: (env.OPENROUTESERVICE_API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, ""),
    apiKey: env.OPENROUTESERVICE_API_KEY?.trim() || undefined,
  };
}

export const API_KEY_HEADER = "X-OpenRouteService-Key";

/**
 * Use the caller's own API key instead of the shared one, to benefit from their own quota.
 * The key is only forwarded to OpenRouteService: it is never stored, logged or returned.
 */
export function withUserKey(config: OrsConfig, key: string | null | undefined): OrsConfig {
  const apiKey = key?.trim();
  if (!apiKey) return config;
  if (apiKey.length > 256 || /\s/.test(apiKey)) throw new OrsError("The provided OpenRouteService API key is not valid", 400);
  return { ...config, apiKey, userKey: true };
}

export class OrsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "OrsError";
  }
}

/** Call `path` of the routing API, or of another service when `init.baseUrl` is given. */
async function request<T>(config: OrsConfig, path: string, init: { query?: Record<string, string>; body?: unknown; baseUrl?: string }): Promise<T> {
  const baseUrl = init.baseUrl ?? config.apiUrl;
  const url = new URL(baseUrl + path);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = { Accept: "application/json, application/geo+json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json; charset=utf-8";
  if (config.apiKey) {
    // GET endpoints take the key as query param, POST endpoints as header
    if (init.body === undefined) url.searchParams.set("api_key", config.apiKey);
    else headers.Authorization = config.apiKey;
  }
  let response: Response;
  try {
    response = await (config.fetch ?? fetch)(url, {
      method: init.body === undefined ? "GET" : "POST",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new OrsError(`Could not reach OpenRouteService at ${baseUrl}: ${e instanceof Error ? e.message : e}`, 502);
  }
  const text = await response.text();
  if (!response.ok) throw new OrsError(errorMessage(response.status, text, config), response.status);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new OrsError(`OpenRouteService returned an invalid JSON response for ${path}`, 502);
  }
}

function errorMessage(status: number, text: string, config: OrsConfig): string {
  let detail = text.slice(0, 300);
  try {
    const json = JSON.parse(text) as { error?: string | { message?: string }; message?: string };
    const error = typeof json.error === "string" ? json.error : (json.error?.message ?? json.message);
    if (error) detail = error;
  } catch {
    // keep the raw text
  }
  if (status === 401 || status === 403) {
    const hint = config.userKey
      ? "the API key provided by the client was rejected, check it or omit it to use the shared key"
      : config.apiKey
        ? "check the OPENROUTESERVICE_API_KEY secret"
        : "no API key configured, set the OPENROUTESERVICE_API_KEY secret";
    return `OpenRouteService refused the request (${status}): ${detail} (${hint})`;
  }
  if (status === 429) {
    const hint = config.userKey
      ? ""
      : ` The shared API key of this server ran out of quota. The user can get a free key at https://openrouteservice.org and provide it with the api_key argument or the ${API_KEY_HEADER} HTTP header.`;
    return `OpenRouteService quota exceeded (429): ${detail}.${hint}`;
  }
  return `OpenRouteService error ${status}: ${detail}`;
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

// --- Geocoding

interface GeocodeFeature {
  geometry: { coordinates: [number, number] };
  properties?: Record<string, unknown>;
}

function toLocationResult(feature: GeocodeFeature, rank: number): LocationResult {
  const props = feature.properties ?? {};
  const address =
    (props.label as string | undefined) ||
    ["housenumber", "street", "locality", "region", "country"]
      .map((k) => props[k])
      .filter(Boolean)
      .join(", ");
  return {
    rank,
    name: (props.name as string | undefined) ?? "Unknown",
    address,
    longitude: feature.geometry.coordinates[0],
    latitude: feature.geometry.coordinates[1],
    confidence: (props.confidence as number | undefined) ?? 0,
    layer: (props.layer as string | undefined) ?? "",
  };
}

export async function geocodeSearch(config: OrsConfig, text: string, size = 10): Promise<LocationResult[]> {
  const data = await request<{ features?: GeocodeFeature[] }>(config, "/search", {
    baseUrl: GEOCODE_API_URL,
    query: { text, size: String(size) },
  });
  return (data.features ?? []).map((f, i) => toLocationResult(f, i + 1));
}

export async function geocodeReverse(config: OrsConfig, lon: number, lat: number): Promise<LocationResult[]> {
  const data = await request<{ features?: GeocodeFeature[] }>(config, "/reverse", {
    baseUrl: GEOCODE_API_URL,
    query: { "point.lon": String(lon), "point.lat": String(lat) },
  });
  return (data.features ?? []).map((f, i) => toLocationResult(f, i + 1));
}

// --- Directions

interface DirectionsResponse {
  features?: {
    geometry: { coordinates: number[][] };
    properties: {
      summary?: { distance?: number; duration?: number };
      ascent?: number;
      descent?: number;
      way_points?: number[];
      segments?: {
        steps?: { instruction: string; name?: string; distance: number; duration: number; way_points: [number, number] }[];
      }[];
    };
  }[];
}

/** Compute a route going through all `stops` in order (start, waypoints..., destination). */
export async function directions(config: OrsConfig, routeType: RouteType, stops: LonLat[]): Promise<RouteData> {
  const data = await request<DirectionsResponse>(config, `/v2/directions/${routeType}/geojson`, {
    body: { coordinates: stops, elevation: true, instructions: true },
  });
  const feature = data.features?.[0];
  if (!feature?.geometry.coordinates.length) throw new OrsError("OpenRouteService returned no route", 404);
  const props = feature.properties;
  const coordinates = feature.geometry.coordinates.map(
    ([lon, lat, ele]) => (ele === undefined ? [round(lon!, 6), round(lat!, 6)] : [round(lon!, 6), round(lat!, 6), round(ele, 1)]) as LonLatEle,
  );
  const steps: RouteStep[] = (props.segments ?? []).flatMap((segment) =>
    (segment.steps ?? []).map((s) => ({
      instruction: s.instruction,
      ...(s.name && s.name !== "-" ? { name: s.name } : {}),
      distance: s.distance,
      duration: s.duration,
      index: s.way_points[0],
    })),
  );
  return {
    kind: "route",
    route_type: routeType,
    stops,
    stop_indexes: props.way_points ?? [0, coordinates.length - 1],
    coordinates,
    distance: props.summary?.distance ?? 0,
    duration: props.summary?.duration ?? 0,
    ...(props.ascent !== undefined ? { ascent: props.ascent } : {}),
    ...(props.descent !== undefined ? { descent: props.descent } : {}),
    steps,
  };
}

// --- Isochrones

interface IsochronesResponse {
  features?: {
    geometry: { coordinates: number[][][] };
    properties: { group_index?: number; value: number; center?: [number, number]; area?: number };
  }[];
}

export async function isochrones(
  config: OrsConfig,
  routeType: RouteType,
  locations: LonLat[],
  rangeType: RangeType,
  range: number[],
): Promise<ReachableAreaData> {
  const data = await request<IsochronesResponse>(config, `/v2/isochrones/${routeType}`, {
    body: { locations, range, range_type: rangeType, attributes: ["area"] },
  });
  return {
    kind: "reachable_area",
    route_type: routeType,
    range_type: rangeType,
    areas: (data.features ?? []).map((f) => {
      const group = f.properties.group_index ?? 0;
      return {
        value: f.properties.value,
        group,
        center: f.properties.center ?? locations[group] ?? locations[0]!,
        polygon: f.geometry.coordinates.map((ring) => ring.map(([lon, lat]) => [round(lon!, 6), round(lat!, 6)] as LonLat)),
        ...(f.properties.area !== undefined ? { area: f.properties.area } : {}),
      };
    }),
  };
}

// --- Points of interest

interface PoisResponse {
  features?: {
    geometry: { coordinates: [number, number] };
    properties?: {
      category_ids?: Record<string, { category_name?: string; category_group?: string }>;
      osm_tags?: Record<string, string>;
    };
  }[];
}

export async function pois(config: OrsConfig, bbox: [LonLat, LonLat], filtersName?: string[]): Promise<PoisData> {
  const body: Record<string, unknown> = {
    request: "pois",
    geometry: { bbox, geojson: { type: "Point", coordinates: bbox[0] }, buffer: 200 },
    limit: 100,
  };
  if (filtersName?.length) body.filters = { name: filtersName };
  // The POIs endpoint returns a bare FeatureCollection, or a list of them
  const data = await request<PoisResponse | PoisResponse[]>(config, "/pois", { body, baseUrl: POIS_API_URL });
  const features = (Array.isArray(data) ? data : [data]).flatMap((d) => d.features ?? []);
  return {
    kind: "pois",
    bbox,
    pois: features.map((f): Poi => {
      const { name, ...tags } = f.properties?.osm_tags ?? {};
      const categories = Object.values(f.properties?.category_ids ?? {})
        .map((c) => c.category_name)
        .filter((c): c is string => !!c);
      return {
        name: name ?? categories[0] ?? "Unnamed",
        categories,
        longitude: f.geometry.coordinates[0],
        latitude: f.geometry.coordinates[1],
        tags,
      };
    }),
  };
}
