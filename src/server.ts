import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { formatDistance, formatDuration } from "./format";
import { routeToGpx } from "./gpx";
import { type OrsConfig, directions, geocodeReverse, geocodeSearch, isochrones, pois, withUserKey } from "./ors";
import {
  type Area,
  FEATURE_PRESETS,
  FEATURE_PRESET_NAMES,
  OSM_ROUTE_KIND_NAMES,
  type OverpassConfig,
  routeSamplePoints,
  searchFeatures,
  searchRoutes,
} from "./overpass";
import { type KnownTrail, isInSwitzerland, searchSwissTrails, swissLayer } from "./swiss";
import {
  type FeaturesData,
  type LocationResult,
  type LonLat,
  MAP_RESOURCE_URI,
  type MapFeature,
  RANGE_TYPES,
  ROUTE_TOOL,
  ROUTE_TYPES,
  type RouteData,
} from "./types";

export const SERVER_NAME = "openroute-mcp";
export const SERVER_VERSION = "1.0.0";

export interface ServerOptions {
  ors: OrsConfig;
  overpass: OverpassConfig;
  /** Self-contained HTML of the map view (view/dist/map.html) */
  mapHtml: string;
}

// Tile servers the map view is allowed to load images from
const TILE_DOMAINS = ["https://tile.openstreetmap.org", "https://*.tile.opentopomap.org", "https://*.tile-cyclosm.openstreetmap.fr"];
const MAP_UI_META = { ui: { csp: { resourceDomains: TILE_DOMAINS }, prefersBorder: true } };

const routeTypeSchema = z
  .enum(ROUTE_TYPES)
  .describe('Type of route, e.g. "driving-car", "cycling-mountain", "cycling-regular", "foot-hiking"');
const lonLatSchema = z.array(z.number()).length(2);
const apiKeySchema = z
  .string()
  .max(256)
  .optional()
  .describe(
    "Optional personal OpenRouteService API key, to use the user's own quota instead of the shared one. Only set it when the user gave you their key, never guess one, and never repeat it in your answers.",
  );
const READ_ONLY = { readOnlyHint: true, openWorldHint: true };

function toLonLat(value: number[], label: string): LonLat {
  const [lon, lat] = value as LonLat;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error(`Invalid ${label} [${lon}, ${lat}]: coordinates must be given as [longitude, latitude]`);
  }
  return [lon, lat];
}

const text = (value: string) => ({ type: "text" as const, text: value });

const locationsToFeatures = (title: string, results: LocationResult[]): FeaturesData => ({
  kind: "features",
  title,
  features: results.map((r) => ({
    name: `${r.rank}. ${r.name}`,
    category: r.layer,
    point: [r.longitude, r.latitude],
    ...(r.address ? { tags: { address: r.address } } : {}),
  })),
});

const trailName = (trail: KnownTrail) =>
  String(["name", "title", "chmobil_title", "label", "bezeichnung"].map((k) => trail.attributes[k]).find((v) => typeof v === "string" && v) ?? trail.layer);

/** Compact description of map features for the model, without geometry. */
function describeFeatures(features: MapFeature[]): string {
  return JSON.stringify(
    features.map((f) => ({
      name: f.name,
      ...(f.category ? { kind: f.category } : {}),
      ...(f.point ? { coordinates: f.point } : {}),
      ...(f.lines ? { sample_points: routeSamplePoints(f) } : {}),
      ...f.tags,
      ...(f.url ? { url: f.url } : {}),
    })),
  );
}

const areaSchema = {
  around_coordinates: lonLatSchema.optional().describe("Search around this point, given as [longitude, latitude]. Use with radius."),
  radius: z.number().positive().max(50_000).optional().describe("Search radius in metres around around_coordinates (default 2000)"),
  bounding_box_coordinates: z
    .array(lonLatSchema)
    .length(2)
    .optional()
    .describe("Alternatively, search in a bounding box given as [[min_lon, min_lat], [max_lon, max_lat]]"),
};

function toArea(args: { around_coordinates?: number[]; radius?: number; bounding_box_coordinates?: number[][] }): Area {
  if (args.around_coordinates) return { center: toLonLat(args.around_coordinates, "around_coordinates"), radius: args.radius ?? 2000 };
  if (args.bounding_box_coordinates) {
    return { bbox: args.bounding_box_coordinates.map((c, i) => toLonLat(c, `bounding box corner ${i + 1}`)) as [LonLat, LonLat] };
  }
  throw new Error("Provide either around_coordinates or bounding_box_coordinates");
}

