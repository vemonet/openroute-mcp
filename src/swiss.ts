// Known hiking/cycling trails from the Swiss Confederation geo API: https://api3.geo.admin.ch
import type { LonLat, RouteType } from "./types";

const LAYERS: Partial<Record<RouteType, string>> = {
  "foot-walking": "ch.swisstopo.swisstlm3d-wanderwege",
  "foot-hiking": "ch.swisstopo.swisstlm3d-wanderwege",
  "cycling-regular": "ch.astra.veloland",
  "cycling-road": "ch.astra.veloland",
  "cycling-electric": "ch.astra.veloland",
  "cycling-mountain": "ch.astra.mountainbikeland",
};

export const swissLayer = (routeType: RouteType) => LAYERS[routeType];

/** Approximate bounding box of Switzerland. */
export const isInSwitzerland = ([lon, lat]: LonLat) => lon >= 5.96 && lon <= 10.49 && lat >= 45.82 && lat <= 47.81;

export interface KnownTrail {
  layer: string;
  attributes: Record<string, unknown>;
  /** A few [lon, lat] points sampled along the trail, usable as waypoints */
  sample_points: LonLat[];
  /** Geometry of the trail around the searched point, for the map */
  lines: LonLat[][];
}

/** Polylines of a (Multi)LineString, thinned to at most `max` points each. */
export function geometryLines(geometry: { type: string; coordinates: unknown } | undefined, max = 200): LonLat[][] {
  if (!geometry) return [];
  const lines =
    geometry.type === "LineString"
      ? [geometry.coordinates as number[][]]
      : geometry.type === "MultiLineString"
        ? (geometry.coordinates as number[][][])
        : [];
  return lines.map((line) => {
    const stride = Math.max(1, Math.ceil(line.length / max));
    const kept = line.filter((_, i) => i % stride === 0 || i === line.length - 1);
    return kept.map(([lon, lat]) => [Math.round(lon! * 1e5) / 1e5, Math.round(lat! * 1e5) / 1e5] as LonLat);
  });
}

interface IdentifyResponse {
  results?: {
    layerName?: string;
    layerBodId?: string;
    properties?: Record<string, unknown>;
    attributes?: Record<string, unknown>;
    geometry?: { type: string; coordinates: unknown };
  }[];
}

/** Evenly sample up to `max` points along a (Multi)LineString. */
export function samplePoints(geometry: { type: string; coordinates: unknown } | undefined, max = 8): LonLat[] {
  if (!geometry) return [];
  let points: number[][] = [];
  if (geometry.type === "LineString") points = geometry.coordinates as number[][];
  else if (geometry.type === "MultiLineString") points = (geometry.coordinates as number[][][]).flat();
  else if (geometry.type === "Point") points = [geometry.coordinates as number[]];
  if (points.length <= max) return points.map(([lon, lat]) => [lon!, lat!]);
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => {
    const [lon, lat] = points[Math.round(i * step)]!;
    return [Math.round(lon! * 1e5) / 1e5, Math.round(lat! * 1e5) / 1e5];
  });
}

/** Find known trails within about 500 m of a coordinate. */
export async function searchSwissTrails([lon, lat]: LonLat, layer: string, fetcher: typeof fetch = fetch): Promise<KnownTrail[]> {
  const delta = 0.02; // about 2 km
  const url = new URL("https://api3.geo.admin.ch/rest/services/all/MapServer/identify");
  url.search = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryFormat: "geojson",
    geometryType: "esriGeometryPoint",
    sr: "4326",
    layers: `all:${layer}`,
    tolerance: "500",
    mapExtent: `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`,
    imageDisplay: "600,400,96",
  }).toString();
  const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Swiss geo API error ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const data = (await response.json()) as IdentifyResponse;
  return (data.results ?? []).slice(0, 15).map((r) => ({
    layer: r.layerName ?? r.layerBodId ?? layer,
    attributes: r.properties ?? r.attributes ?? {},
    sample_points: samplePoints(r.geometry),
    lines: geometryLines(r.geometry),
  }));
}
