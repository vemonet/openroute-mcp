import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { version } from "../package.json";
import { formatDistance, formatDuration } from "./format";
import iconSvg from "./icon.svg?raw";
import { routeToGpx } from "./gpx";
import { type OrsConfig, directions, geocodeReverse, geocodeSearch, isochrones, pois } from "./ors";
import {
  type Area,
  FEATURE_PRESETS,
  FEATURE_PRESET_NAMES,
  OSM_ROUTE_KIND_NAMES,
  type OverpassConfig,
  areaBbox,
  routeSamplePoints,
  searchFeatures,
  searchRoutes,
} from "./overpass";
import { overlapsSwitzerland, searchSwissTrails } from "./swiss";
import { getWeather } from "./weather";
import { type LonLat, MAP_RESOURCE_URI, MAP_TOOL, type MapFeature, type MapViewData, RANGE_TYPES, ROUTE_TOOL, ROUTE_TYPES, type RouteData } from "./types";

export const SERVER_NAME = "openroute-mcp";
// Single source for the version: package.json, bumped by `npm version`
export const SERVER_VERSION = version;

export interface ServerOptions {
  ors: OrsConfig;
  overpass: OverpassConfig;
  /** Self-contained HTML of the map view (view/dist/map.html) */
  mapHtml: string;
}

// Tile servers the map view is allowed to load images from
const TILE_DOMAINS = ["https://tile.openstreetmap.org", "https://*.tile.opentopomap.org", "https://*.tile-cyclosm.openstreetmap.fr"];
const MAP_UI_META = { ui: { csp: { resourceDomains: TILE_DOMAINS }, prefersBorder: true } };

const routeTypeSchema = z.enum(ROUTE_TYPES).describe('Type of route, e.g. "driving-car", "cycling-mountain", "cycling-regular", "foot-hiking"');
const lonLatSchema = z.array(z.number()).length(2);
// Every tool only reads public data from external services. Hints are all explicit, some clients require it.
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

// Logo shown by clients next to the server name, inlined so that it does not depend on where the server is deployed
const ICONS = [{ src: `data:image/svg+xml;base64,${btoa(iconSvg)}`, mimeType: "image/svg+xml", sizes: ["any"] }];

function toLonLat(value: number[], label: string): LonLat {
  const [lon, lat] = value as LonLat;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new Error(`Invalid ${label} [${lon}, ${lat}]: coordinates must be given as [longitude, latitude]`);
  }
  return [lon, lat];
}

const text = (value: string) => ({ type: "text" as const, text: value });

/** Result of a data tool: one compact object, readable by the model and reusable as is in the arguments of the map tool. */
const result = (data: Record<string, unknown>, extra: { type: "resource"; resource: { uri: string; mimeType: string; text: string } }[] = []) => ({
  content: [text(JSON.stringify(data)), ...extra],
  structuredContent: data,
});

const areaSchema = {
  around_coordinates: lonLatSchema.optional().describe("Search around this point, given as [longitude, latitude]. Use with radius."),
  radius: z.number().positive().max(50_000).optional().describe("Search radius in metres around around_coordinates (default 2000)"),
  bounding_box_coordinates: z
    .array(lonLatSchema)
    .length(2)
    .optional()
    .describe("Alternatively, search in a bounding box given as [[min_lon, min_lat], [max_lon, max_lat]]"),
};

function toArea(args: AreaArgs): Area {
  if (args.around_coordinates) return { center: toLonLat(args.around_coordinates, "around_coordinates"), radius: args.radius ?? 2000 };
  if (args.bounding_box_coordinates) {
    return { bbox: args.bounding_box_coordinates.map((c, i) => toLonLat(c, `bounding box corner ${i + 1}`)) as [LonLat, LonLat] };
  }
  throw new Error("Provide either around_coordinates or bounding_box_coordinates");
}

type AreaArgs = { around_coordinates?: number[]; radius?: number; bounding_box_coordinates?: number[][] };

