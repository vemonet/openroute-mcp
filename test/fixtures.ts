// Canned OpenRouteService responses and a fetch stub recording the requests it receives.

export const directionsResponse = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [6.6314101, 46.5203812, 495.04],
          [6.64, 46.525, 520.5],
          [6.65, 46.53, 610],
          [6.66, 46.535, 580.2],
        ],
      },
      properties: {
        ascent: 115,
        descent: 29.8,
        summary: { distance: 2750.4, duration: 2410.2 },
        way_points: [0, 2, 3],
        segments: [
          {
            steps: [
              { instruction: "Head north on Rue <Centrale>", name: "Rue <Centrale>", distance: 900, duration: 700, way_points: [0, 1] },
              { instruction: "Turn right", name: "-", distance: 1100, duration: 900, way_points: [1, 2] },
            ],
          },
          { steps: [{ instruction: "Arrive at your destination", name: "Chemin du Lac", distance: 750.4, duration: 810.2, way_points: [2, 3] }] },
        ],
      },
    },
  ],
};

export const geocodeResponse = {
  features: [
    {
      geometry: { coordinates: [6.632273, 46.519653] },
      properties: { name: "Lausanne", label: "Lausanne, VD, Switzerland", confidence: 1, layer: "locality" },
    },
    { geometry: { coordinates: [6.6, 46.5] }, properties: { street: "Rue A", locality: "Lausanne", country: "Switzerland" } },
  ],
};

export const isochronesResponse = {
  features: [
    {
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [6.6, 46.5],
            [6.7, 46.5],
            [6.7, 46.6],
            [6.6, 46.5],
          ],
        ],
      },
      properties: { group_index: 0, value: 600, center: [6.63, 46.52], area: 12_500_000 },
    },
  ],
};

export const poisResponse = {
  type: "FeatureCollection",
  features: [
    {
      geometry: { type: "Point", coordinates: [6.63, 46.52] },
      properties: {
        category_ids: { "570": { category_name: "restaurant", category_group: "sustenance" } },
        osm_tags: { name: "Chez Test", website: "https://example.org" },
      },
    },
  ],
};

export const overpassPlaces = {
  elements: [
    { type: "node", id: 11, lat: 46.52, lon: 6.63, tags: { amenity: "drinking_water", name: "Fontaine de la Palud", ele: "510" } },
    { type: "way", id: 22, center: { lat: 46.53, lon: 6.64 }, tags: { tourism: "alpine_hut", website: "https://hut.example.org", capacity: "40" } },
    { type: "relation", id: 33, tags: { amenity: "toilets" } },
  ],
};

export const overpassRoutes = {
  elements: [
    {
      type: "relation",
      id: 1234,
      tags: { type: "route", route: "hiking", name: "Via Francigena", network: "iwn", ref: "70", distance: "1900 km" },
      members: [
        { type: "way", ref: 1, geometry: [{ lat: 46.5, lon: 6.6 }, null, { lat: 46.51, lon: 6.61 }, { lat: 46.52, lon: 6.62 }] },
        { type: "node", ref: 2, lat: 46.5, lon: 6.6 },
        {
          type: "way",
          ref: 3,
          geometry: [
            { lat: 46.52, lon: 6.62 },
            { lat: 46.53, lon: 6.63 },
          ],
        },
      ],
    },
  ],
};

/** Open-Meteo forecast for one location over two days. */
export const weatherLocation = {
  latitude: 46.51,
  longitude: 6.62,
  elevation: 368,
  timezone: "Europe/Zurich",
  current: {
    time: "2026-12-15T15:45",
    temperature_2m: 9.2,
    apparent_temperature: 7.5,
    precipitation: 0,
    weather_code: 0,
    wind_speed_10m: 1.8,
    wind_gusts_10m: 5.4,
  },
  daily: {
    time: ["2026-12-15", "2026-12-16"],
    weather_code: [3, 63],
    temperature_2m_max: [9.2, 10.7],
    temperature_2m_min: [7, 6.6],
    precipitation_sum: [0, 4.2],
    precipitation_probability_max: [0, 80],
    wind_gusts_10m_max: [13.7, 9.7],
    sunrise: ["2026-12-15T08:10", "2026-12-16T08:11"],
    sunset: ["2026-12-15T16:46", "2026-12-16T16:46"],
  },
};

/** JSON bodies are parsed, form bodies (Overpass) are decoded to the query text. */
function parseBody(body: string): any {
  if (body.startsWith("data=")) return decodeURIComponent(body.slice(5));
  return JSON.parse(body);
}

export interface RecordedRequest {
  url: URL;
  method: string;
  headers: Record<string, string>;
  body?: any;
}

/** Fetch stub answering with `routes[pathname suffix]`, or 404. */
export function stubFetch(routes: Record<string, { status?: number; body: unknown }>) {
  const requests: RecordedRequest[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push({
      url,
      method: init?.method ?? "GET",
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === "string" ? parseBody(init.body) : undefined,
    });
    const match = Object.entries(routes).find(([suffix]) => url.pathname.endsWith(suffix));
    if (!match) return Response.json({ error: "not found" }, { status: 404 });
    return Response.json(match[1].body, { status: match[1].status ?? 200 });
  }) as typeof fetch;
  return { fetcher, requests };
}
