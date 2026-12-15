// Sample data to preview the view without an MCP host (`npm run dev:view`).
// Not included in the production build.
import type { LonLat, LonLatEle, MapData, RouteData, RouteType } from "../../src/types";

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

export function demoData(kind: string): MapData {
  if (kind === "reachable_area") {
    const ring = (r: number): LonLat[] =>
      Array.from({ length: 40 }, (_, i) => [
        6.63 + r * 1.4 * Math.cos(i / 6.2) * (1 + 0.2 * Math.sin(i)),
        46.52 + r * Math.sin(i / 6.2) * (1 + 0.2 * Math.cos(i * 2)),
      ]);
    return {
      kind: "reachable_area",
      route_type: "cycling-regular",
      range_type: "time",
      areas: [600, 1200, 1800].map((value, i) => ({ value, group: 0, center: [6.63, 46.52], polygon: [ring(0.02 * (i + 1))], area: 4e6 * (i + 1) ** 2 })),
    };
  }
  if (kind === "pois") {
    return {
      kind: "pois",
      bbox: [
        [6.6, 46.5],
        [6.66, 46.54],
      ],
      pois: Array.from({ length: 16 }, (_, i) => ({
        name: `Place ${i + 1}`,
        categories: [POI_CATEGORIES[i % POI_CATEGORIES.length]!],
        longitude: 6.6 + 0.06 * ((i * 0.37) % 1),
        latitude: 46.5 + 0.04 * ((i * 0.61) % 1),
        tags: { opening_hours: "Mo-Sa 08:00-18:00", website: "https://example.org" },
      })),
    };
  }
  if (kind === "features" || kind === "along") {
    const route = fakeRoute("cycling-mountain", [
      [6.9116, 46.4342],
      [6.6314, 46.5204],
    ]);
    return {
      kind: "features",
      title: kind === "along" ? "Within 300 m of the route" : "Waymarked hiking routes",
      ...(kind === "along" ? { route } : { around: { center: [6.78, 46.48], radius: 6000 } }),
      features:
        kind === "along"
          ? [10, 30, 50, 70].map((i, n) => ({
              name: n % 2 ? "Fontaine du Village" : "Drinking water",
              category: "drinking water",
              point: [route.coordinates[i]![0] + 0.002, route.coordinates[i]![1] + 0.001] as LonLat,
              tags: { ele: "612", access: "yes" },
              url: "https://www.openstreetmap.org/node/1",
            }))
          : ["Via Francigena", "Chemin du Vignoble", "Tour du Léman"].map((name, n) => ({
              name,
              category: ["international", "regional", "local"][n] + " hiking route",
              lines: [Array.from({ length: 30 }, (_, i) => [6.72 + i * 0.004, 46.45 + n * 0.02 + Math.sin(i / 4 + n) * 0.008] as LonLat)],
              tags: { ref: `${70 + n}`, distance: `${40 * (n + 1)} km` },
              url: "https://www.openstreetmap.org/relation/1",
            })),
    };
  }
  return fakeRoute("foot-hiking", [
    [6.9116, 46.4342],
    [6.8424, 46.4626],
    [6.6314, 46.5204],
  ]);
}
