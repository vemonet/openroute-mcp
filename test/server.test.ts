import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { describe, expect, it } from "vite-plus/test";
import { withUserKey } from "../src/ors";
import { createServer } from "../src/server";
import { MAP_RESOURCE_URI } from "../src/types";
import { directionsResponse, geocodeResponse, isochronesResponse, overpassPlaces, overpassRoutes, stubFetch, weatherLocation } from "./fixtures";

async function connect(routes: Parameters<typeof stubFetch>[0], key?: string) {
  const stub = stubFetch(routes);
  const server = createServer({
    ors: withUserKey({ apiUrl: "https://ors.test", apiKey: "k", fetch: stub.fetcher }, key),
    overpass: { apiUrls: ["https://overpass.test/api/interpreter"], fetch: stub.fetcher },
    mapHtml: "<html>map</html>",
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, ...stub };
}

const textOf = (result: { content?: unknown }) => ((result.content as { text?: string }[])[0]?.text ?? "") as string;

describe("MCP server", () => {
  it("lists tools, only those showing a route, an area or chosen places have a view", async () => {
    const { client } = await connect({});
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "create_route_from_to",
      "get_coordinates_object",
      "get_reachable_area",
      "get_weather_forecast",
      "search_known_routes",
      "search_location_coordinates",
      "search_osm_features",
      "search_pois",
      "show_map",
    ]);
    // The geocoding, search and weather tools only return data: agents call them repeatedly, a map per call clutters the conversation
    for (const tool of tools) {
      if (["create_route_from_to", "get_reachable_area", "show_map"].includes(tool.name)) {
        expect((tool._meta as { ui: { resourceUri: string } }).ui.resourceUri, tool.name).toBe(MAP_RESOURCE_URI);
      } else expect(tool._meta?.ui, tool.name).toBeUndefined();
    }
    // Hints are explicit, and the server comes with its logo
    for (const tool of tools) {
      // The map of places is the only tool that does not query an external service
      expect(tool.annotations, tool.name).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: tool.name !== "show_map",
      });
    }
    expect(client.getServerVersion()?.icons?.[0]).toMatchObject({ mimeType: "image/svg+xml" });
    expect(atob(client.getServerVersion()!.icons![0]!.src.split(",")[1]!)).toContain("<svg");
    const { prompts } = await client.listPrompts();
    expect(prompts).toHaveLength(2);
  });

  it("ignores legacy key arguments and explains how to use a personal quota", async () => {
    const { client, requests } = await connect({ "/pelias/v1/search": { status: 429, body: { error: "Rate limit exceeded" } } });
    const { tools } = await client.listTools();
    for (const tool of tools) expect(tool.inputSchema.properties).not.toHaveProperty("api_key");
    const result = await client.callTool({ name: "search_location_coordinates", arguments: { location: "Lausanne", api_key: "client-key" } });
    expect(requests[0]!.url.searchParams.get("api_key")).toBe("k");
    expect(textOf(result)).toContain("X-OpenRouteService-Key HTTP header");
  });

  it("serves the map view with its CSP", async () => {
    const { client } = await connect({});
    const { contents } = await client.readResource({ uri: MAP_RESOURCE_URI });
    const content = contents[0] as unknown as { mimeType: string; text: string; _meta: { ui: { csp: { resourceDomains: string[] } } } };
    expect(content.mimeType).toBe(RESOURCE_MIME_TYPE);
    expect(content.text).toBe("<html>map</html>");
    expect(content._meta.ui.csp.resourceDomains).toContain("https://tile.openstreetmap.org");
  });

  it("creates a route with a summary for the model and the geometry for the view", async () => {
    const { client, requests } = await connect({ "/v2/directions/foot-hiking/geojson": { body: directionsResponse } });
    const result = await client.callTool({
      name: "create_route_from_to",
      arguments: { route_type: "foot-hiking", from_coordinates: [6.63141, 46.520381], to_coordinates: [6.66, 46.535], waypoints: [[6.65, 46.53]] },
    });
    expect(result.isError).toBeFalsy();
    expect(requests[0]!.body.coordinates).toEqual([
      [6.63141, 46.520381],
      [6.65, 46.53],
      [6.66, 46.535],
    ]);
    expect(result.content).toHaveLength(2);
    const data = JSON.parse(textOf(result)) as { route: Record<string, unknown> };
    expect(data.route).toMatchObject({
      route_type: "foot-hiking",
      distance: "2.8 km",
      duration: "40 min",
      ascent_m: 115,
      descent_m: 30,
    });
    expect(data.route.main_ways).toContain("Rue <Centrale> (900 m)");
    // The geometry only goes to the map view
    expect(data.route).not.toHaveProperty("coordinates");
    expect(result.structuredContent).toMatchObject({
      kind: "map",
      routes: [{ kind: "route", route_type: "foot-hiking", stop_indexes: [0, 2, 3] }],
      features: [],
    });
  });

  it("returns the GPX on request", async () => {
    const { client } = await connect({ "/geojson": { body: directionsResponse } });
    const result = await client.callTool({
      name: "create_route_from_to",
      arguments: { route_type: "foot-hiking", from_coordinates: [6.63141, 46.520381], to_coordinates: [6.66, 46.535], include_gpx: true },
    });
    const resource = (result.content as { type: string; resource?: { mimeType: string; text: string } }[])[2]!;
    expect(resource.resource!.mimeType).toBe("application/gpx+xml");
    expect(resource.resource!.text).toContain("<trkseg>");
  });

  it("reports swapped coordinates and upstream errors as tool errors", async () => {
    const { client, requests } = await connect({ "/geojson": { status: 404, body: { error: { message: "Could not find routable point" } } } });
    const swapped = await client.callTool({
      name: "create_route_from_to",
      arguments: { route_type: "foot-hiking", from_coordinates: [6.6, 146.5], to_coordinates: [6.66, 46.535] },
    });
    expect(swapped.isError).toBe(true);
    expect(textOf(swapped)).toContain("[longitude, latitude]");
    expect(requests).toHaveLength(0);
    const upstream = await client.callTool({
      name: "create_route_from_to",
      arguments: { route_type: "foot-hiking", from_coordinates: [6.6, 46.5], to_coordinates: [6.66, 46.535] },
    });
    expect(upstream.isError).toBe(true);
    expect(textOf(upstream)).toContain("Could not find routable point");
  });

  it("geocodes a location", async () => {
    const { client } = await connect({ "/pelias/v1/search": { body: geocodeResponse } });
    const result = await client.callTool({ name: "search_location_coordinates", arguments: { location: "Lausanne" } });
    expect(JSON.parse(textOf(result))[0]).toMatchObject({ name: "Lausanne", longitude: 6.632273 });
    expect(result.structuredContent).toMatchObject({ results: [{ name: "Lausanne", longitude: 6.632273 }, { name: "Unknown" }] });
  });

  it("gets the weather forecast of several locations in one request", async () => {
    const { client, requests } = await connect({ "/v1/forecast": { body: [weatherLocation, { ...weatherLocation, elevation: 2100 }] } });
    const result = await client.callTool({
      name: "get_weather_forecast",
      arguments: {
        locations: [
          [6.62, 46.51],
          [7.9, 46.6],
        ],
        days: 2,
      },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.url.host).toBe("api.open-meteo.com");
    expect(Object.fromEntries(requests[0]!.url.searchParams)).toMatchObject({ latitude: "46.51,46.6", longitude: "6.62,7.9", forecast_days: "2" });
    const results = JSON.parse(textOf(result));
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      coordinates: [6.62, 46.51],
      elevation: 368,
      current: { weather: "clear sky", temperature: 9.2, feels_like: 7.5 },
    });
    expect(results[0].days[1]).toEqual({
      date: "2026-12-16",
      weather: "rain",
      temperature_min: 6.6,
      temperature_max: 10.7,
      precipitation: 4.2,
      precipitation_probability: 80,
      wind_gusts: 9.7,
      sunrise: "08:11",
      sunset: "16:46",
    });
    expect(results[1]).toMatchObject({ coordinates: [7.9, 46.6], elevation: 2100 });
    expect(result.structuredContent).toEqual({ results });
  });

  it("handles a single weather location and reports Open-Meteo errors", async () => {
    // A single location is answered with an object instead of an array
    const single = await connect({ "/v1/forecast": { body: weatherLocation } });
    const result = await single.client.callTool({ name: "get_weather_forecast", arguments: { locations: [[6.62, 46.51]] } });
    expect(JSON.parse(textOf(result))).toHaveLength(1);
    expect(single.requests[0]!.url.searchParams.get("forecast_days")).toBe("3");

    const failing = await connect({ "/v1/forecast": { status: 400, body: { error: true, reason: "Latitude must be in range of -90 to 90" } } });
    const error = await failing.client.callTool({ name: "get_weather_forecast", arguments: { locations: [[6.62, 46.51]] } });
    expect(error.isError).toBe(true);
    expect(textOf(error)).toContain("Open-Meteo error 400: Latitude must be in range");
  });

  it("searches OpenStreetMap features around a point", async () => {
    const { client, requests } = await connect({ "/api/interpreter": { body: overpassPlaces } });
    const result = await client.callTool({
      name: "search_osm_features",
      arguments: { categories: ["drinking_water"], tags: ["tourism=alpine_hut"], around_coordinates: [6.63, 46.52], radius: 1500 },
    });
    expect(result.isError).toBeFalsy();
    expect(requests[0]!.url.href).toBe("https://overpass.test/api/interpreter");
    expect(requests[0]!.headers.Authorization).toBeUndefined();
    expect(requests[0]!.body).toBe(
      '[out:json][timeout:25];(nwr["amenity"="drinking_water"](around:1500,46.52,6.63);nwr["drinking_water"="yes"](around:1500,46.52,6.63);' +
        'nwr["tourism"="alpine_hut"](around:1500,46.52,6.63););out center tags 100;',
    );
    const { places } = result.structuredContent as { places: { name: string; point: number[]; url: string }[] };
    // The relation without coordinates is dropped
    expect(places).toHaveLength(2);
    expect(places[0]).toMatchObject({ name: "Fontaine de la Palud", category: "drinking water", point: [6.63, 46.52], tags: { ele: "510" } });
    expect(places[1]).toMatchObject({ name: "Alpine hut", point: [6.64, 46.53], url: "https://hut.example.org" });
    expect(JSON.parse(textOf(result))).toEqual({ places });
  });

  it("requires an area and a filter for OpenStreetMap searches", async () => {
    const { client, requests } = await connect({});
    const noArea = await client.callTool({ name: "search_osm_features", arguments: { categories: ["peak"] } });
    expect(textOf(noArea)).toContain("around_coordinates or bounding_box_coordinates");
    const noFilter = await client.callTool({ name: "search_osm_features", arguments: { around_coordinates: [6.63, 46.52] } });
    expect(textOf(noFilter)).toContain("categories or tags");
    const injection = await client.callTool({ name: "search_osm_features", arguments: { tags: ['a="];node(1);out;'], around_coordinates: [6.63, 46.52] } });
    expect(injection.isError).toBe(true);
    expect(requests).toHaveLength(0);
  });

  it("searches known routes in OpenStreetMap and the Swiss trail network", async () => {
    const swissTrails = {
      results: [
        {
          layerName: "Veloland Schweiz",
          properties: { chmobil_title: "Rhone-Route", chmobil_route_number: 1 },
          geometry: {
            type: "LineString",
            coordinates: [
              [6.6, 46.5],
              [6.65, 46.55],
            ],
          },
        },
      ],
    };
    const { client, requests } = await connect({ "/api/interpreter": { body: overpassRoutes }, "/MapServer/identify": { body: swissTrails } });
    const result = await client.callTool({
      name: "search_known_routes",
      arguments: {
        kind: "hiking",
        bounding_box_coordinates: [
          [6.6, 46.5],
          [6.7, 46.6],
        ],
      },
    });
    expect(requests[0]!.body).toBe(
      '[out:json][timeout:25];relation["type"="route"]["route"~"^(hiking|foot)$"](46.5,6.6,46.6,6.7);out geom(46.5,6.6,46.6,6.7) 20;',
    );
    const data = result.structuredContent as { trails: { name: string; category: string; sample_points: number[][]; tags: Record<string, string> }[] };
    expect(data.trails[0]).toMatchObject({ name: "Via Francigena", category: "international hiking route", tags: { ref: "70", distance: "1900 km" } });
    expect(data.trails[0]!.sample_points[0]).toEqual([6.6, 46.5]);
    // The geometry is left out
    expect(textOf(result)).not.toContain('"lines"');
    // The Swiss trails crossing the same bounding box come after the OpenStreetMap routes
    expect(requests[1]!.url.searchParams.get("geometry")).toBe("6.6,46.5,6.7,46.6");
    expect(data.trails.at(-1)).toMatchObject({ name: "Rhone-Route", category: "Swiss hiking trail", tags: { ref: "1" } });
  });

  it("keeps the routes of one source when the other fails", async () => {
    const { client } = await connect({ "/api/interpreter": { body: overpassRoutes } });
    const result = await client.callTool({ name: "search_known_routes", arguments: { kind: "hiking", around_coordinates: [6.63, 46.52] } });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toContain("Via Francigena");
    expect(textOf(result)).toContain("A source could not be queried: Swiss geo API error 404");
  });

  it("shows places next to a route, given or searched along it", async () => {
    const { client, requests } = await connect({ "/geojson": { body: directionsResponse }, "/api/interpreter": { body: overpassPlaces } });
    const result = await client.callTool({
      name: "create_route_from_to",
      arguments: {
        route_type: "cycling-mountain",
        from_coordinates: [6.63141, 46.520381],
        to_coordinates: [6.66, 46.535],
        // Whole objects returned by the search tools are accepted, extra fields are ignored
        places: [{ name: "Hut", point: [6.64, 46.53], category: "alpine hut", tags: { ele: "2100" }, distance: 12 }],
        search_along: { categories: ["drinking_water"], distance: 250 },
      },
    });
    expect(result.isError).toBeFalsy();
    expect(requests).toHaveLength(2);
    expect(requests[1]!.body).toContain('nwr["amenity"="drinking_water"](around:250,46.520381,6.63141,46.525,6.64,46.53,6.65,46.535,6.66);');
    const view = result.structuredContent as { title: string; routes: unknown[]; features: { name: string }[] };
    expect(view.title).toBe("Within 250 m of the route");
    expect(view.routes).toHaveLength(1);
    expect(view.features.map((f) => f.name)).toEqual(["Hut", "Fontaine de la Palud", "Alpine hut"]);
    expect(view.features[0]).toEqual({ name: "Hut", point: [6.64, 46.53], category: "alpine hut", tags: { ele: "2100" } });
    // The model gets the places found, not those it gave
    expect((JSON.parse(textOf(result)) as { places_along: unknown[] }).places_along).toHaveLength(2);
    expect((result.content as { text: string }[])[1]!.text).toContain("with 3 places");

    const noFilter = await client.callTool({
      name: "create_route_from_to",
      arguments: { route_type: "foot-hiking", from_coordinates: [6.63, 46.52], to_coordinates: [6.66, 46.535], search_along: {} },
    });
    expect(textOf(noFilter)).toContain("categories or tags");
    expect(requests).toHaveLength(2);
  });

  it("shows reachable areas on the map", async () => {
    const { client } = await connect({ "/v2/isochrones/cycling-regular": { body: isochronesResponse } });
    const result = await client.callTool({
      name: "get_reachable_area",
      arguments: { coordinates_list: [[6.63, 46.52]], route_type: "cycling-regular", range_type: "time", area_range: [600] },
    });
    expect(JSON.parse(textOf(result))).toMatchObject({ route_type: "cycling-regular", areas: [{ center: [6.63, 46.52], within: "10 min", area_km2: 12.5 }] });
    expect(result.structuredContent).toMatchObject({ kind: "map", routes: [], areas: [{ kind: "reachable_area", range_type: "time" }] });
  });

  it("shows given places on the map without querying any service", async () => {
    const { client, requests } = await connect({});
    const result = await client.callTool({
      name: "show_map",
      arguments: { title: "Huts", places: [{ name: "Hut", point: [6.64, 46.53], category: "alpine hut", url: "https://hut.example.org" }] },
    });
    expect(result.structuredContent).toEqual({
      kind: "map",
      title: "Huts",
      routes: [],
      areas: [],
      features: [{ name: "Hut", point: [6.64, 46.53], category: "alpine hut", url: "https://hut.example.org" }],
    });
    expect(textOf(result)).toContain("1 places are displayed");
    expect(requests).toHaveLength(0);

    const empty = await client.callTool({ name: "show_map", arguments: { places: [] } });
    expect(empty.isError).toBe(true);
    const swapped = await client.callTool({ name: "show_map", arguments: { places: [{ name: "X", point: [46.5, 96.6] }] } });
    expect(textOf(swapped)).toContain("coordinates must be given as [longitude, latitude]");
  });

  it("only queries the Swiss trail network in Switzerland", async () => {
    const { client, requests } = await connect({ "/api/interpreter": { body: overpassRoutes } });
    const result = await client.callTool({ name: "search_known_routes", arguments: { kind: "hiking", around_coordinates: [2.35, 48.85] } });
    expect(result.isError).toBeFalsy();
    expect(requests.map((r) => r.url.hostname)).toEqual(["overpass.test"]);
  });

  it("uses the header key without leaking it", async () => {
    const { client, requests } = await connect({ "/geojson": { body: directionsResponse } }, " user-key-42 ");
    const args = { route_type: "foot-hiking", from_coordinates: [6.63141, 46.520381], to_coordinates: [6.66, 46.535] };
    const personal = await client.callTool({ name: "create_route_from_to", arguments: args });
    expect(requests[0]!.headers.Authorization).toBe("user-key-42");
    expect(JSON.stringify(personal)).not.toContain("user-key-42");
  });

  it("explains rejected header keys", async () => {
    const denied = await connect({ "/geojson": { status: 403, body: { error: "Access to this API has been disallowed" } } }, "wrong-key");
    const args = { route_type: "foot-hiking", from_coordinates: [6.63141, 46.520381], to_coordinates: [6.66, 46.535] };
    const rejected = await denied.client.callTool({ name: "create_route_from_to", arguments: args });
    expect(textOf(rejected)).toContain("the API key provided by the client was rejected");
    expect(textOf(rejected)).not.toContain("wrong-key");
    expect(() => withUserKey({ apiUrl: "https://ors.test" }, "two words")).toThrow("not valid");
  });
});