const areaOutline = (area: Area): Pick<FeaturesData, "bbox" | "around"> =>
  "bbox" in area ? { bbox: area.bbox } : "center" in area ? { around: { center: area.center, radius: area.radius } } : {};

function featureTags(categories: (keyof typeof FEATURE_PRESETS)[] | undefined, tags: string[] | undefined): string[] {
  const all = [...(categories ?? []).flatMap((c) => FEATURE_PRESETS[c]), ...(tags ?? [])];
  if (!all.length) throw new Error("Provide at least one of categories or tags");
  return all;
}

/** Text summary of a route for the model: the full geometry only goes to the map view. */
export function describeRoute(route: RouteData): string {
  const lines = [
    `Route (${route.route_type}): ${formatDistance(route.distance)}, about ${formatDuration(route.duration)}` +
      (route.ascent !== undefined ? `, ${Math.round(route.ascent)} m ascent, ${Math.round(route.descent ?? 0)} m descent.` : "."),
    `Goes through: ${route.stops.map(([lon, lat]) => `[${lon}, ${lat}]`).join(" > ")}`,
  ];
  const elevations = route.coordinates.map((c) => c[2]).filter((e): e is number => e !== undefined);
  if (elevations.length) {
    lines.push(`Elevation: from ${Math.min(...elevations)} m to ${Math.max(...elevations)} m.`);
  }
  // Merge consecutive steps on the same way to keep the summary short
  const ways: { name: string; distance: number }[] = [];
  for (const step of route.steps) {
    if (!step.name) continue;
    const previous = ways.at(-1);
    if (previous?.name === step.name) previous.distance += step.distance;
    else ways.push({ name: step.name, distance: step.distance });
  }
  if (ways.length) {
    const main = ways.filter((w) => w.distance >= 100).slice(0, 40);
    lines.push(`Main ways followed: ${main.map((w) => `${w.name} (${formatDistance(w.distance)})`).join(", ")}`);
  }
  lines.push(
    "The route is displayed to the user on an interactive map where they can drag the stops, add waypoints, change the route type and download the GPX file. Summarize the route for the user, do not repeat coordinates.",
  );
  return lines.join("\n");
}

