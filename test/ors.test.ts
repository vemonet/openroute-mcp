import { describe, expect, it } from "vite-plus/test";
import { recordUsage, usageEvents, visitorId } from "../src/analytics";
import { routeToGpx } from "../src/gpx";
import { DEFAULT_API_URL, OrsError, directions, geocodeSearch, isochrones, orsConfigFromEnv, pois } from "../src/ors";
import { areaBbox, overpassConfigFromEnv, searchFeatures, tagFilter } from "../src/overpass";
import { geometryLines } from "../src/swiss";
import { directionsResponse, geocodeResponse, isochronesResponse, poisResponse, stubFetch } from "./fixtures";

describe("orsConfigFromEnv", () => {
  it("defaults to the public API", () => {
    expect(orsConfigFromEnv({})).toEqual({ apiUrl: DEFAULT_API_URL, apiKey: undefined });
  });
  it("reads the URL and key from secrets", () => {
    expect(orsConfigFromEnv({ OPENROUTESERVICE_API_URL: " https://ors.example.org/ors/ ", OPENROUTESERVICE_API_KEY: "k " })).toEqual({
      apiUrl: "https://ors.example.org/ors",
      apiKey: "k",
    });
  });
});

describe("directions", () => {
  it("calls the configured instance and parses the route", async () => {
    const { fetcher, requests } = stubFetch({ "/v2/directions/foot-hiking/geojson": { body: directionsResponse } });
    const route = await directions({ apiUrl: "https://ors.example.org/ors", apiKey: "secret", fetch: fetcher }, "foot-hiking", [
      [6.63141, 46.520381],
      [6.65, 46.53],
      [6.66, 46.535],
    ]);
    expect(requests[0]!.url.href).toBe("https://ors.example.org/ors/v2/directions/foot-hiking/geojson");
    expect(requests[0]!.method).toBe("POST");
    expect(requests[0]!.headers.Authorization).toBe("secret");
    expect(requests[0]!.body).toMatchObject({
      coordinates: [
        [6.63141, 46.520381],
        [6.65, 46.53],
        [6.66, 46.535],
      ],
      elevation: true,
    });
    expect(route).toMatchObject({ kind: "route", distance: 2750.4, duration: 2410.2, ascent: 115, descent: 29.8, stop_indexes: [0, 2, 3] });
    expect(route.coordinates[0]).toEqual([6.63141, 46.520381, 495]);
    expect(route.steps).toHaveLength(3);
    expect(route.steps[1]).toEqual({ instruction: "Turn right", distance: 1100, duration: 900, index: 1 });
  });

  it("does not send an Authorization header without a key", async () => {
    const { fetcher, requests } = stubFetch({ "/geojson": { body: directionsResponse } });
    await directions({ apiUrl: "http://localhost:8080/ors", fetch: fetcher }, "driving-car", [
      [6.6, 46.5],
      [6.7, 46.6],
    ]);
    expect(requests[0]!.headers.Authorization).toBeUndefined();
  });

  it("explains authentication and API errors", async () => {
    const denied = stubFetch({ "/geojson": { status: 403, body: { error: "Access to this API has been disallowed" } } });
    await expect(
      directions({ apiUrl: DEFAULT_API_URL, fetch: denied.fetcher }, "driving-car", [
        [0, 0],
        [1, 1],
      ]),
    ).rejects.toThrow(/Access to this API has been disallowed.*set the OPENROUTESERVICE_API_KEY secret/);
    const notFound = stubFetch({ "/geojson": { status: 404, body: { error: { code: 2010, message: "Could not find routable point" } } } });
    const error = await directions({ apiUrl: DEFAULT_API_URL, apiKey: "k", fetch: notFound.fetcher }, "driving-car", [
      [0, 0],
      [1, 1],
    ]).catch((e) => e);
    expect(error).toBeInstanceOf(OrsError);
    expect(error.message).toBe("OpenRouteService error 404: Could not find routable point");
  });
});

