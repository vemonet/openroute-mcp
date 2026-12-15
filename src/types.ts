// Types shared by the Worker (src/) and the map view (view/).

export const ROUTE_TYPES = [
  "driving-car",
  "driving-hgv",
  "cycling-regular",
  "cycling-road",
  "cycling-mountain",
  "cycling-electric",
  "foot-walking",
  "foot-hiking",
  "wheelchair",
] as const;
export type RouteType = (typeof ROUTE_TYPES)[number];

export const RANGE_TYPES = ["time", "distance"] as const;
export type RangeType = (typeof RANGE_TYPES)[number];

/** [longitude, latitude] */
export type LonLat = [number, number];
/** [longitude, latitude, elevation in metres (when available)] */
export type LonLatEle = [number, number, number?];

export const ROUTE_TOOL = "create_route_from_to";
export const MAP_RESOURCE_URI = "ui://openroute-mcp/map.html";

export interface LocationResult {
  rank: number;
  name: string;
  address: string;
  longitude: number;
  latitude: number;
  confidence: number;
  layer: string;
}

export interface RouteStep {
  instruction: string;
  name?: string;
  /** metres */
  distance: number;
  /** seconds */
  duration: number;
  /** Index in `coordinates` where the step starts */
  index: number;
}

/** `structuredContent` of the route tool, rendered by the map view. */
export interface RouteData {
  kind: "route";
  route_type: RouteType;
  /** Points the route was asked to go through: start, waypoints..., destination */
  stops: LonLat[];
  /** Index in `coordinates` of each stop, snapped to the route */
  stop_indexes: number[];
  coordinates: LonLatEle[];
  /** metres */
  distance: number;
  /** seconds */
  duration: number;
  /** metres, when elevation is available */
  ascent?: number;
  descent?: number;
  steps: RouteStep[];
}

export interface ReachableArea {
  /** Range value: seconds for time, metres for distance */
  value: number;
  /** Index of the starting point this area belongs to */
  group: number;
  center: LonLat;
  /** Outer ring and holes */
  polygon: LonLat[][];
  /** square metres, when returned by the API */
  area?: number;
}

/** `structuredContent` of the reachable area tool. */
export interface ReachableAreaData {
  kind: "reachable_area";
  route_type: RouteType;
  range_type: RangeType;
  areas: ReachableArea[];
}

export interface Poi {
  name: string;
  categories: string[];
  longitude: number;
  latitude: number;
  tags: Record<string, string>;
}

/** `structuredContent` of the POI search tool. */
export interface PoisData {
  kind: "pois";
  bbox: [LonLat, LonLat];
  pois: Poi[];
}


/** Anything that can be drawn on the map: a point, lines, or both. */
export interface MapFeature {
  name: string;
  /** Short text shown under the name, e.g. the kind of place */
  category?: string;
  point?: LonLat;
  /** One or more polylines, e.g. the ways of a hiking route */
  lines?: LonLat[][];
  /** Details shown in the popup */
  tags?: Record<string, string>;
  /** Link to more information */
  url?: string;
}

/** `structuredContent` of the tools returning places or trails: generic features drawn on the map. */
export interface FeaturesData {
  kind: "features";
  title: string;
  features: MapFeature[];
  /** Searched area, drawn as a dashed outline */
  bbox?: [LonLat, LonLat];
  /** Searched circle around a point, radius in metres */
  around?: { center: LonLat; radius: number };
  /** Route the features were searched along */
  route?: RouteData;
}

export type MapData = RouteData | ReachableAreaData | PoisData | FeaturesData;