export function createServer({ ors, overpass, mapHtml }: ServerOptions): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, title: "OpenRoute MCP", version: SERVER_VERSION, websiteUrl: "https://github.com/vemonet/openroute-mcp" },
    {
      instructions:
        "Tools to help plan routes using https://openrouteservice.org, for activities such as hiking or mountain biking. " +
        "All coordinates are [longitude, latitude]. Resolve place names with search_location_coordinates before creating a route.",
    },
  );

  // --- Interactive map view (MCP Apps)

  registerAppResource(
    server,
    "Route map",
    MAP_RESOURCE_URI,
    { description: "Interactive map to view and edit routes, reachable areas and points of interest", mimeType: RESOURCE_MIME_TYPE, _meta: MAP_UI_META },
    async () => ({ contents: [{ uri: MAP_RESOURCE_URI, mimeType: RESOURCE_MIME_TYPE, text: mapHtml, _meta: MAP_UI_META }] }),
  );
  const mapToolMeta = { ui: { resourceUri: MAP_RESOURCE_URI } };

  // --- Geocoding

  registerAppTool(
    server,
    "search_location_coordinates",
    {
      title: "Search location coordinates",
      description: "Search for possible coordinates of a location (address or place name). Returns the best matches with coordinates, address and metadata.",
      inputSchema: z.object({ location: z.string().min(1).describe("Location string (address or place name)"), api_key: apiKeySchema }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ location, api_key }) => {
      const results = await geocodeSearch(withUserKey(ors, api_key), location);
      if (!results.length) throw new Error(`Could not geocode location: ${location}`);
      return { content: [text(JSON.stringify(results))], structuredContent: { ...locationsToFeatures(`Matches for "${location}"`, results), results } };
    },
  );

  registerAppTool(
    server,
    "get_coordinates_object",
    {
      title: "Reverse geocode coordinates",
      description: "Returns the closest objects with an address (places, streets, venues) around the given coordinates.",
      inputSchema: z.object({
        lon: z.number().min(-180).max(180).describe("Longitude of the location"),
        lat: z.number().min(-90).max(90).describe("Latitude of the location"),
        api_key: apiKeySchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ lon, lat, api_key }) => {
      const results = await geocodeReverse(withUserKey(ors, api_key), lon, lat);
      if (!results.length) throw new Error(`Could not reverse geocode location: [${lon}, ${lat}]`);
      const data = locationsToFeatures(`Places around ${lat.toFixed(5)}, ${lon.toFixed(5)}`, results);
      return { content: [text(JSON.stringify(results))], structuredContent: { ...data, around: { center: [lon, lat], radius: 0 }, results } };
    },
  );

  // --- Routing

  registerAppTool(
    server,
    ROUTE_TOOL,
    {
      title: "Create a route",
      description:
        "Create a route from a starting location to a destination, optionally through waypoints, and show it on an interactive map. " +
        "Returns the distance, duration, elevation gain and main ways followed.",
      inputSchema: z.object({
        route_type: routeTypeSchema,
        from_coordinates: lonLatSchema.describe("Starting location as [longitude, latitude]"),
        to_coordinates: lonLatSchema.describe("Destination location as [longitude, latitude]"),
        waypoints: z.array(lonLatSchema).max(48).optional().describe("Optional list of waypoints to go through, in order, as [[lon, lat], ...]"),
        include_gpx: z
          .boolean()
          .optional()
          .describe("Also return the full GPX file of the route. Only set it when the user asks for the GPX content and cannot use the map, it is large."),
        api_key: apiKeySchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ route_type, from_coordinates, to_coordinates, waypoints, include_gpx, api_key }) => {
      const stops = [
        toLonLat(from_coordinates, "from_coordinates"),
        ...(waypoints ?? []).map((w, i) => toLonLat(w, `waypoint ${i + 1}`)),
        toLonLat(to_coordinates, "to_coordinates"),
      ];
      const route = await directions(withUserKey(ors, api_key), route_type, stops);
      return {
        content: [
          text(describeRoute(route)),
          ...(include_gpx
            ? [{ type: "resource" as const, resource: { uri: `route:///${route_type}.gpx`, mimeType: "application/gpx+xml", text: routeToGpx(route) } }]
            : []),
        ],
        structuredContent: { ...route },
      };
    },
  );

  registerAppTool(
    server,
    "get_reachable_area",
    {
      title: "Get reachable area",
      description:
        "Compute the area that can be reached within a given time or distance from one or more starting points (isochrones), and show it on an interactive map.",
      inputSchema: z.object({
        coordinates_list: z.array(lonLatSchema).min(1).max(5).describe("1 or more starting points as [[lon, lat], ...]"),
        route_type: routeTypeSchema,
        range_type: z.enum(RANGE_TYPES).describe("Type of range: `time` (in seconds) or `distance` (in metres)"),
        area_range: z
          .array(z.number().positive())
          .min(1)
          .max(10)
          .default([600])
          .describe("Range values, in seconds for time and metres for distance. Several values give nested areas, e.g. [600, 1200]"),
        api_key: apiKeySchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ coordinates_list, route_type, range_type, area_range, api_key }) => {
      const locations = coordinates_list.map((c, i) => toLonLat(c, `coordinates ${i + 1}`));
      const data = await isochrones(withUserKey(ors, api_key), route_type, locations, range_type, area_range);
      if (!data.areas.length) throw new Error("No reachable area found for these coordinates");
      const lines = data.areas.map((a) => {
        const lons = a.polygon[0]!.map((p) => p[0]);
        const lats = a.polygon[0]!.map((p) => p[1]);
        const range = range_type === "time" ? formatDuration(a.value) : formatDistance(a.value);
        const area = a.area !== undefined ? `, ${(a.area / 1e6).toFixed(1)} km²` : "";
        return `- Within ${range} of [${a.center.join(", ")}]: bounding box [[${Math.min(...lons)}, ${Math.min(...lats)}], [${Math.max(...lons)}, ${Math.max(...lats)}]]${area}`;
      });
      return {
        content: [text(`Reachable areas (${route_type}), displayed to the user on an interactive map:\n${lines.join("\n")}`)],
        structuredContent: { ...data },
      };
    },
  );

  // --- Points of interest

  registerAppTool(
    server,
    "search_pois",
    {
      title: "Search points of interest",
      description: "Search for points of interest (POIs) in an area, and show them on an interactive map.",
      inputSchema: z.object({
        bounding_box_coordinates: z
          .array(lonLatSchema)
          .length(2)
          .describe("Coordinates defining a bounding box as [[min_lon, min_lat], [max_lon, max_lat]]"),
        filters_name: z.array(z.string()).optional().describe('Optional explicitly mentioned list of names to filter POIs, e.g. ["Gas station", "Restaurant"]'),
        api_key: apiKeySchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ bounding_box_coordinates, filters_name, api_key }) => {
      const bbox = bounding_box_coordinates.map((c, i) => toLonLat(c, `bounding box corner ${i + 1}`)) as [LonLat, LonLat];
      const data = await pois(withUserKey(ors, api_key), bbox, filters_name);
      return {
        content: [text(data.pois.length ? JSON.stringify(data.pois) : "No points of interest found in this area")],
        structuredContent: { ...data },
      };
    },
  );

  // --- Known routes

  registerAppTool(
    server,
    "search_known_routes",
    {
      title: "Search known routes",
      description:
        "Search for known hiking/cycling trails close to given start and end coordinates, to suggest waypoints going through known trails when creating a route. " +
        "Currently only works in Switzerland, using the Swiss geo API. Use search_osm_routes for other countries.",
      inputSchema: z.object({
        route_type: routeTypeSchema,
        from_coordinates: lonLatSchema.describe("Starting location as [longitude, latitude]"),
        to_coordinates: lonLatSchema.describe("Destination location as [longitude, latitude]"),
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ route_type, from_coordinates, to_coordinates }) => {
      const from = toLonLat(from_coordinates, "from_coordinates");
      const to = toLonLat(to_coordinates, "to_coordinates");
      if (!isInSwitzerland(from) || !isInSwitzerland(to)) {
        return { content: [text("Known route search is currently only available for locations in Switzerland. The provided coordinates are outside Switzerland.")] };
      }
      const layer = swissLayer(route_type);
      if (!layer) {
        return { content: [text(`No known route data available for route type '${route_type}'. This search supports hiking trails and cycling routes.`)] };
      }
      const [start, end] = await Promise.all([searchSwissTrails(from, layer, ors.fetch), searchSwissTrails(to, layer, ors.fetch)]);
      // The model gets a few sample points per trail, the map gets the geometry
      const forModel = (trails: KnownTrail[]) => JSON.stringify(trails.map(({ lines: _lines, ...trail }) => trail));
      const toFeatures = (trails: KnownTrail[], where: string): MapFeature[] =>
        trails.map((trail) => ({ name: trailName(trail), category: `Trail near ${where}`, lines: trail.lines }));
      const data: FeaturesData = {
        kind: "features",
        title: "Known trails",
        features: [
          { name: "Start", point: from },
          { name: "Destination", point: to },
          ...toFeatures(start, "start"),
          ...toFeatures(end, "destination"),
        ],
      };
      return {
        content: [
          text(
            `Found ${start.length} trails near start and ${end.length} trails near end.\n\n` +
              `Start trails:\n${forModel(start)}\n\nEnd trails:\n${forModel(end)}\n\n` +
              `Use the sample points of relevant trails as waypoints when calling ${ROUTE_TOOL}.`,
          ),
        ],
        structuredContent: { ...data },
      };
    },
  );

  // --- OpenStreetMap features (Overpass API)

  const featureFilters = {
    categories: z.array(z.enum(FEATURE_PRESET_NAMES)).optional().describe("Kinds of places to look for"),
    tags: z
      .array(z.string())
      .optional()
      .describe('Additional OpenStreetMap tag filters, as "key", "key=value" or "key=value1|value2", e.g. ["natural=spring", "historic=castle|ruins"]'),
  };

  registerAppTool(
    server,
    "search_osm_features",
    {
      title: "Search OpenStreetMap features",
      description:
        "Search OpenStreetMap for places useful when planning an outing: drinking water, toilets, shelters, mountain huts, viewpoints, peaks, " +
        "camp sites, food, bike repair stations, charging stations, public transport stops, or any OSM tag. " +
        "Searches around a point or in a bounding box, and shows the results on an interactive map.",
      inputSchema: z.object({ ...featureFilters, ...areaSchema }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async (args) => {
      const area = toArea(args);
      const features = await searchFeatures(overpass, area, featureTags(args.categories, args.tags));
      const data: FeaturesData = { kind: "features", title: "OpenStreetMap features", features, ...areaOutline(area) };
      return {
        content: [text(features.length ? describeFeatures(features) : "No matching features found in this area")],
        structuredContent: { ...data },
      };
    },
  );

  registerAppTool(
    server,
    "search_osm_routes",
    {
      title: "Search waymarked routes",
      description:
        "Search OpenStreetMap for waymarked hiking, cycling or mountain biking routes crossing an area, worldwide. " +
        `Returns their name, network, length and a few points along each route, usable as waypoints with ${ROUTE_TOOL}, and shows them on an interactive map.`,
      inputSchema: z.object({
        kind: z.enum(OSM_ROUTE_KIND_NAMES).describe("Kind of routes to look for"),
        ...areaSchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async (args) => {
      const area = toArea(args);
      const features = await searchRoutes(overpass, area, args.kind);
      const data: FeaturesData = { kind: "features", title: `Waymarked ${args.kind.replace("_", " ")} routes`, features, ...areaOutline(area) };
      return {
        content: [
          text(
            features.length
              ? `${describeFeatures(features)}\n\nThe sample points lie on each route inside the searched area, they are not necessarily in travel order.`
              : "No waymarked routes found in this area",
          ),
        ],
        structuredContent: { ...data },
      };
    },
  );

  registerAppTool(
    server,
    "search_along_route",
    {
      title: "Search along a route",
      description:
        "Compute a route, then search OpenStreetMap for places close to it: for example drinking water, shelters or bike repair stations along a ride. " +
        "Shows the route and the places on an interactive map.",
      inputSchema: z.object({
        route_type: routeTypeSchema,
        from_coordinates: lonLatSchema.describe("Starting location as [longitude, latitude]"),
        to_coordinates: lonLatSchema.describe("Destination location as [longitude, latitude]"),
        waypoints: z.array(lonLatSchema).max(48).optional().describe("Optional list of waypoints to go through, in order, as [[lon, lat], ...]"),
        ...featureFilters,
        distance: z.number().positive().max(5000).default(300).describe("Maximum distance from the route in metres"),
        api_key: apiKeySchema,
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async (args) => {
      const tags = featureTags(args.categories, args.tags);
      const stops = [
        toLonLat(args.from_coordinates, "from_coordinates"),
        ...(args.waypoints ?? []).map((w, i) => toLonLat(w, `waypoint ${i + 1}`)),
        toLonLat(args.to_coordinates, "to_coordinates"),
      ];
      const route = await directions(withUserKey(ors, args.api_key), args.route_type, stops);
      // A corridor around about 100 points of the route is precise enough
      const stride = Math.max(1, Math.ceil(route.coordinates.length / 100));
      const path = route.coordinates.filter((_, i) => i % stride === 0 || i === route.coordinates.length - 1).map(([lon, lat]) => [lon, lat] as LonLat);
      const features = await searchFeatures(overpass, { path, radius: args.distance }, tags);
      const data: FeaturesData = { kind: "features", title: `Within ${args.distance} m of the route`, features, route };
      return {
        content: [
          text(
            `Route (${route.route_type}): ${formatDistance(route.distance)}, about ${formatDuration(route.duration)}.\n` +
              (features.length ? `Places within ${args.distance} m of the route:\n${describeFeatures(features)}` : `No matching places within ${args.distance} m of the route`),
          ),
        ],
        structuredContent: { ...data },
      };
    },
  );

  // --- Prompts

  const promptArgs = z.object({ from_location: z.string(), to_location: z.string() });
  const routePrompt = (activity: string) => (args: z.infer<typeof promptArgs>) => ({
    messages: [
      {
        role: "user" as const,
        content: text(
          `Create a ${activity} route from ${args.from_location} to ${args.to_location}, try to go through known pleasant trails, and pass by interesting points of interest on the way`,
        ),
      },
    ],
  });
  server.registerPrompt(
    "scenic_hiking_route",
    { title: "Scenic hiking route", description: "Create a scenic hiking route", argsSchema: promptArgs },
    routePrompt("hiking"),
  );
  server.registerPrompt(
    "scenic_biking_route",
    { title: "Mountain biking route", description: "Create a scenic mountain biking route", argsSchema: promptArgs },
    routePrompt("mountain biking"),
  );

  return server;
}