describe("other endpoints", () => {
  it("geocodes with the key as query parameter", async () => {
    const { fetcher, requests } = stubFetch({ "/pelias/v1/search": { body: geocodeResponse } });
    const results = await geocodeSearch({ apiUrl: DEFAULT_API_URL, apiKey: "secret", fetch: fetcher }, "Lausanne");
    expect(requests[0]!.url.searchParams.get("api_key")).toBe("secret");
    expect(requests[0]!.url.searchParams.get("text")).toBe("Lausanne");
    expect(results[0]).toEqual({
      rank: 1,
      name: "Lausanne",
      address: "Lausanne, VD, Switzerland",
      longitude: 6.632273,
      latitude: 46.519653,
      confidence: 1,
      layer: "locality",
    });
    expect(results[1]).toMatchObject({ rank: 2, name: "Unknown", address: "Rue A, Lausanne, Switzerland" });
  });

  it("parses isochrones", async () => {
    const { fetcher, requests } = stubFetch({ "/v2/isochrones/cycling-regular": { body: isochronesResponse } });
    const data = await isochrones({ apiUrl: DEFAULT_API_URL, fetch: fetcher }, "cycling-regular", [[6.63, 46.52]], "time", [600]);
    expect(requests[0]!.body).toMatchObject({ locations: [[6.63, 46.52]], range: [600], range_type: "time" });
    expect(data.areas[0]).toMatchObject({ value: 600, group: 0, center: [6.63, 46.52], area: 12_500_000 });
    expect(data.areas[0]!.polygon[0]).toHaveLength(4);
  });

  it("parses points of interest", async () => {
    const { fetcher, requests } = stubFetch({ "/pois": { body: poisResponse } });
    const data = await pois(
      { apiUrl: DEFAULT_API_URL, fetch: fetcher },
      [
        [6.6, 46.5],
        [6.7, 46.6],
      ],
      ["Restaurant"],
    );
    expect(requests[0]!.body).toMatchObject({ request: "pois", filters: { name: ["Restaurant"] } });
    expect(data.pois).toEqual([{ name: "Chez Test", categories: ["restaurant"], longitude: 6.63, latitude: 46.52, tags: { website: "https://example.org" } }]);
  });
});

describe("helpers", () => {
  it("serializes a route to GPX", async () => {
    const { fetcher } = stubFetch({ "/geojson": { body: directionsResponse } });
    const route = await directions({ apiUrl: DEFAULT_API_URL, fetch: fetcher }, "foot-hiking", [
      [6.63141, 46.520381],
      [6.65, 46.53],
      [6.66, 46.535],
    ]);
    const gpx = routeToGpx(route, "Tour <1> & more");
    expect(gpx).toContain("<name>Tour &lt;1&gt; &amp; more</name>");
    expect(gpx.match(/<trkpt /g)).toHaveLength(4);
    expect(gpx.match(/<wpt /g)).toHaveLength(3);
    expect(gpx).toContain('<trkpt lat="46.520381" lon="6.63141"><ele>495</ele></trkpt>');
  });

  it("thins trail geometries for the map", () => {
    const line = Array.from({ length: 1000 }, (_, i) => [6 + i / 1e4, 46]);
    const [thinned] = geometryLines({ type: "LineString", coordinates: line }, 100);
    expect(thinned!.length).toBeLessThanOrEqual(101);
    expect(thinned!.at(-1)).toEqual([6.0999, 46]);
  });
});