const featureFilters = {
  categories: z.array(z.enum(FEATURE_PRESET_NAMES)).optional().describe("Kinds of places to look for"),
  tags: z
    .array(z.string())
    .optional()
    .describe('Additional OpenStreetMap tag filters, as "key", "key=value" or "key=value1|value2", e.g. ["natural=spring", "historic=castle|ruins"]'),
};

// Places drawn as markers. Loose: whole objects returned by the search tools can be passed, extra fields are ignored
const placesSchema = z
  .array(
    z.looseObject({
      name: z.string(),
      point: lonLatSchema.describe("[longitude, latitude]"),
      category: z.string().optional().describe('Kind of place, sets the colour and icon of the marker, e.g. "restaurant", "alpine hut", "drinking water"'),
      tags: z.record(z.string(), z.string()).optional().describe("Details shown in the popup"),
      url: z.string().optional(),
    }),
  )
  .max(300);

const toPlaces = (places: z.infer<typeof placesSchema> | undefined): MapFeature[] =>
  (places ?? []).map((p) => ({
    name: p.name,
    point: toLonLat(p.point, `place ${p.name}`),
    ...(p.category ? { category: p.category } : {}),
    ...(p.tags ? { tags: p.tags } : {}),
    ...(p.url ? { url: p.url } : {}),
  }));

const routeArgs = {
  route_type: routeTypeSchema,
  from_coordinates: lonLatSchema.describe("Starting location as [longitude, latitude]"),
  to_coordinates: lonLatSchema.describe("Destination location as [longitude, latitude]"),
  waypoints: z.array(lonLatSchema).max(48).optional().describe("Optional list of waypoints to go through, in order, as [[lon, lat], ...]"),
};

const toStops = (args: { from_coordinates: number[]; to_coordinates: number[]; waypoints?: number[][] }): LonLat[] => [
  toLonLat(args.from_coordinates, "from_coordinates"),
  ...(args.waypoints ?? []).map((w, i) => toLonLat(w, `waypoint ${i + 1}`)),
  toLonLat(args.to_coordinates, "to_coordinates"),
];

function featureTags(categories: (keyof typeof FEATURE_PRESETS)[] | undefined, tags: string[] | undefined): string[] {
  const all = [...(categories ?? []).flatMap((c) => FEATURE_PRESETS[c]), ...(tags ?? [])];
  if (!all.length) throw new Error("Provide at least one of categories or tags");
  return all;
}

/** What the model gets about a route: `route_type` and `stops` to reuse it, and figures to describe it. The geometry only goes to the map view. */
export function routeSummary(route: RouteData) {
  const elevations = route.coordinates.map((c) => c[2]).filter((e): e is number => e !== undefined);
  // Merge consecutive steps on the same way to keep the summary short
  const ways: { name: string; distance: number }[] = [];
  for (const step of route.steps) {
    if (!step.name) continue;
    const previous = ways.at(-1);
    if (previous?.name === step.name) previous.distance += step.distance;
    else ways.push({ name: step.name, distance: step.distance });
  }
  return {
    route_type: route.route_type,
    stops: route.stops,
    distance: formatDistance(route.distance),
    duration: formatDuration(route.duration),
    ...(route.ascent !== undefined ? { ascent_m: Math.round(route.ascent), descent_m: Math.round(route.descent ?? 0) } : {}),
    ...(elevations.length ? { lowest_m: Math.min(...elevations), highest_m: Math.max(...elevations) } : {}),
    main_ways: ways
      .filter((w) => w.distance >= 100)
      .slice(0, 40)
      .map((w) => `${w.name} (${formatDistance(w.distance)})`),
  };
}

