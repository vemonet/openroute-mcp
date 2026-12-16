// Sample data to preview the view without an MCP host (`npm run dev:view`).
// Not included in the production build.
import type { LonLat, LonLatEle, MapFeature, MapViewData, RouteData, RouteType } from "../../src/types";

/** Fake router: wiggly lines between stops with synthetic elevation. */
function fakeRoute(routeType: RouteType, stops: LonLat[]): RouteData {
  const coordinates: LonLatEle[] = [];
  const stop_indexes: number[] = [];
  stops.forEach((stop, s) => {
    stop_indexes.push(coordinates.length);
    const next = stops[s + 1];
    if (!next) return void coordinates.push([...stop, 0]);
    for (let i = 0; i < 80; i++) {
      const t = i / 80;
      const wiggle = Math.sin(t * Math.PI) * Math.sin(t * 9 + s) * 0.004;
      coordinates.push([stop[0] + (next[0] - stop[0]) * t + wiggle, stop[1] + (next[1] - stop[1]) * t - wiggle, 0]);
    }
  });
  coordinates.forEach((c, i) => {
    const t = i / (coordinates.length - 1);
    c[2] = Math.round((400 + 900 * Math.sin(t * Math.PI) ** 2 + 70 * Math.sin(t * 40) + 500 * t) * 10) / 10;
  });
  const speed = routeType.startsWith("foot") ? 1.2 : routeType.startsWith("cycling") ? 4.5 : 15;
  const distance = 23700;
  return {
    kind: "route",
    route_type: routeType,
    stops,
    stop_indexes,
    coordinates,
    distance,
    duration: distance / speed,
    ascent: 1480,
    descent: 975,
    steps: stop_indexes.slice(0, -1).map((index, i) => ({
      instruction: `Head towards stop ${i + 1} on Chemin des Crêtes`,
      name: "Chemin des Crêtes",
      distance: distance / stops.length,
      duration: 600,
      index,
    })),
  };
}

export const demoHost = {
  async computeRoute(routeType: RouteType, stops: LonLat[]) {
    await new Promise((r) => setTimeout(r, 400));
    return fakeRoute(routeType, stops);
  },
  openLink: (url: string) => void window.open(url, "_blank"),
  updateContext: (text: string) => console.info("Model context:", text),
};

// One category per marker type, and two without an icon of their own
const POI_CATEGORIES = [
  "restaurant",
  "fast_food",
  "cafe",
  "bar",
  "supermarket",
  "drinking_water",
  "alpine_hut",
  "hotel",
  "camp_site",
  "viewpoint",
  "peak",
  "station",
  "parking",
  "pharmacy",
  "bank",
  "library",
];

const place = (name: string, category: string, point: LonLat): MapFeature => ({
  name,
  category: category.replaceAll("_", " "),
  point,
  tags: { opening_hours: "Mo-Sa 08:00-18:00" },
  url: "https://www.openstreetmap.org/node/1",
});

/** Sample map: `?demo=route` (default), `places`, `area`, `trails`, or `all` for everything at once. */
export function demoData(kind: string): MapViewData {
  const all = kind === "all";
  const route = fakeRoute("foot-hiking", [
    [6.9116, 46.4342],
    [6.78, 46.49],
    [6.6314, 46.5204],
  ]);
  const places = POI_CATEGORIES.map((category, i) =>
    place(
      `Place ${i + 1}`,
      category,
      all
        ? [route.coordinates[i * 10 + 5]![0] + 0.004, route.coordinates[i * 10 + 5]![1] + 0.003]
        : [6.6 + 0.06 * ((i * 0.37) % 1), 46.5 + 0.04 * ((i * 0.61) % 1)],
    ),
  );
  const trails = ["Via Francigena", "Chemin du Vignoble", "Tour du Léman"].map((name, n): MapFeature => ({
    name,
    category: ["international", "regional", "local"][n] + " hiking route",
    lines: [Array.from({ length: 30 }, (_, i) => [6.72 + i * 0.004, 46.45 + n * 0.02 + Math.sin(i / 4 + n) * 0.008] as LonLat)],
    tags: { ref: `${70 + n}`, distance: `${40 * (n + 1)} km` },
    url: "https://www.openstreetmap.org/relation/1",
  }));
  const center: LonLat = [6.6323, 46.5197];
  const ring = (radius: number): LonLat[] =>
    Array.from({ length: 40 }, (_, i) => [center[0] + radius * 1.4 * Math.cos((i / 40) * 2 * Math.PI), center[1] + radius * Math.sin((i / 40) * 2 * Math.PI)]);
  const area = {
    kind: "reachable_area" as const,
    route_type: "cycling-regular" as const,
    range_type: "time" as const,
    areas: [600, 1200].map((value, n) => ({ value, group: 0, center, polygon: [ring(0.02 * (n + 1))], area: 4e6 * (n + 1) ** 2 })),
  };
  return {
    kind: "map",
    ...(all ? { title: "Along the hike" } : {}),
    routes:
      kind === "route" || all
        ? [
            route,
            ...(all
              ? [
                  fakeRoute("cycling-regular", [
                    [6.85, 46.46],
                    [6.7, 46.53],
                  ]),
                ]
              : []),
          ]
        : [],
    areas: kind === "area" || all ? [area] : [],
    features: [...(kind === "trails" || all ? trails : []), ...(kind === "places" || all ? places : [])],
  };
}