describe("overpass", () => {
  it("defaults to the public instances, which need no key", () => {
    expect(overpassConfigFromEnv({}).apiUrls[0]).toBe("https://overpass-api.de/api/interpreter");
    expect(overpassConfigFromEnv({ OVERPASS_API_URL: " " }).apiUrls.length).toBeGreaterThan(1);
    expect(overpassConfigFromEnv({ OVERPASS_API_URL: "https://a.example.org/api/interpreter, https://b.example.org/api/interpreter" }).apiUrls).toEqual([
      "https://a.example.org/api/interpreter",
      "https://b.example.org/api/interpreter",
    ]);
  });

  it("falls back to the next instance when one fails", async () => {
    const hut = { type: "node", id: 1, lat: 46.6, lon: 8, tags: { name: "Hut", tourism: "alpine_hut" } };
    const called: string[] = [];
    // The first instance is overloaded, the Swiss one only knows about Switzerland
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = (input as URL).toString();
      called.push(new URL(url).hostname);
      if (url.includes("busy.test")) return new Response("queue is full", { status: 502 });
      return Response.json({ elements: url.includes("osm.ch") ? [] : [hut] });
    }) as typeof fetch;
    const search = (apiUrls: string[], center: [number, number]) =>
      searchFeatures({ apiUrls, fetch: fetcher }, { center, radius: 1000 }, ["tourism=alpine_hut"]);
    const busy = "https://busy.test/api/interpreter";
    const swiss = "https://overpass.osm.ch/api/interpreter";

    expect(await search([busy, "https://ok.test/api/interpreter"], [8, 46.6])).toHaveLength(1);
    expect(called).toEqual(["busy.test", "ok.test"]);
    // An empty answer of a regional instance is not trusted, and it is not asked about other regions
    await expect(search([busy, swiss], [8, 46.6])).rejects.toThrow("busy or rate limiting (502)");
    called.length = 0;
    await expect(search([busy, swiss], [2.35, 48.85])).rejects.toThrow("busy or rate limiting (502)");
    expect(called).toEqual(["busy.test"]);
  });

  it("builds tag filters and rejects query injection", () => {
    expect(tagFilter("natural=spring")).toBe('["natural"="spring"]');
    expect(tagFilter("historic")).toBe('["historic"]');
    expect(tagFilter("amenity=cafe|fast_food")).toBe('["amenity"~"^(cafe|fast_food)$"]');
    expect(tagFilter("name=St. Paul|A")).toBe('["name"~"^(St\\\\. Paul|A)$"]');
    for (const bad of ['a="b"', "a=b];node(1)", "a b=c", "=x", "a=b;out"]) expect(() => tagFilter(bad), bad).toThrow(/Invalid tag filter/);
  });

  it("computes the bounding box of a circle", () => {
    const [[west, south], [east, north]] = areaBbox({ center: [6.63, 46.52], radius: 1113.2 });
    expect(north - 46.52).toBeCloseTo(0.01, 5);
    expect(46.52 - south).toBeCloseTo(0.01, 5);
    expect(east - 6.63).toBeCloseTo(0.01 / Math.cos((46.52 * Math.PI) / 180), 5);
    expect(6.63 - west).toBeCloseTo(east - 6.63, 9);
  });
});

describe("usage statistics", () => {
  it("derives a monthly visitor ID that does not contain the IP address", async () => {
    const january = new Date("2027-01-15T00:00:00Z");
    const id = await visitorId("203.0.113.7", "salt", january);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(await visitorId("203.0.113.7", "salt", new Date("2027-01-31T23:00:00Z"))).toBe(id);
    expect(await visitorId("203.0.113.8", "salt", january)).not.toBe(id);
    expect(await visitorId("203.0.113.7", "other", january)).not.toBe(id);
    expect(await visitorId("203.0.113.7", "salt", new Date("2027-02-01T00:00:00Z"))).not.toBe(id);
  });

  it("counts JSON-RPC requests without their content", () => {
    const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "create_route_from_to", arguments: { from_coordinates: [6.6, 46.5] } } };
    expect(usageEvents(call, false)).toEqual([{ method: "tools/call", tool: "create_route_from_to", key: "shared" }]);
    expect(usageEvents(call, true)[0]!.key).toBe("header");
    const own = { ...call, params: { ...call.params, arguments: { api_key: "user-key-42" } } };
    expect(usageEvents([own, { jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 2, method: "tools/list" }], true)).toEqual([
      { method: "tools/call", tool: "create_route_from_to", key: "header" },
      { method: "tools/list", tool: "", key: "header" },
    ]);
    expect(usageEvents("garbage", false)).toEqual([]);
  });

  it("writes one data point per request, with no IP address or key in it", async () => {
    const points: unknown[] = [];
    const dataset = { writeDataPoint: (p: unknown) => void points.push(p) } as unknown as AnalyticsEngineDataset;
    const request = new Request("https://openroute.example/mcp", {
      method: "POST",
      headers: { "CF-Connecting-IP": "203.0.113.7", "X-OpenRouteService-Key": "user-key-42" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_pois", arguments: {} } }),
    });
    await recordUsage(request, dataset, "salt", "X-OpenRouteService-Key");
    expect(points).toEqual([{ indexes: [await visitorId("203.0.113.7", "salt")], blobs: ["tools/call", "search_pois", "header", ""], doubles: [1] }]);
    expect(JSON.stringify(points)).not.toMatch(/203\.0\.113|user-key/);
    // Invalid bodies and missing datasets are ignored
    await recordUsage(new Request("https://openroute.example/mcp", { method: "POST", body: "not json" }), dataset, "salt", "X");
    await recordUsage(request, undefined, "salt", "X");
    expect(points).toHaveLength(1);
  });
});
