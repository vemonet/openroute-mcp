import type { RouteData } from "./types";

const escapeXml = (s: string) =>
  s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] as string);

/** Serialize a route to a GPX 1.1 track, with stops as waypoints. */
export function routeToGpx(route: RouteData, name = `${route.route_type} route`): string {
  const last = route.stops.length - 1;
  const wpts = route.stops.map(([lon, lat], i) => {
    const label = i === 0 ? "Start" : i === last ? "Destination" : `Waypoint ${i}`;
    return `  <wpt lat="${lat}" lon="${lon}"><name>${label}</name></wpt>`;
  });
  const trkpts = route.coordinates.map(([lon, lat, ele]) =>
    ele === undefined
      ? `      <trkpt lat="${lat}" lon="${lon}"/>`
      : `      <trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele></trkpt>`,
  );
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx version="1.1" creator="openroute-mcp" xmlns="http://www.topografix.com/GPX/1/1">`,
    `  <metadata><name>${escapeXml(name)}</name></metadata>`,
    ...wpts,
    `  <trk>`,
    `    <name>${escapeXml(name)}</name>`,
    `    <type>${escapeXml(route.route_type)}</type>`,
    `    <trkseg>`,
    ...trkpts,
    `    </trkseg>`,
    `  </trk>`,
    `</gpx>`,
    ``,
  ].join("\n");
}
