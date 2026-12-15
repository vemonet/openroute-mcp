// Official hiking/cycling trails from the Swiss Confederation geo API: https://api3.geo.admin.ch
import type { OsmRouteKind } from "./overpass";
import type { LonLat, MapFeature } from "./types";

const LAYERS: Record<OsmRouteKind, { id: string; category: string }> = {
  hiking: { id: "ch.swisstopo.swisstlm3d-wanderwege", category: "Swiss hiking trail" },
  cycling: { id: "ch.astra.veloland", category: "Swiss cycling route" },
  mountain_biking: { id: "ch.astra.mountainbikeland", category: "Swiss mountain bike route" },
};

/** True when the bounding box overlaps the approximate bounding box of Switzerland. */
export const overlapsSwitzerland = ([[west, south], [east, north]]: [LonLat, LonLat]) => east >= 5.96 && west <= 10.49 && north >= 45.82 && south <= 47.81;

/** Polylines of a (Multi)LineString, thinned to at most `max` points each. */
export function geometryLines(geometry: { type: string; coordinates: unknown } | undefined, max = 200): LonLat[][] {
  if (!geometry) return [];
  const lines =
    geometry.type === "LineString" ? [geometry.coordinates as number[][]] : geometry.type === "MultiLineString" ? (geometry.coordinates as number[][][]) : [];
  return lines.map((line) => {
    const stride = Math.max(1, Math.ceil(line.length / max));
    const kept = line.filter((_, i) => i % stride === 0 || i === line.length - 1);
    return kept.map(([lon, lat]) => [Math.round(lon! * 1e5) / 1e5, Math.round(lat! * 1e5) / 1e5] as LonLat);
  });
}

interface IdentifyResponse {
  results?: {
    layerName?: string;
    properties?: Record<string, unknown>;
    attributes?: Record<string, unknown>;
    geometry?: { type: string; coordinates: unknown };
  }[];
}

/** Find official Swiss trails crossing the bounding box, in the same format as the OpenStreetMap routes. */
export async function searchSwissTrails(bbox: [LonLat, LonLat], kind: OsmRouteKind, fetcher: typeof fetch = fetch, limit = 20): Promise<MapFeature[]> {
  const layer = LAYERS[kind];
  const extent = bbox.flat().join(",");
  const url = new URL("https://api3.geo.admin.ch/rest/services/all/MapServer/identify");
  url.search = new URLSearchParams({
    geometry: extent,
    geometryFormat: "geojson",
    geometryType: "esriGeometryEnvelope",
    sr: "4326",
    layers: `all:${layer.id}`,
    tolerance: "0",
    mapExtent: extent,
    imageDisplay: "600,400,96",
  }).toString();
  const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Swiss geo API error ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const data = (await response.json()) as IdentifyResponse;
  const results = (data.results ?? []).slice(0, limit);
  // Share a budget of points between trails to keep the response small
  const perLine = Math.max(20, Math.floor(2000 / Math.max(1, results.length)));
  return results.map((r): MapFeature => {
    const attributes = r.properties ?? r.attributes ?? {};
    // Cycling routes have a title and number, hiking trail segments only a numeric id
    const title = [attributes.chmobil_title, attributes.label].find((v): v is string => typeof v === "string" && v !== "");
    const ref = attributes.chmobil_route_number;
    return {
      name: title ?? r.layerName ?? layer.category,
      category: layer.category,
      lines: geometryLines(r.geometry, perLine),
      ...(typeof ref === "number" || typeof ref === "string" ? { tags: { ref: String(ref) } } : {}),
    };
  });
}
