// OpenStreetMap queries through the Overpass API: https://wiki.openstreetmap.org/wiki/Overpass_API
// The public instances need no API key, see their usage policy (about 10 000 queries per day).
import { overlapsSwitzerland } from "./swiss";
import type { LonLat, MapFeature } from "./types";

/** Public instances tried in this order, the next one is used when one is down, overloaded or rate limiting. */
export const DEFAULT_OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
];

/**
 * Instances holding the data of one region only, with the test telling if a bounding box touches this region.
 * They are skipped for other areas, and their empty results are not trusted: the area could be out of their extract.
 */
const REGIONAL_INSTANCES: Record<string, (bbox: [LonLat, LonLat]) => boolean> = {
  "https://overpass.osm.ch/api/interpreter": overlapsSwitzerland,
};

export interface OverpassConfig {
  /** Full URLs of the interpreter endpoints, tried in order */
  apiUrls: string[];
  fetch?: typeof fetch;
}

/** `OVERPASS_API_URL` is one URL or several separated by commas. */
export function overpassConfigFromEnv(env: { OVERPASS_API_URL?: string }): OverpassConfig {
  const urls = (env.OVERPASS_API_URL ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  return { apiUrls: urls.length ? urls : DEFAULT_OVERPASS_URLS };
}

/** Ready-made tag filters for common needs when planning an outing. */
export const FEATURE_PRESETS = {
  drinking_water: ["amenity=drinking_water", "drinking_water=yes"],
  toilets: ["amenity=toilets"],
  shelter: ["amenity=shelter", "tourism=wilderness_hut"],
  mountain_hut: ["tourism=alpine_hut"],
  viewpoint: ["tourism=viewpoint"],
  peak: ["natural=peak"],
  mountain_pass: ["mountain_pass=yes", "natural=saddle"],
  waterfall: ["waterway=waterfall"],
  camp_site: ["tourism=camp_site"],
  picnic: ["tourism=picnic_site", "leisure=picnic_table"],
  food: ["amenity=restaurant|cafe|fast_food|pub|biergarten"],
  groceries: ["shop=supermarket|convenience|bakery"],
  accommodation: ["tourism=hotel|hostel|guest_house|alpine_hut"],
  bike_repair: ["amenity=bicycle_repair_station"],
  bike_shop: ["shop=bicycle"],
  bike_rental: ["amenity=bicycle_rental"],
  bike_parking: ["amenity=bicycle_parking"],
  charging_station: ["amenity=charging_station"],
  parking: ["amenity=parking"],
  public_transport: ["railway=station|halt|tram_stop", "highway=bus_stop", "aerialway=station"],
} as const;
export type FeaturePreset = keyof typeof FEATURE_PRESETS;
export const FEATURE_PRESET_NAMES = Object.keys(FEATURE_PRESETS) as [FeaturePreset, ...FeaturePreset[]];

/** OSM `route` values of waymarked route relations. */
export const OSM_ROUTE_KINDS = { hiking: "hiking|foot", cycling: "bicycle", mountain_biking: "mtb" } as const;
export type OsmRouteKind = keyof typeof OSM_ROUTE_KINDS;
export const OSM_ROUTE_KIND_NAMES = Object.keys(OSM_ROUTE_KINDS) as [OsmRouteKind, ...OsmRouteKind[]];

/** Where to search: a bounding box, a circle, or a corridor along a line. */
export type Area = { bbox: [LonLat, LonLat] } | { center: LonLat; radius: number } | { path: LonLat[]; radius: number };

/**
 * Turn a tag filter into Overpass QL: `key`, `key=value` or `key=value1|value2`.
 * Rejects anything that could escape the filter.
 */
export function tagFilter(tag: string): string {
  const match = /^([A-Za-z0-9_:.-]+)(?:=([^"\\[\];\n]+))?$/.exec(tag.trim());
  if (!match) throw new Error(`Invalid tag filter "${tag}": use "key", "key=value" or "key=value1|value2"`);
  const [, key, value] = match;
  if (value === undefined) return `["${key}"]`;
  if (!value.includes("|")) return `["${key}"="${value}"]`;
  const escaped = value.split("|").map((v) => v.trim().replace(/[.*+?^${}()]/g, "\\\\$&"));
  return `["${key}"~"^(${escaped.join("|")})$"]`;
}

const n = (value: number) => String(Math.round(value * 1e6) / 1e6);

function areaFilter(area: Area): string {
  if ("bbox" in area) {
    const [[lon1, lat1], [lon2, lat2]] = area.bbox;
    return `(${n(Math.min(lat1, lat2))},${n(Math.min(lon1, lon2))},${n(Math.max(lat1, lat2))},${n(Math.max(lon1, lon2))})`;
  }
  const points = "path" in area ? area.path : [area.center];
  return `(around:${Math.round(area.radius)},${points.map(([lon, lat]) => `${n(lat)},${n(lon)}`).join(",")})`;
}

/** Bounding box containing the area, used to clip the geometry returned for long routes. */
export function areaBbox(area: Area): [LonLat, LonLat] {
  if ("bbox" in area) return area.bbox;
  const points = "path" in area ? area.path : [area.center];
  const lats = points.map((p) => p[1]);
  const lons = points.map((p) => p[0]);
  const dLat = area.radius / 111_320;
  const dLon = dLat / Math.max(0.1, Math.cos((Math.max(...lats.map(Math.abs)) * Math.PI) / 180));
  return [
    [Math.min(...lons) - dLon, Math.min(...lats) - dLat],
    [Math.max(...lons) + dLon, Math.max(...lats) + dLat],
  ];
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  members?: { type: string; geometry?: ({ lat: number; lon: number } | null)[] }[];
}

/** Run the query on the first instance that answers. `bbox` is the area searched, to pick the regional instances. */
async function query(config: OverpassConfig, ql: string, bbox: [LonLat, LonLat]): Promise<OverpassElement[]> {
  let firstError: unknown;
  for (const apiUrl of config.apiUrls) {
    const inRegion = REGIONAL_INSTANCES[apiUrl];
    if (inRegion && !inRegion(bbox)) continue;
    try {
      const elements = await queryInstance(config, apiUrl, ql);
      if (elements.length || !inRegion) return elements;
    } catch (e) {
      firstError ??= e;
    }
  }
  // All failed: report the error of the preferred instance
  if (firstError) throw firstError;
  return [];
}

async function queryInstance(config: OverpassConfig, apiUrl: string, ql: string): Promise<OverpassElement[]> {
  let response: Response;
  try {
    response = await (config.fetch ?? fetch)(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
        Accept: "application/json",
        "User-Agent": "openroute-mcp (https://github.com/vemonet/openroute-mcp)",
      },
      body: `data=${encodeURIComponent(ql)}`,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    throw new Error(`Could not reach the Overpass API at ${apiUrl}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const text = await response.text();
  if ([429, 502, 503, 504].includes(response.status)) {
    throw new Error(`The Overpass API is busy or rate limiting (${response.status}), try again in a moment or search a smaller area`);
  }
  if (!response.ok)
    throw new Error(
      `Overpass API error ${response.status}: ${text
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 300)}`,
    );
  let data: { elements?: OverpassElement[]; remark?: string };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The Overpass API returned an invalid response");
  }
  // Timeouts and memory errors come back as a 200 with a remark
  if (data.remark && !data.elements?.length) throw new Error(`Overpass API: ${data.remark}. Try a smaller area.`);
  return data.elements ?? [];
}

// Tags telling what a feature is, most specific first
const KIND_KEYS = ["amenity", "tourism", "shop", "natural", "leisure", "railway", "aerialway", "highway", "waterway", "man_made", "historic"];
// Tags worth showing to the user and the model
const DETAIL_KEYS = [
  "ele",
  "description",
  "opening_hours",
  "website",
  "phone",
  "access",
  "fee",
  "capacity",
  "cuisine",
  "operator",
  "drinking_water",
  "wheelchair",
  "seasonal",
  "shelter_type",
  "reservation",
  "addr:street",
  "addr:housenumber",
  "addr:city",
];

const osmUrl = (element: OverpassElement) => `https://www.openstreetmap.org/${element.type}/${element.id}`;
const website = (tags: Record<string, string>) => {
  const url = tags.website ?? tags["contact:website"] ?? tags.url;
  return url && /^https?:\/\//.test(url) ? url : undefined;
};

function pick(tags: Record<string, string>, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.filter((k) => tags[k]).map((k) => [k, tags[k]!]));
}

function toPlace(element: OverpassElement): MapFeature | undefined {
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (lat === undefined || lon === undefined) return undefined;
  const tags = element.tags ?? {};
  const kindKey = KIND_KEYS.find((k) => tags[k]);
  const category = kindKey ? tags[kindKey]!.replaceAll("_", " ") : undefined;
  return {
    name: tags.name ?? tags["name:en"] ?? (category ? category[0]!.toUpperCase() + category.slice(1) : "Unnamed"),
    ...(category ? { category } : {}),
    point: [lon, lat],
    tags: pick(tags, DETAIL_KEYS),
    url: website(tags) ?? osmUrl(element),
  };
}

/** Find OSM features matching any of the tag filters in the area, nearest results are not sorted. */
export async function searchFeatures(config: OverpassConfig, area: Area, tags: string[], limit = 100): Promise<MapFeature[]> {
  if (!tags.length) throw new Error("Provide at least one category or tag filter");
  const where = areaFilter(area);
  const statements = tags.map((tag) => `nwr${tagFilter(tag)}${where};`).join("");
  const elements = await query(config, `[out:json][timeout:25];(${statements});out center tags ${limit};`, areaBbox(area));
  return elements.map(toPlace).filter((f): f is MapFeature => !!f);
}

/** Keep at most `max` points of a line, always keeping both ends. */
function thin(line: LonLat[], max: number): LonLat[] {
  if (line.length <= max) return line;
  const step = (line.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => line[Math.round(i * step)]!);
}

/**
 * Find waymarked routes (OSM route relations: hiking, cycling, mountain biking) crossing the area.
 * The geometry is clipped to the bounding box of the area, long-distance routes can span countries.
 */
export async function searchRoutes(config: OverpassConfig, area: Area, kind: OsmRouteKind, limit = 20): Promise<MapFeature[]> {
  const bbox = areaBbox(area);
  const clip = areaFilter({ bbox });
  const ql = `[out:json][timeout:25];relation["type"="route"]["route"~"^(${OSM_ROUTE_KINDS[kind]})$"]${areaFilter(area)};out geom${clip} ${limit};`;
  const elements = await query(config, ql, bbox);
  // Share a budget of points between routes to keep the response small
  const budget = Math.max(40, Math.floor(3000 / Math.max(1, elements.length)));
  return elements.map((element): MapFeature => {
    const tags = element.tags ?? {};
    const ways = (element.members ?? [])
      .filter((m) => m.type === "way" && m.geometry)
      .map((m) =>
        m.geometry!.filter((p): p is { lat: number; lon: number } => !!p).map((p) => [Math.round(p.lon * 1e5) / 1e5, Math.round(p.lat * 1e5) / 1e5] as LonLat),
      )
      .filter((line) => line.length > 1);
    const perWay = Math.max(2, Math.floor(budget / Math.max(1, ways.length)));
    const network = {
      iwn: "international",
      nwn: "national",
      rwn: "regional",
      lwn: "local",
      icn: "international",
      ncn: "national",
      rcn: "regional",
      lcn: "local",
    }[tags.network ?? ""];
    return {
      name: tags.name ?? tags.ref ?? `Route ${element.id}`,
      category: [network, tags.route === "mtb" ? "mountain bike route" : `${tags.route} route`].filter(Boolean).join(" "),
      lines: ways.map((line) => thin(line, perWay)),
      tags: pick(tags, ["ref", "distance", "ascent", "descent", "from", "to", "roundtrip", "operator", "osmc:symbol", "description", "website"]),
      url: website(tags) ?? osmUrl(element),
    };
  });
}

/** A few points spread along the part of a route inside the searched area, usable as waypoints. */
export function routeSamplePoints(feature: MapFeature, max = 6): LonLat[] {
  const points = (feature.lines ?? []).flat();
  return thin(points, max);
}