export function createServer({ ors, overpass, mapHtml }: ServerOptions): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, title: "OpenRoute MCP", version: SERVER_VERSION, websiteUrl: "https://github.com/vemonet/openroute-mcp", icons: ICONS },
    {
      instructions:
        "Tools to help plan routes using openrouteservice, for activities such as hiking or mountain biking. " +
        "All coordinates are [longitude, latitude]. Resolve place names with search_location_coordinates before creating a route. " +
        `The search tools only return data. ${ROUTE_TOOL} and get_reachable_area show their result on an interactive map, and ${ROUTE_TOOL} can show places next to the route. To show places without a route, call ${MAP_TOOL} once with the ones worth showing.`,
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

  // No map for geocoding: agents call these tools many times to resolve places, a map per call clutters the conversation
  server.registerTool(
    "search_location_coordinates",
    {
      title: "Search location coordinates",
      description: "Search for possible coordinates of a location (address or place name). Returns the best matches with coordinates, address and metadata.",
      inputSchema: z.object({ location: z.string().min(1).describe("Location string (address or place name)") }),
      annotations: READ_ONLY,
    },
    async ({ location }) => {
      const results = await geocodeSearch(ors, location);
      if (!results.length) throw new Error(`Could not geocode location: ${location}`);
      return { content: [text(JSON.stringify(results))], structuredContent: { results } };
    },
  );

  server.registerTool(
    "get_coordinates_object",
    {
      title: "Reverse geocode coordinates",
      description: "Returns the closest objects with an address (places, streets, venues) around the given coordinates.",
      inputSchema: z.object({
        lon: z.number().min(-180).max(180).describe("Longitude of the location"),
        lat: z.number().min(-90).max(90).describe("Latitude of the location"),
      }),
      annotations: READ_ONLY,
    },
    async ({ lon, lat }) => {
      const results = await geocodeReverse(ors, lon, lat);
      if (!results.length) throw new Error(`Could not reverse geocode location: [${lon}, ${lat}]`);
      return { content: [text(JSON.stringify(results))], structuredContent: { results } };
    },
  );

  // --- Weather

  // Plain data, no map: the model compares the forecast of several places and reports it in its answer
  server.registerTool(
    "get_weather_forecast",
    {
      title: "Weather forecast",
      description:
        "Current weather and daily forecast (conditions, temperatures in degrees Celsius, precipitation in mm, wind in km/h, sunrise and sunset in local time) at one or more locations, from Open-Meteo. " +
        "Use it to check the conditions at the start, the end and the high points of a route. Forecasts are for the elevation of the model grid cell, given in the results, which can differ from a summit.",
      inputSchema: z.object({
        locations: z.array(lonLatSchema).min(1).max(20).describe("Locations to get the weather for, each given as [longitude, latitude]"),
        days: z.number().int().min(1).max(16).optional().describe("Number of days to forecast, starting today (default 3)"),
      }),
      annotations: READ_ONLY,
    },
    async ({ locations, days }) => {
      const results = await getWeather(
        locations.map((c, i) => toLonLat(c, `location ${i + 1}`)),
        days ?? 3,
        ors.fetch,
      );
      return { content: [text(JSON.stringify(results))], structuredContent: { results } };
    },
  );

  // --- Routing: shown on the map

  registerAppTool(
    server,
    ROUTE_TOOL,
    {
      title: "Create a route",
      description:
        "Create a route from a starting location to a destination, optionally through waypoints, and show it on an interactive map. " +
        "Returns the distance, duration, elevation gain and main ways followed. " +
        "The map can also show places next to the route: pass them in `places` (e.g. results of the search tools), " +
        "or set `search_along` to find places close to the route, for example drinking water or shelters along a ride.",
      inputSchema: z.object({
        ...routeArgs,
        places: placesSchema
          .optional()
          .describe("Places to show on the map with the route: results of the search tools, a selection of them, or any named point"),
        search_along: z
          .object({
            ...featureFilters,
            distance: z.number().positive().max(5000).default(300).describe("Maximum distance from the route in metres"),
          })
          .optional()
          .describe("Also search OpenStreetMap for places close to the route, and show them on the map"),
        include_gpx: z
          .boolean()
          .optional()
          .describe("Also return the full GPX file of the route. Only set it when the user asks for the GPX content and cannot use the map, it is large."),
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async (args) => {
      const along = args.search_along;
      // Check the filters before spending a routing request
      const tags = along ? featureTags(along.categories, along.tags) : undefined;
      const places = toPlaces(args.places);
      const route = await directions(ors, args.route_type, toStops(args));
      let found: MapFeature[] | undefined;
      if (along && tags) {
        // A corridor around about 100 points of the route is precise enough
        const stride = Math.max(1, Math.ceil(route.coordinates.length / 100));
        const path = route.coordinates.filter((_, i) => i % stride === 0 || i === route.coordinates.length - 1).map(([lon, lat]) => [lon, lat] as LonLat);
        found = await searchFeatures(overpass, { path, radius: along.distance }, tags);
      }
      const data: MapViewData = {
        kind: "map",
        ...(found ? { title: `Within ${along!.distance} m of the route` } : {}),
        routes: [route],
        areas: [],
        features: [...places, ...(found ?? [])],
      };
      return {
        content: [
          text(JSON.stringify({ route: routeSummary(route), ...(found ? { places_along: found } : {}) })),
          text(
            "The route is displayed to the user on an interactive map" +
              (data.features.length ? ` with ${data.features.length} places` : "") +
              ", where they can drag the stops, add waypoints, change the route type and download the GPX file. Summarize the route for the user, do not repeat coordinates.",
          ),
          ...(args.include_gpx
            ? [{ type: "resource" as const, resource: { uri: `route:///${route.route_type}.gpx`, mimeType: "application/gpx+xml", text: routeToGpx(route) } }]
            : []),
        ],
        structuredContent: { ...data },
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
      }),
      annotations: READ_ONLY,
      _meta: mapToolMeta,
    },
    async ({ coordinates_list, route_type, range_type, area_range }) => {
      const centers = coordinates_list.map((c, i) => toLonLat(c, `coordinates ${i + 1}`));
      const area = await isochrones(ors, route_type, centers, range_type, area_range);
      if (!area.areas.length) throw new Error("No reachable area found for these coordinates");
      const areas = area.areas.map((a) => {
        const lons = a.polygon[0]!.map((p) => p[0]);
        const lats = a.polygon[0]!.map((p) => p[1]);
        return {
          center: a.center,
          within: range_type === "time" ? formatDuration(a.value) : formatDistance(a.value),
          bounding_box: [
            [Math.min(...lons), Math.min(...lats)],
            [Math.max(...lons), Math.max(...lats)],
          ],
          ...(a.area !== undefined ? { area_km2: Math.round(a.area / 1e5) / 10 } : {}),
        };
      });
      const data: MapViewData = { kind: "map", routes: [], areas: [area], features: [] };
      return {
        content: [text(JSON.stringify({ route_type, areas })), text("The reachable areas are displayed to the user on an interactive map.")],
        structuredContent: { ...data },
      };
    },
  );

  // --- Searches: data only, agents call them repeatedly and pick what is worth showing

  server.registerTool(
    "search_pois",
    {
      title: "Search points of interest",
      description: `Search for points of interest (POIs) in an area. Returns \`places\`, that can be passed to ${MAP_TOOL} or ${ROUTE_TOOL} to show them on a map.`,
      inputSchema: z.object({
        bounding_box_coordinates: z.array(lonLatSchema).length(2).describe("Coordinates defining a bounding box as [[min_lon, min_lat], [max_lon, max_lat]]"),
        filters_name: z.array(z.string()).optional().describe('Optional explicitly mentioned list of names to filter POIs, e.g. ["Gas station", "Restaurant"]'),
      }),
      annotations: READ_ONLY,
    },
    async ({ bounding_box_coordinates, filters_name }) => {
      const bbox = bounding_box_coordinates.map((c, i) => toLonLat(c, `bounding box corner ${i + 1}`)) as [LonLat, LonLat];
      return result({ places: await pois(ors, bbox, filters_name) });
    },
  );

  server.registerTool(
    "search_osm_features",
    {
      title: "Search OpenStreetMap features",
      description:
        "Search OpenStreetMap for places useful when planning an outing: drinking water, toilets, shelters, mountain huts, viewpoints, peaks, " +
        "camp sites, food, bike repair stations, charging stations, public transport stops, or any OSM tag. " +
        `Searches around a point or in a bounding box. Returns \`places\`, that can be passed to ${MAP_TOOL} or ${ROUTE_TOOL} to show them on a map.`,
      inputSchema: z.object({ ...featureFilters, ...areaSchema }),
      annotations: READ_ONLY,
    },
    async (args) => result({ places: await searchFeatures(overpass, toArea(args), featureTags(args.categories, args.tags)) }),
  );

  // Known routes: waymarked routes from OpenStreetMap, plus the official trail network in Switzerland
  server.registerTool(
    "search_known_routes",
    {
      title: "Search known routes",
      description:
        "Search for known waymarked hiking, cycling or mountain biking routes crossing an area, to suggest waypoints going through known trails when creating a route. " +
        "Uses OpenStreetMap worldwide, plus the official trail network in Switzerland. " +
        `Returns their name, network, length and a few points along each route, usable as waypoints with ${ROUTE_TOOL}.`,
      inputSchema: z.object({ kind: z.enum(OSM_ROUTE_KIND_NAMES).describe("Kind of routes to look for"), ...areaSchema }),
      annotations: READ_ONLY,
    },
    async (args) => {
      const area = toArea(args);
      const bbox = areaBbox(area);
      // Query both sources at once, one failing (e.g. Overpass rate limit) does not hide the results of the other
      const [osm, swiss] = await Promise.allSettled([
        searchRoutes(overpass, area, args.kind),
        overlapsSwitzerland(bbox) ? searchSwissTrails(bbox, args.kind, ors.fetch) : [],
      ]);
      const features = [...(osm.status === "fulfilled" ? osm.value : []), ...(swiss.status === "fulfilled" ? swiss.value : [])];
      const failed = [osm, swiss].filter((r) => r.status === "rejected");
      if (!features.length && failed[0]) throw failed[0].reason;
      return result({
        // The geometry is left out, a few points of each trail are enough to route along it
        trails: features.map((trail) => {
          const { lines: _lines, ...rest } = trail;
          return { ...rest, sample_points: routeSamplePoints(trail) };
        }),
        ...(features.length ? { note: "The sample points lie on each route around the searched area, they are not necessarily in travel order." } : {}),
        ...(failed.length
          ? { warnings: failed.map((r) => `A source could not be queried: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`) }
          : {}),
      });
    },
  );

  // --- Map of places: no request to any service, it only draws what it is given

  registerAppTool(
    server,
    MAP_TOOL,
    {
      title: "Show places on the map",
      description:
        "Display places as markers on an interactive map for the user. The search tools only return data: call this tool with the places worth showing, " +
        `once you know them. To show places together with a route, pass them to ${ROUTE_TOOL} instead.`,
      inputSchema: z.object({
        places: placesSchema.min(1).describe("Places to show: the `places` returned by the search tools, a selection of them, or any named point"),
        title: z.string().max(80).optional().describe("Short title of the list of places"),
      }),
      annotations: { ...READ_ONLY, openWorldHint: false },
      _meta: mapToolMeta,
    },
    async (args) => {
      const data: MapViewData = { kind: "map", ...(args.title ? { title: args.title } : {}), routes: [], areas: [], features: toPlaces(args.places) };
      return {
        content: [text(`${data.features.length} places are displayed to the user on an interactive map. Do not repeat coordinates in your answer.`)],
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
